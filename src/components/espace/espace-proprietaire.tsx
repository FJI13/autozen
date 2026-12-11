"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { gsap } from "gsap";
import {
  CalendarBlank, CalendarCheck, CarSimple, IdentificationCard, CheckCircle, Clock, FlagCheckered, HourglassMedium, PauseCircle, Plus,
  SealCheck, SignOut, SteeringWheel, Star, Tray, User, Wallet, X, XCircle,
} from "@phosphor-icons/react";
import { Onglets, Tiroir, Vide } from "@/components/compte/espace-client";
import { deconnecter } from "@/lib/compte/actions";
import { demanderVersement, repondreDemande } from "@/lib/espace/actions";
import { MOTIFS_REFUS } from "@/lib/espace/motifs";
import { fcfa, iso, periode } from "@/lib/location";
import { styleCadrage, type Cadrage } from "@/lib/photos";
import "../compte/compte.css";
import "./annonce.css";

// Espace propriétaire v2 (maquette v2-proprio-v1, script 3) avec les VRAIES données (RLS).
// Accepter / refuser : repondre_demande en base (24 h pour répondre, puis 2 h au client pour payer).
// Mêmes styles que le compte client (CSS des deux maquettes identique, limité à .az-cpt).
// Revenus : demande de versement (creer_versement, migration 16). Ajout et modification de véhicule : /espace/annonce/nouvelle et /espace/annonce/[slug]. Calendrier : /espace/calendrier. 

