import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { cadrageVehicule, urlPhoto, type Cadrage } from "@/lib/photos";

// Catalogue public (vue « catalogue », rôle visiteur : seulement les annonces publiées).
// Mise en cache 1 h, étiquette « donnees » (l'admin pourra tout rafraîchir d'un coup).

export type VehiculeCatalogue = {
  id: string; slug: string; nom: string; categorie: string; annee: number; boite: "automatique" | "manuelle";
  places: number; prixJour: number; prixSemaine: number | null; caution: number;
  chauffeur: "non" | "optionnel" | "obligatoire"; prixChauffeur: number; livraison: boolean; instantanee: boolean;
  ville: string; lieu: string; note: number | null; avis: number; locations: number;
  photo: string; cadrage: Cadrage;
};
export type Ville = { id: string; nom: string };
export type Categorie = { id: string; nom: string };
export type DonneesCatalogue = { vehicules: VehiculeCatalogue[]; villes: Ville[]; categories: Categorie[] };

export async function lireCatalogue(): Promise<DonneesCatalogue> {
  "use cache";
  cacheLife("hours");
  cacheTag("donnees");
  const sb = createPublicClient();
  const [cat, villes, zones, cats] = await Promise.all([
    sb.from("catalogue").select("id,slug,marque,modele,annee,transmission,places,categorie_id,prix_jour_fcfa,prix_semaine_fcfa,caution_fcfa,chauffeur_mode,chauffeur_prix_jour_fcfa,livraison_possible,mode_reservation,ville_id,zone_id,note_moyenne,nombre_avis,nombre_locations,photo_principale").eq("statut", "publie"),
    sb.from("villes").select("id,nom").order("ordre"),
    sb.from("zones").select("id,nom"),
    sb.from("categories").select("id,nom").order("ordre"),
  ]);
  const erreur = [cat, villes, zones, cats].find((r) => r.error)?.error;
  if (erreur) throw new Error(`Lecture du catalogue impossible : ${erreur.message}`);

  const nomVille = new Map((villes.data ?? []).map((v) => [v.id, v.nom]));
  const nomZone = new Map((zones.data ?? []).map((z) => [z.id, z.nom]));
  const vehicules = (cat.data ?? []).map((v) => ({
    id: v.id!, slug: v.slug!, nom: `${v.marque} ${v.modele}`, categorie: v.categorie_id!, annee: v.annee!,
    boite: (v.transmission === "manuelle" ? "manuelle" : "automatique") as VehiculeCatalogue["boite"],
    places: v.places!, prixJour: v.prix_jour_fcfa!, prixSemaine: v.prix_semaine_fcfa, caution: v.caution_fcfa!,
    chauffeur: (v.chauffeur_mode ?? "non") as VehiculeCatalogue["chauffeur"], prixChauffeur: v.chauffeur_prix_jour_fcfa ?? 0, livraison: !!v.livraison_possible,
    instantanee: v.mode_reservation === "instantanee", ville: v.ville_id!,
    lieu: [v.zone_id && nomZone.get(v.zone_id), nomVille.get(v.ville_id!)].filter(Boolean).join(", "),
    note: v.note_moyenne, avis: v.nombre_avis ?? 0, locations: v.nombre_locations ?? 0,
    photo: urlPhoto(v.photo_principale!),
    cadrage: cadrageVehicule({ marque: v.marque!, modele: v.modele!, photo_principale: v.photo_principale! }),
  }));
  return { vehicules, villes: villes.data ?? [], categories: cats.data ?? [] };
}
