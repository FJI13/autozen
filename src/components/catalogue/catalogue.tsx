"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { gsap } from "gsap";
import { Flip } from "gsap/Flip";
import { MagnifyingGlass, SlidersHorizontal, X } from "@phosphor-icons/react";
import { CarteVehicule } from "@/components/carte-vehicule";
import type { DonneesCatalogue, VehiculeCatalogue } from "@/lib/catalogue";
import { mesFavoris } from "@/lib/compte/client";
import { datesParDefaut, fcfa, iso, nuits, periode } from "@/lib/location";
import "./catalogue.css";

gsap.registerPlugin(Flip);

// Catalogue v2 : portage de design/extraits/v2-catalogue-v2/script-5 (+ mobile : barre « Filtres » et panneau du bas).
// Filtrage et tri dans le navigateur (28 annonces) ; Flip anime le réordonnancement des cartes.

const PRIX = [20000, 30000, 50000, 100000, 200000, 500000, 1500000];
type Filtres = { cats: string[]; p: number; boite: string; places: number; chauf: string; livr: boolean; mode: string };
const VIDE: Filtres = { cats: [], p: PRIX.length - 1, boite: "", places: 0, chauf: "", livr: false, mode: "" };
const TRIS: Record<string, (a: VehiculeCatalogue, b: VehiculeCatalogue) => number> = {
  pop: (a, b) => b.locations - a.locations || (b.note ?? 0) - (a.note ?? 0),
  asc: (a, b) => a.prixJour - b.prixJour,
  desc: (a, b) => b.prixJour - a.prixJour,
  note: (a, b) => (b.note ?? 0) - (a.note ?? 0) || b.avis - a.avis,
};

