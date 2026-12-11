"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { MOTIFS_INCIDENT } from "./motifs";
import { telephoneNormalise, type Resultat } from "./schema";

// Actions du compte client (page /compte) : profil et favoris. RLS : chacun ne touche que ses propres lignes.

const profil = z.object({
  prenom: z.string().trim().min(2, "Prénom trop court.").max(60),
  nom: z.string().trim().min(2, "Nom trop court.").max(60),
  telephone: z.string().trim().refine((t) => /^(01|05|07|21|25|27)\d{8}$/.test(t.replace(/\D/g, "").replace(/^00225|^225/, "")), "10 chiffres, par exemple 07 00 00 00 00."),
});

export async function majProfil(_: Resultat | null, f: FormData): Promise<Resultat> {
  const a = profil.safeParse({ prenom: f.get("prenom"), nom: f.get("nom"), telephone: f.get("telephone") });
  if (!a.success) {
    const champs = Object.fromEntries(a.error.issues.map((i) => [String(i.path[0]), i.message]));
    return { ok: false, message: "Vérifiez les champs en rouge.", champs };
  }
  const sb = await createClient();
  const { data: claims } = await sb.auth.getClaims();
  if (!claims?.claims.sub) return { ok: false, message: "Votre session a expiré. Reconnectez-vous." };
  const { data: maj, error } = await sb.from("clients").update({
    prenom: a.data.prenom,
    nom: a.data.nom,
    nom_affiche: `${a.data.prenom} ${a.data.nom.charAt(0).toUpperCase()}.`,
    telephone: telephoneNormalise(a.data.telephone),
  }).eq("user_id", claims.claims.sub).select("id");
  // Une mise à jour refusée par la RLS ne renvoie pas d'erreur, seulement 0 ligne : on ne dit « enregistré » que si une ligne a changé
  if (!error && !maj?.length) return { ok: false, message: "Enregistrement impossible : profil client introuvable." };
  if (error) return { ok: false, message: error.code === "23505" ? "Ce numéro est déjà utilisé par un autre compte." : "Enregistrement impossible. Réessayez." };
  revalidatePath("/compte");
  return { ok: true, message: "Profil enregistré." };
}

/** Ajoute ou retire un favori pour le client connecté. Rend le nouvel état (true = favori). */
export async function basculerFavori(vehicule: string): Promise<{ ok: boolean; favori?: boolean; message?: string }> {
  if (!z.string().uuid().safeParse(vehicule).success) return { ok: false, message: "Véhicule inconnu." };
  const sb = await createClient();
  const { data: claims } = await sb.auth.getClaims();
  if (!claims?.claims.sub) return { ok: false, message: "connexion" };
  const { data: client } = await sb.from("clients").select("id").eq("user_id", claims.claims.sub).maybeSingle();
  if (!client) return { ok: false, message: "Seul un compte client peut garder des favoris." };
  const { data: deja } = await sb.from("favoris").select("vehicule_id").eq("client_id", client.id).eq("vehicule_id", vehicule).maybeSingle();
  const { error } = deja
    ? await sb.from("favoris").delete().eq("client_id", client.id).eq("vehicule_id", vehicule)
    : await sb.from("favoris").insert({ client_id: client.id, vehicule_id: vehicule });
  if (error) return { ok: false, message: "Impossible de mettre à jour vos favoris." };
  revalidatePath("/compte");
  return { ok: true, favori: !deja };
}

export type Apercu = { ok: true; annulable: boolean; pourcentage: number; montant: number; paye: number; raison: string | null } | { ok: false; message: string };

/** Ce que l'annulation rembourserait (calculé en base, rien n'est modifié). */
export async function apercuAnnulation(reference: string): Promise<Apercu> {
  const { data, error } = await (await createClient()).rpc("apercu_annulation", { p_reference: reference });
  if (error || !data?.[0]) return { ok: false, message: error?.message ?? "Réservation introuvable." };
  const a = data[0];
  return { ok: true, annulable: a.annulable, pourcentage: a.pourcentage, montant: a.montant_rembourse, paye: a.deja_paye, raison: a.raison };
}

