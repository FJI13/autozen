import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { EnvoiJustificatif, RetirerJustificatif } from "@/components/espace/justificatifs";
import { createClient } from "@/lib/supabase/server";
import "@/components/compte/compte.css";
import "@/components/espace/annonce.css";

export const metadata: Metadata = { title: "Mes justificatifs", robots: { index: false } };

// Pièces demandées par type de compte (cahier des charges, page Propriétaires)
const PIECES: Record<string, { type: string; nom: string; aide: string }[]> = {
  particulier: [
    { type: "piece_identite", nom: "Pièce d’identité", aide: "CNI, passeport ou carte consulaire, recto et verso" },
    { type: "carte_grise", nom: "Carte grise", aide: "Au nom du propriétaire, une par véhicule" },
    { type: "assurance", nom: "Attestation d’assurance", aide: "En cours de validité" },
  ],
  agence: [
    { type: "rccm", nom: "Registre du commerce (RCCM)", aide: "Extrait récent" },
    { type: "piece_identite", nom: "Pièce d’identité du gérant", aide: "CNI ou passeport, recto et verso" },
  ],
};
const STATUT: Record<string, [string, string]> = {
  en_attente: ["En cours de vérification", "#B45309"],
  accepte: ["Accepté", "#1A7F3C"],
  refuse: ["Refusé", "#C23B22"],
};

// Justificatifs du propriétaire (logique de l'archive, habillage v2). Lecture par la RLS ; liens de lecture
// temporaires (10 min) car le bucket est privé.
async function Justificatifs() {
  await connection();
  const sb = await createClient();
  const { data: profils } = await sb.rpc("mon_profil_proprietaire");
  const moi = profils?.[0];
  if (!moi) redirect("/espace");
  const { data: pieces } = await sb.from("justificatifs").select("id, type, chemin, nom_fichier, statut, motif_refus, cree_le").eq("proprietaire_id", moi.id).order("cree_le");
  const { data: liens } = pieces?.length
    ? await sb.storage.from("justificatifs").createSignedUrls(pieces.map((p) => p.chemin), 600)
    : { data: [] };
  const lien = (chemin: string) => liens?.find((l) => l.path === chemin)?.signedUrl ?? undefined;

  return (
    <>
      <p className="m" style={{ maxWidth: 720, margin: 0 }}>
        Ces documents servent uniquement à vérifier votre compte. Ils ne sont jamais publiés : seuls vous et l&apos;équipe AUTOZEN pouvez les ouvrir.
        PDF, JPEG, PNG ou WebP, 10 Mo au plus, 3 fichiers au plus par pièce.
      </p>
      {moi.statut_verification === "verifie" && <p className="az-ok" style={{ maxWidth: 720 }}><CheckCircle weight="fill" aria-hidden /> Votre compte est vérifié.</p>}
      {moi.statut_verification === "refuse" && moi.motif_refus && <p className="az-alerte" style={{ maxWidth: 720 }}>Vérification refusée : {moi.motif_refus}</p>}
      <ul className="just">
        {(PIECES[moi.type] ?? PIECES.particulier).map((piece) => {
          const fichiers = (pieces ?? []).filter((p) => p.type === piece.type);
          return (
            <li key={piece.type} className="formc" data-theme="jour">
              <div className="just-tete">
                <div><b>{piece.nom}</b><p className="m">{piece.aide}</p></div>
                {fichiers.length < 3 && <EnvoiJustificatif type={piece.type} proprietaireId={moi.id} />}
              </div>
              {fichiers.length > 0 ? (
                <ul className="just-fichiers">
                  {fichiers.map((p) => {
                    const [libelle, couleur] = STATUT[p.statut] ?? [p.statut, "#141414"];
                    return (
                      <li key={p.id}>
                        {lien(p.chemin) ? <a className="lnk" href={lien(p.chemin)} target="_blank" rel="noopener noreferrer">{p.nom_fichier}</a> : <span>{p.nom_fichier}</span>}
                        <span className="pill" style={{ color: couleur }}>{libelle}</span>
                        {p.statut === "refuse" && p.motif_refus && <span className="m">Motif : {p.motif_refus}</span>}
                        {p.statut === "en_attente" && <RetirerJustificatif id={p.id} />}
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="m">Aucun fichier envoyé.</p>}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function Page() {
  return (
    <div className="az-cpt">
      <div style={{ padding: "32px 5vw 96px", display: "flex", flexDirection: "column", gap: 20 }}>
        <Link href="/espace" className="lnk" style={{ color: "#CFC8BA", alignSelf: "flex-start" }}>← Mon espace</Link>
        <div><p className="kick">Vérification du compte</p><h1 className="h1">Mes justificatifs</h1></div>
        <Suspense fallback={<p className="m">Chargement…</p>}><Justificatifs /></Suspense>
      </div>
    </div>
  );
}
