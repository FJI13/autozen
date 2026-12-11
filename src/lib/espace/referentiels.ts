import "server-only";
import { redirect } from "next/navigation";
import type { Referentiels } from "@/components/espace/formulaire-annonce";
import { createClient } from "@/lib/supabase/server";

/** Propriétaire connecté (sinon renvoi) + listes du formulaire d'annonce. À appeler sous <Suspense>. */
export async function chargerFormulaire() {
  const sb = await createClient();
  const { data: role } = await sb.rpc("mon_role");
  if (role !== "proprietaire") redirect(role === "admin" ? "/admin" : "/");
  const { data: profils } = await sb.rpc("mon_profil_proprietaire"); // migration 28 : plus de lecture par user_id
  const moi = profils?.[0];
  if (!moi) redirect("/compte");
  const [categories, equipements, options, politiques, villes, zones] = await Promise.all([
    sb.from("categories").select("id, nom, km_inclus_jour, chauffeur_impose").order("ordre"),
    sb.from("equipements").select("id, nom").order("nom"),
    sb.from("options").select("id, nom, prix_fcfa, unite").order("nom"),
    sb.from("politiques_annulation").select("id, nom, resume"),
    sb.from("villes").select("id, nom").eq("active", true).order("ordre"),
    sb.from("zones").select("id, nom, ville_id").order("ordre"),
  ]);
  const ordre = ["flexible", "moderee", "stricte"];
  const referentiels: Referentiels = {
    categories: categories.data ?? [],
    equipements: equipements.data ?? [],
    options: options.data ?? [],
    politiques: (politiques.data ?? []).sort((a, b) => ordre.indexOf(a.id) - ordre.indexOf(b.id)),
    villes: villes.data ?? [],
    zones: zones.data ?? [],
  };
  return { sb, moi, referentiels };
}
