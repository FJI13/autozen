"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useTransition, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Clock, Heart, Lightning, MapPin, Star } from "@phosphor-icons/react";
import type { VehiculeCatalogue } from "@/lib/catalogue";
import { fcfa, prixLocation } from "@/lib/location";
import { styleCadrage } from "@/lib/photos";
import { basculerFavori } from "@/lib/compte/client";

/** Carte véhicule des maquettes v2 (.vc) : lien sur le nom qui couvre toute la carte, favori par-dessus. */
export function CarteVehicule({ v, jours, lien, favoriInitial = false }: { v: VehiculeCatalogue; jours: number; lien: string; favoriInitial?: boolean }) {
  const [favori, setFavori] = useState(favoriInitial);
  useEffect(() => { setFavori(favoriInitial); }, [favoriInitial]); // le catalogue (statique) apprend les favoris après le chargement
  const [, demarrer] = useTransition();
  const router = useRouter();
  const chemin = usePathname();
  // Favori enregistré en base (table favoris, RLS) ; sans compte, on propose de se connecter
  const basculer = () => {
    const avant = favori;
    setFavori(!avant);
    demarrer(async () => {
      const r = await basculerFavori(v.id);
      if (r.ok) { setFavori(!!r.favori); return; }
      setFavori(avant);
      if (r.message === "connexion") router.push(`/connexion?suite=${encodeURIComponent(chemin)}`);
    });
  };
  return (
    <article className="vc" data-id={v.id}>
      <div className="vph">
        <Image src={v.photo} alt="" fill sizes="(max-width: 760px) 100vw, (max-width: 1100px) 40vw, 28vw" style={styleCadrage(v.cadrage)} />
        <span className={`pill${v.instantanee ? " ink" : ""}`}>
          {v.instantanee ? <Lightning aria-hidden /> : <Clock aria-hidden />}{v.instantanee ? "Instantanée" : "Sur demande"}
        </span>
        <button className="fav" type="button" aria-label={favori ? "Retirer des favoris" : "Ajouter aux favoris"} aria-pressed={favori} onClick={basculer}>
          <span><Heart weight={favori ? "fill" : "regular"} aria-hidden /></span>
        </button>
      </div>
      <div className="vb">
        <div className="vt">
          <b><Link href={lien}>{v.nom}</Link></b>
          {v.avis ? <span><Star weight="fill" aria-hidden />{String(v.note).replace(".", ",")} <em>({v.avis})</em></span> : <span><em>Nouveau</em></span>}
        </div>
        <div className="vm">{v.annee} · {v.boite === "automatique" ? "Automatique" : "Manuelle"} · {v.places} places</div>
        <div className="vm"><MapPin aria-hidden />{v.lieu}</div>
        <div className="vp"><b>{fcfa(v.prixJour)} FCFA</b><span>/ jour</span></div>
        {jours > 0 && (
          <div className="vtot"><b>{fcfa(prixLocation(v, jours))} FCFA</b> pour {jours} jour{jours > 1 ? "s" : ""}, caution {fcfa(v.caution)} FCFA à part</div>
        )}
      </div>
    </article>
  );
}
