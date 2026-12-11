"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

// Réservation (lot 4). Le prix vient TOUJOURS de la base (calculer_prix / creer_reservation, migration 5) :
// le navigateur n'envoie que des choix, jamais un montant.

export type Ligne = { libelle: string; montant: number };
export type Estimation =
  | { ok: true; total: number; caution: number; jours: number; lignes: Ligne[] }
  | { ok: false; message: string };
export type EtatReservation = { ok: boolean; message?: string } | null;

const choix = z.object({
  vehicule: z.string().uuid(),
  debut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez la date de début."),
  fin: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez la date de retour."),
  heureDepart: z.string().regex(/^\d{2}:\d{2}$/),
  heureRetour: z.string().regex(/^\d{2}:\d{2}$/),
  chauffeur: z.boolean(),
  horsAbidjan: z.boolean(),
  options: z.array(z.string().max(40)).max(10),
  livraison: z.enum(["", "meme_commune", "abidjan", "aeroport"]),
  adresse: z.string().trim().max(200).default(""), // absente de l’estimation (elle ne change pas le prix)
  recuperation: z.boolean(),
  code: z.string().trim().max(30),
});
export type Choix = z.infer<typeof choix>;

/** Message lisible pour les erreurs de la base (celles levées par nos fonctions sont déjà en français). */
function messageErreur(e: { code?: string; message: string }) {
  if (e.code === "23P01") return "Ces dates viennent d’être prises ou le véhicule est indisponible. Choisissez d’autres dates.";
  if (["22023", "P0002", "42501"].includes(e.code ?? "")) return e.message;
  console.error("réservation", e.code, e.message);
  return "Une erreur est survenue. Réessayez dans un instant.";
}

const args = (c: Choix) => ({
  p_vehicule: c.vehicule,
  p_debut: c.debut,
  p_fin: c.fin,
  p_chauffeur: c.chauffeur,
  p_hors_abidjan: c.chauffeur && c.horsAbidjan,
  p_options: c.options,
  p_livraison: c.livraison || undefined,
  p_recuperation: !!c.livraison && c.recuperation,
  p_code: c.code || undefined,
});

/** Récapitulatif chiffré pour les choix en cours (rien n'est enregistré). */
export async function estimer(brut: Choix): Promise<Estimation> {
  const a = choix.safeParse(brut);
  if (!a.success) return { ok: false, message: a.error.issues[0].message };
  const sb = await createClient();
  // Filtre explicite sur le compte (un propriétaire voit aussi les clients qui ont réservé ses véhicules)
  const { data: claims } = await sb.auth.getClaims();
  const { data: client } = claims?.claims.sub
    ? await sb.from("clients").select("id").eq("user_id", claims.claims.sub).maybeSingle()
    : { data: null };
  const { data, error } = await sb.rpc("calculer_prix", { ...args(a.data), p_client: client?.id });
  if (error) return { ok: false, message: messageErreur(error) };
  const p = data as { total: number; caution: number; jours: number; lignes: Ligne[] };
  return { ok: true, total: p.total, caution: p.caution, jours: p.jours, lignes: p.lignes };
}

/** Crée la réservation, puis ouvre sa page de suivi. */
export async function reserver(brut: Choix): Promise<EtatReservation> {
  const a = choix.safeParse(brut);
  if (!a.success) return { ok: false, message: a.error.issues[0].message };
  if (a.data.livraison && a.data.adresse.length < 5) return { ok: false, message: "Indiquez l’adresse de livraison." };
  const sb = await createClient();
  const { data, error } = await sb.rpc("creer_reservation", {
    ...args(a.data),
    p_heure_depart: a.data.heureDepart,
    p_heure_retour: a.data.heureRetour,
    p_adresse: a.data.livraison ? a.data.adresse : undefined,
  });
  if (error) return { ok: false, message: messageErreur(error) };
  redirect(`/reservation/${data[0].reference}`);
}
