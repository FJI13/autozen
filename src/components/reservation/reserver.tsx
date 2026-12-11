"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { gsap } from "gsap";
import { ArrowLeft, ArrowRight, CaretDown, Files, GasPump, IdentificationCard, User } from "@phosphor-icons/react";
import type { Fiche } from "@/lib/fiche";
import type { Choix, Estimation } from "@/lib/reservation/actions";
import { reserverAvecConducteur } from "@/lib/reservation/conducteur";
import { fcfa, nuits, periode } from "@/lib/location";
import { styleCadrage } from "@/lib/photos";
import "./reservation.css";

// Réservation v2, étapes 1 et 2 (maquette v2-reservation-v2) : récapitulatif puis conducteur.
// La réservation est CRÉÉE en base (creer_reservation), puis le suivi (demande, paiement, confirmation)
// continue sur /reservation/[référence], qui reflète le vrai statut.

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const long = (s: string) => { const [y, m, d] = s.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1, d)); return `${JOURS[t.getUTCDay()]} ${d} ${MOIS[m - 1]}`; };
const HEURES = Array.from({ length: 29 }, (_, i) => `${String(7 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const ans = (de: string, a: string) => { const [y1, m1, d1] = de.split("-").map(Number), [y2, m2, d2] = a.split("-").map(Number); return y2 - y1 - (m2 < m1 || (m2 === m1 && d2 < d1) ? 1 : 0); };

export type ClientResa = { nom: string; telephone: string | null; naissance: string | null; permis: string | null } | null;

export function Stepper({ etape, inst }: { etape: number; inst: boolean }) {
  const ref = useRef<HTMLOListElement>(null);
  const noms = ["Récapitulatif", "Conducteur", inst ? "Paiement" : "Paiement après accord", "Confirmation"];
  useEffect(() => {
    const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current?.querySelectorAll(".bar i").forEach((b, k) => gsap.to(b, { scaleX: k <= etape ? 1 : 0, duration: RM ? 0 : 0.5, ease: "power3.out" }));
  }, [etape]);
  return (
    <>
      <ol className="stepper" ref={ref} aria-label="Étapes">
        {noms.map((s, i) => <li key={s} className={i <= etape ? "on" : ""} aria-current={i === etape ? "step" : undefined}><div className="bar"><i /></div><span><em>{i + 1}</em>{s}</span></li>)}
      </ol>
      <div className="mstep" aria-hidden="true"><span>Étape {etape + 1} sur 4</span><b>{noms[etape]}</b><div className="pb"><i style={{ width: `${(etape + 1) * 25}%` }} /></div></div>
    </>
  );
}

export function Resume({ v, debut, fin, lignes, total, ouvert }: { v: Fiche; debut: string; fin: string; lignes: { libelle: string; montant: number }[]; total: number; ouvert: boolean }) {
  const n = nuits(debut, fin);
  // Sur mobile, le récapitulatif est replié au départ (son en-tête garde total et dates) : le formulaire reste visible
  const boite = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (boite.current && matchMedia("(max-width: 760px)").matches) boite.current.open = false; }, []);
  return (
    <details className="sum" open={ouvert} ref={boite}>
      <summary><div><span>{v.nom} {v.annee} · {periode(debut, fin)}</span><b>{fcfa(total)} FCFA · {n} jour{n > 1 ? "s" : ""}</b></div><CaretDown aria-hidden /></summary>
      <div className="ph"><Image src={v.galerie[0].src} alt="" fill sizes="380px" style={styleCadrage(v.galerie[0].cadrage)} /></div>
      <div className="in">
        <div><div className="nm">{v.nom} {v.annee}</div><p className="m">{v.lieu} · {v.instantanee ? "Instantanée" : "Sur demande"}</p></div>
        <div className="lines"><div className="ln"><span>Départ</span><b>{long(debut)}</b></div><div className="ln"><span>Retour</span><b>{long(fin)}</b></div>
          {lignes.map((l) => <div className="ln" key={l.libelle}><span>{l.libelle}</span><b>{fcfa(l.montant)} FCFA</b></div>)}</div>
        <div className="tot"><span>Total</span><b>{fcfa(total)} FCFA</b></div>
        <p className="cn">Caution {fcfa(v.caution)} FCFA à part, remise à {v.proprietaire?.nom ?? "le propriétaire"} avec les clés.{v.politique ? ` Annulation ${v.politique.nom.toLowerCase()}.` : ""}</p>
      </div>
    </details>
  );
}

export function Reserver({ v, choixInitial, estimation, client }: { v: Fiche; choixInitial: Choix; estimation: Estimation | null; client: ClientResa }) {
  const [etape, setEtape] = useState(0);
  const [choix, setChoix] = useState(choixInitial);
  const [conducteur, setConducteur] = useState({ telephone: (client?.telephone ?? "").replace(/^\+225/, ""), naissance: client?.naissance ?? "", permis: client?.permis ?? "", accepte: false });
  const [erreurs, setErreurs] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const forme = useRef<HTMLDivElement>(null);

  const inst = v.instantanee;
  const conduit = !choix.chauffeur;
  const ageMin = v.conditions.age, permisMin = v.conditions.permis;
  const n = nuits(choix.debut, choix.fin);
  const ok = estimation?.ok ? estimation : null;
  const lignes = ok?.lignes ?? [];
  const total = ok?.total ?? 0;

  const allerA = (i: number) => {
    setEtape(i); setMessage(null);
    const top = (forme.current?.getBoundingClientRect().top ?? 0) + scrollY - 96;
    if (scrollY > top) window.scrollTo({ top, behavior: "smooth" });
  };

  const regles: Record<string, () => boolean> = {
    telephone: () => /^(01|05|07|21|25|27)\d{8}$/.test(conducteur.telephone.replace(/\D/g, "")),
    naissance: () => !!conducteur.naissance && ans(conducteur.naissance, choix.debut) >= ageMin,
    permis: () => !!conducteur.permis && ans(conducteur.permis, choix.debut) >= permisMin,
  };
  const envoyer = () => {
    const mauvais = Object.fromEntries((conduit ? Object.keys(regles) : []).map((k) => [k, !regles[k]()]));
    mauvais.accepte = !conducteur.accepte;
    setErreurs(mauvais);
    if (Object.values(mauvais).some(Boolean)) return;
    if (choix.livraison && choix.adresse.trim().length < 5) { allerA(0); setMessage("Indiquez l’adresse de livraison."); return; }
    demarrer(async () => {
      const r = await reserverAvecConducteur(choix, conducteur, !conduit);
      if (r && !r.ok) setMessage(r.message ?? "Une erreur est survenue.");
    });
  };
  const ctaEtape2 = inst ? "Continuer vers le paiement" : "Envoyer la demande";

  if (!estimation?.ok) {
    return (
      <div className="az-resa">
        <div className="rwrap"><div className="form cream" data-theme="jour"><section className="stp on">
          <h2 className="h2">Réservation impossible</h2>
          <p className="lead" style={{ margin: 0 }}>{estimation && !estimation.ok ? estimation.message : "Seul un compte client peut réserver."}</p>
          <div className="acts"><span /><Link className="btn lg" href={`/vehicule/${v.slug}?debut=${choix.debut}&fin=${choix.fin}`}>Revenir à la fiche</Link></div>
        </section></div></div>
      </div>
    );
  }

  return (
    <div className="az-resa">
      <div className="rtop">
        <div className="crumb">
          {etape === 1
            ? <button type="button" className="backb" onClick={() => allerA(0)}><ArrowLeft aria-hidden />Retour</button>
            : <Link href={`/vehicule/${v.slug}?debut=${choix.debut}&fin=${choix.fin}`}><ArrowLeft aria-hidden />Retour</Link>}
        </div>
        <Stepper etape={etape} inst={inst} />
      </div>

      <div className="rwrap">
        <div className="form cream" data-theme="jour" ref={forme}>
          <section className={`stp${etape === 0 ? " on" : ""}`} aria-hidden={etape !== 0}>
            <h2 className="h2">Votre location</h2>
            <div className="veh">
              <div className="ph"><Image src={v.galerie[0].src} alt="" fill sizes="160px" style={styleCadrage(v.galerie[0].cadrage)} /></div>
              <div><b>{v.nom} {v.annee}</b><p className="m">{v.places} places · {v.boite} · {v.lieu}</p><p className="m">Propriétaire : {v.proprietaire?.nom}{v.proprietaire?.verifie ? ", vérifié" : ""}</p></div>
            </div>
            <div className="when"><div><small>Départ</small><b>{long(choix.debut)}</b></div><ArrowRight aria-hidden /><div><small>Retour</small><b>{long(choix.fin)}</b></div></div>
            <div className="g2">
              <label className="fld"><small>Heure de remise des clés</small><select className="inp" value={choix.heureDepart} onChange={(e) => setChoix({ ...choix, heureDepart: e.target.value })}>{HEURES.map((h) => <option key={h}>{h}</option>)}</select></label>
              <label className="fld"><small>Heure de retour</small><select className="inp" value={choix.heureRetour} onChange={(e) => setChoix({ ...choix, heureRetour: e.target.value })}>{HEURES.map((h) => <option key={h}>{h}</option>)}</select></label>
            </div>
            <p className="m" style={{ marginTop: -12 }}>{n} jour{n > 1 ? "s" : ""} · récupération à {v.recuperation} · {v.kmInclus} km inclus par jour</p>
            {choix.livraison && (
              <label className="fld"><small>Adresse de livraison</small><input className="inp" value={choix.adresse} onChange={(e) => setChoix({ ...choix, adresse: e.target.value })} placeholder="Quartier, rue, repère" autoComplete="street-address" /></label>
            )}
            <div className="blk"><b>Prix</b>
              <div className="lines">{lignes.map((l) => <div className="ln" key={l.libelle}><span>{l.libelle}</span><b>{fcfa(l.montant)} FCFA</b></div>)}</div>
              <div className="tot"><span>Total</span><b>{fcfa(total)} FCFA</b></div>
              <p className="caut"><b>Caution {fcfa(ok!.caution)} FCFA, à part.</b> Remise à {v.proprietaire?.nom ?? "le propriétaire"} avec les clés (espèces ou Mobile Money), rendue au retour si le véhicule revient en bon état. Jamais prélevée en ligne.</p>
            </div>
            {v.politique && <div className="blk"><b>Annulation {v.politique.nom.toLowerCase()}</b><div className="pol">{v.politique.paliers.map((p) => <div className="pal" key={p.condition}><b>{p.remboursement_pourcent} %</b><span>{p.condition}</span></div>)}</div></div>}
            <div className="blk"><b>Conditions du conducteur</b>
              <ul className="conds">
                <li><User aria-hidden />{ageMin} ans minimum{v.categorie === "Prestige" ? " (Prestige)" : ""}</li>
                <li><IdentificationCard aria-hidden />Permis de conduire depuis au moins {permisMin} ans</li>
                {v.conditions.documents.length > 0 && <li><Files aria-hidden />{v.conditions.documents.join(" et ")}, à présenter à la remise des clés</li>}
                {v.conditions.carburant && <li><GasPump aria-hidden />{v.conditions.carburant}</li>}
              </ul>
            </div>
            {message && etape === 0 && <p className="az-alerte" role="alert">{message}</p>}
            <div className="acts"><Link className="lnk" href={`/vehicule/${v.slug}?debut=${choix.debut}&fin=${choix.fin}`}>Modifier</Link><button className="btn lg" type="button" onClick={() => allerA(1)}>Continuer</button></div>
          </section>

          <section className={`stp${etape === 1 ? " on" : ""}`} aria-hidden={etape !== 1}>
            <h2 className="h2">Le conducteur</h2>
            <p className="lead">{conduit ? "La personne qui récupère le véhicule et le conduit." : "Un chauffeur conduit : il suffit de confirmer vos coordonnées."}</p>
            {client && <p className="m">Réservation au nom de <b>{client.nom}</b>{client.nom.endsWith(".") ? "" : "."}</p>}
            {conduit && (
              <>
                <label className={`fld${erreurs.telephone ? " bad" : ""}`}><small>Téléphone</small>
                  <span className="tel"><span>+225</span><input className="inp" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="07 00 00 00 00" value={conducteur.telephone} onChange={(e) => setConducteur({ ...conducteur, telephone: e.target.value })} /></span>
                  <span className="fh">Pour le SMS de confirmation et le paiement Mobile Money.</span><span className="fe">10 chiffres, par exemple 07 00 00 00 00.</span></label>
                <label className={`fld${erreurs.naissance ? " bad" : ""}`}><small>Date de naissance</small>
                  <input className="inp" type="date" value={conducteur.naissance} onChange={(e) => setConducteur({ ...conducteur, naissance: e.target.value })} />
                  <span className="fh">{ageMin} ans minimum le jour du départ.</span><span className="fe">Il faut avoir {ageMin} ans le {long(choix.debut)}.</span></label>
                <label className={`fld${erreurs.permis ? " bad" : ""}`}><small>Permis obtenu le</small>
                  <input className="inp" type="date" value={conducteur.permis} onChange={(e) => setConducteur({ ...conducteur, permis: e.target.value })} />
                  <span className="fh">Depuis au moins {permisMin} ans. Le permis est vérifié à la remise des clés.</span><span className="fe">Le permis doit avoir {permisMin} ans le {long(choix.debut)}.</span></label>
              </>
            )}
            <label className={`chk${erreurs.accepte ? " bad" : ""}`}><input type="checkbox" checked={conducteur.accepte} onChange={(e) => setConducteur({ ...conducteur, accepte: e.target.checked })} />
              <span>{conduit ? `Je certifie avoir ${ageMin} ans ou plus et mon permis depuis au moins ${permisMin} ans. ` : ""}J&apos;accepte les conditions de location{v.politique ? ` et l’annulation ${v.politique.nom.toLowerCase()}` : ""}.</span></label>
            <p className={`cherr${erreurs.accepte ? " on" : ""}`}>Cochez cette case pour continuer.</p>
            {message && etape === 1 && <p className="az-alerte" role="alert">{message}</p>}
            <div className="acts"><button className="lnk" type="button" onClick={() => allerA(0)}>Retour</button><button className="btn lg" type="button" onClick={envoyer} disabled={enCours}>{enCours ? "Envoi…" : ctaEtape2}</button></div>
          </section>
        </div>
        <Resume v={v} debut={choix.debut} fin={choix.fin} lignes={lignes} total={total} ouvert />
      </div>

      <div className="rbar" data-theme="jour">
        <div className="mt"><b>{fcfa(total)} FCFA</b><span>{periode(choix.debut, choix.fin)} · {n} jour{n > 1 ? "s" : ""}</span></div>
        {etape === 0
          ? <button className="btn" type="button" onClick={() => allerA(1)}>Continuer</button>
          : <button className="btn" type="button" onClick={envoyer} disabled={enCours}>{enCours ? "Envoi…" : inst ? "Continuer" : "Envoyer la demande"}</button>}
      </div>
    </div>
  );
}
