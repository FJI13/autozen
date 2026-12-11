"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { EtatReponse } from "./actions";

const TYPES = ["piece_identite", "carte_grise", "assurance", "rccm"] as const;

/**
 * Enregistre un justificatif déjà envoyé par le navigateur dans le bucket privé « justificatifs ».
 * La base revérifie : son dossier, son type de compte, le fichier présent, 3 fichiers au plus (migration 12).
 */
export async function enregistrerJustificatif(type: string, chemin: string, nomFichier: string): Promise<EtatReponse> {
  if (!TYPES.includes(type as (typeof TYPES)[number])) return { ok: false, message: "Type de justificatif inconnu." };
  const sb = await createClient();
  const { data: profils } = await sb.rpc("mon_profil_proprietaire"); // migration 28 : plus de lecture par user_id
  const moi = profils?.[0];
  if (!moi) return { ok: false, message: "Seul un compte propriétaire peut envoyer des justificatifs." };
  const { error } = await sb.from("justificatifs").insert({
    proprietaire_id: moi.id,
    type,
    chemin,
    nom_fichier: nomFichier.slice(0, 160) || "document",
  });
  if (error) {
    // Fichier refusé : on ne le laisse pas traîner dans le stockage
    await sb.storage.from("justificatifs").remove([chemin]);
    if (error.code === "22023") return { ok: false, message: error.message };
    if (error.code === "23514" || error.code === "42501") return { ok: false, message: "Fichier non autorisé : envoyez-le à nouveau." };
    console.error("justificatif", error.code, error.message);
    return { ok: false, message: "Une erreur est survenue. Réessayez dans un instant." };
  }
  revalidatePath("/espace/justificatifs");
  revalidatePath("/espace");
  return { ok: true, message: "Justificatif envoyé : AUTOZEN le vérifie." };
}

/** Retire un justificatif encore en attente (la base refuse ceux déjà examinés), puis son fichier. */
export async function retirerJustificatif(_: EtatReponse, f: FormData): Promise<EtatReponse> {
  const sb = await createClient();
  const { data, error } = await sb.from("justificatifs").delete().eq("id", String(f.get("id") ?? "")).select("chemin");
  if (error || !data?.length) return { ok: false, message: "Ce justificatif ne peut plus être retiré." };
  await sb.storage.from("justificatifs").remove([data[0].chemin]);
  revalidatePath("/espace/justificatifs");
  revalidatePath("/espace");
  return { ok: true, message: "Justificatif retiré." };
}
