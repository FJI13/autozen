import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

// Règles de la plateforme (table « plateforme », une seule ligne) pour les pages d'information :
// les chiffres affichés viennent de la base, jamais écrits en dur dans les pages.

export type Reglages = {
  commission: number; // %
  hebergementChauffeur: number; // FCFA par nuit, hors Abidjan
  kmSupplementaire: number;
  ageMinimum: number;
  ageMinimumPrestige: number;
  anciennetePermis: number;
  penaliteProprietaire: number; // %
  moyensPaiement: string[];
};

/** Contacts AUTOZEN donnés par le porteur (aussi écrits dans la table plateforme).
 *  E-mail choisi le 2026-11-07 : contact@autozen.ci. ATTENTION : le domaine autozen.ci n'est pas encore acheté ni
 *  configuré, les messages envoyés à cette adresse sont perdus d'ici là (le porteur le sait et l'a choisi). */
export const CONTACT = {
  numeros: ["+2250151564844", "+2250702620265"],
  email: "contact@autozen.ci" as string | null,
  horaires: "7 j / 7",
};

/** « +2250151564844 » → « +225 01 51 56 48 44 » */
export const numeroLisible = (n: string) => n.replace(/^\+225(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/, "+225 $1 $2 $3 $4 $5");

export async function lireReglages(): Promise<Reglages> {
  "use cache";
  cacheLife("hours");
  cacheTag("donnees");
  const { data, error } = await createPublicClient()
    .from("plateforme")
    .select("commission_pourcent,hebergement_chauffeur_nuit_fcfa,km_supplementaire_fcfa,age_minimum,age_minimum_prestige,anciennete_permis_ans,penalite_annulation_proprietaire_pourcent,moyens_paiement")
    .single();
  if (error || !data) throw new Error(`Lecture des règles impossible : ${error?.message}`);
  return {
    commission: Number(data.commission_pourcent),
    hebergementChauffeur: data.hebergement_chauffeur_nuit_fcfa,
    kmSupplementaire: data.km_supplementaire_fcfa,
    ageMinimum: data.age_minimum,
    ageMinimumPrestige: data.age_minimum_prestige,
    anciennetePermis: data.anciennete_permis_ans,
    penaliteProprietaire: Number(data.penalite_annulation_proprietaire_pourcent),
    moyensPaiement: data.moyens_paiement,
  };
}
