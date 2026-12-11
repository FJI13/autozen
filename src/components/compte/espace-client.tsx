"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { gsap } from "gsap";
import { CalendarBlank, CalendarCheck, CheckCircle, FlagCheckered, Heart, List, SignOut, Star, SteeringWheel, User, Warning, X, XCircle } from "@phosphor-icons/react";
import { CarteVehicule } from "@/components/carte-vehicule";
import type { VehiculeCatalogue } from "@/lib/catalogue";
import { changerMotDePasse, deconnecter } from "@/lib/compte/actions";
import { annulerReservation, apercuAnnulation, majProfil, publierAvis, signalerIncident, type Apercu } from "@/lib/compte/client";
import { MOTIFS_INCIDENT } from "@/lib/compte/motifs";
import type { Cadrage } from "@/lib/photos";
import { fcfa, iso, periode } from "@/lib/location";
import { styleCadrage } from "@/lib/photos";
import "./compte.css";

// Compte client v2 (maquette v2-compte-v1, scripts 5 et 6) avec les VRAIES données (RLS).
// Annulation : barème calculé EN BASE (migration 26), aperçu avant confirmation.
// Avis après location terminée : publier_avis (migration 27). Signalement : signaler_incident (migration 22). Pas encore branchés : devis d'événements. Les actions de paiement mènent à la page de suivi /reservation/[référence].

export type ResaCompte = {
  reference: string; debut: string; fin: string; jours: number; statut: string; paiement: string; moyen: string | null;
  total: number; chauffeur: boolean; annuleePar: string | null; rembourse: number | null; expire: string | null; avis: boolean; id: string; litige: boolean; decisionLitige: string | null;
  vehicule: string; slug: string | null; lieu: string; caution: number; proprietaire: string; photo: string; cadrage: Cadrage;
};
type Profil = { prenom: string; nom: string; nomInitiale: string; telephone: string; email: string; commune: string | null };
type Groupe = "next" | "now" | "past" | "ann";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const PILLS: Record<string, [string, string]> = {
  en_attente_proprietaire: ["Demande envoyée", ""], en_attente_paiement: ["À payer", " ink"], confirmee: ["Confirmée", " ok"],
  en_cours: ["En cours", " ok"], terminee: ["Terminée", ""], annulee: ["Annulée", ""], refusee: ["Refusée", ""], expiree: ["Expirée", ""], echouee: ["Échouée", ""],
};

export function Onglets<T extends string>({ items, actif, onChange, vertical }: { items: { id: T; label: string; icone?: React.ReactNode; n?: number }[]; actif: T; onChange: (id: T) => void; vertical?: boolean }) {
  const boite = useRef<HTMLDivElement>(null);
  // Indicateur qui glisse sous l'onglet actif (maquette)
  useLayoutEffect(() => {
    const b = boite.current?.querySelector<HTMLElement>('button[aria-selected="true"]'), ind = boite.current?.querySelector(".ind");
    if (!b || !ind) return;
    const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
    gsap.to(ind, { ...(vertical ? { y: b.offsetTop, height: b.offsetHeight, width: b.offsetWidth } : { x: b.offsetLeft, width: b.offsetWidth }), duration: RM ? 0 : 0.35, ease: "power3.out", overwrite: true });
  }, [actif, vertical, items.length]);
  return (
    <div className={`tabs${vertical ? " vert" : ""}`} role="tablist" ref={boite}>
      {items.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={t.id === actif} onClick={() => onChange(t.id)}>
          {t.icone}<span>{t.label}</span>{t.n !== undefined && <span className="tc">{t.n}</span>}
        </button>
      ))}
      <span className="ind" />
    </div>
  );
}

export function Vide({ icone, titre, texte, action }: { icone: React.ReactNode; titre: string; texte?: string; action?: React.ReactNode }) {
  return <div className="emp">{icone}<b>{titre}</b>{texte && <p className="m">{texte}</p>}{action}</div>;
}