function Segment<T extends string | number>({ valeur, options, onChange }: { valeur: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map(([v, l]) => <button key={String(v)} type="button" aria-pressed={v === valeur} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}

export function Catalogue({ d }: { d: DonneesCatalogue }) {
  // Favoris du client connecté : la page est statique (cache 1 h), on les demande après le chargement
  const [favoris, setFavoris] = useState<Set<string>>(new Set());
  useEffect(() => { mesFavoris().then((ids) => setFavoris(new Set(ids))).catch(() => {}); }, []);
  const params = useSearchParams();
  const router = useRouter();
  const chemin = usePathname();

  // Recherche (ville, dates) : vient de l'URL (accueil) ; accepte l'identifiant ou le nom de la ville
  const villeUrl = params.get("ville");
  const ville = d.villes.find((v) => v.id === villeUrl || v.nom === villeUrl)?.id ?? "abidjan";
  const defaut = useMemo(() => datesParDefaut(), []);
  const debut = params.get("debut") || defaut.debut, fin = params.get("fin") || defaut.fin;
  const jours = nuits(debut, fin);
  const [erreurDates, setErreurDates] = useState(false);

  const catUrl = params.get("categorie");
  const [f, setF] = useState<Filtres>(() => ({ ...VIDE, cats: catUrl && d.categories.some((c) => c.id === catUrl) ? [catUrl] : [], chauf: params.get("chauffeur") === "avec" ? "avec" : "" }));
  const [tri, setTri] = useState("pop");
  const [panneau, setPanneau] = useState(false);

  const liste = useMemo(() => d.vehicules.filter((v) => v.ville === ville
    && (!f.cats.length || f.cats.includes(v.categorie))
    && v.prixJour <= PRIX[f.p]
    && (!f.boite || v.boite === f.boite)
    && v.places >= f.places
    && (f.chauf !== "avec" || v.chauffeur !== "non")
    && (f.chauf !== "sans" || v.chauffeur !== "obligatoire")
    && (!f.livr || v.livraison)
    && (!f.mode || (f.mode === "instantanee") === v.instantanee)).sort(TRIS[tri]), [d.vehicules, ville, f, tri]);
  const nActifs = f.cats.length + Number(f.p < PRIX.length - 1) + Number(!!f.boite) + Number(!!f.places) + Number(!!f.chauf) + Number(f.livr) + Number(!!f.mode);
  const nomVille = d.villes.find((v) => v.id === ville)?.nom ?? ville;

  // Flip : on mémorise la position des cartes AVANT le changement, puis on anime APRÈS le rendu
  const grille = useRef<HTMLDivElement>(null);
  const etat = useRef<Flip.FlipState | null>(null);
  const premier = useRef(true);
  const RM = typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const changer = (fn: () => void) => { if (!RM && grille.current) etat.current = Flip.getState(grille.current.querySelectorAll(".vc")); fn(); };
  const maj = (p: Partial<Filtres>) => changer(() => setF((x) => ({ ...x, ...p })));

  useLayoutEffect(() => {
    const cartes = grille.current?.querySelectorAll(".vc");
    if (!cartes?.length || RM) return;
    if (premier.current) {
      premier.current = false;
      gsap.from(cartes, { y: 40, opacity: 0, duration: 0.6, stagger: 0.06, ease: "power3.out", delay: 0.2, clearProps: "all" });
      return;
    }
    if (!etat.current) return;
    Flip.from(etat.current, {
      duration: 0.55, ease: "power3.inOut", absolute: true, stagger: 0.02, nested: true,
      onEnter: (e) => gsap.fromTo(e, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.05, ease: "power3.out" }),
      onLeave: (e) => gsap.to(e, { opacity: 0, scale: 0.94, duration: 0.25 }),
    });
    etat.current = null;
  }, [liste, RM]);

  // Compteur qui roule (M9)
  const compteur = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = compteur.current; if (!el) return;
    const o = { v: Number(el.dataset.cur || 0) };
    if (RM) { el.textContent = String(liste.length); return; }
    const t = gsap.to(o, { v: liste.length, duration: 0.7, ease: "power3.out", onUpdate: () => { el.textContent = String(Math.round(o.v)); el.dataset.cur = String(o.v); } });
    return () => { t.kill(); };
  }, [liste.length, RM]);

  // Panneau du bas : bloque le défilement de la page pendant qu'il est ouvert
  useLayoutEffect(() => {
    document.documentElement.style.overflow = panneau ? "hidden" : "";
    return () => { document.documentElement.style.overflow = ""; };
  }, [panneau]);

  const rechercher = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const dd = String(fd.get("debut") || ""), ff = String(fd.get("fin") || "");
    if (nuits(dd, ff) < 1) { setErreurDates(true); return; }
    setErreurDates(false);
    const q = new URLSearchParams(params.toString());
    q.set("ville", String(fd.get("ville"))); q.set("debut", dd); q.set("fin", ff);
    changer(() => router.replace(`${chemin}?${q}`, { scroll: false }));
  };

  const voirN = liste.length ? `Voir ${liste.length} véhicule${liste.length > 1 ? "s" : ""}` : "Aucun véhicule";
  const filtres = (mobile: boolean) => (
    <>
      {!mobile && <div className="fhd"><b>Filtres</b><button className="lnk" type="button" onClick={() => maj(VIDE)}>Tout effacer</button></div>}
      <div className="fg"><b>Catégorie</b>
        <div className="chips">{d.categories.map((c) => (
          <button key={c.id} className="chip" type="button" aria-pressed={f.cats.includes(c.id)}
            onClick={() => maj({ cats: f.cats.includes(c.id) ? f.cats.filter((x) => x !== c.id) : [...f.cats, c.id] })}>{c.nom}</button>
        ))}</div>
      </div>
      <div className="fg"><b>Prix par jour <span>{f.p === PRIX.length - 1 ? "Tous les prix" : `jusqu’à ${fcfa(PRIX[f.p])} FCFA`}</span></b>
        <input className="rng" type="range" min={0} max={PRIX.length - 1} step={1} value={f.p} aria-label="Prix maximum par jour" onChange={(e) => maj({ p: +e.target.value })} />
      </div>
      <div className="fg"><b>Boîte</b><Segment valeur={f.boite} options={[["", "Toutes"], ["automatique", "Automatique"], ["manuelle", "Manuelle"]]} onChange={(v) => maj({ boite: v })} /></div>
      <div className="fg"><b>Places</b><Segment valeur={f.places} options={[[0, "Toutes"], [4, "4 et +"], [5, "5 et +"], [7, "7 et +"]]} onChange={(v) => maj({ places: v })} /></div>
      <div className="fg"><b>Chauffeur</b><Segment valeur={f.chauf} options={[["", "Peu importe"], ["avec", "Avec"], ["sans", "Sans"]]} onChange={(v) => maj({ chauf: v })} /></div>
      <div className="fg"><label className="tog"><span>Livraison possible</span><input type="checkbox" checked={f.livr} onChange={(e) => maj({ livr: e.target.checked })} /></label></div>
      <div className="fg"><b>Mode de réservation</b><Segment valeur={f.mode} options={[["", "Tous"], ["instantanee", "Instantanée"], ["sur_demande", "Sur demande"]]} onChange={(v) => maj({ mode: v })} /></div>
    </>
  );
  const choixTri = (
    <select className="inp" aria-label="Trier par" value={tri} onChange={(e) => changer(() => setTri(e.target.value))}>
      <option value="pop">Popularité</option><option value="asc">Prix croissant</option><option value="desc">Prix décroissant</option><option value="note">Mieux notés</option>
    </select>
  );

  return (
    <div className="az-cat">
      <section className="hero">
        <div className="ttl">
          <div><p className="kick">Catalogue</p><h1 className="h1">Voitures à louer</h1></div>
          {jours > 0 && <p className="m">{periode(debut, fin)} · {jours} jour{jours > 1 ? "s" : ""}</p>}
        </div>
        <form className="srch cream" data-theme="jour" onSubmit={rechercher} noValidate key={`${ville}-${debut}-${fin}`}>
          <label className="fld"><small>Ville</small><select className="inp" name="ville" defaultValue={ville}>{d.villes.map((v) => <option key={v.id} value={v.id}>{v.nom}</option>)}</select></label>
          <label className="fld"><small>Début</small><input className="inp" type="date" name="debut" defaultValue={debut} min={iso(new Date())} /></label>
          <label className="fld"><small>Fin</small><input className="inp" type="date" name="fin" defaultValue={fin} min={iso(new Date())} /></label>
          <button className="btn" type="submit"><MagnifyingGlass size={20} aria-hidden />Rechercher</button>
        </form>
        {erreurDates && <p className="m erreur" role="alert">La date de fin doit suivre la date de début.</p>}
      </section>

      <div className="bar">
        <button className="btn-o fbtn" type="button" onClick={() => setPanneau(true)} aria-haspopup="dialog">
          <SlidersHorizontal size={20} aria-hidden />Filtres{nActifs > 0 && <span className="badge">{nActifs}</span>}
        </button>
        {choixTri}
      </div>

      <div className="layout">
        <aside className="filters cream" data-theme="jour" aria-label="Filtres" data-lenis-prevent>{filtres(false)}</aside>
        <section aria-label="Résultats">
          <div className="rhead">
            <p className="count" aria-live="polite"><b ref={compteur}>{liste.length}</b>véhicule{liste.length > 1 ? "s" : ""} à {nomVille}</p>
            <label className="sort">Trier par {choixTri}</label>
          </div>
          <div className="grid" ref={grille}>
            {liste.map((v) => <CarteVehicule key={v.id} v={v} jours={jours} lien={`/vehicule/${v.slug}?debut=${debut}&fin=${fin}`} favoriInitial={favoris.has(v.id)} />)}
          </div>
          {!liste.length && (
            <div className="empty">
              <MagnifyingGlass size={40} aria-hidden /><b className="h2">Aucun véhicule</b>
              <p>Aucune voiture ne correspond à ces filtres à {nomVille}. Élargissez le prix, retirez un filtre ou essayez une autre ville.</p>
              <button className="btn" type="button" onClick={() => maj(VIDE)}>Effacer les filtres</button>
            </div>
          )}
        </section>
      </div>

      {/* Mobile : panneau des filtres */}
      <div className={`scrim${panneau ? " on" : ""}`} onClick={() => setPanneau(false)} aria-hidden="true" />
      <div className={`sheet${panneau ? " on" : ""}`} data-theme="jour" role="dialog" aria-modal="true" aria-label="Filtres" data-lenis-prevent>
        <div className="grab" />
        <div className="sh"><b>Filtres</b><button className="x" type="button" aria-label="Fermer" onClick={() => setPanneau(false)}><X aria-hidden /></button></div>
        <div className="sb"><div className="filters">{filtres(true)}</div></div>
        <div className="sf"><button className="lnk" type="button" onClick={() => maj(VIDE)}>Tout effacer</button><button className="btn full" type="button" onClick={() => setPanneau(false)}>{voirN}</button></div>
      </div>
    </div>
  );
}
