import { Suspense } from "react";
import type { Metadata } from "next";
import { EnteteAcces } from "@/components/compte/entete-acces";
import "@/components/compte/acces.css";

export const metadata: Metadata = { title: "Connexion", robots: { index: false } };

// Connexion. Si l'on arrive ici en voulant RÉSERVER (suite=/reserver/…), la page propose d'abord
// « Première réservation » (inscription) ou « J'ai déjà un compte » (connexion).
export default function PageConnexion() {
  return (
    <div className="az-acces">
      <div className="carte cream" data-theme="jour">
        <Suspense><EnteteAcces /></Suspense>
      </div>
    </div>
  );
}