/** Annulation par le client : aperçu (montant remboursé calculé en base), puis confirmation. */
function Annuler({ reference }: { reference: string }) {
  const router = useRouter();
  const [apercu, setApercu] = useState<Apercu | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const ouvrir = () => demarrer(async () => { setMessage(null); setApercu(await apercuAnnulation(reference)); });
  const confirmer = () => demarrer(async () => {
    const r = await annulerReservation(reference);
    setMessage(r.message);
    if (r.ok) { setApercu(null); router.refresh(); }
  });
  if (message) return <p className={message.startsWith("Réservation annulée") ? "az-ok" : "az-alerte"} role="status">{message}</p>;
  if (!apercu) return <button className="btn-o" type="button" onClick={ouvrir} disabled={enCours}>{enCours ? "…" : "Annuler"}</button>;
  if (!apercu.ok || !apercu.annulable) return <p className="az-alerte" role="alert">{apercu.ok ? apercu.raison : apercu.message}</p>;
  return (
    <div className="annul" role="group" aria-label="Confirmer l'annulation">
      <p>{apercu.paye === 0
        ? <>Vous n&apos;avez rien payé : l&apos;annulation est <b>sans frais</b>.</>
        : <>Payé {fcfa(apercu.paye)} FCFA · remboursement <b>{apercu.pourcentage} %</b> : vous serez remboursé de <b>{fcfa(apercu.montant)} FCFA</b>.{apercu.pourcentage < 100 && <> {fcfa(apercu.paye - apercu.montant)} FCFA ne sont pas remboursés.</>}</>}</p>
      <div className="annul-b">
        <button className="btn-o" type="button" onClick={() => setApercu(null)} disabled={enCours}>Garder</button>
        <button className="btn" type="button" onClick={confirmer} disabled={enCours}>{enCours ? "Annulation…" : "Confirmer l’annulation"}</button>
      </div>
    </div>
  );
}

