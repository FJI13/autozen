import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { createAdminClient } from "@/lib/supabase/admin";
import { cadrageGalerie, cadrageVehicule, urlPhoto, type Cadrage } from "@/lib/photos";

// Fiche véhicule (maquette v2-fiche-v1). Données publiques (rôle visiteur) + périodes OCCUPÉES lues avec la clé
// secrète côté serveur : seules les dates (début, fin) sortent, jamais le client ni le motif. Cache 1 h ;
// la disponibilité est revérifiée en direct (vehicule_disponible) quand le visiteur change ses dates,
// et le prix final est calculé en base (calculer_prix) au moment de réserver (lot 5).

export type PhotoFiche = { src: string; cadrage: Cadrage };
export type Fiche = {
  id: string; slug: string; nom: string; annee: number; categorie: string; badges: string[];
  instantanee: boolean; note: number | null; avis: number; locations: number; lieu: string; ville: string;
  prixJour: number; prixSemaine: number | null; caution: number; places: number; boite: string; carburant: string;
  kmInclus: number; kmSup: number; description: string; equipements: string[];
  chauffeur: { mode: "non" | "optionnel" | "obligatoire"; prixJour: number };
  livraison: { possible: boolean; frais: number; aeroport: number | null }; recuperation: string;
  options: { id: string; nom: string; prix: number; unite: string }[];
  politique: { nom: string; resume: string; paliers: { condition: string; remboursement_pourcent: number }[] } | null;
  conditions: { age: number; permis: number; documents: string[]; carburant: string; caution: string };
  proprietaire: { nom: string; initiales: string; type: string; verifie: boolean; membreDepuis: string; tempsReponse: string | null;
    taux: number | null; justificatifs: string[]; note: number | null; avis: number; locations: number } | null;
  avisListe: { auteur: string; initiales: string; date: string; commune: string; note: number; texte: string }[];
  occupe: { debut: string; fin: string }[];
  galerie: PhotoFiche[];
};



export async function slugsPublies(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("donnees");
  const { data } = await createPublicClient().from("catalogue").select("slug").eq("statut", "publie");
  return (data ?? []).map((v) => v.slug!).filter(Boolean);
}

// Données communes à TOUTES les fiches : lues une seule fois (cache partagé), pas 28 fois pendant la génération
async function lireCommun() {
  "use cache";
  cacheLife("hours");
  cacheTag("donnees");
  const sb = createPublicClient();
  const [catalogue, pf, opts, eqs, pols, frais, cat, zones, villes, avis] = await Promise.all([
    sb.from("catalogue").select("*").eq("statut", "publie"),
    sb.from("plateforme").select("age_minimum,age_minimum_prestige,anciennete_permis_ans,km_supplementaire_fcfa,textes").single(),
    sb.from("options").select("id,nom,prix_fcfa,unite"),
    sb.from("equipements").select("id,nom"),
    sb.from("politiques_annulation").select("id,nom,resume,paliers"),
    sb.from("frais_livraison").select("id,montant_fcfa"),
    sb.from("categories").select("id,nom"),
    sb.from("zones").select("id,nom"),
    sb.from("villes").select("id,nom"),
    sb.from("avis").select("auteur,initiales,commune,note,texte,date,vehicule_id"),
  ]);
  const erreur = [catalogue, pf, opts, eqs, pols, frais, cat, zones, villes, avis].find((r) => r.error)?.error;
  if (erreur) throw new Error(`Lecture des fiches impossible : ${erreur.message}`);
  return { catalogue, pf, opts, eqs, pols, frais, cat, zones, villes, avis };
}

