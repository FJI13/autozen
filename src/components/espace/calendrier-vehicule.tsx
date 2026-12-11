"use client";

import { useActionState, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle } from "@phosphor-icons/react";
import { ajouterIndisponibilite, supprimerIndisponibilite, type EtatReponse } from "@/lib/espace/actions";
import "./calendrier.css";

// Calendrier d'un véhicule (logique de l'archive, habillage v2). Toutes les périodes sont [début, fin) :
// le jour « fin » est le jour de restitution, il est libre.

export type ResaCalendrier = { reference: string; debut: string; fin: string; statut: string; client: string | null };
export type IndispoCalendrier = { id: string; debut: string; fin: string; motif: string | null };

const ajout = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
const dans = (d: string, p: { debut: string; fin: string }) => p.debut <= d && d < p.fin;
const longue = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "long" });
const nomMois = (m: string) => new Date(m + "-15T12:00:00Z").toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
const moisSuivant = (m: string, n: number) => {
  const [a, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(a, mo - 1 + n, 1)).toISOString().slice(0, 7);
};

const STATUTS: Record<string, { libelle: string; classe: string }> = {
  confirmee: { libelle: "Location confirmée", classe: "loue" },
  en_cours: { libelle: "Location en cours", classe: "loue" },
  en_attente_paiement: { libelle: "En attente de paiement", classe: "attente" },
  en_attente_proprietaire: { libelle: "Demande à traiter", classe: "attente" },
  terminee: { libelle: "Location terminée", classe: "fini" },
};

type Focus = { type: "resa"; r: ResaCalendrier } | { type: "indispo"; i: IndispoCalendrier } | null;

function Message({ e }: { e: { ok: boolean; message: string } }) {
  return <p role={e.ok ? "status" : "alert"} className={e.ok ? "az-ok" : "az-alerte"}>{e.ok && <CheckCircle weight="fill" aria-hidden />} {e.message}</p>;
}

