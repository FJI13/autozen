"use server";

import { headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  champsEnErreur,
  connexionSchema,
  motDePasseSchema,
  inscriptionClientSchema,
  inscriptionProprietaireSchema,
  suiteSure,
  telephoneNormalise,
  type Resultat,
} from "./schema";

const INVALIDE = "Vérifiez les champs en rouge.";
const TROP = "Trop de tentatives. Réessayez dans quelques minutes.";
/** Même réponse que l'e-mail OU le numéro soit déjà pris, sans désigner le champ : le formulaire ne dit pas
 *  quelle donnée a un compte (limite l'énumération des comptes, avec la limite de 5 inscriptions par heure et par IP). */
const DEJA_PRIS: Resultat = {
  ok: false,
  message: "Impossible de créer un compte avec ces informations. Si vous avez déjà un compte, connectez-vous.",
};

/** Limites anti-robots, comptées en base (migration 4). Chaque règle : [clé, maximum, fenêtre en secondes]. */
async function permis(regles: [string, number, number][]) {
  const sb = createAdminClient();
  for (const [cle, max, fenetre] of regles) {
    const { data, error } = await sb.rpc("tentative_permise", { p_cle: cle, p_max: max, p_fenetre: fenetre });
    if (error) console.error("limite", error.message); // en cas de panne du compteur, on ne bloque pas les vrais clients
    else if (data === false) return false;
  }
  return true;
}
async function ip() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "inconnue";
}
const OUPS = "Une erreur est survenue. Réessayez dans un instant.";

/** Une coupure réseau vers Supabase ne doit pas faire planter la page : on renvoie un message et la saisie.
 *  `unstable_rethrow` laisse passer la redirection de fin d'inscription (elle passe par une exception). */
async function sansPlantage(f: FormData, brut: (f: FormData) => Promise<Resultat>): Promise<Resultat> {
  try {
    return await brut(f);
  } catch (e) {
    unstable_rethrow(e);
    console.error("inscription", e);
    return { ok: false, message: OUPS };
  }
}
const lire = (f: FormData) => Object.fromEntries(f.entries());
// React 19 vide le formulaire après l'action : on renvoie ce qui a été saisi (sauf le mot de passe)
const saisies = (f: FormData) =>
  Object.fromEntries([...f.entries()].filter(([k, v]) => k !== "motDePasse" && typeof v === "string")) as Record<string, string>;

async function telephoneDejaPris(tel: string) {
  const sb = createAdminClient();
  const [c, p] = await Promise.all([
    sb.from("clients").select("id").eq("telephone", tel).limit(1),
    sb.from("proprietaires").select("id").eq("telephone", tel).limit(1),
  ]);
  return !!(c.data?.length || p.data?.length);
}

/** Crée le compte Auth (inscriptions publiques fermées : seul le serveur peut le faire). */
async function creerCompte(email: string, motDePasse: string, role: "client" | "proprietaire"): Promise<{ id?: string; erreur?: Resultat }> {
  const { data, error } = await createAdminClient().auth.admin.createUser({
    email,
    password: motDePasse,
    email_confirm: true, // pas de confirmation d'e-mail au lancement (DECISIONS.md « Lot 3 »)
    user_metadata: { role },
  });
  if (error || !data.user) {
    if (error?.code === "email_exists") return { erreur: DEJA_PRIS };
    if (error?.code === "weak_password") return { erreur: { ok: false, message: INVALIDE, champs: { motDePasse: "Mot de passe trop faible." } } };
    console.error("inscription", error?.code, error?.message);
    return { erreur: { ok: false, message: OUPS } };
  }
  return { id: data.user.id };
}

async function ouvrirSession(email: string, motDePasse: string) {
  const { error } = await (await createClient()).auth.signInWithPassword({ email, password: motDePasse });
  return !error;
}

/* Connexion · déconnexion ---------------------------------------------------- */

export async function connecter(_: Resultat | null, f: FormData): Promise<Resultat> {
  const r = await connecterBrut(f);
  return r.ok ? r : { ...r, valeurs: saisies(f) };
}

async function connecterBrut(f: FormData): Promise<Resultat> {
  const a = connexionSchema.safeParse(lire(f));
  if (!a.success) return { ok: false, message: INVALIDE, champs: champsEnErreur(a.error) };
  if (!(await permis([
    [`connexion:ip:${await ip()}`, 10, 900], // 10 essais par 15 min depuis une même adresse IP
    [`connexion:ip-jour:${await ip()}`, 50, 86_400], // et 50 par jour
    [`connexion:email:${a.data.email.toLowerCase()}`, 5, 900], // 5 essais par 15 min sur un même compte
    [`connexion:email-jour:${a.data.email.toLowerCase()}`, 20, 86_400], // et 20 par jour, même en changeant d'IP
  ]))) return { ok: false, message: TROP };
  const sb = await createClient();
  const { error } = await sb.auth.signInWithPassword({ email: a.data.email, password: a.data.motDePasse });
  if (error) return { ok: false, message: "E-mail ou mot de passe incorrect." };
  const suite = suiteSure(f.get("suite"));
  // Sans page demandée : l'administrateur va à son tableau de bord, le propriétaire à son espace
  if (suite === "/") {
    const role = (await sb.rpc("mon_role")).data;
    if (role === "admin") redirect("/admin");
    if (role === "proprietaire") redirect("/espace");
  }
  redirect(suite);
}

export async function deconnecter() {
  await (await createClient()).auth.signOut();
  redirect("/connexion");
}

/* Inscription client : « Je loue une voiture » -------------------------------- */

export async function inscrireClient(_: Resultat | null, f: FormData): Promise<Resultat> {
  const r = await sansPlantage(f, inscrireClientBrut);
  return r.ok ? r : { ...r, valeurs: saisies(f) };
}

