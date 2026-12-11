import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Administration, type DonneesAdmin } from "@/components/admin/admin";
import { cadrageVehicule, urlPhoto } from "@/lib/photos";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Administration", robots: { index: false } };

// Administration v2 (maquette v2-admin-v1). Page protégée (proxy.ts) ET réservée au rôle admin (vérifié ici, et
// chaque action est revérifiée en base par exiger_admin). Toutes les lectures passent par la RLS (politiques est_admin).
async function Contenu() {
  await connection();
  const sb = await createClient();
  const { data: role } = await sb.rpc("mon_role");
  if (role !== "admin") redirect(role === "proprietaire" ? "/espace" : role === "client" ? "/compte" : "/connexion?suite=%2Fadmin");

  const [vehs, resas, vers, proprios, pieces, litiges, evts, villes, zones, promos, journal] = await Promise.all([
    sb.from("vehicules").select("id,slug,marque,modele,annee,statut,motif_refus,categorie_id,transmission,places,prix_jour_fcfa,prix_semaine_fcfa,caution_fcfa,lieu_recuperation,photo_principale,proprietaire_id,ville_id,zone_id,mis_en_ligne_le,cree_le").order("cree_le", { ascending: false }),
    sb.from("reservations").select("id,reference,statut,paiement,moyen_paiement,montant_total_fcfa,commission_fcfa,versement_proprietaire_fcfa,remboursement_pourcent,vehicule_id,proprietaire_id,debut,fin,jours,avec_chauffeur,note,clients(nom_affiche)").order("debut"),
    sb.from("versements").select("id,proprietaire_id,statut,montant_fcfa,reservations,reference_virement,cree_le,verse_le").order("cree_le", { ascending: false }),
    sb.from("proprietaires").select("id,nom,type,ville_id,statut_verification,membre_depuis"),
    sb.from("justificatifs").select("id,proprietaire_id,type,nom_fichier,chemin,statut,cree_le").order("cree_le"),
    sb.from("litiges").select("id,motif,ouvert_par,ouvert_le,statut,decision,remboursement_pourcent,resolu_le,reservation_id,reservations(reference)").order("ouvert_le", { ascending: false }),
    sb.from("evenements").select("id,contact_nom,type,date_evenement,nombre_vehicules").eq("statut", "nouvelle").order("date_evenement"),
    sb.from("villes").select("id,nom"),
    sb.from("zones").select("id,nom"),
    sb.from("codes_promo").select("code,remise_pourcent,condition,actif").order("code"),
    sb.from("journal_admin").select("id,action,cible_type,motif,cree_le").order("id", { ascending: false }).limit(100),
  ]);
  const erreur = [vehs, resas, vers, proprios, pieces, litiges, evts, villes, zones, promos, journal].find((r) => r.error)?.error;
  if (erreur) throw new Error(`Lecture de l'administration impossible : ${erreur.message}`);

  // Liens de lecture temporaires (10 min) pour les justificatifs des comptes à vérifier (bucket privé)
  const aVerifier = new Set((proprios.data ?? []).filter((p) => p.statut_verification === "en_attente").map((p) => p.id));
  const piecesAVoir = (pieces.data ?? []).filter((j) => aVerifier.has(j.proprietaire_id));
  const { data: liens } = piecesAVoir.length ? await sb.storage.from("justificatifs").createSignedUrls(piecesAVoir.map((j) => j.chemin), 600) : { data: [] };
  const nomVille = new Map((villes.data ?? []).map((v) => [v.id, v.nom]));
  const nomZone = new Map((zones.data ?? []).map((z) => [z.id, z.nom]));

  const d: DonneesAdmin = {
    vehicules: (vehs.data ?? []).map((v) => ({
      id: v.id, slug: v.slug, nom: `${v.marque} ${v.modele} ${v.annee}`, statut: v.statut, motif: v.motif_refus, prixJour: v.prix_jour_fcfa, prixSemaine: v.prix_semaine_fcfa, caution: v.caution_fcfa, proprietaire: v.proprietaire_id,
      details: `${v.categorie_id} · ${v.transmission === "manuelle" ? "Manuelle" : "Automatique"} · ${v.places} places`, recuperation: v.lieu_recuperation,
      photo: urlPhoto(v.photo_principale), cadrage: cadrageVehicule({ marque: v.marque, modele: v.modele, photo_principale: v.photo_principale }),
      lieu: [v.zone_id && nomZone.get(v.zone_id), nomVille.get(v.ville_id)].filter(Boolean).join(", "), soumise: (v.mis_en_ligne_le ?? v.cree_le) as string,
    })),
    reservations: (resas.data ?? []).map((r) => ({ id: r.id, reference: r.reference, statut: r.statut, paiement: r.paiement, moyen: r.moyen_paiement, total: r.montant_total_fcfa, commission: r.commission_fcfa, net: r.versement_proprietaire_fcfa, rembourse: r.remboursement_pourcent,
      vehicule: r.vehicule_id, proprietaire: r.proprietaire_id, client: r.clients?.nom_affiche ?? "Client", debut: String(r.debut).slice(0, 10), fin: String(r.fin).slice(0, 10), jours: r.jours ?? 0, chauffeur: !!r.avec_chauffeur, note: r.note })),
    versements: (vers.data ?? []).map((v) => ({ id: v.id, proprietaire: v.proprietaire_id, statut: v.statut, montant: v.montant_fcfa, reservations: v.reservations, reference: v.reference_virement, demande: v.cree_le, verse: v.verse_le })),
    promos: (promos.data ?? []).map((c) => ({ code: c.code, remise: c.remise_pourcent, condition: c.condition ?? "", actif: c.actif })),
    journal: (journal.data ?? []).map((j) => ({ id: j.id, action: j.action, cible: j.cible_type, motif: j.motif, le: j.cree_le })),
    proprietaires: (proprios.data ?? []).map((p) => ({
      id: p.id, nom: p.nom, type: p.type, ville: (p.ville_id && nomVille.get(p.ville_id)) || "Non précisée", statut: p.statut_verification, depuis: p.membre_depuis,
      pieces: (pieces.data ?? []).filter((j) => j.proprietaire_id === p.id).map((j) => ({ id: j.id, type: j.type, nom: j.nom_fichier, statut: j.statut, lien: liens?.find((l) => l.path === j.chemin)?.signedUrl ?? null })),
    })),
    litiges: (litiges.data ?? []).map((l) => ({ id: l.id, motif: l.motif, par: l.ouvert_par, le: l.ouvert_le, reference: l.reservations?.reference ?? "", reservation: l.reservation_id, statut: l.statut, decision: l.decision, rembourse: l.remboursement_pourcent, resolu: l.resolu_le })),
    evenements: (evts.data ?? []).map((e) => ({ id: e.id, contact: e.contact_nom, type: e.type, date: e.date_evenement, vehicules: e.nombre_vehicules })),
  };
  return <Administration d={d} />;
}

export default function PageAdmin() {
  return <Suspense fallback={<div style={{ minHeight: "100vh" }} />}><Contenu /></Suspense>;
}
