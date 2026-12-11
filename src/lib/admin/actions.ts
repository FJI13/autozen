"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { MOTIFS_ANNULATION, MOTIFS_REFUS_ANNONCE, MOTIFS_REFUS_COMPTE, MOTIFS_SUSPENSION, MOYENS_VIREMENT } from "./motifs";

// Actions de l'administration v2. Droits, motifs obligatoires et journal : EN BASE (exiger_admin, migrations 12 et 13).
type Retour = { ok: boolean; message: string };
const ERREURS_CONNUES = ["22023", "P0002", "42501"];
const echec = (error: { code: string; message: string }, quoi: string): Retour => {
  if (ERREURS_CONNUES.includes(error.code)) return { ok: false, message: `${error.message}.` };
  console.error(quoi, error.code, error.message);
  return { ok: false, message: "Une erreur est survenue. Réessayez dans un instant." };
};
const uuid = z.string().uuid();

/** Valide un compte propriétaire : accepte d'abord ses justificatifs en attente (badges de la fiche), puis le compte. */
export async function validerCompte(proprietaire: string): Promise<Retour> {
  if (!uuid.safeParse(proprietaire).success) return { ok: false, message: "Propriétaire inconnu." };
  const sb = await createClient();
  const { data: pieces } = await sb.from("justificatifs").select("id").eq("proprietaire_id", proprietaire).eq("statut", "en_attente");
  for (const j of pieces ?? []) {
    const { error } = await sb.rpc("examiner_justificatif", { p_justificatif: j.id, p_accepter: true });
    if (error) return echec(error, "justificatif");
  }
  const { error } = await sb.rpc("decider_proprietaire", { p_proprietaire: proprietaire, p_decision: "verifier" });
  if (error) return echec(error, "compte");
  updateTag("donnees"); // fiche publique : badge « vérifié »
  revalidatePath("/admin");
  return { ok: true, message: "Compte vérifié." };
}

/** Refuse un compte propriétaire (motif obligatoire, visible par le propriétaire). */
export async function refuserCompte(proprietaire: string, motif: string): Promise<Retour> {
  if (!uuid.safeParse(proprietaire).success) return { ok: false, message: "Propriétaire inconnu." };
  if (!MOTIFS_REFUS_COMPTE.includes(motif)) return { ok: false, message: "Choisissez un motif." };
  const { error } = await (await createClient()).rpc("decider_proprietaire", { p_proprietaire: proprietaire, p_decision: "refuser", p_motif: motif });
  if (error) return echec(error, "compte");
  revalidatePath("/admin");
  return { ok: true, message: "Compte refusé. Le propriétaire voit le motif dans son espace." };
}

/** Modère une annonce (moderer_annonce, migration 13) : publier (ou réactiver), refuser ou suspendre avec motif + message.
 *  La base refuse de publier tant que le propriétaire n'est pas vérifié. */
export async function modererAnnonce(vehicule: string, decision: "publier" | "refuser" | "suspendre", motif?: string, message?: string): Promise<Retour> {
  if (!uuid.safeParse(vehicule).success) return { ok: false, message: "Annonce inconnue." };
  if (!["publier", "refuser", "suspendre"].includes(decision)) return { ok: false, message: "Décision inconnue." };
  let texte: string | undefined;
  if (decision !== "publier") {
    const liste = decision === "refuser" ? MOTIFS_REFUS_ANNONCE : MOTIFS_SUSPENSION;
    if (!motif || !liste.includes(motif)) return { ok: false, message: "Le motif est obligatoire." };
    const m = (message ?? "").trim();
    if (m.length < 5) return { ok: false, message: "Écrivez quelques mots au propriétaire." };
    texte = `${motif} : ${m.slice(0, 250)}`;
  }
  const { error } = await (await createClient()).rpc("moderer_annonce", { p_vehicule: vehicule, p_decision: decision, p_motif: texte });
  if (error) return echec(error, "annonce");
  updateTag("donnees"); // catalogue public à jour tout de suite
  revalidatePath("/admin");
  return { ok: true, message: decision === "publier" ? "Annonce publiée." : decision === "refuser" ? "Annonce refusée. Le propriétaire voit le motif." : "Annonce suspendue. Elle quitte le catalogue." };
}

