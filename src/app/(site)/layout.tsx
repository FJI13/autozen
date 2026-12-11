import { Suspense } from "react";
import { EnTete, EnTeteSquelette } from "@/components/en-tete";
import { PiedDePage } from "@/components/pied-de-page";
import "@/components/commun.css";

// Pages intérieures (catalogue, fiche, réservation…) : en-tête et pied de page communs.
// L'en-tête lit l'adresse (lien actif) : sous Suspense pour les pages dynamiques (réservation, compte).
export default function MiseEnPageSite({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <Suspense fallback={<EnTeteSquelette />}><EnTete /></Suspense>
      <div className="page">
        <main id="contenu">{children}</main>
        <PiedDePage />
      </div>
    </>
  );
}
