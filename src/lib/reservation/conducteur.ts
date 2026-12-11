"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { telephoneNormalise } from "@/lib/compte/schema";
import { reserver, type Choix, type EtatReservation } from "./actions";

// Étape « conducteur » (maquette v2-reservation) : enregistre la date de naissance, la date du permis et le
// téléphone sur le profil du client connecté (RLS : sa propre ligne seulement), puis crée la réservation.
// La base revérifie âge et permis dans creer_reservation (migration 25) : ce contrôle-ci sert au message.

const conducteur = z.object({
  telephone: z.string().trim().refine((t) => /^(01|05|07|21|25|27)\d{8}$/.test(t.replace(/\D/g, "").replace(/^00225|^225/, "")), "Numéro à 10 chiffres, par exemple 07 00 00 00 00."),
  naissance: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Indiquez la date de naissance."),
  permis: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Indiquez la date d’obtention du permis."),
  accepte: z.literal(true, { message: "Cochez la case pour continuer." }),
});
export type Conducteur = { telephone: string; naissance: string; permis: string; accepte: boolean };

export async function reserverAvecConducteur(choix: Choix, brut: Conducteur, avecChauffeur: boolean): Promise<EtatReservation> {
  const sb = await createClient();
  const { data: claims } = await sb.auth.getClaims();
  if (!claims?.claims.sub) return { ok: false, message: "Votre session a expiré. Reconnectez-vous." };

  if (!avecChauffeur) {
    const a = conducteur.safeParse(brut);
    if (!a.success) return { ok: false, message: a.error.issues[0].message };
    const { error } = await sb.from("clients")
      .update({ telephone: telephoneNormalise(a.data.telephone), date_naissance: a.data.naissance, permis_depuis: a.data.permis })
      .eq("user_id", claims.claims.sub);
    if (error) {
      console.error("conducteur", error.code, error.message);
      return { ok: false, message: error.code === "23505" ? "Ce numéro de téléphone est déjà utilisé par un autre compte." : "Impossible d’enregistrer le conducteur. Réessayez." };
    }
  } else if (brut.accepte !== true) {
    return { ok: false, message: "Cochez la case pour continuer." };
  }
  return reserver(choix);
}