/** Avis après une location terminée (maquette : fenêtre, 5 étoiles, 20 caractères minimum). Écrit par publier_avis (migration 27). */
function LaisserAvis({ r, per }: { r: ResaCompte; per: string }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [note, setNote] = useState(0);
  const [survol, setSurvol] = useState(0);
  const [texte, setTexte] = useState("");
  const [erreur, setErreur] = useState<{ note?: string; texte?: string; autre?: string }>({});
  const [publie, setPublie] = useState(false);
  const [enCours, demarrer] = useTransition();
  const [racine, setRacine] = useState<Element | null>(null);
  const premier = useRef<HTMLButtonElement>(null);
  const declencheur = useRef<HTMLButtonElement>(null);

  useEffect(() => { setRacine(document.querySelector(".az-cpt")); }, []);
  const fermer = useCallback(() => { setOuvert(false); declencheur.current?.focus(); }, []);
  useEffect(() => {
    if (!ouvert) return;
    premier.current?.focus();
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") fermer(); };
    addEventListener("keydown", echap);
    return () => removeEventListener("keydown", echap);
  }, [ouvert, fermer]);

  const choisir = (n: number, cible: HTMLElement) => {
    setNote(n); setErreur((e) => ({ ...e, note: undefined }));
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) gsap.fromTo(cible.querySelector("svg"), { scale: 0.6 }, { scale: 1, duration: 0.35, ease: "back.out(3)" });
  };
  const envoyer = () => {
    const e = { note: note ? undefined : "Choisissez une note.", texte: texte.trim().length >= 20 ? undefined : "Écrivez au moins 20 caractères." };
    setErreur(e);
    if (e.note || e.texte) return;
    demarrer(async () => {
      const res = await publierAvis(r.reference, note, texte);
      if (!res.ok) { setErreur(res.champ ? { [res.champ]: res.message } : { autre: res.message }); return; }
      setPublie(true); setOuvert(false); router.refresh();
    });
  };

  if (publie || r.avis) return <span className="m avis-ok"><CheckCircle weight="fill" aria-hidden />Avis publié</span>;
  const allumee = survol || note;
  const reste = Math.max(0, 20 - texte.trim().length);
  return (
    <>
      <button ref={declencheur} className="btn" type="button" onClick={() => setOuvert(true)}>Laisser un avis</button>
      {racine && createPortal(
        <>
          <div className={`scrim${ouvert ? " on" : ""}`} onClick={fermer} aria-hidden />
          <div className={`sheet dlg${ouvert ? " on" : ""}`} data-theme="jour" data-lenis-prevent role="dialog" aria-modal="true" aria-labelledby={`avis-${r.reference}`} inert={!ouvert}>
            <div className="grab" />
            <div className="sh"><b id={`avis-${r.reference}`}>Laisser un avis</b><button className="x" type="button" aria-label="Fermer" onClick={fermer}><X aria-hidden /></button></div>
            <div className="sb">
              <p><b>{r.vehicule}</b> · {r.proprietaire} · {per}</p>
              <div>
                <small className="avis-l" id={`n-${r.reference}`}>Votre note</small>
                <div className="stars" role="radiogroup" aria-labelledby={`n-${r.reference}`} onMouseLeave={() => setSurvol(0)}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} ref={n === 1 ? premier : undefined} type="button" role="radio" aria-checked={note === n} aria-label={`${n} sur 5`}
                      onMouseEnter={() => setSurvol(n)} onClick={(e) => choisir(n, e.currentTarget)}>
                      <Star weight={n <= allumee ? "fill" : "regular"} aria-hidden />
                    </button>
                  ))}
                </div>
                {erreur.note && <span className="avis-e" role="alert">{erreur.note}</span>}
              </div>
              <label className={`fld${erreur.texte ? " bad" : ""}`}>
                <small>Votre avis</small>
                <textarea className="inp" maxLength={600} value={texte} onChange={(e) => { setTexte(e.target.value); if (erreur.texte && e.target.value.trim().length >= 20) setErreur((x) => ({ ...x, texte: undefined })); }}
                  placeholder="Remise des clés, état, propreté, ponctualité…" />
                <span className="fh">{reste ? `Encore ${reste} caractère${reste > 1 ? "s" : ""}. ` : ""}Publié avec votre prénom et l&apos;initiale de votre nom.</span>
                <span className="fe">{erreur.texte}</span>
              </label>
              {erreur.autre && <p className="az-alerte" role="alert">{erreur.autre}</p>}
            </div>
            <div className="sf">
              <button className="btn-o" type="button" onClick={fermer} disabled={enCours}>Plus tard</button>
              <button className="btn" type="button" onClick={envoyer} disabled={enCours}>{enCours ? "Publication…" : "Publier l’avis"}</button>
            </div>
          </div>
        </>,
        racine,
      )}
    </>
  );
}

