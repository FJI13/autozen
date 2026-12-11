"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { champsEnErreur, telephoneNormalise } from "@/lib/compte/schema";

// Demande de devis d'événement (/evenements) : pas de paiement, la conciergerie AUTOZEN rappelle avec un devis.
// La base revérifie tout (fonction demander_devis_evenement : téléphone, date, 3 demandes par numéro en 24 h).

export type EtatDevis = { ok: boolean; message?: string; reference?: string; champs?: Record<string, string>; valeurs?: Record<string, string> };

const TYPES = ["mariage", "anniversaire", "entreprise", "tournage", "autre"] as const;

function aujourdhui() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Abidjan" }).format(new Date());
}

const schema = z.object({
  nom: z.string().trim().min(2, "Indiquez le nom du contact (2 caractères au moins).").max(80, "80 caractères au plus."),
  telephone: z.string().trim().transform(telephoneNormalise).refine((t) => /^\+225\d{10}$/.test(t), "Numéro ivoirien à 10 chiffres, par exemple 07 07 07 07 07."),
  type: z.enum(TYPES, { message: "Choisissez le type d’événement." }),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez la date.").refine((d) => d >= aujourdhui(), "La date doit être à venir."),
  ville: z.string().trim().min(3, "Indiquez la ville ou le lieu (3 caractères au moins).").max(160, "160 caractères au plus."),
  nombre: z.coerce.number({ message: "Indiquez un nombre." }).int("Nombre entier.").min(1, "1 véhicule au moins.").max(50, "50 véhicules au plus."),
  chauffeur: z.enum(["oui", "non"], { message: "Avec ou sans chauffeur ?" }),
  message: z.string().trim().max(900, "900 caractères au plus."),
});

async function ip() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "inconnue";
}

export async function demanderDevis(_: EtatDevis, f: FormData): Promise<EtatDevis> {
  const valeurs = Object.fromEntries(["nom", "telephone", "type", "date", "ville", "nombre", "chauffeur", "message"].map((k) => [k, String(f.get(k) ?? "")]));
  const r = schema.safeParse(valeurs);
  if (!r.success) return { ok: false, message: "Vérifiez les champs en rouge.", champs: champsEnErreur(r.error), valeurs };
  try {
    // Anti-robots : 5 demandes par heure et par adresse IP (le numéro est limité en base)
    const { data: permis, error: e1 } = await createAdminClient().rpc("tentative_permise", { p_cle: `devis:ip:${await ip()}`, p_max: 5, p_fenetre: 3600 });
    if (e1) console.error("limite", e1.message);
    else if (permis === false) return { ok: false, message: "Trop de demandes. Réessayez dans une heure ou écrivez-nous.", valeurs };

    const d = r.data;
    const besoins = [`Chauffeur : ${d.chauffeur}`, d.message].filter(Boolean).join("\n");
    const sb = await createClient(); // client connecté rattaché à sa demande, visiteur sinon
    const { data: reference, error } = await sb.rpc("demander_devis_evenement", {
      p_nom: d.nom, p_telephone: d.telephone, p_type: d.type, p_date: d.date, p_lieu: d.ville,
      p_nombre: d.nombre, p_budget: 0, p_besoins: besoins,
    });
    if (error) {
      // Les messages de la base (code 22023) sont écrits pour le public ; le reste reste générique
      return { ok: false, message: error.code === "22023" ? error.message : "Une erreur est survenue. Réessayez dans un instant.", valeurs };
    }
    return { ok: true, reference: reference ?? undefined };
  } catch (e) {
    console.error("devis", e);
    return { ok: false, message: "Connexion impossible. Réessayez dans un instant.", valeurs };
  }
}