export async function lireFiche(slug: string): Promise<Fiche | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("donnees");
  const { catalogue, pf, opts, eqs, pols, frais, cat, zones, villes, avis } = await lireCommun();
  const v = (catalogue.data ?? []).find((x) => x.slug === slug);
  if (!v) return null;
  const autres = { data: (catalogue.data ?? []).filter((x) => x.proprietaire_id === v.proprietaire_id) };
  // Colonnes publiques SEULEMENT (la table est trop ouverte, voir DECISIONS.md lot 3)
  const proprio = await createPublicClient().from("proprietaires")
    .select("id,nom,initiales,type,statut_verification,membre_depuis,temps_reponse,taux_acceptation_pourcent,justificatifs")
    .eq("id", v.proprietaire_id!).maybeSingle();

  // Périodes occupées : réservations qui bloquent encore le véhicule + indisponibilités du propriétaire
  const admin = createAdminClient();
  const [resa, indispo] = await Promise.all([
    admin.from("reservations").select("debut,fin,statut,expire_le").eq("vehicule_id", v.id!),
    admin.from("indisponibilites").select("debut,fin").eq("vehicule_id", v.id!),
  ]);
  const bloque = (s: string, exp: string | null) =>
    ["confirmee", "en_cours"].includes(s) || (["en_attente_paiement", "en_attente_proprietaire"].includes(s) && (!exp || new Date(exp) > new Date()));
  const occupe = [
    ...(resa.data ?? []).filter((r) => bloque(r.statut, r.expire_le)).map((r) => ({ debut: String(r.debut).slice(0, 10), fin: String(r.fin).slice(0, 10) })),
    ...(indispo.data ?? []).map((r) => ({ debut: String(r.debut).slice(0, 10), fin: String(r.fin).slice(0, 10) })),
  ];

  const textes = (pf.data?.textes ?? {}) as { caution?: string; carburant?: string; documents?: string[] };
  const nomEq = new Map((eqs.data ?? []).map((e) => [e.id, e.nom]));
  const pol = (pols.data ?? []).find((p) => p.id === v.politique_annulation_id);
  const fraisL = new Map((frais.data ?? []).map((f) => [f.id, f.montant_fcfa]));
  const vehiculesProprio = new Set((autres.data ?? []).map((x) => x.id));
  const avisProprio = (avis.data ?? []).filter((a) => vehiculesProprio.has(a.vehicule_id));
  const avisVehicule = (avis.data ?? []).filter((a) => a.vehicule_id === v.id).sort((a, b) => b.date.localeCompare(a.date));
  const moyenne = (l: { note: number }[]) => (l.length ? Math.round((l.reduce((s, a) => s + a.note, 0) / l.length) * 10) / 10 : null);
  const principale = { src: urlPhoto(v.photo_principale!), cadrage: cadrageVehicule({ marque: v.marque!, modele: v.modele!, photo_principale: v.photo_principale! }) };
  const p = proprio.data;

  return {
    id: v.id!, slug: v.slug!, nom: `${v.marque} ${v.modele}`, annee: v.annee!,
    categorie: (cat.data ?? []).find((c) => c.id === v.categorie_id)?.nom ?? v.categorie_id!, badges: v.badges ?? [],
    instantanee: v.mode_reservation === "instantanee", note: v.note_moyenne, avis: v.nombre_avis ?? 0, locations: v.nombre_locations ?? 0,
    lieu: [(zones.data ?? []).find((z) => z.id === v.zone_id)?.nom, (villes.data ?? []).find((x) => x.id === v.ville_id)?.nom].filter(Boolean).join(", "),
    ville: v.ville_id!, prixJour: v.prix_jour_fcfa!, prixSemaine: v.prix_semaine_fcfa, caution: v.caution_fcfa!, places: v.places!,
    boite: v.transmission === "manuelle" ? "Manuelle" : "Automatique",
    carburant: v.carburant ? v.carburant[0].toUpperCase() + v.carburant.slice(1).replace("electrique", "électrique") : "",
    kmInclus: v.km_inclus_jour ?? 250, kmSup: pf.data?.km_supplementaire_fcfa ?? 150, description: v.description ?? "",
    equipements: (v.equipements ?? []).map((e) => nomEq.get(e) ?? e),
    chauffeur: { mode: (v.chauffeur_mode ?? "non") as Fiche["chauffeur"]["mode"], prixJour: v.chauffeur_prix_jour_fcfa ?? 0 },
    livraison: { possible: !!v.livraison_possible, frais: fraisL.get("meme_commune") ?? 5000, aeroport: v.ville_id === "abidjan" ? fraisL.get("aeroport") ?? 10000 : null },
    recuperation: v.lieu_recuperation ?? "",
    options: (v.options ?? []).map((id) => (opts.data ?? []).find((o) => o.id === id)).filter((o): o is NonNullable<typeof o> => !!o && o.prix_fcfa > 0)
      .map((o) => ({ id: o.id, nom: o.nom, prix: o.prix_fcfa, unite: o.unite })),
    politique: pol ? { nom: pol.nom, resume: pol.resume, paliers: pol.paliers as { condition: string; remboursement_pourcent: number }[] } : null,
    conditions: {
      age: v.categorie_id === "prestige" ? pf.data?.age_minimum_prestige ?? 25 : pf.data?.age_minimum ?? 21,
      permis: pf.data?.anciennete_permis_ans ?? 2, documents: textes.documents ?? [], carburant: textes.carburant ?? "", caution: textes.caution ?? "",
    },
    proprietaire: p ? {
      nom: p.nom, initiales: p.initiales, type: p.type, verifie: p.statut_verification === "verifie", membreDepuis: p.membre_depuis,
      tempsReponse: p.temps_reponse, taux: p.taux_acceptation_pourcent, justificatifs: p.justificatifs ?? [],
      note: moyenne(avisProprio), avis: avisProprio.length, locations: (autres.data ?? []).reduce((s, x) => s + (x.nombre_locations ?? 0), 0),
    } : null,
    avisListe: avisVehicule.map((a) => ({ auteur: a.auteur, initiales: a.initiales, date: a.date, commune: a.commune ?? "", note: a.note, texte: a.texte ?? "" })),
    occupe,
    // Galerie : les photos PROPRES au véhicule (vrai modèle, + parfois une photo « ambiance » avec une personne).
    // Aucune photo partagée entre deux fiches : une annonce avec une seule photo n'affiche que celle-là.
    galerie: [principale, ...(v.galerie ?? []).filter((g) => g !== v.photo_principale).map((g) => ({ src: urlPhoto(g), cadrage: cadrageGalerie(g) }))],
  };
}