/** Signaler un problème (maquette : motif + description). Ouvre un litige que l'équipe AUTOZEN traite. */
function Signaler({ r }: { r: ResaCompte }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [motif, setMotif] = useState("");
  const [texte, setTexte] = useState("");
  const [erreur, setErreur] = useState<{ motif?: string; texte?: string; autre?: string }>({});
  const [envoye, setEnvoye] = useState(false);
  const [enCours, demarrer] = useTransition();
  const [racine, setRacine] = useState<Element | null>(null);
  const declencheur = useRef<HTMLButtonElement>(null);
  const boite = useRef<HTMLDivElement>(null);
  useEffect(() => { setRacine(document.querySelector(".az-cpt")); }, []);
  const fermer = useCallback(() => { setOuvert(false); declencheur.current?.focus(); }, []);
  useEffect(() => {
    if (!ouvert) return;
    boite.current?.querySelector<HTMLElement>("select")?.focus();
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") fermer(); };
    addEventListener("keydown", echap);
    return () => removeEventListener("keydown", echap);
  }, [ouvert, fermer]);
  const envoyer = () => {
    const e = { motif: motif ? undefined : "Choisissez un motif.", texte: texte.trim().length >= 5 ? undefined : "Ajoutez quelques mots." };
    setErreur(e);
    if (e.motif || e.texte) return;
    demarrer(async () => {
      const res = await signalerIncident(r.id, motif, texte);
      if (!res.ok) { setErreur(res.champ ? { [res.champ]: res.message } : { autre: res.message }); return; }
      setEnvoye(true); setOuvert(false); router.refresh();
    });
  };
  if (envoye || r.litige) return <span className="m avis-ok"><Warning weight="fill" aria-hidden style={{ color: "#B45309" }} />Signalement en cours</span>;
  return (
    <>
      <button ref={declencheur} className="btn-o" type="button" onClick={() => setOuvert(true)}>Signaler un problème</button>
      {racine && createPortal(
        <>
          <div className={`scrim${ouvert ? " on" : ""}`} onClick={fermer} aria-hidden />
          <div ref={boite} className={`sheet dlg${ouvert ? " on" : ""}`} data-theme="jour" data-lenis-prevent role="dialog" aria-modal="true" aria-label="Signaler un problème" inert={!ouvert}>
            <div className="grab" />
            <div className="sh"><b>Signaler un problème</b><button className="x" type="button" aria-label="Fermer" onClick={fermer}><X aria-hidden /></button></div>
            <div className="sb">
              <p><b>{r.vehicule}</b> · réf. {r.reference}</p>
              <label className={`fld${erreur.motif ? " bad" : ""}`}>
                <small>Motif</small>
                <select className="inp" value={motif} onChange={(e) => { setMotif(e.target.value); setErreur((x) => ({ ...x, motif: undefined })); }}>
                  <option value="">Choisir</option>
                  {MOTIFS_INCIDENT.map((m) => <option key={m}>{m}</option>)}
                </select>
                <span className="fe">{erreur.motif}</span>
              </label>
              <label className={`fld${erreur.texte ? " bad" : ""}`}>
                <small>Ce qui s&apos;est passé</small>
                <textarea className="inp" maxLength={450} value={texte} placeholder="Décrivez la situation en quelques phrases."
                  onChange={(e) => { setTexte(e.target.value); setErreur((x) => ({ ...x, texte: undefined })); }} />
                <span className="fh">L&apos;équipe AUTOZEN vous recontacte par téléphone.</span>
                <span className="fe">{erreur.texte}</span>
              </label>
              {erreur.autre && <p className="az-alerte" role="alert">{erreur.autre}</p>}
            </div>
            <div className="sf">
              <button className="btn-o" type="button" onClick={fermer} disabled={enCours}>Annuler</button>
              <button className="btn" type="button" onClick={envoyer} disabled={enCours}>{enCours ? "Envoi…" : "Envoyer"}</button>
            </div>
          </div>
        </>,
        racine,
      )}
    </>
  );
}

