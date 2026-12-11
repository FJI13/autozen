import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { cadrageCategorie, cadrageVehicule, urlPhoto, type Cadrage } from "@/lib/photos";

// Données RÉELLES de l'accueil (lues dans Supabase, rôle visiteur), à la place des valeurs écrites
// en dur dans la maquette v2-accueil-ordinateur-v3. Mise en cache 1 h, étiquette « donnees ».

export type CategorieAccueil = { id: string; nom: string; prixMin: number; exemples: string; photo: string; cadrage: Cadrage };
export type VoitureAccueil = {
  slug: string; nom: string; annee: number; boite: string; places: number; lieu: string;
  note: number | null; avis: number; prix: number; instantanee: boolean; photo: string; cadrage: Cadrage;
};
export type VilleAccueil = { id: string; nom: string; lat: number; lon: number; vehicules: number };
export type AvisAccueil = { auteur: string; initiales: string; quand: string; vehicule: string; commune: string; note: number; texte: string };

export type DonneesAccueil = {
  total: number;
  abidjan: number;
  nbVilles: number;
  categories: CategorieAccueil[];
  populaires: VoitureAccueil[];
  zen: { question: string; reponse: string; voitures: VoitureAccueil[] } | null;
  villes: VilleAccueil[];
  proprietairesVerifies: number;
  avis: AvisAccueil[];
  noteMoyenne: number | null;
  nbAvis: number;
  commission: number;
};

// Positions des villes sur la carte (latitude, longitude) : reprises de la maquette
const COORDONNEES: Record<string, [number, number]> = {
  abidjan: [5.36, -4.01], yamoussoukro: [6.82, -5.28], bouake: [7.69, -5.03], "san-pedro": [4.75, -6.64], "assinie-bassam": [5.17, -3.5],
};
const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

