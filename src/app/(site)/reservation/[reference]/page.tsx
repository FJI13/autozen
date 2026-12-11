import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suivi, type ReservationSuivie } from "@/components/reservation/suivi";
import { lireFiche } from "@/lib/fiche";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ma réservation", robots: { index: false } };
type Params = { params: Promise<{ reference: string }> };

// Suivi d'une réservation (étapes 3 et 4 de la maquette) d'après son VRAI statut en base.
// RLS : le client ne lit que ses propres réservations (sinon 404).
async function Contenu({ params }: Params) {
  const { reference } = await params;
  const sb = await createClient();
  const { data: r } = await sb.from("reservations")
    .select("reference,debut,fin,heure_depart,heure_retour,statut,paiement,moyen_paiement,motif_refus,expire_le,montant_total_fcfa,details_prix,livraison,vehicules(slug)")
    .eq("reference", decodeURIComponent(reference)).maybeSingle();
  if (!r) notFound();
  const slug = (r.vehicules as unknown as { slug: string } | null)?.slug;
  const v = slug ? await lireFiche(slug) : null;
  if (!v) notFound();
  const details = (r.details_prix ?? {}) as { lignes?: { libelle: string; montant: number }[]; caution?: number };
  const suivie: ReservationSuivie = {
    reference: r.reference, debut: String(r.debut).slice(0, 10), fin: String(r.fin).slice(0, 10),
    heureDepart: String(r.heure_depart ?? "").slice(0, 5), heureRetour: String(r.heure_retour ?? "").slice(0, 5),
    statut: r.statut, paiement: r.paiement, moyen: r.moyen_paiement, motifRefus: r.motif_refus, expire: r.expire_le,
    total: r.montant_total_fcfa, lignes: details.lignes ?? [], caution: details.caution ?? v.caution,
  };
  return <Suivi r={suivie} v={v} />;
}

export default function PageSuivi(props: Params) {
  return <Suspense fallback={<div style={{ minHeight: "100vh" }} />}><Contenu {...props} /></Suspense>;
}