/** Annule la réservation du client connecté (barème appliqué en base, migration 26). */
export async function annulerReservation(reference: string): Promise<{ ok: boolean; message: string }> {
  const { data, error } = await (await createClient()).rpc("annuler_reservation", { p_reference: reference });
  if (error) return { ok: false, message: ["22023", "P0002"].includes(error.code) ? error.message : "Annulation impossible. Réessayez." };
  revalidatePath("/compte");
  const r = data?.[0];
  return { ok: true, message: r && r.montant_rembourse > 0 ? `Réservation annulée. ${r.montant_rembourse.toLocaleString("fr-FR")} FCFA vous seront remboursés (${r.pourcentage} %).` : "Réservation annulée. Rien n’avait été prélevé." };
}

const avis = z.object({
  reference: z.string().regex(/^AZ-\d{4}-\d{5}$/),
  note: z.coerce.number().int().min(1, "Choisissez une note.").max(5),
  texte: z.string().trim().min(20, "Écrivez au moins 20 caractères.").max(600, "600 caractères maximum."),
});

/** Avis après une location terminée (migration 27 : client de la réservation, une seule fois, auteur lu en base). */
export async function publierAvis(reference: string, note: number, texte: string): Promise<{ ok: boolean; message: string; champ?: "note" | "texte" }> {
  const a = avis.safeParse({ reference, note, texte });
  if (!a.success) {
    const i = a.error.issues[0];
    const champ = i.path[0] === "note" ? "note" : i.path[0] === "texte" ? "texte" : undefined;
    return { ok: false, message: champ ? i.message : "Réservation inconnue.", champ };
  }
  const { error } = await (await createClient()).rpc("publier_avis", { p_reference: a.data.reference, p_note: a.data.note, p_texte: a.data.texte });
  if (error) return { ok: false, message: ["22023", "P0002"].includes(error.code) ? error.message + "." : "Publication impossible. Réessayez." };
  updateTag("donnees"); // note moyenne et avis visibles tout de suite sur la fiche et le catalogue
  revalidatePath("/compte");
  return { ok: true, message: "Merci ! Votre avis est publié." };
}

/** Signaler un problème sur une location (signaler_incident, migration 22 : client de la réservation, un litige ouvert à la fois). */
export async function signalerIncident(reservation: string, motif: string, texte: string): Promise<{ ok: boolean; message: string; champ?: "motif" | "texte" }> {
  if (!z.string().uuid().safeParse(reservation).success) return { ok: false, message: "Réservation inconnue." };
  if (!MOTIFS_INCIDENT.includes(motif)) return { ok: false, message: "Choisissez un motif.", champ: "motif" };
  const t = texte.trim();
  if (t.length < 5) return { ok: false, message: "Ajoutez quelques mots.", champ: "texte" };
  if (t.length > 450) return { ok: false, message: "450 caractères au plus.", champ: "texte" };
  const { error } = await (await createClient()).rpc("signaler_incident", { p_reservation: reservation, p_motif: `${motif} : ${t}` });
  if (error) {
    if (["22023", "42501", "P0002", "23505"].includes(error.code)) return { ok: false, message: `${error.message}.` };
    console.error("signalement", error.code, error.message);
    return { ok: false, message: "Une erreur est survenue. Réessayez dans un instant." };
  }
  revalidatePath("/compte");
  return { ok: true, message: "Signalement envoyé. L’équipe AUTOZEN vous recontacte." };
}

/** Véhicules en favori du client connecté (liste vide sans compte client). Sert au catalogue, page statique. */
export async function mesFavoris(): Promise<string[]> {
  const sb = await createClient();
  const { data: claims } = await sb.auth.getClaims();
  if (!claims?.claims.sub) return [];
  const { data } = await sb.from("favoris").select("vehicule_id"); // RLS : seulement les siens
  return (data ?? []).map((f) => f.vehicule_id);
}
