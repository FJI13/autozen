"use server";

import { redirect } from "next/navigation";
import { ENTETE_SIGNATURE, fournisseurActif, signer, simulateurActif } from "@/lib/paiement/fournisseur";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type EtatPaiement = { message: string } | null;

/** « Payer » : enregistre (ou reprend) la transaction en base, puis envoie le client chez le fournisseur. */
export async function payer(_: EtatPaiement, f: FormData): Promise<EtatPaiement> {
  const reference = String(f.get("reference") ?? "");
  const fournisseur = fournisseurActif();
  if (!fournisseur) return { message: "Le paiement en ligne n’est pas encore ouvert. Réessayez très bientôt." };
  const { data, error } = await (await createClient()).rpc("initier_paiement", { p_reference: reference, p_fournisseur: fournisseur.nom });
  if (error || !data?.[0]) {
    if (error && ["22023", "P0002"].includes(error.code)) return { message: error.message };
    console.error("payer", error?.code, error?.message);
    return { message: "Une erreur est survenue. Réessayez dans un instant." };
  }
  redirect(fournisseur.urlPaiement({ transaction: data[0].transaction, montant: data[0].montant, reference }));
}

/**
 * SIMULATEUR (tests en local uniquement) : joue le rôle de l'agrégateur. Il envoie à notre route une vraie
 * notification signée, exactement comme le fera CinetPay, puis ramène le client sur sa réservation.
 */
export async function reglerSimulation(f: FormData) {
  if (!simulateurActif()) throw new Error("Simulateur désactivé");
  const transaction = String(f.get("transaction") ?? "");
  const reference = String(f.get("reference") ?? "");
  const moyen = String(f.get("moyen") ?? "");
  // L'agrégateur connaît le montant qu'on lui a demandé d'encaisser
  const { data: p } = await createAdminClient().from("paiements").select("montant_fcfa").eq("transaction", transaction).maybeSingle();
  if (!p) redirect(`/reservation/${encodeURIComponent(reference)}`);
  const corps = JSON.stringify({ transaction, reussi: moyen !== "refus", montant: p.montant_fcfa, moyen: moyen === "refus" ? null : moyen });
  const r = await fetch(`${process.env.SITE_URL ?? "http://localhost:3100"}/api/paiement/notification`, {
    method: "POST",
    headers: { "content-type": "application/json", [ENTETE_SIGNATURE]: signer(corps) },
    body: corps,
  });
  if (!r.ok) console.error("simulateur : notification refusée", r.status);
  redirect(`/reservation/${encodeURIComponent(reference)}`);
}
