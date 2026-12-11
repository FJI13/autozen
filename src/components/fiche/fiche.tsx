"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import {
  ArrowLeft, CaretLeft, CaretRight, CheckCircle, Clock, GasPump, Heart, IdentificationBadge, IdentificationCard,
  Images, Key, Lightning, MapPin, RoadHorizon, SealCheck, ShareNetwork, ShieldCheck, Star, SteeringWheel, User, Users, X, Check,
} from "@phosphor-icons/react";
import type { Fiche as DonneesFiche } from "@/lib/fiche";
import { datesParDefaut, fcfa, iso, nuits, periode } from "@/lib/location";
import { styleCadrage } from "@/lib/photos";
import { createBrowserSupabase } from "@/lib/supabase/navigateur";
import "./fiche.css";

gsap.registerPlugin(useGSAP);

// Fiche véhicule v2 : portage de design/extraits/v2-fiche-v1/script-3 (+ mobile : galerie au doigt, barre fixe).
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MC = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const jourUTC = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const court = (s: string) => { const d = jourUTC(s); return `${d.getUTCDate()} ${MC[d.getUTCMonth()]}`; };
const lendemain = (s: string) => iso(new Date(+jourUTC(s) + 864e5));
const moisAnnee = (s: string) => { const d = jourUTC(s.slice(0, 10)); return `${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const BADGES: Record<string, string> = { populaire: "Populaire", recent: "Récent", recommande: "Recommandé" };

function Etoiles({ note }: { note: number }) {
  return <div className="stars" aria-label={`${note} sur 5`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} weight={i <= note ? "fill" : "regular"} aria-hidden />)}</div>;
}

export function Fiche({ v }: { v: DonneesFiche }) {
  const params = useSearchParams();
  const defaut = useMemo(() => datesParDefaut(), []);
  const aujourdhui = useMemo(() => iso(new Date()), []);
  const [debut, setDebut] = useState(params.get("debut") || defaut.debut);
  const [fin, setFin] = useState(params.get("fin") || defaut.fin);
  const [opts, setOpts] = useState<string[]>([]);
  const [chauffeur, setChauffeur] = useState(v.chauffeur.mode === "obligatoire");
  const [livraison, setLivraison] = useState<"sur-place" | "domicile" | "aeroport">("sur-place");
  const [choix, setChoix] = useState<string | null>(null); // premier jour cliqué dans le calendrier
  const [msgCal, setMsgCal] = useState("");
  const [libreEnDirect, setLibreEnDirect] = useState<boolean | null>(null);
  const [mois0, setMois0] = useState(() => { const d = jourUTC(params.get("debut") || defaut.debut); d.setUTCDate(1); return d; });
  const [lb, setLb] = useState<number | null>(null);
  const [favori, setFavori] = useState(false);
  const [indexGal, setIndexGal] = useState(0);
  const racine = useRef<HTMLDivElement>(null);

  const occupeLe = (s: string) => v.occupe.some((r) => s >= r.debut && s < r.fin);
  const libre = (a: string, b: string) => { for (let t = a; t < b; t = lendemain(t)) if (occupeLe(t)) return false; return true; };

  // Calcul du total (règle de la maquette ; le prix final est recalculé en base au moment de réserver)
  const n = nuits(debut, fin);
  const lignes: [string, number][] = [];
  if (n > 0) {
    const s = Math.floor(n / 7), r = n % 7;
    if (s) lignes.push([`Tarif semaine × ${s}`, s * (v.prixSemaine ?? v.prixJour * 7)]);
    if (r) lignes.push([`${fcfa(v.prixJour)} FCFA × ${r} jour${r > 1 ? "s" : ""}`, r * v.prixJour]);
    v.options.filter((o) => opts.includes(o.id)).forEach((o) => lignes.push([o.nom, o.unite === "jour" ? o.prix * n : o.prix]));
    if (chauffeur && v.chauffeur.mode !== "non") lignes.push([`Chauffeur × ${n} jour${n > 1 ? "s" : ""}`, v.chauffeur.prixJour * n]);
    if (livraison === "domicile") lignes.push(["Livraison", v.livraison.frais]);
    if (livraison === "aeroport" && v.livraison.aeroport) lignes.push(["Livraison aéroport", v.livraison.aeroport]);
  }
  const total = lignes.reduce((s, l) => s + l[1], 0);
  const erreur = n < 1 ? "La date de fin doit suivre la date de début."
    : debut < aujourdhui ? "La date de début est déjà passée."
    : !libre(debut, fin) || libreEnDirect === false ? "Ces dates ne sont pas toutes libres : voir le calendrier." : "";

  // Disponibilité vérifiée EN DIRECT dans la base (le calendrier vient d'un cache d'une heure)
  useEffect(() => {
    if (n < 1) return;
    let annule = false;
    const t = setTimeout(async () => {
      const { data, error } = await createBrowserSupabase().rpc("vehicule_disponible", { p_vehicule: v.id, p_debut: debut, p_fin: fin });
      if (!annule && !error) setLibreEnDirect(Boolean(data));
    }, 300);
    return () => { annule = true; clearTimeout(t); };
  }, [v.id, debut, fin, n]);

  const changerDates = (d: string, f: string) => { setLibreEnDirect(null); setDebut(d); setFin(f); };
  const cliquerJour = (s: string) => {
    if (!choix || s <= choix) { setChoix(s); changerDates(s, lendemain(s)); setMsgCal("Choisissez maintenant le jour du retour."); return; }
    if (!libre(choix, s)) { setMsgCal("Une réservation existe entre ces dates."); return; }
    changerDates(choix, s); setChoix(null); setMsgCal("");
  };

  // Total qui roule (M9)
  const refsTotal = useRef<(HTMLElement | null)[]>([]);
  useEffect(() => {
    const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tweens = refsTotal.current.filter(Boolean).map((el) => {
      const o = { v: Number(el!.dataset.cur || 0) };
      if (RM) { el!.textContent = fcfa(total); el!.dataset.cur = String(total); return null; }
      return gsap.to(o, { v: total, duration: 0.7, ease: "power3.out", onUpdate: () => { el!.textContent = fcfa(o.v); el!.dataset.cur = String(o.v); } });
    });
    return () => tweens.forEach((t) => t?.kill());
  }, [total]);

  // M5 : photo principale en volet à l'arrivée
  useGSAP(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const premier = racine.current!.querySelector(".gal button");
    if (!premier) return;
    gsap.fromTo(premier, { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 1, ease: "power3.inOut", delay: 0.3 });
    gsap.from(racine.current!.querySelectorAll(".gal button:not(:first-child)"), { opacity: 0, duration: 0.6, stagger: 0.08, delay: 0.6 });
  }, { scope: racine });

  // Plein écran : Échap, flèches ; la page ne défile plus derrière
  useEffect(() => {
    if (lb === null) return;
    document.documentElement.style.overflow = "hidden";
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLb(null);
      if (e.key === "ArrowLeft") setLb((i) => ((i ?? 0) - 1 + v.galerie.length) % v.galerie.length);
      if (e.key === "ArrowRight") setLb((i) => ((i ?? 0) + 1) % v.galerie.length);
    };
    addEventListener("keydown", touche);
    return () => { removeEventListener("keydown", touche); document.documentElement.style.overflow = ""; };
  }, [lb, v.galerie.length]);

  const partager = async () => {
    const url = location.href.split("?")[0];
    try { if (navigator.share) await navigator.share({ title: `${v.nom} ${v.annee} · AUTOZEN`, url }); else await navigator.clipboard.writeText(url); } catch {}
  };

  const p = v.proprietaire;
  const cta = v.instantanee ? "Réserver et payer" : "Envoyer la demande";
  const lienReserver = `/reserver/${v.slug}?${new URLSearchParams({ debut, fin, ...(opts.length ? { options: opts.join(",") } : {}), ...(chauffeur && v.chauffeur.mode === "optionnel" ? { chauffeur: "1" } : {}), ...(livraison !== "sur-place" ? { livraison } : {}) })}`;
  const retour = `/vehicules?ville=${v.ville}&debut=${debut}&fin=${fin}`;
  const mois = [0, 1].map((k) => { const m = new Date(mois0); m.setUTCMonth(m.getUTCMonth() + k); return m; });

  return (
    <div className="az-fiche" ref={racine}>
      <div className="crumb">
        <Link href={retour}><ArrowLeft aria-hidden />Retour aux résultats</Link>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn-o" type="button" onClick={partager} aria-label="Partager"><ShareNetwork aria-hidden /><span>Partager</span></button>
          <button className="btn-o" type="button" onClick={() => setFavori(!favori)} aria-pressed={favori} aria-label="Favori"><Heart weight={favori ? "fill" : "regular"} color={favori ? "#FF4D6A" : undefined} aria-hidden /><span>Favori</span></button>
        </div>
      </div>

      <div className="gal" data-n={Math.min(v.galerie.length, 5)} onScroll={(e) => { const g = e.currentTarget; setIndexGal(Math.round(g.scrollLeft / g.clientWidth)); }}>
        {v.galerie.map((ph, i) => (
          <button key={ph.src} type="button" onClick={() => setLb(i)} aria-label={`Agrandir la photo ${i + 1} sur ${v.galerie.length}`}>
            <Image src={ph.src} alt={i ? "" : `${v.nom} ${v.annee}`} fill priority={i === 0} sizes={i ? "(max-width: 760px) 100vw, 25vw" : "(max-width: 760px) 100vw, 50vw"} style={styleCadrage(ph.cadrage)} />
          </button>
        ))}
        <button className="btn-o all" type="button" onClick={() => setLb(0)}><Images aria-hidden />Voir les {v.galerie.length} photos</button>
      </div>
      <div className="galc" aria-hidden="true"><span>{indexGal + 1} / {v.galerie.length}</span></div>

      <div className="fiche">
        <div>
          <section className="sx">
            <div className="pills">
              <span className={`pill${v.instantanee ? " ink" : ""}`}>{v.instantanee ? <Lightning aria-hidden /> : <Clock aria-hidden />}{v.instantanee ? "Instantanée" : "Sur demande"}</span>
              <span className="pill dark">{v.categorie}</span>
              {v.badges.map((b) => <span key={b} className="pill dark">{BADGES[b] ?? b}</span>)}
            </div>
            <h1 className="h1">{v.nom} {v.annee}</h1>
            <div className="meta">
              {v.avis ? <span><Star weight="fill" aria-hidden /> <b>{String(v.note).replace(".", ",")}</b> ({v.avis} avis)</span> : <span>Nouveau</span>}
              <span><MapPin aria-hidden /> {v.lieu}</span>
              <span>{v.locations} location{v.locations > 1 ? "s" : ""}</span>
            </div>
            <div className="price"><b>{fcfa(v.prixJour)} FCFA</b><span>/ jour{v.prixSemaine ? ` · ${fcfa(v.prixSemaine)} FCFA la semaine` : ""}</span></div>
          </section>

          <section className="sx"><h2 className="h2">Caractéristiques</h2>
            <div className="specs">
              <div className="spec"><Users size={24} aria-hidden /><b>{v.places} places</b></div>
              <div className="spec"><SteeringWheel size={24} aria-hidden /><b>{v.boite}</b><span>boîte</span></div>
              <div className="spec"><GasPump size={24} aria-hidden /><b>{v.carburant}</b><span>carburant</span></div>
              <div className="spec"><RoadHorizon size={24} aria-hidden /><b>{v.kmInclus} km / jour</b><span>inclus, puis {fcfa(v.kmSup)} FCFA le km</span></div>
            </div>
            <p className="desc">{v.description}</p>
          </section>

          {v.equipements.length > 0 && (
            <section className="sx"><h2 className="h2">Équipements</h2>
              <ul className="equip">{v.equipements.map((e) => <li key={e}><Check size={22} aria-hidden />{e}</li>)}</ul>
            </section>
          )}

          {p && (
            <section className="sx"><h2 className="h2">Propriétaire</h2>
              <div className="own"><span className="ini">{p.initiales}</span>
                <div>
                  <div className="nm"><b>{p.nom}</b>{p.verifie && <span className="pill ok"><SealCheck weight="fill" aria-hidden />Vérifié</span>}<span className="m">{p.type === "agence" ? "Agence" : "Particulier"} · membre depuis {moisAnnee(p.membreDepuis)}</span></div>
                  <ul>
                    {p.tempsReponse && <li><Clock aria-hidden />Répond en {p.tempsReponse}</li>}
                    {p.taux !== null && <li><CheckCircle aria-hidden />{p.taux} % de demandes acceptées</li>}
                    {p.note !== null && <li><Star weight="fill" aria-hidden />{String(p.note).replace(".", ",")} sur 5 ({p.avis} avis)</li>}
                    <li><Key aria-hidden />{p.locations} locations terminées</li>
                    {p.justificatifs.length > 0 && <li style={{ gridColumn: "1/-1" }}><IdentificationCard aria-hidden />Vérifiés par AUTOZEN : {p.justificatifs.join(", ")}</li>}
                  </ul>
                </div>
              </div>
            </section>
          )}

          <section className="sx" id="dispo"><h2 className="h2">Disponibilités</h2>
            <div className="cal cream" data-theme="jour">
              <div className="calh">
                <b>{n > 0 ? `Du ${court(debut)} au ${court(fin)}` : "Choisissez vos dates"}</b>
                <div className="nav">
                  <button className="x" type="button" aria-label="Mois précédent" onClick={() => setMois0((m) => { const x = new Date(m); x.setUTCMonth(x.getUTCMonth() - 1); return x; })}><CaretLeft aria-hidden /></button>
                  <button className="x" type="button" aria-label="Mois suivant" onClick={() => setMois0((m) => { const x = new Date(m); x.setUTCMonth(x.getUTCMonth() + 1); return x; })}><CaretRight aria-hidden /></button>
                </div>
              </div>
              <div className="cms">
                {mois.map((m) => {
                  const y = m.getUTCFullYear(), mo = m.getUTCMonth(), nbj = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(), decal = (m.getUTCDay() + 6) % 7;
                  return (
                    <div className="cm" key={`${y}-${mo}`}><b>{MOIS[mo]} {y}</b>
                      <div className="cg">
                        {["L", "M", "M", "J", "V", "S", "D"].map((x, i) => <span key={i} className="wd" aria-hidden="true">{x}</span>)}
                        {Array.from({ length: decal }, (_, i) => <span key={`v${i}`} />)}
                        {Array.from({ length: nbj }, (_, i) => {
                          const s = iso(new Date(Date.UTC(y, mo, i + 1))), passe = s < aujourdhui, oc = occupeLe(s), bord = s === debut || s === fin, dedans = s > debut && s < fin;
                          return <button key={s} type="button" className={`${oc ? "busy" : ""}${dedans ? " in" : ""}${bord ? " edge" : ""}`} disabled={passe || oc} aria-pressed={bord} aria-label={`${i + 1} ${MOIS[mo]}${oc ? ", réservé" : ""}`} onClick={() => cliquerJour(s)}>{i + 1}</button>;
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="calmsg" aria-live="polite">{msgCal}</p>
              <div className="legend"><span><i style={{ background: "#fff" }} />Libre</span><span><i style={{ background: "#ECE7DC" }} /><s>Réservé</s></span><span><i style={{ background: "#141414", borderColor: "#141414" }} />Vos dates</span></div>
            </div>
            <p className="m">Récupération : {v.recuperation}. {v.livraison.possible ? `Livraison possible (${fcfa(v.livraison.frais)} FCFA${v.livraison.aeroport ? `, aéroport ${fcfa(v.livraison.aeroport)} FCFA` : ""}).` : "Pas de livraison pour ce véhicule."}</p>
          </section>

          {v.politique && (
            <section className="sx"><h2 className="h2">Annulation {v.politique.nom.toLowerCase()}</h2><p className="m">{v.politique.resume}</p>
              <div className="pol">{v.politique.paliers.map((pa) => <div className="pal" key={pa.condition}><b>{pa.remboursement_pourcent} %</b><span>{pa.condition}</span></div>)}</div>
            </section>
          )}

          <section className="sx"><h2 className="h2">Conditions</h2>
            <ul className="conds">
              <li><User aria-hidden />{v.conditions.age} ans minimum, permis depuis {v.conditions.permis} ans</li>
              {v.conditions.documents.length > 0 && <li><IdentificationBadge aria-hidden />{v.conditions.documents.join(" et ")}</li>}
              {v.conditions.carburant && <li><GasPump aria-hidden />Carburant : {v.conditions.carburant.toLowerCase()}</li>}
              {v.conditions.caution && <li><ShieldCheck aria-hidden />{v.conditions.caution}</li>}
            </ul>
          </section>

          <section className="sx">
            <div className="rsum"><b>{v.avis ? String(v.note).replace(".", ",") : "–"}</b><div><h2 className="h2">Avis</h2><span className="m">{v.avisListe.length} avis, uniquement après une location terminée</span></div></div>
            {v.avisListe.length ? (
              <div className="revs">{v.avisListe.map((a, i) => (
                <div className="rv" key={i}><div className="who"><span className="ini">{a.initiales}</span><div><b>{a.auteur}</b><small>{moisAnnee(a.date).replace(/^./, (c) => c.toUpperCase())}{a.commune ? ` · ${a.commune}` : ""}</small></div></div><Etoiles note={a.note} /><p>{a.texte}</p></div>
              ))}</div>
            ) : <p className="m">Pas encore d&apos;avis pour ce véhicule.</p>}
          </section>
        </div>

        <aside className="book cream" data-theme="jour" aria-label="Réservation" data-lenis-prevent>
          <div className="bkp"><div><b>{fcfa(v.prixJour)} FCFA</b><span>/ jour</span></div><span className={`pill${v.instantanee ? " ink" : ""}`}>{v.instantanee ? <Lightning aria-hidden /> : <Clock aria-hidden />}{v.instantanee ? "Instantanée" : "Sur demande"}</span></div>
          <div className="dates">
            <label className="fld"><small>Début</small><input className="inp" type="date" value={debut} min={aujourdhui} onChange={(e) => { setChoix(null); changerDates(e.target.value, fin); if (e.target.value) setMois0(() => { const d = jourUTC(e.target.value); d.setUTCDate(1); return d; }); }} /></label>
            <label className="fld"><small>Fin</small><input className="inp" type="date" value={fin} min={debut || aujourdhui} onChange={(e) => { setChoix(null); changerDates(debut, e.target.value); }} /></label>
          </div>
          <p className="nts">{n > 0 ? <><b>{n} jour{n > 1 ? "s" : ""}</b> · {periode(debut, fin)}</> : "Choisissez une date de fin après la date de début."}</p>
          {v.options.length > 0 && (
            <div className="bkg"><small>Options</small>
              {v.options.map((o) => <label className="opt" key={o.id}><input type="checkbox" checked={opts.includes(o.id)} onChange={(e) => setOpts((x) => e.target.checked ? [...x, o.id] : x.filter((y) => y !== o.id))} /><span>{o.nom}</span><em>{fcfa(o.prix)} FCFA / {o.unite}</em></label>)}
            </div>
          )}
          {v.chauffeur.mode === "optionnel" && <label className="opt"><input type="checkbox" checked={chauffeur} onChange={(e) => setChauffeur(e.target.checked)} /><span>Avec chauffeur</span><em>{fcfa(v.chauffeur.prixJour)} FCFA / jour</em></label>}
          {v.chauffeur.mode === "obligatoire" && <p className="m">Chauffeur inclus obligatoirement : {fcfa(v.chauffeur.prixJour)} FCFA / jour.</p>}
          {v.chauffeur.mode === "non" && <p className="m">Sans chauffeur (non proposé pour ce véhicule).</p>}
          {v.livraison.possible ? (
            <select className="inp" aria-label="Récupération ou livraison" value={livraison} onChange={(e) => setLivraison(e.target.value as typeof livraison)}>
              <option value="sur-place">Récupération : {v.recuperation}</option>
              <option value="domicile">Livraison à l&apos;adresse de votre choix (+{fcfa(v.livraison.frais)} FCFA)</option>
              {v.livraison.aeroport && <option value="aeroport">Livraison à l&apos;aéroport (+{fcfa(v.livraison.aeroport)} FCFA)</option>}
            </select>
          ) : <p className="m">Récupération : {v.recuperation}. Pas de livraison.</p>}
          <div className="lines">{lignes.map(([l, m]) => <div className="ln" key={l}><span>{l}</span><span>{fcfa(m)} FCFA</span></div>)}</div>
          <div className="tot"><span>Total</span><b><span ref={(e) => { refsTotal.current[0] = e; }}>0</span> FCFA</b></div>
          {erreur && <p className="err" role="alert">{erreur}</p>}
          {erreur ? <button className="btn lg full" type="button" disabled>{cta}</button> : <Link className="btn lg full" href={lienReserver}>{cta}</Link>}
          <p className="caut"><b>Caution {fcfa(v.caution)} FCFA, à part.</b> Remise au propriétaire avec les clés, jamais prélevée en ligne.</p>
          <p className="bnote">{v.instantanee
            ? "Le paiement confirme la réservation. Vous avez 30 minutes pour payer."
            : `${p?.nom ?? "Le propriétaire"} répond sous 24 h${p?.tempsReponse ? ` (en général en ${p.tempsReponse})` : ""}. Vous payez seulement après son accord, dans les 2 h.`}</p>
          <div className="pays">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/paiement/orange-money.svg" alt="Orange Money" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/paiement/mtn.svg" alt="MTN MoMo" /><span>Moov Money</span><span>Wave</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/paiement/visa.svg" alt="Visa" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/paiement/mastercard.svg" alt="Mastercard" />
          </div>
        </aside>
      </div>

      {/* Mobile : barre fixe avec le total */}
      <div className="mbar" data-theme="jour">
        <div className="mt"><b><span ref={(e) => { refsTotal.current[1] = e; }}>0</span> FCFA</b><span>{n > 0 ? `${periode(debut, fin)} · ${n} jour${n > 1 ? "s" : ""}` : "Dates à choisir"}</span></div>
        {erreur ? <button className="btn" type="button" disabled>{cta}</button> : <Link className="btn" href={lienReserver}>{cta}</Link>}
      </div>

      {/* Plein écran */}
      <div className={`lb${lb !== null ? " on" : ""}`} role="dialog" aria-modal="true" aria-label="Photos en plein écran" aria-hidden={lb === null}>
        {lb !== null && (
          <>
            <div className="frame"><Image src={v.galerie[lb].src} alt="" fill sizes="90vw" style={styleCadrage(v.galerie[lb].cadrage)} /></div>
            <button className="x" type="button" aria-label="Fermer" onClick={() => setLb(null)}><X aria-hidden /></button>
            <button className="x pv" type="button" aria-label="Photo précédente" onClick={() => setLb((lb - 1 + v.galerie.length) % v.galerie.length)}><CaretLeft aria-hidden /></button>
            <button className="x nx" type="button" aria-label="Photo suivante" onClick={() => setLb((lb + 1) % v.galerie.length)}><CaretRight aria-hidden /></button>
            <p className="ct">{lb + 1} / {v.galerie.length}</p>
          </>
        )}
      </div>
    </div>
  );
}