async function inscrireClientBrut(f: FormData): Promise<Resultat> {
  if (f.get("site_web")) return { ok: false, message: OUPS }; // champ piège invisible (robots)
  if (!(await permis([[`inscription:ip:${await ip()}`, 5, 3600]]))) return { ok: false, message: TROP };
  const a = inscriptionClientSchema.safeParse(lire(f));
  if (!a.success) return { ok: false, message: INVALIDE, champs: champsEnErreur(a.error) };
  const v = a.data;
  const tel = telephoneNormalise(v.telephone);
  if (await telephoneDejaPris(tel)) return DEJA_PRIS;

  const { id, erreur } = await creerCompte(v.email, v.motDePasse, "client");
  if (erreur) return erreur;
  const { error } = await createAdminClient()
    .from("clients")
    .insert({ user_id: id, prenom: v.prenom, nom: v.nom, nom_affiche: `${v.prenom} ${v.nom.charAt(0).toUpperCase()}.`, telephone: tel });
  if (error) {
    await createAdminClient().auth.admin.deleteUser(id!); // pas de compte orphelin
    console.error("inscription client", error.message);
    return { ok: false, message: OUPS };
  }
  if (!(await ouvrirSession(v.email, v.motDePasse))) return { ok: false, message: "Compte créé. Connectez-vous pour continuer." };
  redirect(suiteSure(f.get("suite"))); // retour à la réservation en cours (v2)
}

/* Inscription propriétaire : « Je propose ma voiture » ------------------------ */

const sansAccents = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");
const initiales = (t: string) =>
  sansAccents(t).split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0].toUpperCase()).join("") || "AZ";

export async function inscrireProprietaire(_: Resultat | null, f: FormData): Promise<Resultat> {
  const r = await sansPlantage(f, inscrireProprietaireBrut);
  return r.ok ? r : { ...r, valeurs: saisies(f) };
}

async function inscrireProprietaireBrut(f: FormData): Promise<Resultat> {
  if (f.get("site_web")) return { ok: false, message: OUPS };
  if (!(await permis([[`inscription:ip:${await ip()}`, 5, 3600]]))) return { ok: false, message: TROP };
  const a = inscriptionProprietaireSchema.safeParse(lire(f));
  if (!a.success) return { ok: false, message: INVALIDE, champs: champsEnErreur(a.error) };
  const v = a.data;
  const tel = telephoneNormalise(v.telephone);
  if (await telephoneDejaPris(tel)) return DEJA_PRIS;

  // Ville et commune doivent exister (jamais une valeur libre du navigateur)
  const sb = createAdminClient();
  const { data: ville } = await sb.from("villes").select("id").eq("id", v.ville).eq("active", true).maybeSingle();
  if (!ville) return { ok: false, message: INVALIDE, champs: { ville: "Ville inconnue." } };
  let zone: string | null = null;
  if (v.zone) {
    const { data: z } = await sb.from("zones").select("id").eq("id", v.zone).eq("ville_id", v.ville).maybeSingle();
    if (!z) return { ok: false, message: INVALIDE, champs: { zone: "Commune inconnue pour cette ville." } };
    zone = z.id;
  }

  const nom = v.type === "agence" ? v.nom : `${v.prenom} ${v.nom}`;
  const slug = `${sansAccents(nom).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)}-${crypto.randomUUID().slice(0, 4)}`;

  const { id, erreur } = await creerCompte(v.email, v.motDePasse, "proprietaire");
  if (erreur) return erreur;
  const { error } = await sb.from("proprietaires").insert({
    user_id: id,
    slug,
    type: v.type,
    nom,
    initiales: initiales(nom),
    ville_id: v.ville,
    zone_id: zone,
    telephone: tel,
    statut_verification: "en_attente", // l'admin valide après les justificatifs
  });
  if (error) {
    await sb.auth.admin.deleteUser(id!);
    console.error("inscription propriétaire", error.message);
    return { ok: false, message: OUPS };
  }
  if (!(await ouvrirSession(v.email, v.motDePasse))) return { ok: false, message: "Compte créé. Connectez-vous pour continuer." };
  redirect("/espace");
}

/* Changement de mot de passe (connecté) ------------------------------------- */

export async function changerMotDePasse(_: Resultat | null, f: FormData): Promise<Resultat> {
  const a = motDePasseSchema.safeParse(lire(f));
  if (!a.success) return { ok: false, message: INVALIDE, champs: champsEnErreur(a.error) };
  const sb = await createClient();
  const { data } = await sb.auth.getUser();
  if (!data.user?.email) redirect("/connexion?suite=/compte");
  if (!(await permis([[`motdepasse:${data.user.id}`, 5, 900]]))) return { ok: false, message: TROP };
  // On redemande le mot de passe actuel : une session laissée ouverte ne suffit pas à le changer
  const { error: e1 } = await sb.auth.signInWithPassword({ email: data.user.email, password: a.data.actuel });
  if (e1) return { ok: false, message: INVALIDE, champs: { actuel: "Mot de passe actuel incorrect." } };
  const { error: e2 } = await sb.auth.updateUser({ password: a.data.nouveau });
  if (e2) {
    if (e2.code === "same_password") return { ok: false, message: INVALIDE, champs: { nouveau: "Choisissez un mot de passe différent de l’actuel." } };
    if (e2.code === "weak_password") return { ok: false, message: INVALIDE, champs: { nouveau: "Mot de passe trop faible." } };
    console.error("mot de passe", e2.code, e2.message);
    return { ok: false, message: OUPS };
  }
  return { ok: true, message: "Mot de passe changé." };
}
