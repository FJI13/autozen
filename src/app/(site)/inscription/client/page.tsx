import { Suspense } from "react";
import type { Metadata } from "next";
import { FormClient } from "@/components/compte/formulaires";
import "@/components/compte/acces.css";

export const metadata: Metadata = { title: "Créer un compte", robots: { index: false } };

export default function PageInscriptionClient() {
  return (
    <div className="az-acces">
      <div className="carte cream" data-theme="jour">
        <div><p className="kick">Je loue une voiture</p><h1 className="h2">Créer un compte</h1>
          <p className="az-aide" style={{ marginTop: 8 }}>Il sert à suivre vos réservations et à payer en toute sécurité.</p></div>
        <Suspense><FormClient /></Suspense>
      </div>
    </div>
  );
}