function CarteResa({ r }: { r: ResaCompte }) {
  const [libelle, ton] = PILLS[r.statut] ?? [r.statut, ""];
  const decision = r.decisionLitige && !r.litige ? <p className="msg"><b>Litige résolu par AUTOZEN</b> : {r.decisionLitige}</p> : null;
  const per = `${periode(r.debut, r.fin)} ${r.fin.slice(0, 4)} · ${r.jours} jour${r.jours > 1 ? "s" : ""}${r.chauffeur ? " · avec chauffeur" : ""}`;
  const jourDepart = (() => { const [y, m, d] = r.debut.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1, d)); return `${JOURS[t.getUTCDay()]} ${d} ${MOIS[m - 1]}`; })();
  let msg: React.ReactNode = null, actions: React.ReactNode = null;
  const suivi = <Link className="btn-o" href={`/reservation/${r.reference}`}>Voir le suivi</Link>;
  if (r.statut === "en_attente_proprietaire") { msg = <>{r.proprietaire} répond sous 24 h. <b>Vous ne payez rien pour l&apos;instant.</b></>; actions = <>{suivi}<Annuler reference={r.reference} /></>; }
  else if (r.statut === "en_attente_paiement") { msg = <>{r.proprietaire} a accepté : payez avant la fin du délai pour confirmer.</>; actions = <><Annuler reference={r.reference} /><Link className="btn" href={`/reservation/${r.reference}`}>Payer {fcfa(r.total)} FCFA</Link></>; }
  else if (r.statut === "confirmee" || r.statut === "en_cours") { msg = <>Payé{r.moyen ? ` par ${r.moyen}` : ""}. Caution de {fcfa(r.caution)} FCFA à remettre à {r.proprietaire} avec les clés, le {jourDepart}.</>; actions = r.statut === "confirmee" ? <>{suivi}<Annuler reference={r.reference} /></> : <>{suivi}<Signaler r={r} /></>; }
  else if (r.statut === "terminee") actions = <><LaisserAvis r={r} per={per} /><Signaler r={r} />{r.slug && <Link className="btn-o" href={`/vehicule/${r.slug}`}>Relouer</Link>}</>;
  else if (r.statut === "annulee") msg = r.paiement === "rembourse" || (r.rembourse ?? 0) > 0
    ? <>Annulée par {r.annuleePar === "client" ? "vous" : "le propriétaire"}. Remboursé {r.rembourse} % : <b>{fcfa(Math.round((r.total * (r.rembourse ?? 0)) / 100))} FCFA</b>.</>
    : <>Annulée. Rien n&apos;avait été payé, rien à rembourser.</>;
  else if (r.statut === "refusee") msg = <>{r.proprietaire} n&apos;a pas pu accepter. Vous n&apos;avez rien payé.</>;
  else if (r.statut === "expiree") msg = <>Délai dépassé : les dates ont été libérées.</>;
  const sous = r.statut === "annulee" ? "montant initial" : r.statut === "terminee" ? `payé${r.moyen ? ` par ${r.moyen}` : ""}` : `caution ${fcfa(r.caution)} FCFA à part`;
  return (
    <article className="rc">
      <div className="rph"><Image src={r.photo} alt="" fill sizes="200px" style={styleCadrage(r.cadrage)} /></div>
      <div className="rbd">
        <div className="rh"><b>{r.vehicule}</b><span className={`pill${ton}`}>{libelle}</span></div>
        <p className="m">{per}</p>
        <p className="m">{r.lieu}{r.lieu ? " · " : ""}{r.proprietaire} · réf. {r.reference}</p>
        {msg && <p className="msg">{msg}</p>}
        {decision}
        <div className="rft"><div className="rpr"><b>{fcfa(r.total)} FCFA</b><span>{sous}</span></div><div className="ra">{actions}</div></div>
      </div>
    </article>
  );
}

function FormProfil({ p }: { p: Profil }) {
  const [etat, agir, enCours] = useActionState(majProfil, null);
  const e = etat?.champs ?? {};
  return (
    <form className="formc" data-theme="jour" action={agir} noValidate key={`${p.prenom}|${p.nom}|${p.telephone}`}>
      <h3>Mes informations</h3>
      {etat?.message && <p className={etat.ok ? "az-ok" : "az-alerte"} role="status">{etat.message}</p>}
      <div className="g2">
        <label className={`fld${e.prenom ? " bad" : ""}`}><small>Prénom</small><input className="inp" name="prenom" defaultValue={p.prenom} autoComplete="given-name" /><span className="fe">{e.prenom}</span></label>
        <label className={`fld${e.nom ? " bad" : ""}`}><small>Nom</small><input className="inp" name="nom" defaultValue={p.nom} placeholder="Votre nom" autoComplete="family-name" /><span className="fh">Sur le site, seule l&apos;initiale est affichée ({p.nomInitiale || "?"}).</span><span className="fe">{e.nom}</span></label>
      </div>
      <div className="g2">
        <label className={`fld${e.telephone ? " bad" : ""}`}><small>Téléphone</small><span className="tel"><span>+225</span><input className="inp" name="telephone" type="tel" inputMode="numeric" defaultValue={p.telephone} autoComplete="tel-national" /></span><span className="fh">Pour les SMS de réservation.</span><span className="fe">{e.telephone}</span></label>
        <label className="fld"><small>E-mail</small><input className="inp" value={p.email} readOnly aria-readonly /><span className="fh">L&apos;adresse de connexion ne se change pas ici.</span></label>
      </div>
      <div className="fa"><button className="btn" type="submit" disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer"}</button></div>
    </form>
  );
}

