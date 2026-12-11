import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { EspaceClient, type ResaCompte } from "@/components/compte/espace-client";
import { lireCatalogue } from "@/lib/catalogue";
import { cadrageVehicule, urlPhoto } from "@/lib/photos";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mon compte", robots: { index: false } };

// Compte client (maquette v2-compte-v1). Page protégée (proxy.ts) ; toutes les lectures passent par la RLS :
// le client ne voit que SES réservations, SES favoris et SON profil.
async function Contenu() {
  await connection();
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) redirect("/connexion?suite=%2Fcompte");
  const { data: client } = await sb.from("clients").select("id,prenom,nom,nom_affiche,telephone,commune").eq("user_id", u.user.id).maybeSingle();
  if (!client) {
    const { data: role } = await sb.rpc("mon_role");
    redirect(role === "proprietaire" ? "/espace" : role === "admin" ? "/admin" : "/");
  }

  const [resa, favs, cat, mesAvis, litiges] = await Promise.all([
    sb.from("reservations").select("id,reference,debut,fin,jours,statut,paiement,moyen_paiement,montant_total_fcfa,avec_chauffeur,annulee_par,remboursement_pourcent,expire_le,vehicule_id")
      .eq("client_id", client.id).order("debut", { ascending: false }),
    sb.from("favoris").select("vehicule_id").eq("client_id", client.id),
    lireCatalogue(),
    sb.from("avis").select("reservation_id").eq("client_id", client.id),
    sb.from("litiges").select("reservation_id,statut,decision,remboursement_pourcent").order("ouvert_le"), // RLS : seulement ses litiges
  ]);
  const litigeOuvert = new Set((litiges.data ?? []).filter((l) => l.statut === "ouvert").map((l) => l.reservation_id));
  const decisions = new Map((litiges.data ?? []).filter((l) => l.statut === "resolu").map((l) => [l.reservation_id, `${l.remboursement_pourcent ?? 0} % remboursés · ${l.decision ?? ""}`]));
  const avisDonnes = new Set((mesAvis.data ?? []).map((a) => a.reservation_id));
  // Les véhicules viennent du catalogue public (photo, cadrage, lieu) ; un véhicule retiré du catalogue reste lisible ici
  const parId = new Map(cat.vehicules.map((v) => [v.id, v]));
  const manquants = [...new Set((resa.data ?? []).map((r) => r.vehicule_id).filter((id) => !parId.has(id)))];
  const autres = manquants.length ? (await sb.from("vehicules").select("id,marque,modele,annee,photo_principale,caution_fcfa").in("id", manquants)).data ?? [] : [];
  const { data: proprios } = await sb.from("catalogue").select("id,proprietaire_nom");

  const reservations: ResaCompte[] = (resa.data ?? []).map((r) => {
    const v = parId.get(r.vehicule_id), o = autres.find((x) => x.id === r.vehicule_id);
    return {
      reference: r.reference, debut: String(r.debut).slice(0, 10), fin: String(r.fin).slice(0, 10), jours: r.jours ?? 0,
      statut: r.statut, paiement: r.paiement, moyen: r.moyen_paiement, total: r.montant_total_fcfa, chauffeur: !!r.avec_chauffeur,
      annuleePar: r.annulee_par, rembourse: r.remboursement_pourcent, expire: r.expire_le, avis: avisDonnes.has(r.id), id: r.id, litige: litigeOuvert.has(r.id), decisionLitige: decisions.get(r.id) ?? null,
      vehicule: v ? `${v.nom} ${v.annee}` : o ? `${o.marque} ${o.modele} ${o.annee}` : "Véhicule retiré", slug: v?.slug ?? null,
      lieu: v?.lieu ?? "", caution: v?.caution ?? o?.caution_fcfa ?? 0,
      proprietaire: (proprios ?? []).find((p) => p.id === r.vehicule_id)?.proprietaire_nom ?? "le propriétaire",
      photo: v?.photo ?? (o?.photo_principale ? urlPhoto(o.photo_principale) : "/photos/photo-09-cles-tendues.jpg"),
      cadrage: v?.cadrage ?? (o ? cadrageVehicule({ marque: o.marque, modele: o.modele, photo_principale: o.photo_principale }) : { position: "50% 50%", zoom: 1 }),
    };
  });
  const favoris = (favs.data ?? []).map((f) => parId.get(f.vehicule_id)).filter((v): v is NonNullable<typeof v> => !!v);
  const [prenom = "", ...reste] = client.nom_affiche.split(" ");

  return (
    <EspaceClient
      profil={{ prenom: client.prenom ?? prenom, nom: client.nom ?? "", nomInitiale: reste.join(" "), telephone: (client.telephone ?? "").replace(/^\+225/, ""), email: u.user.email ?? "", commune: client.commune }}
      reservations={reservations}
      favoris={favoris}
    />
  );
}

export default function PageCompte() {
  return <Suspense fallback={<div style={{ minHeight: "100vh" }} />}><Contenu /></Suspense>;
}
