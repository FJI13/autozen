import { z } from "zod";

// Annonce d'un véhicule saisie par le propriétaire. Mêmes règles dans le formulaire (étape par étape)
// et sur le serveur (seule source de vérité avec la base, migration 11).

export const MAX_PHOTOS = 8;
const entier = (min: number, max: number, libelle: string) =>
  z.coerce.number({ message: `${libelle} : nombre attendu.` }).int(`${libelle} : nombre entier.`).min(min, `${libelle} : ${min.toLocaleString("fr-FR")} minimum.`).max(max, `${libelle} : ${max.toLocaleString("fr-FR")} maximum.`);

export const annonceSchema = z
  .object({
    // 1 · Informations
    categorie: z.string().min(1, "Choisissez une catégorie."),
    marque: z.string().trim().min(2, "Marque trop courte.").max(40, "Marque trop longue."),
    modele: z.string().trim().min(1, "Indiquez le modèle.").max(40, "Modèle trop long."),
    annee: entier(1990, new Date().getFullYear() + 1, "Année"),
    transmission: z.enum(["manuelle", "automatique"], { message: "Choisissez la boîte de vitesses." }),
    carburant: z.enum(["essence", "diesel", "hybride", "electrique"], { message: "Choisissez le carburant." }),
    places: entier(1, 60, "Places"),
    equipements: z.array(z.string()).max(30),
    description: z.string().trim().max(1500, "Description trop longue (1 500 caractères au plus)."),
    // 2 · Photos (la première est la photo principale)
    galerie: z.array(z.string().min(1)).min(1, "Ajoutez au moins une photo.").max(MAX_PHOTOS, `${MAX_PHOTOS} photos au plus.`),
    // 3 · Tarifs
    prix_jour: entier(5_000, 2_000_000, "Prix par jour"),
    prix_semaine: z.union([z.literal(""), entier(5_000, 14_000_000, "Prix par semaine")]),
    caution: entier(0, 10_000_000, "Caution"),
    km_inclus: entier(50, 1_000, "Kilomètres inclus"),
    // 4 · Services
    chauffeur_mode: z.enum(["non", "optionnel", "obligatoire"]),
    chauffeur_prix: entier(0, 200_000, "Prix du chauffeur"),
    livraison: z.boolean(),
    options: z.array(z.string()).max(10),
    // 5 · Conditions
    ville: z.string().min(1, "Choisissez une ville."),
    zone: z.string(),
    lieu: z.string().trim().min(3, "Indiquez le lieu de remise des clés.").max(120, "Lieu trop long."),
    mode_reservation: z.enum(["instantanee", "sur_demande"]),
    politique: z.enum(["flexible", "moderee", "stricte"]),
  })
  .refine((v) => v.chauffeur_mode === "non" || v.chauffeur_prix >= 5_000, {
    path: ["chauffeur_prix"],
    message: "Indiquez le prix du chauffeur par jour (5 000 FCFA minimum).",
  })
  .refine((v) => v.prix_semaine === "" || v.prix_semaine < v.prix_jour * 7, {
    path: ["prix_semaine"],
    message: "Le prix à la semaine doit être inférieur à 7 jours au prix du jour.",
  });

/** État du formulaire : les nombres restent du texte pendant la saisie (le schéma les convertit). */
export type Annonce = {
  categorie: string; marque: string; modele: string; annee: string;
  transmission: "manuelle" | "automatique"; carburant: "essence" | "diesel" | "hybride" | "electrique";
  places: string; equipements: string[]; description: string; galerie: string[];
  prix_jour: string; prix_semaine: string; caution: string; km_inclus: string;
  chauffeur_mode: "non" | "optionnel" | "obligatoire"; chauffeur_prix: string; livraison: boolean; options: string[];
  ville: string; zone: string; lieu: string; mode_reservation: "instantanee" | "sur_demande"; politique: "flexible" | "moderee" | "stricte";
};

/** Étape du formulaire où se trouve chaque champ (pour y renvoyer la personne en cas d'erreur). */
export const ETAPE_DU_CHAMP: Record<string, number> = {
  categorie: 0, marque: 0, modele: 0, annee: 0, transmission: 0, carburant: 0, places: 0, equipements: 0, description: 0,
  galerie: 1,
  prix_jour: 2, prix_semaine: 2, caution: 2, km_inclus: 2,
  chauffeur_mode: 3, chauffeur_prix: 3, livraison: 3, options: 3,
  ville: 4, zone: 4, lieu: 4, mode_reservation: 4, politique: 4,
};

export type ResultatAnnonce = { ok: boolean; message?: string; champs?: Record<string, string>; slug?: string } | null;