function FormMotDePasse() {
  const [etat, agir, enCours] = useActionState(changerMotDePasse, null);
  const e = etat?.champs ?? {};
  return (
    <form className="formc" data-theme="jour" action={agir} noValidate>
      <h3>Mot de passe</h3>
      {etat?.message && <p className={etat.ok ? "az-ok" : "az-alerte"} role="status">{etat.message}</p>}
      <label className={`fld${e.actuel ? " bad" : ""}`}><small>Mot de passe actuel</small><input className="inp" name="actuel" type="password" autoComplete="current-password" /><span className="fe">{e.actuel}</span></label>
      <div className="g2">
        <label className={`fld${e.nouveau ? " bad" : ""}`}><small>Nouveau mot de passe</small><input className="inp" name="nouveau" type="password" autoComplete="new-password" minLength={8} /><span className="fh">8 caractères minimum.</span><span className="fe">{e.nouveau}</span></label>
        <label className={`fld${e.confirmation ? " bad" : ""}`}><small>Confirmation</small><input className="inp" name="confirmation" type="password" autoComplete="new-password" /><span className="fe">{e.confirmation}</span></label>
      </div>
      <div className="fa"><button className="btn" type="submit" disabled={enCours}>{enCours ? "Modification…" : "Changer le mot de passe"}</button></div>
    </form>
  );
}

/** Colonne de gauche de Mon compte / Mon espace. Sur ordinateur : colonne fixe. Sur mobile : tiroir ouvert par le
 *  bouton « Menu » (il se ferme au choix d'une section, à Échap ou en touchant le fond). */
export function Tiroir({ children }: { children: React.ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") { setOuvert(false); bouton.current?.focus(); } };
    addEventListener("keydown", echap);
    return () => removeEventListener("keydown", echap);
  }, [ouvert]);
  return (
    <>
      <button ref={bouton} className="burger btn-o" type="button" aria-expanded={ouvert} aria-controls="tiroir" onClick={() => setOuvert(true)}><List size={20} aria-hidden />Menu</button>
      <div className={`tscrim${ouvert ? " on" : ""}`} onClick={() => setOuvert(false)} aria-hidden />
      <aside id="tiroir" className={`side${ouvert ? " ouvert" : ""}`} data-lenis-prevent
        onClick={(e) => { if ((e.target as Element).closest("button:not(.fermer), a")) setOuvert(false); }}>
        <button className="x fermer" type="button" aria-label="Fermer le menu" onClick={() => { setOuvert(false); bouton.current?.focus(); }}><X aria-hidden /></button>
        {children}
      </aside>
    </>
  );
}

