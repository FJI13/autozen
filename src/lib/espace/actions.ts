"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { MOTIFS_REFUS } from "./motifs";

// Actions de l'espace propriétaire. Les droits et les règles sont vérifiés EN BASE (repondre_demande, migration 24) :
// seul le propriétaire du véhicule répond, une seule fois, dans les 24 h ; le client a ensuite 2 h pour payer.

const reponse = z.object({
  reference: z.string().regex(/^AZ-\d{4}-\d{5}$/),
  accepter: z.boolean(),
  motif: z.enum(MOTIFS_REFUS).optional(),
});

/** Accepter ou refuser une demande. Le motif (obligatoire pour refuser) est transmis au client. */
export async function repondreDemande(reference: string, accepter: boolean, motif?: string): Promise<{ ok: boolean; message: string }> {
  const a = reponse.safeParse({ reference, accepter, motif: motif || undefined });
  if (!a.success) return { ok: false, message: "Choisissez un motif." };
  if (!a.data.accepter && !a.data.motif) return { ok: false, message: "Choisissez un motif." };
  const { data, error } = await (await createClient()).rpc("repondre_demande", {
    p_reference: a.data.reference, p_accepter: a.data.accepter, p_motif: a.data.motif,
  });
  if (error) {
    if (["22023", "P0002"].includes(error.code)) return { ok: false, message: `${error.message}.` };
    console.error("répondre", error.code, error.message);
    return { ok: false, message: "Une erreur est survenue. Réessayez dans un instant." };
  }
  revalidatePath("/espace");
  return { ok: true, message: data === "acceptee" ? "Demande acceptée. Le client a 2 h pour payer." : "Demande refusée. Le client est prévenu." };
}

export type EtatReponse = { ok: boolean; message: string } | null;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const lendemain = (d: string) => new Date(Date.parse(d + "T00:00:00Z") + 86_400_000).toISOString().slice(0, 10);

/** Traduit les refus de la base (migration 10, contrainte d'exclusion, RLS) en messages pour le propriétaire. */
function messageIndisponibilite(error: { code: string; message: string }) {
  if (error.code === "22023") return error.message;
  if (error.code === "23P01")
    return error.message.startsWith("conflicting") ? "Ces dates chevauchent une indisponibilité déjà posée." : `${error.message}.`;
  if (error.code === "42501") return "Ce véhicule n’est pas dans votre espace.";
  console.error("indisponibilité", error.code, error.message);
  return "Une erreur est survenue. Réessayez dans un instant.";
}

/** Bloquer des dates (repris de l'archive). Le formulaire envoie le dernier jour INCLUS ; la base stocke [début, fin). */
export async function ajouterIndisponibilite(_: EtatReponse, f: FormData): Promise<EtatReponse> {
  const vehicule = String(f.get("vehicule") ?? "");
  const debut = String(f.get("debut") ?? "");
  const dernier = String(f.get("dernier") ?? "");
  const motif = String(f.get("motif") ?? "").trim().slice(0, 200);
  if (!z.string().uuid().safeParse(vehicule).success) return { ok: false, message: "Véhicule inconnu." };
  if (!DATE.test(debut) || !DATE.test(dernier) || dernier < debut) return { ok: false, message: "Choisissez un premier et un dernier jour." };
  const { error } = await (await createClient())
    .from("indisponibilites")
    .insert({ vehicule_id: vehicule, debut, fin: lendemain(dernier), motif: motif || null });
  if (error) return { ok: false, message: messageIndisponibilite(error) };
  updateTag("donnees"); // la fiche publique (jours occupés) se met à jour tout de suite
  revalidatePath("/espace/calendrier");
  return { ok: true, message: "Dates bloquées : le véhicule ne peut plus être réservé sur cette période." };
}

/** Débloquer des dates (la base refuse une indisponibilité déjà terminée et celle d'un autre propriétaire). */
export async function supprimerIndisponibilite(_: EtatReponse, f: FormData): Promise<EtatReponse> {
  const id = String(f.get("id") ?? "");
  if (!z.string().uuid().safeParse(id).success) return { ok: false, message: "Indisponibilité introuvable." };
  const { data, error } = await (await createClient()).from("indisponibilites").delete().eq("id", id).select("id");
  if (error) return { ok: false, message: messageIndisponibilite(error) };
  if (!data?.length) return { ok: false, message: "Indisponibilité introuvable." };
  updateTag("donnees"); // la fiche publique (jours occupés) se met à jour tout de suite
  revalidatePath("/espace/calendrier");
  return { ok: true, message: "Dates débloquées : le véhicule est de nouveau réservable." };
}

/** Demande de versement des locations terminées et payées, une seule fois chacune (creer_versement, migration 16). */
export async function demanderVersement(): Promise<{ ok: boolean; message: string }> {
  const sb = await createClient();
  const { data: profils } = await sb.rpc("mon_profil_proprietaire"); // migration 28
  const moi = profils?.[0];
  if (!moi) return { ok: false, message: "Seul un compte propriétaire peut demander un versement." };
  const { error } = await sb.rpc("creer_versement", { p_proprietaire: moi.id });
  if (error) {
    if (["22023", "P0002", "42501"].includes(error.code)) return { ok: false, message: `${error.message}.` };
    console.error("demande versement", error.code, error.message);
    return { ok: false, message: "Une erreur est survenue. Réessayez dans un instant." };
  }
  revalidatePath("/espace");
  return { ok: true, message: "Demande envoyée : AUTOZEN prépare le virement." };
}
