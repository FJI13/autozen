import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { EspaceProprietaire, type ResaProprio, type VehiculeProprio } from "@/components/espace/espace-proprietaire";
import { cadrageVehicule, urlPhoto } from "@/lib/photos";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mon espace", robots: { index: false } };

// Espace propriétaire (maquette v2-proprio-v1). Page protégée (proxy.ts). Toutes les lectures passent par la RLS :
// ses réservations, les clients de ses réservations (nom affiché), ses véhicules (vue catalogue, security invoker).
// Fiche du propriétaire par mon_profil_proprietaire() (migration 28), historique des clients par historique_clients() (29).
async function Contenu() {
  await connection();
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) redirect("/connexion?suite=%2Fespace");
  const { data: profils } = await sb.rpc("mon_profil_proprietaire");
  const moi = profils?.[0];
  if (!moi) {
    const { data: role } = await sb.rpc("mon_role");
    redirect(role === "client" ? "/compte" : role === "admin" ? "/admin" : "/");
  }

  const [resa, vehs, villes, zones, plat, histo, vers] = await Promise.all([
    sb.from("reservations").select("id,paiement,reference,vehicule_id,client_id,debut,fin,jours,statut,avec_chauffeur,montant_total_fcfa,commission_fcfa,versement_proprietaire_fcfa,expire_le,cree_le")
      .eq("proprietaire_id", moi.id).order("debut", { ascending: false }),
    sb.from("catalogue").select("id,slug,marque,modele,annee,transmission,places,statut,motif_refus,prix_jour_fcfa,caution_fcfa,mode_reservation,ville_id,zone_id,lieu_recuperation,note_moyenne,nombre_avis,nombre_locations,photo_principale")
      .eq("proprietaire_id", moi.id).order("mis_en_ligne_le", { ascending: false, nullsFirst: true }),
    sb.from("villes").select("id,nom"),
    sb.from("zones").select("id,nom"),
    sb.from("plateforme").select("commission_pourcent").single(),
    sb.rpc("historique_clients"),
    sb.from("versements").select("id,montant_fcfa,statut,reference_virement,cree_le,verse_le,reservations").eq("proprietaire_id", moi.id).order("cree_le", { ascending: false }),
  ]);
  const ids = [...new Set((resa.data ?? []).map((r) => r.client_id))];
  const { data: clients } = ids.length ? await sb.from("clients").select("id,nom_affiche").in("id", ids) : { data: [] };

  const nomVille = new Map((villes.data ?? []).map((v) => [v.id, v.nom]));
  const nomZone = new Map((zones.data ?? []).map((z) => [z.id, z.nom]));
  const vehicules: VehiculeProprio[] = (vehs.data ?? []).map((v) => ({
    id: v.id!, slug: v.slug!, nom: `${v.marque} ${v.modele}`, annee: v.annee!, statut: v.statut!, motifRefus: v.motif_refus,
    boite: v.transmission === "manuelle" ? "Manuelle" : "Automatique", places: v.places!, prixJour: v.prix_jour_fcfa!, caution: v.caution_fcfa!,
    instantanee: v.mode_reservation === "instantanee", lieu: [v.zone_id && nomZone.get(v.zone_id), nomVille.get(v.ville_id!)].filter(Boolean).join(", "),
    recuperation: v.lieu_recuperation ?? "", note: v.note_moyenne, avis: v.nombre_avis ?? 0, locations: v.nombre_locations ?? 0,
    photo: urlPhoto(v.photo_principale!), cadrage: cadrageVehicule({ marque: v.marque!, modele: v.modele!, photo_principale: v.photo_principale! }),
  }));
  const nomClient = new Map((clients ?? []).map((c) => [c.id, c.nom_affiche]));
  const locs = new Map((histo.data ?? []).map((h) => [h.client_id, h.locations_terminees]));
  const reservations: ResaProprio[] = (resa.data ?? []).map((r) => ({
    id: r.id, paiement: r.paiement, reference: r.reference, vehicule: r.vehicule_id, debut: String(r.debut).slice(0, 10), fin: String(r.fin).slice(0, 10), jours: r.jours ?? 0,
    statut: r.statut, chauffeur: !!r.avec_chauffeur, total: r.montant_total_fcfa, commission: r.commission_fcfa, net: r.versement_proprietaire_fcfa,
    expire: r.expire_le, client: nomClient.get(r.client_id) ?? "Client AUTOZEN", historique: locs.get(r.client_id) ?? 0,
  }));

  // Note du propriétaire : moyenne pondérée des avis de ses véhicules (mêmes chiffres que la fiche publique)
  const nbAvis = vehicules.reduce((s, v) => s + v.avis, 0);
  const note = nbAvis ? Math.round((vehicules.reduce((s, v) => s + (v.note ?? 0) * v.avis, 0) / nbAvis) * 10) / 10 : null;
  const [prenom] = moi.type === "agence" ? [moi.nom] : moi.nom.split(" ");

  return (
    <EspaceProprietaire
      profil={{ nom: moi.nom, prenom, initiales: moi.initiales, verifie: moi.statut_verification === "verifie", statut: moi.statut_verification, taux: moi.taux_acceptation_pourcent }}
      stats={{ note, avis: nbAvis, locations: (resa.data ?? []).filter((r) => r.statut === "terminee").length }}
      commission={Number(plat.data?.commission_pourcent ?? 15)}
      reservations={reservations}
      vehicules={vehicules}
      versements={(vers.data ?? []).map((x) => ({ id: x.id, montant: x.montant_fcfa, statut: x.statut, virement: x.reference_virement, demande: x.cree_le, verse: x.verse_le, reservations: x.reservations }))}
    />
  );
}

export default function PageEspace() {
  return <Suspense fallback={<div style={{ minHeight: "100vh" }} />}><Contenu /></Suspense>;
}
