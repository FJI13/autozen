import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CalendrierVehicule } from "@/components/espace/calendrier-vehicule";
import { createClient } from "@/lib/supabase/server";
import "@/components/compte/compte.css";

export const metadata: Metadata = { title: "Calendrier de mes véhicules", robots: { index: false } };

const STATUTS_VUS = ["en_attente_proprietaire", "en_attente_paiement", "confirmee", "en_cours", "terminee"];

// Calendrier d'un véhicule du propriétaire (logique de l'archive, habillage v2) : réservations en lecture seule,
// indisponibilités ajoutées / supprimées. Tout passe par la RLS (ses véhicules, ses réservations, ses indisponibilités).
async function Calendrier({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  await connection();
  const { v } = await searchParams;
  const sb = await createClient();
  const { data: profils } = await sb.rpc("mon_profil_proprietaire");
  const moi = profils?.[0];
  if (!moi) redirect("/espace");
  const { data: vehicules } = await sb.from("vehicules").select("id, slug, marque, modele, annee").eq("proprietaire_id", moi.id).order("cree_le");
  if (!vehicules?.length) redirect("/espace");
  const choisi = vehicules.find((x) => x.slug === v) ?? vehicules[0];

  const aujourdhui = new Date().toISOString().slice(0, 10); // Abidjan = UTC
  const depuis = new Date(Date.parse(aujourdhui) - 62 * 86_400_000).toISOString().slice(0, 10);
  const [{ data: resas }, { data: indispos }] = await Promise.all([
    sb.from("reservations").select("reference, debut, fin, statut, clients(nom_affiche)")
      .eq("vehicule_id", choisi.id).in("statut", STATUTS_VUS).gte("fin", depuis).order("debut"),
    sb.from("indisponibilites").select("id, debut, fin, motif").eq("vehicule_id", choisi.id).gte("fin", depuis).order("debut"),
  ]);

  return (
    <>
      <div><p className="kick">Calendrier</p><h1 className="h1">{choisi.marque} {choisi.modele}</h1></div>
      <p className="m" style={{ maxWidth: 720, margin: 0 }}>
        Bloquez les jours où le véhicule n&apos;est pas disponible (entretien, usage personnel) : les clients ne pourront pas le réserver sur ces dates.
      </p>
      {vehicules.length > 1 && (
        <nav aria-label="Choisir un véhicule" className="cal-vehs">
          {vehicules.map((x) => (
            <Link key={x.id} href={`/espace/calendrier?v=${x.slug}`} aria-current={x.id === choisi.id ? "page" : undefined}>
              {x.marque} {x.modele} {x.annee}
            </Link>
          ))}
        </nav>
      )}
      <CalendrierVehicule
        key={choisi.id}
        vehicule={choisi.id}
        aujourdhui={aujourdhui}
        reservations={(resas ?? []).map((r) => ({ reference: r.reference, debut: String(r.debut), fin: String(r.fin), statut: r.statut, client: r.clients?.nom_affiche ?? null }))}
        indisponibilites={(indispos ?? []).map((i) => ({ id: i.id, debut: String(i.debut), fin: String(i.fin), motif: i.motif }))}
      />
    </>
  );
}

export default function Page({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  return (
    <div className="az-cpt">
      <div style={{ padding: "32px 5vw 96px", display: "flex", flexDirection: "column", gap: 20 }}>
        <Link href="/espace" className="lnk" style={{ color: "#CFC8BA", alignSelf: "flex-start" }}>← Mon espace</Link>
        <Suspense fallback={<p className="m">Chargement…</p>}><Calendrier searchParams={searchParams} /></Suspense>
      </div>
    </div>
  );
}
