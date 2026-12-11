import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Reserver } from "@/components/reservation/reserver";
import { lireFiche } from "@/lib/fiche";
import { estimer, type Choix } from "@/lib/reservation/actions";
import { createClient } from "@/lib/supabase/server";
import { datesParDefaut } from "@/lib/location";

export const metadata: Metadata = { title: "Réserver", robots: { index: false } };

type Params = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> };

// Page protégée par proxy.ts (compte obligatoire). Le prix vient de la base (calculer_prix), jamais du navigateur.
async function Contenu({ params, searchParams }: Params) {
  await connection(); // page toujours dynamique (dates par défaut, session)
  const { slug } = await params;
  const q = await searchParams;
  const v = await lireFiche(slug);
  if (!v) notFound();

  const sb = await createClient();
  const { data: claims } = await sb.auth.getClaims();
  if (!claims?.claims.sub) redirect(`/connexion?suite=${encodeURIComponent(`/reserver/${slug}`)}`);
  const { data: client } = await sb.from("clients").select("nom_affiche,telephone,date_naissance,permis_depuis").eq("user_id", claims.claims.sub).maybeSingle();

  const defaut = datesParDefaut();
  const livraison = q.livraison === "domicile" ? "meme_commune" : q.livraison === "aeroport" ? "aeroport" : "";
  const choix: Choix = {
    vehicule: v.id, debut: q.debut ?? defaut.debut, fin: q.fin ?? defaut.fin, heureDepart: "09:00", heureRetour: "18:00",
    chauffeur: v.chauffeur.mode === "obligatoire" || (v.chauffeur.mode === "optionnel" && q.chauffeur === "1"), horsAbidjan: false,
    options: (q.options ?? "").split(",").filter((o) => v.options.some((x) => x.id === o)), livraison, adresse: "", recuperation: false, code: "",
  };
  const estimation = client ? await estimer(choix) : null;
  return (
    <Reserver
      v={v}
      choixInitial={choix}
      estimation={estimation}
      client={client ? { nom: client.nom_affiche, telephone: client.telephone, naissance: client.date_naissance, permis: client.permis_depuis } : null}
    />
  );
}

export default function PageReserver(props: Params) {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh" }} />}>
      <Contenu {...props} />
    </Suspense>
  );
}