export function EspaceClient({ profil, reservations, favoris }: { profil: Profil; reservations: ResaCompte[]; favoris: VehiculeCatalogue[] }) {
  const aujourdhui = useMemo(() => iso(new Date()), []);
  const groupe = (r: ResaCompte): Groupe => ["annulee", "refusee", "expiree", "echouee"].includes(r.statut) ? "ann"
    : r.statut === "terminee" ? "past" : r.statut === "en_cours" || (r.statut === "confirmee" && r.debut <= aujourdhui && aujourdhui < r.fin) ? "now" : "next";
  const n = (g: Groupe) => reservations.filter((r) => groupe(r) === g).length;
  const [section, setSection] = useState<"res" | "fav" | "profil">("res");
  const [onglet, setOnglet] = useState<Groupe>(n("next") ? "next" : n("now") ? "now" : "next");
  const liste = reservations.filter((r) => groupe(r) === onglet).sort((a, b) => onglet === "next" ? a.debut.localeCompare(b.debut) : b.debut.localeCompare(a.debut));
  const initiales = `${profil.prenom[0] ?? ""}${profil.nomInitiale[0] ?? ""}`.toUpperCase();
  const sections = [
    { id: "res" as const, label: "Réservations", icone: <CalendarCheck aria-hidden />, n: n("next") },
    { id: "fav" as const, label: "Favoris", icone: <Heart aria-hidden />, n: favoris.length },
    { id: "profil" as const, label: "Profil", icone: <User aria-hidden /> },
  ];
  const [y, m, d] = aujourdhui.split("-").map(Number);
  const jourTexte = `${JOURS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MOIS[m - 1]} ${y}`;
  const vides: Record<Groupe, React.ReactNode> = {
    next: <Vide icone={<CalendarBlank size={40} aria-hidden />} titre="Rien à venir" texte="Trouvez une voiture en moins d’une minute." action={<Link className="btn" href="/vehicules">Trouver une voiture</Link>} />,
    now: <Vide icone={<SteeringWheel size={40} aria-hidden />} titre="Aucune location en cours" texte={`Aujourd’hui, ${jourTexte}. Votre prochaine location apparaîtra ici le jour du départ.`} />,
    past: <Vide icone={<FlagCheckered size={40} aria-hidden />} titre="Aucune location passée" />,
    ann: <Vide icone={<XCircle size={40} aria-hidden />} titre="Aucune annulation" />,
  };

  return (
    <div className="az-cpt">
      <div className="acc">
        <Tiroir>
          <div className="me"><span className="ini">{initiales || "?"}</span><div><b>{profil.prenom} {profil.nomInitiale}</b><span>Client{profil.commune ? ` à ${profil.commune}` : ""}</span></div></div>
          <Onglets items={sections} actif={section} onChange={setSection} vertical />
          <form action={deconnecter}><button className="lnk" type="submit" style={{ color: "#CFC8BA", display: "inline-flex", gap: 8, alignItems: "center" }}><SignOut aria-hidden />Se déconnecter</button></form>
        </Tiroir>
        <div className="mainc">
          <div className="hello"><div><p className="kick">Mon compte</p><h1 className="h1">Bonjour {profil.prenom}</h1><p className="m">{jourTexte.replace(/^./, (c) => c.toUpperCase())}</p></div></div>
          <div className="stats" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
            <div className="stat"><b>{n("next")}</b><span>à venir</span></div>
            <div className="stat"><b>{n("past")}</b><span>location{n("past") > 1 ? "s" : ""} terminée{n("past") > 1 ? "s" : ""}</span></div>
            <div className="stat"><b>{favoris.length}</b><span>favori{favoris.length > 1 ? "s" : ""}</span></div>
          </div>

          {section === "res" && (
            <section className="sec on">
              <Onglets items={[{ id: "next" as const, label: "À venir", n: n("next") }, { id: "now" as const, label: "En cours", n: n("now") }, { id: "past" as const, label: "Passées", n: n("past") }, { id: "ann" as const, label: "Annulées", n: n("ann") }]} actif={onglet} onChange={setOnglet} />
              <div className="list">{liste.length ? liste.map((r) => <CarteResa key={r.reference} r={r} />) : vides[onglet]}</div>
            </section>
          )}
          {section === "fav" && (
            <section className="sec on"><h2 className="h2">Favoris</h2>
              {favoris.length
                ? <div className="fgrid">{favoris.map((v) => <CarteVehicule key={v.id} v={v} jours={0} lien={`/vehicule/${v.slug}`} favoriInitial />)}</div>
                : <Vide icone={<Heart size={40} aria-hidden />} titre="Aucun favori" texte="Touchez le cœur d’une voiture pour la retrouver ici." action={<Link className="btn" href="/vehicules">Parcourir le catalogue</Link>} />}
            </section>
          )}
          {section === "profil" && (
            <section className="sec on"><h2 className="h2">Profil</h2><FormProfil p={profil} /><FormMotDePasse /></section>
          )}
        </div>
      </div>
    </div>
  );
}
