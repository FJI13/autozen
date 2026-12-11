"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { annonceSchema, type ResultatAnnonce } from "./annonce-schema";
import { champsEnErreur } from "@/lib/compte/schema";

const slugifier = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Crée ou modifie l'annonce d'un véhicule du propriétaire connecté.
 * Les données arrivent en JSON (champ « donnees ») ; « id » présent = modification.
 * La base revérifie tout (RLS, modération, photos : migration 11) et passe l'annonce « en attente ».
 */
export async function enregistrerAnnonce(_: ResultatAnnonce, f: FormData): Promise<ResultatAnnonce> {
  const sb = await createClient();
  const { data: claims } = await sb.auth.getClaims();
  if (!claims) return { ok: false, message: "Votre session a expiré : reconnectez-vous." };
  const { data: profils } = await sb.rpc("mon_profil_proprietaire"); // migration 28 : plus de lecture par user_id
  const moi = profils?.[0];
  if (!moi) return { ok: false, message: "Seul un compte propriétaire peut publier une annonce." };

  let brut: unknown;
  try { brut = JSON.parse(String(f.get("donnees") ?? "")); } catch { return { ok: false, message: "Formulaire illisible : rechargez la page." }; }
  const lu = annonceSchema.safeParse(brut);
  if (!lu.success) return { ok: false, message: "Certains champs sont à corriger.", champs: champsEnErreur(lu.error) };
  const a = lu.data;
  const id = String(f.get("id") ?? "") || null;

  // Référentiels : la catégorie, la ville, la zone, les équipements et les options doivent exister
  const [{ data: cat }, { data: ville }, { data: zones }, { data: equip }, { data: opts }, { data: actuel }] = await Promise.all([
    sb.from("categories").select("id, chauffeur_impose").eq("id", a.categorie).maybeSingle(),
    sb.from("villes").select("id").eq("id", a.ville).eq("active", true).maybeSingle(),
    sb.from("zones").select("id").eq("ville_id", a.ville),
    sb.from("equipements").select("id"),
    sb.from("options").select("id"),
    id ? sb.from("vehicules").select("id, slug, galerie, statut").eq("id", id).eq("proprietaire_id", moi.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const champs: Record<string, string> = {};
  if (!cat) champs.categorie = "Catégorie inconnue.";
  if (cat?.chauffeur_impose && a.chauffeur_mode !== "obligatoire") champs.chauffeur_mode = "Cette catégorie se loue toujours avec chauffeur.";
  if (!ville) champs.ville = "Ville inconnue.";
  if (a.zone && !zones?.some((z) => z.id === a.zone)) champs.zone = "Commune inconnue pour cette ville.";
  if (a.equipements.some((e) => !equip?.some((x) => x.id === e))) champs.equipements = "Équipement inconnu.";
  if (a.options.some((o) => !opts?.some((x) => x.id === o))) champs.options = "Option inconnue.";
  if (id && !actuel) return { ok: false, message: "Annonce introuvable dans votre espace." };
  if (actuel?.statut === "suspendu") return { ok: false, message: "Annonce suspendue : contactez AUTOZEN pour la modifier." };
  const dossier = `stockage/${moi.id}/`;
  if (a.galerie.some((p) => !(actuel?.galerie.includes(p) || (p.startsWith(dossier) && !p.includes("..")))))
    champs.galerie = "Une des photos n’est pas autorisée : envoyez-la à nouveau.";
  if (Object.keys(champs).length) return { ok: false, message: "Certains champs sont à corriger.", champs };

  const ligne = {
    categorie_id: a.categorie,
    marque: a.marque,
    modele: a.modele,
    annee: a.annee,
    transmission: a.transmission,
    carburant: a.carburant,
    places: a.places,
    equipements: [...new Set(a.equipements)],
    description: a.description,
    photo_principale: a.galerie[0],
    galerie: a.galerie,
    prix_jour_fcfa: a.prix_jour,
    prix_semaine_fcfa: a.prix_semaine === "" ? null : a.prix_semaine,
    caution_fcfa: a.caution,
    km_inclus_jour: a.km_inclus,
    chauffeur_mode: a.chauffeur_mode,
    chauffeur_prix_jour_fcfa: a.chauffeur_mode === "non" ? 0 : a.chauffeur_prix,
    livraison_possible: a.livraison,
    options: [...new Set(a.options)],
    ville_id: a.ville,
    zone_id: a.zone || null,
    lieu_recuperation: a.lieu,
    mode_reservation: a.mode_reservation,
    politique_annulation_id: a.politique,
    statut: "en_attente",
  };

  let slug = actuel?.slug;
  let erreur;
  if (actuel) {
    ({ error: erreur } = await sb.from("vehicules").update(ligne).eq("id", actuel.id));
  } else {
    // Slug lisible + suffixe aléatoire (unique) ; un second essai si le hasard tombe sur un slug pris
    for (let essai = 0; essai < 2; essai++) {
      slug = `${slugifier(`${a.marque} ${a.modele} ${a.annee}`)}-${Math.random().toString(36).slice(2, 7)}`;
      ({ error: erreur } = await sb.from("vehicules").insert({ ...ligne, slug, proprietaire_id: moi.id }));
      if (erreur?.code !== "23505") break;
    }
  }
  if (erreur) {
    if (["22023", "42501"].includes(erreur.code)) return { ok: false, message: erreur.message };
    console.error("annonce", erreur.code, erreur.message);
    return { ok: false, message: "Une erreur est survenue. Réessayez dans un instant." };
  }
  updateTag("donnees"); // une annonce publiée qui repasse en attente quitte le catalogue tout de suite
  revalidatePath("/espace");
  return { ok: true, slug, message: actuel ? "Modifications envoyées : l’annonce repasse en validation par AUTOZEN." : "Annonce envoyée : AUTOZEN la vérifie avant de la publier." };
}