/** Remise des clés (confirmée → en cours) ou restitution (en cours → terminée : le versement passe « à virer »). */
export async function changerEtapeLocation(reservation: string, etape: "en_cours" | "terminee"): Promise<Retour> {
  if (!uuid.safeParse(reservation).success || !["en_cours", "terminee"].includes(etape)) return { ok: false, message: "Réservation inconnue." };
  const { error } = await (await createClient()).rpc("changer_statut_reservation", { p_reservation: reservation, p_statut: etape });
  if (error) return echec(error, "réservation");
  revalidatePath("/admin");
  return { ok: true, message: etape === "en_cours" ? "Location démarrée." : "Restitution validée : versement à virer." };
}

type Annulation = { paye: number; moyen: string | null; politique: string; pourcentClient: number; heures: number };

/** Pourcentage remboursé si le CLIENT annule : barème de la politique du véhicule, calculé EN BASE (migration 26). */
async function bareme(reservation: string): Promise<Annulation | { erreur: string }> {
  const sb = await createClient();
  const { data: r } = await sb.from("reservations").select("debut,heure_depart,paiement,montant_total_fcfa,moyen_paiement,vehicules(politique_annulation_id)").eq("id", reservation).maybeSingle();
  if (!r) return { erreur: "Réservation introuvable." };
  const politique = r.vehicules?.politique_annulation_id ?? "moderee";
  // Heure de remise des clés à Abidjan (UTC+0, sans heure d'été) ; 09:00 par défaut comme en base
  const depart = Date.parse(`${String(r.debut).slice(0, 10)}T${(r.heure_depart ?? "09:00").slice(0, 5)}:00Z`);
  const heures = (depart - Date.now()) / 3_600_000;
  const { data: pct, error } = await sb.rpc("pourcentage_annulation", { p_politique: politique, p_heures: heures });
  if (error) return { erreur: "Barème indisponible. Réessayez." };
  return { paye: r.paiement === "confirme" ? r.montant_total_fcfa : 0, moyen: r.moyen_paiement, politique, pourcentClient: pct ?? 0, heures };
}

/** Aperçu pour la fenêtre d'annulation (rien n'est modifié). */
export async function apercuAnnulationAdmin(reservation: string): Promise<({ ok: true } & Annulation) | { ok: false; message: string }> {
  if (!uuid.safeParse(reservation).success) return { ok: false, message: "Réservation inconnue." };
  const b = await bareme(reservation);
  return "erreur" in b ? { ok: false, message: b.erreur } : { ok: true, ...b };
}

/** Annulation par l'admin. Le pourcentage est RECALCULÉ ici (jamais celui du navigateur) : barème si le client annule,
 *  100 % si le propriétaire annule ; rien à rembourser si rien n'a été payé. */
export async function annulerParAdmin(reservation: string, qui: "client" | "proprietaire", motif: string): Promise<Retour> {
  if (!uuid.safeParse(reservation).success) return { ok: false, message: "Réservation inconnue." };
  if (!MOTIFS_ANNULATION.includes(motif)) return { ok: false, message: "Le motif est obligatoire." };
  const b = await bareme(reservation);
  if ("erreur" in b) return { ok: false, message: b.erreur };
  const pct = b.paye === 0 ? 0 : qui === "proprietaire" ? 100 : b.pourcentClient;
  const texte = b.paye === 0 ? motif : `${motif} · annulée par ${qui === "client" ? "le client" : "le propriétaire"}`;
  const { error } = await (await createClient()).rpc("changer_statut_reservation", { p_reservation: reservation, p_statut: "annulee", p_remboursement_pourcent: pct, p_motif: texte });
  if (error) return echec(error, "annulation");
  revalidatePath("/admin");
  return { ok: true, message: b.paye === 0 ? "Réservation annulée. Aucun paiement à rembourser." : `Réservation annulée. ${Math.round((b.paye * pct) / 100).toLocaleString("fr-FR")} FCFA à rembourser (${pct} %).` };
}

