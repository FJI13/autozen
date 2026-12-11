import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { FormulaireAnnonce } from "@/components/espace/formulaire-annonce";
import type { Annonce } from "@/lib/espace/annonce-schema";
import { chargerFormulaire } from "@/lib/espace/referentiels";
import "@/components/compte/compte.css";

export const metadata: Metadata = { title: "Modifier mon véhicule", robots: { index: false } };

// Modification d'une annonce du propriétaire connecté (logique de l'archive, habillage v2). La base (migration 11)
// repasse toute annonce modifiée « en attente » (l'admin revalide) et refuse de toucher une annonce suspendue.
async function Modifier({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const { sb, moi, referentiels } = await chargerFormulaire();
  const { data: v } = await sb.from("vehicules").select("*").eq("slug", slug).eq("proprietaire_id", moi.id).maybeSingle();
  if (!v) notFound();
  if (v.statut === "suspendu") {
    return <p className="az-alerte" style={{ maxWidth: 640 }}>Cette annonce est suspendue par AUTOZEN : contactez-nous pour la modifier.</p>;
  }
  // La photo principale passe en tête de la galerie (convention du formulaire)
  const galerie = [v.photo_principale, ...v.galerie.filter((p) => p !== v.photo_principale)];
  const initial: Annonce = {
    categorie: v.categorie_id, marque: v.marque, modele: v.modele, annee: String(v.annee),
    transmission: v.transmission as Annonce["transmission"], carburant: v.carburant as Annonce["carburant"],
    places: String(v.places), equipements: v.equipements, description: v.description, galerie,
    prix_jour: String(v.prix_jour_fcfa), prix_semaine: v.prix_semaine_fcfa ? String(v.prix_semaine_fcfa) : "",
    caution: String(v.caution_fcfa), km_inclus: String(v.km_inclus_jour),
    chauffeur_mode: v.chauffeur_mode as Annonce["chauffeur_mode"], chauffeur_prix: String(v.chauffeur_prix_jour_fcfa),
    livraison: v.livraison_possible, options: v.options, ville: v.ville_id, zone: v.zone_id ?? "", lieu: v.lieu_recuperation,
    mode_reservation: v.mode_reservation as Annonce["mode_reservation"], politique: v.politique_annulation_id as Annonce["politique"],
  };
  return (
    <>
      <h2 className="h2">{v.marque} {v.modele} {v.annee}</h2>
      {v.statut === "refuse" && v.motif_refus && (
        <p className="az-alerte" style={{ maxWidth: 900 }}>Annonce refusée par AUTOZEN : {v.motif_refus}. Corrigez-la puis renvoyez-la.</p>
      )}
      {v.statut === "publie" && (
        <p className="m" style={{ maxWidth: 900 }}>Cette annonce est en ligne. Si vous envoyez des modifications, elle quitte le catalogue le temps que AUTOZEN les vérifie. Les réservations déjà faites ne changent pas.</p>
      )}
      <FormulaireAnnonce referentiels={referentiels} proprietaireId={moi.id} dossier={v.id} id={v.id} initial={initial} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <div className="az-cpt">
      <div style={{ padding: "32px 5vw 96px", display: "flex", flexDirection: "column", gap: 20 }}>
        <Link href="/espace" className="lnk" style={{ color: "#CFC8BA", alignSelf: "flex-start" }}>← Mon espace</Link>
        <div><p className="kick">Modifier l&apos;annonce</p><h1 className="h1">Mon véhicule</h1></div>
        <Suspense fallback={<p className="m">Chargement…</p>}><Modifier params={params} /></Suspense>
      </div>
    </div>
  );
}
