import { Suspense } from "react";
import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { FormProprietaire, type VilleZones } from "@/components/compte/formulaires";
import { createPublicClient } from "@/lib/supabase/public";
import "@/components/compte/acces.css";

export const metadata: Metadata = { title: "Devenir propriétaire", description: "Proposez votre véhicule à la location sur AUTOZEN." };

// Villes actives et leurs communes (listes de la base : l'action serveur revérifie la ville et la commune)
async function lireVilles(): Promise<VilleZones[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("donnees");
  const sb = createPublicClient();
  const [villes, zones] = await Promise.all([
    sb.from("villes").select("id,nom").eq("active", true).order("ordre"),
    sb.from("zones").select("id,nom,ville_id").order("ordre"),
  ]);
  return (villes.data ?? []).map((v) => ({ id: v.id, nom: v.nom, zones: (zones.data ?? []).filter((z) => z.ville_id === v.id).map((z) => ({ id: z.id, nom: z.nom })) }));
}

export default async function PageInscriptionProprietaire() {
  const villes = await lireVilles();
  return (
    <div className="az-acces">
      <div className="carte cream" data-theme="jour">
        <div><p className="kick">Je propose ma voiture</p><h1 className="h2">Devenir propriétaire</h1>
          <p className="az-aide" style={{ marginTop: 8 }}>Publiez vos véhicules, acceptez les demandes et recevez 85 % de chaque location.</p></div>
        <Suspense><FormProprietaire villes={villes} /></Suspense>
      </div>
    </div>
  );
}