/** Vire le dû d'un propriétaire : reprend son versement « en attente » (demandé par lui) ou en crée un
 *  (creer_versement : locations terminées et payées, jamais versées), puis le marque viré avec la référence (marquer_verse). */
export async function virerProprietaire(proprietaire: string, moyen: string, reference: string): Promise<Retour> {
  if (!uuid.safeParse(proprietaire).success) return { ok: false, message: "Propriétaire inconnu." };
  if (!MOYENS_VIREMENT.includes(moyen)) return { ok: false, message: "Choisissez le moyen." };
  const ref = reference.trim();
  if (ref.length < 4 || ref.length > 60) return { ok: false, message: "La référence est obligatoire (4 caractères au moins)." };
  const sb = await createClient();
  let { data: v } = await sb.from("versements").select("id").eq("proprietaire_id", proprietaire).eq("statut", "en_attente").order("cree_le").limit(1).maybeSingle();
  if (!v) {
    const { data: id, error } = await sb.rpc("creer_versement", { p_proprietaire: proprietaire });
    if (error) return echec(error, "versement");
    v = { id: id as string };
  }
  const { error } = await sb.rpc("marquer_verse", { p_versement: v.id, p_reference: `${moyen} · ${ref}` });
  if (error) return echec(error, "versement");
  revalidatePath("/admin");
  return { ok: true, message: "Versement marqué viré." };
}

/** Crée un code promo (toujours INACTIF à la création, maquette) ou change son état. */
export async function enregistrerCodePromo(code: string, remise: number, condition: string, actif: boolean, creation = false): Promise<Retour> {
  const c = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,16}$/.test(c)) return { ok: false, message: "Lettres et chiffres, 4 à 16 caractères." };
  if (!Number.isInteger(remise) || remise < 1 || remise > 50) return { ok: false, message: "Remise entre 1 et 50 %." };
  const k = condition.trim();
  if (k.length < 3 || k.length > 120) return { ok: false, message: "Indiquez une condition." };
  const sb = await createClient();
  if (creation) { // la fonction en base met à jour un code existant : à la création, on refuse un code déjà pris
    const { data: deja } = await sb.from("codes_promo").select("code").eq("code", c).maybeSingle();
    if (deja) return { ok: false, message: "Ce code existe déjà." };
  }
  const { error } = await sb.rpc("enregistrer_code_promo", { p_code: c, p_remise: remise, p_condition: k, p_actif: actif });
  if (error) return echec(error, "code promo");
  revalidatePath("/admin");
  return { ok: true, message: actif ? `${c} activé.` : `${c} enregistré, inactif.` };
}

/** Résout un litige (resoudre_litige, migration 18) : remboursement 0, 50 ou 100 % + décision écrite (3 à 500 caractères). */
export async function resoudreLitige(litige: string, remboursement: number, decision: string): Promise<Retour> {
  if (!uuid.safeParse(litige).success) return { ok: false, message: "Litige inconnu." };
  if (![0, 50, 100].includes(remboursement)) return { ok: false, message: "Choisissez le remboursement." };
  const t = decision.trim();
  if (t.length < 10 || t.length > 500) return { ok: false, message: "Décrivez la décision (10 caractères au moins)." };
  const { error } = await (await createClient()).rpc("resoudre_litige", { p_litige: litige, p_remboursement: remboursement, p_decision: t });
  if (error) return echec(error, "litige");
  revalidatePath("/admin");
  revalidatePath("/compte");
  return { ok: true, message: `Litige résolu${remboursement ? ` : ${remboursement} % remboursés` : ", sans remboursement"}.` };
}
