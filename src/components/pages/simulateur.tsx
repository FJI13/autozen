"use client";

import { useState } from "react";
import { fcfa } from "@/lib/format";

/** Simulateur de revenu propriétaire : prix par jour × jours loués par mois × part propriétaire (indicatif). */
export function Simulateur({ part }: { part: number }) {
  const [prix, setPrix] = useState(30000);
  const [jours, setJours] = useState(10);
  const revenu = Math.round((prix * jours * part) / 100);
  return (
    <div className="carte" data-rv>
      <h2>Estimez votre revenu</h2>
      <label className="fld">
        <span className="ligne"><span>Prix par jour</span><b>{fcfa(prix)} FCFA</b></span>
        <input className="rng" type="range" min={10000} max={300000} step={5000} value={prix} onChange={(e) => setPrix(+e.target.value)} aria-valuetext={`${fcfa(prix)} FCFA par jour`} />
      </label>
      <label className="fld">
        <span className="ligne"><span>Jours loués par mois</span><b>{jours} jour{jours > 1 ? "s" : ""}</b></span>
        <input className="rng" type="range" min={1} max={30} step={1} value={jours} onChange={(e) => setJours(+e.target.value)} aria-valuetext={`${jours} jours`} />
      </label>
      <div className="ligne"><span>Location payée par les clients</span><b>{fcfa(prix * jours)} FCFA</b></div>
      <div className="total" aria-live="polite">
        <small>Votre revenu estimé par mois ({part} %)</small>
        <b>{fcfa(revenu)} FCFA</b>
        <small>Estimation indicative : votre revenu dépend des demandes acceptées.</small>
      </div>
    </div>
  );
}
