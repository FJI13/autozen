import { z } from "zod";

// Validation des formulaires de compte (mêmes règles côté serveur, seule source de vérité).

// valeurs : ce que la personne avait saisi (jamais le mot de passe), pour remplir à nouveau le formulaire après une erreur
export type Resultat = { ok: boolean; message?: string; champs?: Record<string, string>; valeurs?: Record<string, string> };

/** Numéro ivoirien à 10 chiffres (01, 05, 07, 21, 25, 27…), avec ou sans +225 et espaces. Rend « +225XXXXXXXXXX ». */
export function telephoneNormalise(brut: string) {
  const chiffres = brut.replace(/\D/g, "").replace(/^00225|^225/, "");
  return `+225${chiffres}`;
}
const telephone = z
  .string()
  .trim()
  .refine((t) => /^(01|05|07|21|25|27)\d{8}$/.test(t.replace(/\D/g, "").replace(/^00225|^225/, "")), "Numéro à 10 chiffres, par exemple 07 00 00 00 00.");
const email = z.string().trim().toLowerCase().email("Adresse e-mail invalide.");
const motDePasse = z.string().min(8, "8 caractères minimum.").max(72, "72 caractères maximum.");
const nomPropre = (libelle: string) => z.string().trim().min(2, `${libelle} trop court.`).max(60, `${libelle} trop long.`);

export const connexionSchema = z.object({
  email,
  motDePasse: z.string().min(1, "Saisissez votre mot de passe."),
});

export const inscriptionClientSchema = z.object({
  prenom: nomPropre("Prénom"),
  nom: nomPropre("Nom"),
  telephone,
  email,
  motDePasse,
});

export const inscriptionProprietaireSchema = z
  .object({
    type: z.enum(["particulier", "agence"], { message: "Choisissez particulier ou agence." }),
    prenom: z.string().trim().max(60).optional(),
    nom: nomPropre("Nom"),
    ville: z.string().min(1, "Choisissez une ville."),
    zone: z.string().optional(),
    telephone,
    email,
    motDePasse,
  })
  .refine((v) => v.type === "agence" || (v.prenom ?? "").length >= 2, { path: ["prenom"], message: "Prénom trop court." });

export const motDePasseSchema = z
  .object({ actuel: z.string().min(1, "Saisissez votre mot de passe actuel."), nouveau: motDePasse, confirmation: z.string() })
  .refine((v) => v.nouveau === v.confirmation, { path: ["confirmation"], message: "Les deux mots de passe ne sont pas identiques." });

export function champsEnErreur(erreur: z.ZodError) {
  const champs: Record<string, string> = {};
  for (const e of erreur.issues) {
    const cle = String(e.path[0] ?? "formulaire");
    champs[cle] ??= e.message;
  }
  return champs;
}

/** Page de retour après connexion : uniquement un chemin interne (pas de redirection vers un autre site). */
export function suiteSure(suite: unknown) {
  return typeof suite === "string" && suite.startsWith("/") && !suite.startsWith("//") && !suite.startsWith("/\\") ? suite : "/";
}
