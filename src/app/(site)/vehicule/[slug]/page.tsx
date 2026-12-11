import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Fiche } from "@/components/fiche/fiche";
import { Zen } from "@/components/zen/zen";
import { lireFiche, slugsPublies } from "@/lib/fiche";

// Les 28 fiches publiées sont générées à l'avance ; les dates choisies sont lues dans l'URL par le navigateur.
export async function generateStaticParams() {
  return (await slugsPublies()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const v = await lireFiche((await params).slug);
  if (!v) return { title: "Véhicule introuvable" };
  return { title: `${v.nom} ${v.annee}`, description: `${v.nom} ${v.annee} à louer : ${v.lieu}, à partir de ${v.prixJour} FCFA par jour.` };
}

export default async function PageFiche({ params }: { params: Promise<{ slug: string }> }) {
  const v = await lireFiche((await params).slug);
  if (!v) notFound();
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh" }} />}>
      <Fiche v={v} />
      <Zen haut />
    </Suspense>
  );
}
