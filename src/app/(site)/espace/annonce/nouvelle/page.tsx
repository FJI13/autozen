import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { FormulaireAnnonce } from "@/components/espace/formulaire-annonce";
import { chargerFormulaire } from "@/lib/espace/referentiels";
import "@/components/compte/compte.css";

export const metadata: Metadata = { title: "Ajouter un véhicule", robots: { index: false } };

// Nouvelle annonce (espace propriétaire). Page protégée (proxy.ts : /espace). L'annonce part « en attente » :
// l'admin la valide avant publication (migration 11 : modération et photos revérifiées en base).
async function Nouvelle() {
  await connection();
  const { moi, referentiels } = await chargerFormulaire();
  // Dossier de stockage des photos de cette annonce (dans le dossier du propriétaire, migration 11)
  const dossier = crypto.randomUUID();
  return <FormulaireAnnonce referentiels={referentiels} proprietaireId={moi.id} dossier={dossier} />;
}

export default function Page() {
  return (
    <div className="az-cpt">
      <div style={{ padding: "32px 5vw 96px", display: "flex", flexDirection: "column", gap: 20 }}>
        <Link href="/espace" className="lnk" style={{ color: "#CFC8BA", alignSelf: "flex-start" }}>← Mon espace</Link>
        <div><p className="kick">Nouvelle annonce</p><h1 className="h1">Ajouter un véhicule</h1></div>
        <Suspense fallback={<p className="m">Chargement…</p>}><Nouvelle /></Suspense>
      </div>
    </div>
  );
}