export async function lireDonneesAccueil(): Promise<DonneesAccueil> {
  "use cache";
  cacheLife("hours");
  cacheTag("donnees");
  const sb = createPublicClient();

  const [cat, cats, villes, zones, proprios, avis, pf] = await Promise.all([
    sb.from("catalogue").select("id,slug,marque,modele,annee,transmission,places,ville_id,zone_id,categorie_id,prix_jour_fcfa,note_moyenne,nombre_avis,nombre_locations,mode_reservation,photo_principale").eq("statut", "publie"),
    sb.from("categories").select("id,nom,vitrine,ordre").order("ordre"),
    sb.from("villes").select("id,nom,ordre").order("ordre"),
    sb.from("zones").select("id,nom"),
    sb.from("proprietaires").select("id", { count: "exact", head: true }).eq("statut_verification", "verifie"),
    sb.from("avis").select("auteur,initiales,commune,note,texte,date,vehicule_id").order("date", { ascending: false }),
    sb.from("plateforme").select("commission_pourcent").single(),
  ]);
  const erreur = [cat, cats, villes, zones, avis, pf].find((r) => r.error)?.error;
  if (erreur) throw new Error(`Lecture de l'accueil impossible : ${erreur.message}`);

  const vehicules = cat.data ?? [];
  const nomVille = new Map((villes.data ?? []).map((v) => [v.id, v.nom]));
  const nomZone = new Map((zones.data ?? []).map((z) => [z.id, z.nom]));

  const versCarte = (v: (typeof vehicules)[number]): VoitureAccueil => ({
    slug: v.slug!, nom: `${v.marque} ${v.modele}`, annee: v.annee!, boite: v.transmission === "manuelle" ? "Manuelle" : "Automatique",
    places: v.places!, lieu: [v.zone_id && nomZone.get(v.zone_id), nomVille.get(v.ville_id!)].filter(Boolean).join(", "),
    note: v.note_moyenne, avis: v.nombre_avis ?? 0, prix: v.prix_jour_fcfa!, instantanee: v.mode_reservation === "instantanee",
    photo: urlPhoto(v.photo_principale!), cadrage: cadrageVehicule({ marque: v.marque!, modele: v.modele!, photo_principale: v.photo_principale! }),
  });

  const categories = (cats.data ?? []).map((c) => {
    // Exemples du moins cher au plus cher (le SUV montre Creta, Sportage, RAV4 comme la maquette)
    const dedans = vehicules.filter((v) => v.categorie_id === c.id).sort((a, b) => a.prix_jour_fcfa! - b.prix_jour_fcfa!);
    const exemples = [...new Set(dedans.map((v) => `${v.marque} ${v.modele}`))].slice(0, 3).join(", ");
    return {
      id: c.id, nom: c.nom, prixMin: Math.min(...dedans.map((v) => v.prix_jour_fcfa!)),
      exemples: exemples + (c.id === "prestige" ? ", 25 ans minimum" : ""),
      photo: urlPhoto(c.vitrine ?? ""), cadrage: cadrageCategorie(c.id),
    };
  }).filter((c) => Number.isFinite(c.prixMin));

  // « Ceux qui roulent le plus » : les 6 véhicules les plus loués (puis les mieux notés)
  const populaires = [...vehicules]
    .sort((a, b) => (b.nombre_locations ?? 0) - (a.nombre_locations ?? 0) || (b.note_moyenne ?? 0) - (a.note_moyenne ?? 0))
    .slice(0, 6).map(versCarte);

  // Démonstration de Zen : 3 SUV à Abidjan, du moins cher au plus cher (même scénario que la maquette)
  // (un seul véhicule par modèle : deux Kia Sportage à Abidjan donneraient « le Sportage et le Sportage »)
  // Jamais un véhicule déjà montré plus haut (« Ceux qui roulent le plus ») : aucune photo en double sur l'accueil
  const dejaMontres = new Set(populaires.map((c) => c.slug));
  const suv = vehicules.filter((v) => v.categorie_id === "suv" && v.ville_id === "abidjan" && !dejaMontres.has(v.slug!))
    .sort((a, b) => a.prix_jour_fcfa! - b.prix_jour_fcfa!)
    .filter((v, i, t) => t.findIndex((x) => x.marque === v.marque && x.modele === v.modele) === i)
    .slice(0, 3).map(versCarte);
  const fmt = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
  const zen = suv.length ? {
    question: `Un SUV à Abidjan, 3 jours, ${fmt(suv[0].prix)} FCFA par jour ?`,
    reponse: `Un SUV correspond à votre budget : le ${suv[0].nom} à ${suv[0].lieu.split(",")[0]}, ${fmt(suv[0].prix)} FCFA par jour.`
      + (suv.length > 1 ? ` Le ${suv.slice(1).map((v) => v.nom).join(" et le ")} ${suv.length > 2 ? "sont" : "est"} un peu au-dessus.` : "")
      + " Totaux pour 3 jours, caution à part.",
    voitures: suv,
  } : null;

  const villesCarte = (villes.data ?? []).filter((v) => COORDONNEES[v.id]).map((v) => ({
    id: v.id, nom: v.nom, lat: COORDONNEES[v.id][0], lon: COORDONNEES[v.id][1], vehicules: vehicules.filter((x) => x.ville_id === v.id).length,
  }));

  const toutAvis = avis.data ?? [];
  const nomVehicule = new Map(vehicules.map((v) => [v.id, `${v.marque} ${v.modele}`]));
  const avisChoisis = toutAvis.filter((a) => a.note >= 4 && a.texte && nomVehicule.has(a.vehicule_id)).slice(0, 3).map((a) => {
    const d = new Date(a.date);
    return { auteur: a.auteur, initiales: a.initiales, quand: `${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`, vehicule: nomVehicule.get(a.vehicule_id)!, commune: a.commune ?? "", note: a.note, texte: a.texte! };
  });
  const noteMoyenne = toutAvis.length ? Math.round((toutAvis.reduce((s, a) => s + a.note, 0) / toutAvis.length) * 10) / 10 : null;

  return {
    total: vehicules.length,
    abidjan: vehicules.filter((v) => v.ville_id === "abidjan").length,
    nbVilles: villesCarte.filter((v) => v.vehicules > 0).length,
    categories, populaires, zen, villes: villesCarte,
    proprietairesVerifies: proprios.count ?? 0,
    avis: avisChoisis, noteMoyenne, nbAvis: toutAvis.length,
    commission: pf.data?.commission_pourcent ?? 15,
  };
}
