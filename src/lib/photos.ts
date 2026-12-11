// Photos des véhicules : les 20 photos Pexels de personnes avec voiture (public/photos/).
// La base garde le CHEMIN de la photo (vehicules.photo_principale, écrit par outils/generer-donnees.py) ;
// ce fichier garde le CADRAGE repris des maquettes validées (design/v2-catalogue-v2, script 4) :
// position (object-position) et zoom, choisis pour cacher les logos de marque visibles sur les photos.
// Une photo envoyée par un propriétaire (Supabase Storage) n'a pas de cadrage : centrée, sans zoom.

export type Cadrage = { position: string; zoom: number };

const PAR_DEFAUT: Cadrage = { position: "50% 50%", zoom: 1 };

/** Cadrage par modèle (« Marque Modèle »), comme dans la maquette du catalogue. */
const PAR_MODELE: Record<string, Cadrage> = {
  "Hyundai Creta": { position: "85% 100%", zoom: 1.35 },
  "Toyota RAV4": { position: "50% 35%", zoom: 1 },
  "Kia Sportage": { position: "62% 0%", zoom: 1.25 },
  "Kia Cerato": { position: "100% 35%", zoom: 1.6 },
  "Kia Picanto": { position: "55% 50%", zoom: 1 },
  "Toyota Land Cruiser Prado": { position: "65% 40%", zoom: 1 },
  "Hyundai Grand i10": { position: "32% 40%", zoom: 1 },
  "Mercedes-Benz Classe A 200": { position: "0% 55%", zoom: 1.45 },
  "Toyota HiAce 15 places": { position: "58% 60%", zoom: 1 },
  "Mercedes-Benz GLE": { position: "45% 45%", zoom: 1 },
  "Peugeot 3008": { position: "45% 50%", zoom: 1 },
  "Bentley Bentayga": { position: "55% 45%", zoom: 1 },
  "Land Rover Defender 110": { position: "60% 50%", zoom: 1 },
  "Lexus LM 350": { position: "50% 30%", zoom: 1 },
  "Porsche 911 GT3 RS": { position: "45% 40%", zoom: 1 },
  "Aston Martin DB9": { position: "40% 50%", zoom: 1 },
  "Porsche Taycan": { position: "50% 35%", zoom: 1 },
  "Rolls-Royce Cullinan": { position: "35% 45%", zoom: 1 },
};

/** Cadrage des photos de catégorie (maquette v2-accueil-ordinateur-v3, script 6). */
const PAR_CATEGORIE: Record<string, Cadrage> = {
  citadine: { position: "32% 40%", zoom: 1 },
  berline: { position: "45% 50%", zoom: 1 },
  suv: { position: "50% 35%", zoom: 1 },
  "4x4": { position: "55% 45%", zoom: 1 },
  van: { position: "50% 50%", zoom: 1 },
  prestige: { position: "45% 45%", zoom: 1 },
};

const estPhotoDuSite = (chemin: string) => chemin.startsWith("photos/");
// Anciennes photos Pexels de personnes (« photos/photo-NN-… ») : cadrées pour cacher les logos d'autres marques.
// Les photos du vrai modèle (« photos/vehicules/… », Wikimedia Commons) s'affichent centrées, sans zoom.
const estPhotoPersonne = (chemin: string) => chemin.startsWith("photos/photo-");

/** Cadrage des photos de personnes quand elles servent de photo « ambiance » dans une galerie de fiche. */
const PAR_PHOTO_PERSONNE: Record<string, Cadrage> = {
  "photos/photo-01-remise-des-cles-showroom.jpg": { position: "100% 35%", zoom: 1.6 },
  "photos/photo-03-conductrice-souriante-volant.jpg": { position: "0% 55%", zoom: 1.45 },
  "photos/photo-05-homme-affaires-berline-noire.jpg": { position: "60% 50%", zoom: 1 },
  "photos/photo-12-femme-assise-capot.jpg": { position: "50% 35%", zoom: 1 },
  "photos/photo-15-conducteur-souriant-chemise.jpg": { position: "85% 100%", zoom: 1.35 },
  "photos/photo-17-couple-voiture-nuit.jpg": { position: "50% 50%", zoom: 1 },
  "photos/photo-18-homme-costume-volant.jpg": { position: "65% 40%", zoom: 1 },
};

/** Cadrage d'une photo de galerie (photo du modèle : centrée ; photo de personne : cadrage ci-dessus). */
export function cadrageGalerie(chemin: string): Cadrage {
  return PAR_PHOTO_PERSONNE[chemin] ?? PAR_DEFAUT;
}

/** URL d'une photo : fichier du site (« photos/… »), photo envoyée par un propriétaire (« stockage/<propriétaire>/<dossier>/<fichier> »,
 *  bucket public « vehicules », migration 11) ou URL complète. */
export function urlPhoto(chemin: string) {
  if (estPhotoDuSite(chemin)) return `/${chemin}`;
  if (chemin.startsWith("stockage/")) return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/vehicules/${chemin.slice("stockage/".length)}`;
  return chemin;
}

export function cadrageVehicule(v: { marque: string; modele: string; photo_principale: string }): Cadrage {
  if (!estPhotoPersonne(v.photo_principale)) return PAR_DEFAUT;
  return PAR_MODELE[`${v.marque} ${v.modele}`] ?? PAR_DEFAUT;
}

export function cadrageCategorie(id: string): Cadrage {
  return PAR_CATEGORIE[id] ?? PAR_DEFAUT;
}

/** Style à poser sur l'<img> (ou next/image avec fill) pour appliquer le cadrage. */
export function styleCadrage({ position, zoom }: Cadrage) {
  return { objectFit: "cover" as const, objectPosition: position, transform: zoom === 1 ? undefined : `scale(${zoom})`, transformOrigin: position };
}
