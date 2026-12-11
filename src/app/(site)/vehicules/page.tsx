import { Suspense } from "react";
import type { Metadata } from "next";
import { Catalogue } from "@/components/catalogue/catalogue";
import { Zen } from "@/components/zen/zen";
import { lireCatalogue } from "@/lib/catalogue";

export const metadata: Metadata = {
  title: "Voitures à louer",
  description: "Toutes les voitures à louer en Côte d'Ivoire : prix par jour en FCFA, total de la location et caution affichés.",
};

// Données publiques en cache ; la recherche (ville, dates, catégorie) est lue dans l'URL par le navigateur.
export default async function PageCatalogue() {
  const d = await lireCatalogue();
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh" }} />}>
      <Catalogue d={d} />
      <Zen />
    </Suspense>
  );
}
