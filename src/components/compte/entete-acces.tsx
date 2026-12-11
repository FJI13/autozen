"use client";

import { useSearchParams } from "next/navigation";
import { AccesReservation, FormConnexion } from "./formulaires";

/** Contenu de /connexion : choix inscription / connexion quand on vient d'une réservation, connexion seule sinon. */
export function EnteteAcces() {
  const suite = useSearchParams().get("suite") ?? "";
  if (suite.startsWith("/reserver")) {
    return (
      <>
        <div><p className="kick">Votre réservation</p><h1 className="h2">Encore une étape</h1></div>
        <AccesReservation />
      </>
    );
  }
  return (
    <>
      <div><p className="kick">Bon retour</p><h1 className="h2">Connexion</h1></div>
      <FormConnexion />
    </>
  );
}