export function CalendrierVehicule({ vehicule, aujourdhui, reservations, indisponibilites }: {
  vehicule: string; aujourdhui: string; reservations: ResaCalendrier[]; indisponibilites: IndispoCalendrier[];
}) {
  const [mois, setMois] = useState(aujourdhui.slice(0, 7));
  const [debut, setDebut] = useState<string | null>(null);
  const [dernier, setDernier] = useState<string | null>(null);
  const [focus, setFocus] = useState<Focus>(null);
  const [avertissement, setAvertissement] = useState("");
  const [etatAjout, ajouter, ajoutEnCours] = useActionState(async (p: EtatReponse, f: FormData) => {
    const r = await ajouterIndisponibilite(p, f);
    if (r?.ok) { setDebut(null); setDernier(null); }
    return r;
  }, null);
  const [etatSuppr, supprimer, supprEnCours] = useActionState(async (p: EtatReponse, f: FormData) => {
    const r = await supprimerIndisponibilite(p, f);
    if (r?.ok) setFocus(null);
    return r;
  }, null);

  const resaDu = (d: string) => reservations.find((r) => dans(d, r));
  const indispoDu = (d: string) => indisponibilites.find((i) => dans(d, i));
  const libre = (d: string) => d >= aujourdhui && !resaDu(d) && !indispoDu(d);
  const selectionne = (d: string) => debut !== null && (dernier ? debut <= d && d <= dernier : d === debut);

  function cliquer(d: string) {
    setAvertissement("");
    const r = resaDu(d), i = indispoDu(d);
    if (r) return setFocus({ type: "resa", r });
    if (i) return setFocus({ type: "indispo", i });
    if (d < aujourdhui) return;
    setFocus(null);
    if (!debut || dernier || d < debut) { setDebut(d); setDernier(null); return; }
    // La période choisie ne doit contenir aucun jour déjà pris
    for (let j = debut; j <= d; j = ajout(j, 1)) {
      if (!libre(j)) { setAvertissement("Cette période contient des jours déjà pris : choisissez une période libre."); return; }
    }
    setDernier(d);
  }

  const jours = dernier && debut ? Math.round((Date.parse(dernier) - Date.parse(debut)) / 86_400_000) + 1 : debut ? 1 : 0;
  const aVenir = indisponibilites.filter((i) => i.fin > aujourdhui).sort((a, b) => a.debut.localeCompare(b.debut));

  return (
    <div className="cal">
      <div>
        <div className="cal-nav">
          <button type="button" className="btn-o" onClick={() => setMois(moisSuivant(mois, -1))} disabled={mois <= aujourdhui.slice(0, 7)} aria-label="Mois précédent"><ArrowLeft aria-hidden /></button>
          <p aria-live="polite">{nomMois(mois)} · {nomMois(moisSuivant(mois, 1))}</p>
          <button type="button" className="btn-o" onClick={() => setMois(moisSuivant(mois, 1))} disabled={mois >= moisSuivant(aujourdhui.slice(0, 7), 22)} aria-label="Mois suivant"><ArrowRight aria-hidden /></button>
        </div>
        <div className="cal-mois">
          {[mois, moisSuivant(mois, 1)].map((m) => {
            const premier = m + "-01";
            const decalage = (new Date(premier + "T12:00:00Z").getUTCDay() + 6) % 7; // lundi en premier
            const nb = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
            return (
              <div key={m} className="cal-carte" data-theme="jour">
                <b className="cal-titre">{nomMois(m)}</b>
                <div className="cal-sem" aria-hidden>{["L", "M", "M", "J", "V", "S", "D"].map((j, k) => <span key={k}>{j}</span>)}</div>
                <div className="cal-grille">
                  {Array.from({ length: decalage }, (_, k) => <span key={"v" + k} />)}
                  {Array.from({ length: nb }, (_, k) => {
                    const d = ajout(premier, k);
                    const r = resaDu(d), i = indispoDu(d), passe = d < aujourdhui;
                    const etat = r ? STATUTS[r.statut]?.libelle : i ? "Indisponible" : passe ? "Passé" : "Libre";
                    const classes = [r && STATUTS[r.statut]?.classe, i && "bloque", passe && "passe", selectionne(d) && "sel", d === aujourdhui && "auj"].filter(Boolean).join(" ");
                    return (
                      <button key={d} type="button" className={classes} onClick={() => cliquer(d)} disabled={passe && !r && !i}
                        aria-label={`${longue(d)} : ${etat}`} aria-pressed={selectionne(d)}>
                        {Number(d.slice(8))}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <ul className="cal-leg">
          <li><span className="loue" />Location confirmée</li>
          <li><span className="attente" />Demande ou paiement en attente</li>
          <li><span className="bloque" />Indisponible (bloqué par vous)</li>
          <li><span className="sel" />Votre sélection</li>
        </ul>
      </div>

      <aside className="cal-cote">
        {focus?.type === "resa" && (
          <div className="formc" data-theme="jour">
            <p className="kick">{focus.r.reference}</p>
            <b>{STATUTS[focus.r.statut]?.libelle ?? focus.r.statut}</b>
            <p className="m">Du {longue(focus.r.debut)} au {longue(focus.r.fin)} (retour){focus.r.client ? ` · ${focus.r.client}` : ""}</p>
            <p className="m">Une location ne se débloque pas ici : elle se gère depuis vos demandes et locations.</p>
          </div>
        )}
        {focus?.type === "indispo" && (
          <form action={supprimer} className="formc" data-theme="jour">
            <input type="hidden" name="id" value={focus.i.id} />
            <p className="kick">Dates bloquées</p>
            <b>Du {longue(focus.i.debut)} au {longue(ajout(focus.i.fin, -1))} inclus</b>
            {focus.i.motif && <p className="m">Motif (privé) : {focus.i.motif}</p>}
            {focus.i.fin > aujourdhui
              ? <button type="submit" disabled={supprEnCours} className="btn-o">{supprEnCours ? "Un instant…" : "Débloquer ces dates"}</button>
              : <p className="m">Période terminée, conservée dans l&apos;historique.</p>}
          </form>
        )}
        <form action={ajouter} className="formc" data-theme="jour">
          <input type="hidden" name="vehicule" value={vehicule} />
          <input type="hidden" name="debut" value={debut ?? ""} />
          <input type="hidden" name="dernier" value={dernier ?? debut ?? ""} />
          <h3>Bloquer des dates</h3>
          {!debut
            ? <p className="m">Touchez le premier jour, puis le dernier jour sur le calendrier (un seul jour : touchez-le une fois).</p>
            : <p>Du {longue(debut)}{dernier && dernier !== debut ? ` au ${longue(dernier)}` : ""} inclus <span className="m">· {jours} jour{jours > 1 ? "s" : ""}</span></p>}
          <label className="fld">
            <small>Motif (facultatif, visible par vous seul)</small>
            <input name="motif" className="inp" maxLength={200} placeholder="Ex. entretien, usage personnel" />
          </label>
          <div className="cal-actions">
            <button type="submit" disabled={!debut || ajoutEnCours} className="btn">{ajoutEnCours ? "Un instant…" : "Bloquer ces dates"}</button>
            {debut && <button type="button" onClick={() => { setDebut(null); setDernier(null); }} className="btn-o">Effacer</button>}
          </div>
        </form>
        {avertissement && <Message e={{ ok: false, message: avertissement }} />}
        {etatAjout && <Message e={etatAjout} />}
        {etatSuppr && <Message e={etatSuppr} />}
        <div className="cal-liste">
          <p className="kick">Dates bloquées à venir ({aVenir.length})</p>
          {aVenir.length === 0 ? <p className="m">Aucune.</p> : (
            <ul>
              {aVenir.map((i) => (
                <li key={i.id}>
                  <button type="button" className="lnk" onClick={() => { setFocus({ type: "indispo", i }); setMois(i.debut.slice(0, 7)); }}>
                    {longue(i.debut)} → {longue(ajout(i.fin, -1))}{i.motif ? ` · ${i.motif}` : ""}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