export type VersementProprio = { id: string; montant: number; statut: string; virement: string | null; demande: string; verse: string | null; reservations: string[] };
export type ResaProprio = {
  id: string; paiement: string; reference: string; vehicule: string; debut: string; fin: string; jours: number; statut: string; chauffeur: boolean;
  total: number; commission: number; net: number; expire: string | null; client: string; historique: number;
};
export type VehiculeProprio = {
  id: string; slug: string; nom: string; annee: number; statut: string; motifRefus: string | null; boite: string; places: number;
  prixJour: number; caution: number; instantanee: boolean; lieu: string; recuperation: string; note: number | null; avis: number;
  locations: number; photo: string; cadrage: Cadrage;
};
type Profil = { nom: string; prenom: string; initiales: string; verifie: boolean; statut: string; taux: number | null };
type Section = "dem" | "loc" | "rev" | "veh";
type OngletLoc = "now" | "next" | "done";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MC = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const jour = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const nomJour = (s: string) => { const d = jour(s); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`; };

// Pastilles de statut (couleurs et icônes de la maquette)
const ST: Record<string, [string, string, React.ReactNode]> = {
  en_attente_proprietaire: ["À accepter sous 24 h", "#B45309", <Clock key="i" weight="fill" aria-hidden />],
  en_attente_paiement: ["Acceptée, paiement attendu", "#B45309", <HourglassMedium key="i" weight="fill" aria-hidden />],
  confirmee: ["Confirmée", "#1A7F3C", <CheckCircle key="i" weight="fill" aria-hidden />],
  en_cours: ["En cours", "#1A7F3C", <SteeringWheel key="i" weight="fill" aria-hidden />],
  terminee: ["Terminée", "#141414", <FlagCheckered key="i" weight="fill" aria-hidden />],
  publie: ["Publié", "#1A7F3C", <CheckCircle key="i" weight="fill" aria-hidden />],
  en_attente: ["En attente de validation", "#B45309", <Clock key="i" weight="fill" aria-hidden />],
  brouillon: ["Brouillon", "#6B655A", <Clock key="i" weight="fill" aria-hidden />],
  suspendu: ["Suspendu", "#C23B22", <PauseCircle key="i" weight="fill" aria-hidden />],
  refuse: ["Refusé", "#C23B22", <XCircle key="i" weight="fill" aria-hidden />],
};
function Pastille({ s }: { s: string }) {
  const [l, c, i] = ST[s] ?? [s, "#141414", null];
  return <span className="pill" style={{ color: c }}>{i}{l}</span>;
}

/** Nombre qui roule (maquette M9). */
export function Compteur({ valeur, decimales = 0 }: { valeur: number; decimales?: number }) {
  const el = useRef<HTMLSpanElement>(null);
  const ecrire = useCallback((v: number) => decimales ? v.toFixed(decimales).replace(".", ",") : fcfa(v), [decimales]);
  useEffect(() => {
    const e = el.current; if (!e) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { e.textContent = ecrire(valeur); return; }
    const o = { v: Number(e.dataset.cur ?? 0) };
    const t = gsap.to(o, { v: valeur, duration: 1.2, ease: "power3.out", onUpdate: () => { e.textContent = ecrire(o.v); e.dataset.cur = String(o.v); } });
    return () => { t.kill(); };
  }, [valeur, ecrire]);
  return <span ref={el}>{ecrire(0)}</span>;
}

/** Entrée des cartes d'une liste (maquette : fondu + montée, en cascade). */
function useEntree(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!ref.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = gsap.from(ref.current.children, { opacity: 0, y: 16, stagger: 0.06, duration: 0.35, ease: "power2.out", clearProps: "all" });
    return () => { t.revert(); };
  }, [dep]);
  return ref;
}

/** Fenêtre (centrée sur ordinateur, panneau du bas sur mobile), dans .az-cpt pour les styles. */
export function Fenetre({ ouvert, titre, onFermer, pied, children }: { ouvert: boolean; titre: string; onFermer: () => void; pied: React.ReactNode; children: React.ReactNode }) {
  const [racine, setRacine] = useState<Element | null>(null);
  const boite = useRef<HTMLDivElement>(null);
  useEffect(() => { setRacine(document.querySelector(".az-cpt")); }, []);
  useEffect(() => {
    if (!ouvert) return;
    boite.current?.querySelector<HTMLElement>("select,textarea,input,button:not(.x)")?.focus();
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") onFermer(); };
    addEventListener("keydown", echap);
    return () => removeEventListener("keydown", echap);
  }, [ouvert, onFermer]);
  if (!racine) return null;
  return createPortal(
    <>
      <div className={`scrim${ouvert ? " on" : ""}`} onClick={onFermer} aria-hidden />
      <div ref={boite} className={`sheet dlg${ouvert ? " on" : ""}`} data-theme="jour" data-lenis-prevent role="dialog" aria-modal="true" aria-label={titre} inert={!ouvert}>
        <div className="grab" />
        <div className="sh"><b>{titre}</b><button className="x" type="button" aria-label="Fermer" onClick={onFermer}><X aria-hidden /></button></div>
        <div className="sb">{children}</div>
        <div className="sf">{pied}</div>
      </div>
    </>,
    racine,
  );
}

const fin = (r: ResaProprio) => `${periode(r.debut, r.fin)} ${r.fin.slice(0, 4)} · ${r.jours} jour${r.jours > 1 ? "s" : ""}${r.chauffeur ? " · avec chauffeur" : ""}`;
const historique = (n: number) => n ? `${n} location${n > 1 ? "s" : ""} terminée${n > 1 ? "s" : ""} sur AUTOZEN` : "Première location sur AUTOZEN";
const initiales = (nom: string) => nom.split(" ").map((m) => m[0]).join("").slice(0, 2).toUpperCase();

function CarteResa({ r, v, commission, message, actions }: { r: ResaProprio; v?: VehiculeProprio; commission: number; message?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <article className="rc">
      <div className="rph">{v && <Image src={v.photo} alt="" fill sizes="200px" style={styleCadrage(v.cadrage)} />}</div>
      <div className="rbd">
        <div className="rh"><b>{v ? `${v.nom} ${v.annee}` : "Véhicule"}</b><Pastille s={r.statut} /></div>
        <p className="m">{fin(r)} · réf. {r.reference}</p>
        <p className="m" style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span className="ava" style={{ width: 28, height: 28, fontSize: 11, background: "#ECE7DC", color: "#141414" }}>{r.client === "Client AUTOZEN" ? <User aria-hidden /> : initiales(r.client)}</span>
          <b style={{ color: "#141414" }}>{r.client}</b> · {historique(r.historique)}
        </p>
        {message && <p className="msg">{message}</p>}
        <div className="rft">
          <div className="rpr get"><b>{fcfa(r.net)} FCFA</b><span>vous recevez sur {fcfa(r.total)} FCFA payés ({commission} % de commission : {fcfa(r.commission)} FCFA)</span></div>
          {actions && <div className="ra">{actions}</div>}
        </div>
      </div>
    </article>
  );
}

/** Accepter en un clic (la carte glisse vers les locations) ; refuser demande un motif. */
function Repondre({ r, v, taux, passee, onFait }: { r: ResaProprio; v?: VehiculeProprio; taux: number | null; passee: boolean; onFait: (m: string) => void }) {
  const router = useRouter();
  const [refus, setRefus] = useState(false);
  const [motif, setMotif] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const bouton = useRef<HTMLButtonElement>(null);
  const fermer = useCallback(() => { setRefus(false); setErreur(null); }, []);
  const envoyer = (accepter: boolean) => {
    if (!accepter && !motif) { setErreur("Choisissez un motif."); return; }
    valider(accepter);
  };
  const valider = (accepter: boolean) => demarrer(async () => {
    const res = await repondreDemande(r.reference, accepter, accepter ? undefined : motif);
    if (!res.ok) { setErreur(res.message); return; }
    setRefus(false);
    const carte = bouton.current?.closest(".rc");
    const suite = () => { onFait(res.message); router.refresh(); };
    if (accepter && carte && !matchMedia("(prefers-reduced-motion: reduce)").matches) gsap.to(carte, { x: 40, opacity: 0, duration: 0.3, ease: "power2.in", onComplete: suite });
    else suite();
  });
  return (
    <>
      {erreur && !refus && <p className="az-alerte" role="alert" style={{ flexBasis: "100%" }}>{erreur}</p>}
      <button className="btn-o" type="button" onClick={() => { setErreur(null); setRefus(true); }} disabled={enCours}>Refuser</button>
      {!passee && <button ref={bouton} className="btn" type="button" onClick={() => envoyer(true)} disabled={enCours}>{enCours && !refus ? "Un instant…" : "Accepter"}</button>}
      <Fenetre ouvert={refus} titre="Refuser la demande" onFermer={fermer}
        pied={<><button className="btn-o" type="button" onClick={fermer} disabled={enCours}>Retour</button><button className="btn" type="button" onClick={() => envoyer(false)} disabled={enCours}>{enCours ? "Envoi…" : "Refuser la demande"}</button></>}>
        <p><b>{v ? `${v.nom} ${v.annee}` : "Véhicule"}</b> · {fin(r)} · {r.client}</p>
        <label className={`fld${erreur ? " bad" : ""}`}>
          <small>Motif</small>
          <select className="inp" value={motif} onChange={(e) => { setMotif(e.target.value); setErreur(null); }}>
            <option value="">Choisir</option>
            {MOTIFS_REFUS.map((m) => <option key={m}>{m}</option>)}
          </select>
          <span className="fh">Le client est prévenu. Il ne paie rien.</span>
          <span className="fe">{erreur}</span>
        </label>
        {taux !== null && <p className="m">Refuser trop souvent fait baisser votre taux d&apos;acceptation ({taux} % aujourd&apos;hui).</p>}
      </Fenetre>
    </>
  );
}

export function EspaceProprietaire({ profil, stats, commission, reservations, vehicules, versements }: {
  profil: Profil; stats: { note: number | null; avis: number; locations: number }; commission: number; reservations: ResaProprio[]; vehicules: VehiculeProprio[]; versements: VersementProprio[];
}) {
  const aujourdhui = useMemo(() => iso(new Date()), []);
  const parId = useMemo(() => new Map(vehicules.map((v) => [v.id, v])), [vehicules]);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); }, [toast]);

  const demandes = reservations.filter((r) => r.statut === "en_attente_proprietaire").sort((a, b) => a.debut.localeCompare(b.debut));
  const enCours = reservations.filter((r) => r.statut === "en_cours" || (r.statut === "confirmee" && r.debut <= aujourdhui && aujourdhui < r.fin));
  const aVenir = reservations.filter((r) => !enCours.includes(r) && (r.statut === "en_attente_paiement" || (r.statut === "confirmee" && r.debut > aujourdhui))).sort((a, b) => a.debut.localeCompare(b.debut));
  const terminees = reservations.filter((r) => r.statut === "terminee").sort((a, b) => b.fin.localeCompare(a.fin));
  const confirmees = [...enCours, ...aVenir].filter((r) => r.statut !== "en_attente_paiement");
  const somme = (L: ResaProprio[]) => L.reduce((s, r) => s + r.net, 0);
  // Versements réels (migration 15/16) : une location terminée ET payée est « à virer » tant qu'aucun versement ne la contient
  const dansVersement = new Map(versements.flatMap((v) => v.reservations.map((id) => [id, v] as const)));
  const aVirer = terminees.filter((r) => r.paiement === "confirme" && !dansVersement.has(r.id));
  const dejaVerse = versements.filter((v) => v.statut === "verse").reduce((s, v) => s + v.montant, 0);
  const [demandeEnCours, demarrerDemande] = useTransition();
  const router = useRouter();
  const demander = () => demarrerDemande(async () => { const r = await demanderVersement(); setToast(r.message); if (r.ok) router.refresh(); });
  const etatLigne = (r: ResaProprio) => {
    if (r.statut !== "terminee") return "à venir";
    const v = dansVersement.get(r.id);
    if (v) return v.statut === "verse" ? "versé" : "virement demandé";
    return r.paiement === "confirme" ? "à virer" : "terminée";
  };

  const [section, setSection] = useState<Section>("dem");
  const [onglet, setOnglet] = useState<OngletLoc>(enCours.length ? "now" : "next");
  const sections = [
    { id: "dem" as const, label: "Demandes", icone: <Tray aria-hidden />, n: demandes.length },
    { id: "loc" as const, label: "Locations", icone: <CalendarCheck aria-hidden />, n: enCours.length + aVenir.length },
    { id: "rev" as const, label: "Revenus", icone: <Wallet aria-hidden /> },
    { id: "veh" as const, label: "Mes véhicules", icone: <CarSimple aria-hidden />, n: vehicules.length },
  ];
  const liste = onglet === "now" ? enCours : onglet === "next" ? aVenir : terminees;
  const refDem = useEntree(`${section}${demandes.length}`);
  const refLoc = useEntree(`${section}${onglet}${liste.length}`);
  const refVeh = useEntree(section);
  const pot = somme(demandes.filter((r) => r.debut >= aujourdhui));
  const msgLoc = (r: ResaProprio) => {
    const v = parId.get(r.vehicule);
    if (r.statut === "en_attente_paiement") return <>Vous avez accepté. {r.client} a {r.expire ? `jusqu’à ${new Date(r.expire).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Abidjan" })}` : "2 h"} pour payer.</>;
    if (r.statut === "confirmee") return <>Payé. Remise des clés le {nomJour(r.debut)}{v?.recuperation ? ` : ${v.recuperation}` : ""}. Versement après la restitution.</>;
    if (r.statut === "en_cours") return <>Location en cours, retour le {nomJour(r.fin)}. Versement après la restitution.</>;
    return <>Versé après la restitution.</>;
  };
  const d = jour(aujourdhui);

  return (
    <div className="az-cpt">
      <div className="acc">
        <Tiroir>
          <div className="me"><span className="ini">{profil.initiales}</span><div><b>{profil.nom}</b><span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{profil.verifie ? <><SealCheck weight="fill" aria-hidden style={{ color: "#FAF8F3", flexShrink: 0 }} />Propriétaire vérifié</> : "Compte en attente de validation"}</span></div></div>
          <Onglets items={sections} actif={section} onChange={setSection} vertical />
          <Link className="btn full" href="/espace/annonce/nouvelle"><Plus aria-hidden />Ajouter un véhicule</Link>
          <Link className="lnk" href="/espace/justificatifs" style={{ color: "#CFC8BA", display: "inline-flex", gap: 8, alignItems: "center", minHeight: 44 }}><IdentificationCard aria-hidden />Mes justificatifs{!profil.verifie && " (à envoyer)"}</Link>
          <form action={deconnecter}><button className="lnk" type="submit" style={{ color: "#CFC8BA", display: "inline-flex", gap: 8, alignItems: "center" }}><SignOut aria-hidden />Se déconnecter</button></form>
        </Tiroir>
        <div className="mainc">
          <div className="hello"><div><p className="kick">Espace propriétaire</p><h1 className="h1">Bonjour {profil.prenom}</h1><p className="m">Aujourd&apos;hui, {JOURS[d.getUTCDay()]} {d.getUTCDate()} {MOIS[d.getUTCMonth()]} {d.getUTCFullYear()}</p></div></div>
          <div className="stats">
            <div className="stat"><b>{stats.note === null ? "–" : <Compteur valeur={stats.note} decimales={1} />}</b><span>note moyenne</span></div>
            <div className="stat"><b><Compteur valeur={stats.avis} /></b><span>avis</span></div>
            <div className="stat"><b><Compteur valeur={stats.locations} /></b><span>location{stats.locations > 1 ? "s" : ""} terminée{stats.locations > 1 ? "s" : ""}</span></div>
            <div className="stat"><b>{profil.taux === null ? "–" : <><Compteur valeur={profil.taux} /> %</>}</b><span>demandes acceptées</span></div>
          </div>
          <div className="mob-tabs"><Onglets items={sections} actif={section} onChange={setSection} /></div>

          {section === "dem" && (
            <section className="sec on"><h2 className="h2">Demandes à accepter</h2>
              {pot > 0 && (() => { const n = demandes.filter((r) => r.debut >= aujourdhui).length; return <p className="m">+ {fcfa(pot)} FCFA si vous acceptez {n > 1 ? `les ${n} demandes` : "la demande"} en attente.</p>; })()}
              <div className="list" ref={refDem}>
                {demandes.length ? demandes.map((r) => {
                  const v = parId.get(r.vehicule), passee = r.debut < aujourdhui;
                  return <CarteResa key={r.reference} r={r} v={v} commission={commission}
                    message={passee
                      ? <><b>La date de début est passée</b> : cette demande ne peut plus être acceptée. Refusez-la pour libérer les dates.</>
                      : <><b>Répondez sous 24 h</b>, sinon la demande expire. Si vous acceptez, le client a 2 h pour payer. Caution de {fcfa(v?.caution ?? 0)} FCFA à recevoir avec les clés.</>}
                    actions={<Repondre r={r} v={v} taux={profil.taux} passee={passee} onFait={setToast} />} />;
                }) : <Vide icone={<Tray size={40} aria-hidden />} titre="Aucune demande" texte="Les nouvelles demandes arrivent ici." />}
              </div>
            </section>
          )}

          {section === "loc" && (
            <section className="sec on"><h2 className="h2">Locations</h2>
              <Onglets items={[{ id: "now" as const, label: "En cours", n: enCours.length }, { id: "next" as const, label: "À venir", n: aVenir.length }, { id: "done" as const, label: "Terminées", n: terminees.length }]} actif={onglet} onChange={setOnglet} />
              <div className="list" ref={refLoc}>
                {liste.length ? liste.map((r) => <CarteResa key={r.reference} r={r} v={parId.get(r.vehicule)} commission={commission} message={msgLoc(r)} />)
                  : onglet === "now" ? <Vide icone={<SteeringWheel size={40} aria-hidden />} titre="Aucune location en cours" texte={`Aujourd’hui, ${nomJour(aujourdhui)}.${aVenir.length ? ` Prochain départ : ${nomJour(aVenir[0].debut)}.` : ""}`} />
                  : onglet === "next" ? <Vide icone={<CalendarBlank size={40} aria-hidden />} titre="Rien à venir" />
                  : <Vide icone={<FlagCheckered size={40} aria-hidden />} titre="Aucune location terminée" />}
              </div>
            </section>
          )}

          {section === "rev" && (
            <section className="sec on"><h2 className="h2">Revenus</h2>
              <div className="money">
                <div className="mo"><small>Déjà versé</small><b><Compteur valeur={dejaVerse} /> FCFA</b><span>{versements.filter((v) => v.statut === "verse").length ? `${versements.filter((v) => v.statut === "verse").length} virement(s), ${commission} % de commission déduite` : "Aucun virement pour l’instant"}</span></div>
                <div className="mo"><small>À venir</small><b className="up"><Compteur valeur={somme(confirmees)} /> FCFA</b><span>{confirmees.length ? `${confirmees.length} location${confirmees.length > 1 ? "s" : ""} payée${confirmees.length > 1 ? "s" : ""}, versé${confirmees.length > 1 ? "s" : ""} après la restitution` : "Aucune location payée à venir"}</span></div>
              </div>
              <div className="formc rev-virer" data-theme="jour">
                <div><small className="kick">À virer</small><b className="rev-montant">{fcfa(somme(aVirer))} FCFA</b>
                  <span className="m">{aVirer.length ? `${aVirer.length} location${aVirer.length > 1 ? "s" : ""} terminée${aVirer.length > 1 ? "s" : ""} et payée${aVirer.length > 1 ? "s" : ""}, pas encore virée${aVirer.length > 1 ? "s" : ""}.` : "Rien à virer pour le moment."}</span></div>
                <button className="btn" type="button" onClick={demander} disabled={demandeEnCours || !aVirer.length}>{demandeEnCours ? "Un instant…" : "Demander le virement"}</button>
              </div>
              <p className="m">Le client paie le prix affiché. AUTOZEN retient {commission} % et vous verse {100 - commission} % après la restitution du véhicule.</p>
              {versements.length > 0 && (
                <div className="tbl rev-vers">
                  <div className="tr th"><span>Demandé le</span><span>Virement</span><span className="r">Locations</span><span className="r">Statut</span><span className="r">Montant</span></div>
                  {versements.map((v) => (
                    <div className="tr" key={v.id}>
                      <span>{new Date(v.demande).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}</span>
                      <span className="hm">{v.virement ?? "–"}{v.verse && <small>versé le {new Date(v.verse).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</small>}</span>
                      <span className="r hm">{v.reservations.length}</span>
                      <span className="r hm">{v.statut === "verse" ? "Versé" : "En préparation"}</span>
                      <span className="r"><b>{fcfa(v.montant)} FCFA</b><small>{v.statut === "verse" ? "versé" : "en préparation"}</small></span>
                    </div>
                  ))}
                </div>
              )}
              <div className="tbl">
                <div className="tr th"><span>Restitution</span><span>Véhicule</span><span className="r">Payé (FCFA)</span><span className="r">Commission</span><span className="r">Vous recevez</span></div>
                {[...confirmees.sort((a, b) => b.fin.localeCompare(a.fin)), ...terminees].map((r) => {
                  const f = jour(r.fin), v = parId.get(r.vehicule);
                  return (
                    <div className="tr" key={r.reference}>
                      <span>{f.getUTCDate()} {MC[f.getUTCMonth()]} {f.getUTCFullYear()}<small>{r.reference}</small></span>
                      <span className="hm">{v?.nom ?? "Véhicule"}<small>{r.jours} jour{r.jours > 1 ? "s" : ""}</small></span>
                      <span className="r hm">{fcfa(r.total)}</span>
                      <span className="r hm">− {fcfa(r.commission)}</span>
                      <span className="r"><b>{fcfa(r.net)} FCFA</b><small>{etatLigne(r)}</small></span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {section === "veh" && (
            <section className="sec on">
              <div className="hello"><h2 className="h2">Mes véhicules</h2><Link className="btn" href="/espace/annonce/nouvelle"><Plus aria-hidden />Ajouter un véhicule</Link></div>
              <div className="list" ref={refVeh}>
                {vehicules.length ? vehicules.map((v) => (
                  <article className="rc" key={v.id}>
                    <div className="rph"><Image src={v.photo} alt="" fill sizes="200px" style={styleCadrage(v.cadrage)} /></div>
                    <div className="rbd">
                      <div className="rh"><b>{v.nom} {v.annee}</b><Pastille s={v.statut} /></div>
                      <p className="m">{v.lieu} · {v.boite} · {v.places} places</p>
                      {v.statut === "refuse" && v.motifRefus ? <p className="msg">Refusé par AUTOZEN : {v.motifRefus}</p>
                        : v.statut === "en_attente" ? <p className="msg">AUTOZEN vérifie la carte grise, l&apos;assurance et les photos avant la publication.</p>
                        : <p className="m">{v.avis ? <><Star weight="fill" aria-hidden /> {String(v.note).replace(".", ",")} ({v.avis} avis) · </> : null}{v.locations} location{v.locations > 1 ? "s" : ""} · {v.instantanee ? "Instantanée" : "Sur demande"}</p>}
                      <div className="rft">
                        <div className="rpr"><b>{fcfa(v.prixJour)} FCFA</b><span>par jour</span></div>
                        <div className="ra">{v.statut === "publie" && <Link className="btn-o" href={`/vehicule/${v.slug}`}>Voir la fiche</Link>}{v.statut !== "suspendu" && <Link className="btn-o" href={`/espace/annonce/${v.slug}`}>Modifier</Link>}<Link className="btn-o" href={`/espace/calendrier?v=${v.slug}`}>Calendrier</Link></div>
                      </div>
                    </div>
                  </article>
                )) : <Vide icone={<CarSimple size={40} aria-hidden />} titre="Aucun véhicule" texte="Ajoutez votre premier véhicule : AUTOZEN le valide avant la publication." />}
              </div>
              <div className="legend">
                <div><Pastille s="publie" />Visible dans le catalogue et réservable.</div>
                <div><Pastille s="en_attente" />AUTOZEN vérifie les documents et les photos.</div>
                <div><Pastille s="suspendu" />Masqué du catalogue, par vous ou par AUTOZEN.</div>
              </div>
            </section>
          )}
        </div>
      </div>
      {toast && <div className="toast on" role="status" aria-live="polite" style={{ opacity: 1, position: "fixed", left: 0, right: 0 }}><CheckCircle weight="fill" aria-hidden />{toast}</div>}
    </div>
  );
}
