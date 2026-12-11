"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { CheckCircle } from "@phosphor-icons/react";
import { demanderDevis, type EtatDevis } from "@/lib/evenements/actions";

const TYPES = [["mariage", "Mariage"], ["anniversaire", "Anniversaire"], ["entreprise", "Entreprise"], ["tournage", "Tournage"], ["autre", "Autre"]];

/** Formulaire de devis d'événement : pas de paiement en ligne, l'équipe AUTOZEN rappelle avec un devis. */
export function FormulaireDevis() {
  // Date minimale = aujourd'hui à Abidjan (calculée dans le navigateur : la page reste statique)
  const [min, setMin] = useState<string>();
  useEffect(() => { setMin(new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Abidjan" }).format(new Date())); }, []);
  const [etat, envoyer, enCours] = useActionState<EtatDevis, FormData>(demanderDevis, { ok: false });
  const carte = useRef<HTMLDivElement>(null);
  const v = etat.valeurs ?? {};
  const err = etat.champs ?? {};

  // Après l'envoi ou une erreur, on ramène le regard sur le message (et le focus sur le premier champ en erreur)
  useEffect(() => {
    if (etat.ok) { carte.current?.focus(); return; }
    const premier = Object.keys(etat.champs ?? {})[0];
    if (premier) document.getElementById(`dv-${premier}`)?.focus();
  }, [etat]);

  if (etat.ok) {
    return (
      <div className="carte envoye" ref={carte} tabIndex={-1} role="status">
        <CheckCircle weight="fill" aria-hidden />
        <h2>Demande envoyée</h2>
        <p>L&apos;équipe AUTOZEN vous rappelle avec un devis.{etat.reference ? <> Votre référence : <b>{etat.reference}</b>.</> : null}</p>
        <Link className="btn-o" href="/vehicules">Voir le catalogue en attendant</Link>
      </div>
    );
  }

  const champ = (nom: string) => ({
    id: `dv-${nom}`, name: nom, defaultValue: v[nom], "aria-invalid": err[nom] ? true : undefined,
    "aria-describedby": err[nom] ? `dv-${nom}-err` : undefined,
  });
  const erreur = (nom: string) => err[nom] ? <small className="err" id={`dv-${nom}-err`}>{err[nom]}</small> : null;

  return (
    <div className="carte" ref={carte}>
      <h2>Demander un devis</h2>
      <p className="aide">Gratuit et sans engagement. Pas de paiement en ligne : le devis est préparé par l&apos;équipe AUTOZEN.</p>
      {etat.message && <p className="alerte" role="alert">{etat.message}</p>}
      <form action={envoyer} noValidate key={JSON.stringify(v)}>
        <div className="champs">
          <label className="fld"><small>Nom du contact</small><input className="inp" autoComplete="name" required maxLength={80} {...champ("nom")} />{erreur("nom")}</label>
          <label className="fld"><small>Téléphone</small><input className="inp" type="tel" inputMode="tel" autoComplete="tel" placeholder="07 07 07 07 07" required {...champ("telephone")} />{erreur("telephone")}</label>
          <label className="fld"><small>Type d&apos;événement</small>
            <select className="inp" required {...champ("type")} defaultValue={v.type ?? ""}>
              <option value="" disabled>Choisir</option>
              {TYPES.map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}
            </select>{erreur("type")}</label>
          <label className="fld"><small>Date</small><input className="inp" type="date" min={min} required {...champ("date")} />{erreur("date")}</label>
          <label className="fld"><small>Ville ou lieu</small><input className="inp" required maxLength={160} placeholder="Abidjan, Cocody" {...champ("ville")} />{erreur("ville")}</label>
          <label className="fld"><small>Nombre de véhicules (1 à 50)</small><input className="inp" type="number" min={1} max={50} inputMode="numeric" required {...champ("nombre")} defaultValue={v.nombre ?? "1"} />{erreur("nombre")}</label>
          <fieldset className="fld large" style={{ border: 0, padding: 0, margin: 0 }} aria-describedby={err.chauffeur ? "dv-chauffeur-err" : undefined}>
            <legend style={{ fontSize: 12, fontWeight: 700, color: "#6B655A", marginBottom: 6 }}>Avec chauffeur</legend>
            <div className="seg">
              <label><input type="radio" name="chauffeur" value="oui" id="dv-chauffeur" defaultChecked={(v.chauffeur ?? "oui") === "oui"} />Oui</label>
              <label><input type="radio" name="chauffeur" value="non" defaultChecked={v.chauffeur === "non"} />Non</label>
            </div>{erreur("chauffeur")}
          </fieldset>
          <label className="fld large"><small>Message (facultatif)</small><textarea className="inp" maxLength={900} placeholder="Horaires, trajets, couleur souhaitée…" {...champ("message")} />{erreur("message")}</label>
        </div>
        <button className="btn full" type="submit" disabled={enCours} style={{ marginTop: 20 }}>{enCours ? "Envoi…" : "Envoyer ma demande"}</button>
      </form>
    </div>
  );
}
