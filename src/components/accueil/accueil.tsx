"use client";

import { Zen } from "@/components/zen/zen";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight, CalendarBlank, Clock, Heart, Lightning, MagnifyingGlass, MapPin, Star,
} from "@phosphor-icons/react";
import type { DonneesAccueil, VoitureAccueil } from "@/lib/donnees-accueil";
import { styleCadrage } from "@/lib/photos";
import contour from "@/data/contour-ci.json";
import { useAnimationsAccueil } from "./animations";
import { ActionsEnTete } from "@/components/en-tete";
import "./accueil.css";
import "./accueil-mobile.css";

const fmt = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
const PAIEMENTS: ([string, string] | [string])[] = [
  ["/paiement/orange-money.svg", "Orange Money"], ["/paiement/mtn.svg", "MTN MoMo"], ["Moov Money"], ["Wave"],
  ["/paiement/visa.svg", "Visa"], ["/paiement/mastercard.svg", "Mastercard"],
];

function Photo({ src, cadrage, alt = "", className, sizes }: { src: string; cadrage: VoitureAccueil["cadrage"]; alt?: string; className?: string; sizes: string }) {
  return <Image src={src} alt={alt} fill sizes={sizes} className={className} style={styleCadrage(cadrage)} />;
}

function Etoiles({ note }: { note: number }) {
  return (
    <div className="stars" aria-label={`${note} sur 5`}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} weight={i <= note ? "fill" : "regular"} aria-hidden />)}
    </div>
  );
}

/** Accueil v2 (maquettes v2-accueil-ordinateur-v3 et v2-accueil-mobile-v1), données réelles. */
export function Accueil({ d }: { d: DonneesAccueil }) {
  const racine = useRef<HTMLDivElement>(null);
  const router = useRouter();
  useAnimationsAccueil(racine, d);

  const rechercher = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const q = new URLSearchParams();
    for (const k of ["ville", "debut", "fin"]) { const v = f.get(k); if (v) q.set(k, String(v)); }
    router.push(`/vehicules?${q}`);
  };
  const indexSuv = Math.max(0, d.categories.findIndex((c) => c.id === "suv"));

  return (
    <div className="az-accueil" ref={racine}>
      {/* S0 · préchargeur compte-tours (une fois par session) */}
      <div id="pre" aria-hidden="true">
        <svg viewBox="0 0 240 150" width="300">
          <path d="M30 130 A90 90 0 0 1 210 130" fill="none" stroke="#DDD6C8" strokeWidth="6" strokeLinecap="round" />
          <path id="arc" d="M30 130 A90 90 0 0 1 210 130" fill="none" stroke="#D6002E" strokeWidth="6" strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset="1" />
          <line id="needle" x1="120" y1="130" x2="120" y2="56" stroke="#D6002E" strokeWidth="3" strokeLinecap="round" />
          <circle cx="120" cy="130" r="6" fill="#141414" />
        </svg>
        <div id="pct">0 %</div>
        <Image id="preLogo" src="/marque/logo-fond-clair.webp" alt="AUTOZEN" width={1564} height={652} sizes="200px" priority />
      </div>
      <script
        // Masque le préchargeur AVANT l'affichage si déjà vu dans la session (évite un flash)
        dangerouslySetInnerHTML={{ __html: "try{if(sessionStorage.getItem('az-contact')||matchMedia('(prefers-reduced-motion: reduce)').matches)document.getElementById('pre').style.display='none'}catch(e){}" }}
      />
      <div id="cur" aria-hidden="true"><span /></div>
      <div id="sweep" aria-hidden="true" />

      <header id="top">
        <Link href="/" className="logo" aria-label="AUTOZEN, accueil">
          <Image src="/marque/logo-fond-sombre.webp" alt="AUTOZEN" width={1267} height={713} sizes="80px" priority />
        </Link>
        <nav className="links" aria-label="Navigation principale">
          <Link href="/vehicules">Louer</Link><Link href="/avec-chauffeur">Avec chauffeur</Link>
          <Link href="/evenements">Événements</Link><Link href="/proprietaires">Devenir propriétaire</Link>
        </nav>
        <form className="mini" data-theme="jour" onSubmit={rechercher} aria-label="Recherche rapide">
          <label><MapPin aria-hidden /><select name="ville" aria-label="Ville" defaultValue="abidjan">{d.villes.map((v) => <option key={v.id} value={v.id}>{v.nom}</option>)}</select></label>
          <label><CalendarBlank aria-hidden /><input name="debut" type="date" aria-label="Début" data-date="debut" /></label>
          <label><CalendarBlank aria-hidden /><input name="fin" type="date" aria-label="Fin" data-date="fin" /></label>
          <button className="btn sm mag" data-cursor="Réserver" type="submit">Rechercher</button>
        </form>
        <ActionsEnTete classeCompte="btn-o login" classeTexte="txt-login" />
      </header>

      {/* Mobile : recherche résumée qui reste en haut une fois le héros passé (maquette v2-accueil-mobile-v1) */}
      <div id="stick">
        <form data-theme="jour" onSubmit={(e) => { e.preventDefault(); (document.querySelector(".az-accueil form.search") as HTMLFormElement)?.requestSubmit(); }} aria-label="Recherche rapide">
          <button className="sum" type="button" id="sumBtn"><MapPin aria-hidden /><span id="sumTxt">Abidjan</span></button>
          <button className="btn" type="submit" aria-label="Rechercher"><MagnifyingGlass size={20} aria-hidden /></button>
        </form>
      </div>

      <main id="contenu">
        <svg id="route" aria-hidden="true"><path id="routePath" fill="none" stroke="#D6002E" strokeWidth="2" strokeLinecap="round" /></svg>

        {/* S1 · fenêtre-texte */}
        <section id="s1" data-amb="nuit">
          <div className="stage">
            <Image className="bg" src="/photos/photo-04-cliente-portiere-voiture-noire.jpg" alt="Cliente souriante qui ouvre la portière de sa voiture de location, la clé à la main" fill priority sizes="100vw" />
            <div className="win">
              <h1 className="word" aria-label="Prenez le volant, on s'occupe du reste">
                <span className="dsk" aria-hidden="true"><span className="l1">PRENEZ LE</span><span className="l2">VO<span id="L">L</span>ANT</span></span>
                <span className="mob" aria-hidden="true">RO<span id="U">U</span>LEZ</span>
              </h1>
            </div>
            <div className="voile" aria-hidden="true" />
            <p className="reste">on s&apos;occupe du <em>reste</em>.</p>
          </div>
        </section>

        {/* Recherche : sous la première vue (demande du porteur : elle gênait la photo et le titre) */}
        <section id="recherche" aria-labelledby="t-recherche">
          <p className="kick" id="t-recherche">Où et quand partez-vous ?</p>
          <form className="search" data-theme="jour" onSubmit={rechercher} role="search">
            <label><small>Ville</small><span><MapPin aria-hidden /><select name="ville" defaultValue="abidjan">{d.villes.map((v) => <option key={v.id} value={v.id}>{v.nom}</option>)}</select></span></label>
            <label><small>Début</small><span><CalendarBlank aria-hidden /><input name="debut" type="date" data-date="debut" /></span></label>
            <label><small>Fin</small><span><CalendarBlank aria-hidden /><input name="fin" type="date" data-date="fin" /></span></label>
            <button className="btn lg mag" data-cursor="Réserver" type="submit"><MagnifyingGlass size={20} aria-hidden />Rechercher</button>
          </form>
        </section>

        {/* S2 · catégories en accordéon */}
        <section id="s2" className="sec" data-route="" data-amb="nuit">
          <div className="head"><p className="kick">Six familles, un seul geste</p><h2 className="h split">Choisissez votre route</h2></div>
          <div className="bands" id="bands">
            {d.categories.map((c, i) => (
              <Link key={c.id} href={`/vehicules?categorie=${c.id}`} className={`band${i === indexSuv ? " open" : ""}`} data-cursor="Voir" data-p={c.prixMin} aria-label={`${c.nom}, dès ${fmt(c.prixMin)} FCFA par jour`}>
                <Photo className="base" src={c.photo} cadrage={c.cadrage} sizes="(max-width: 900px) 100vw, 50vw" />
                <Photo className="top" src={c.photo} cadrage={c.cadrage} sizes="(max-width: 900px) 100vw, 50vw" />
                <span className="name">{c.nom}</span>
                <div className="info"><b>{c.nom}</b><span>{c.exemples}</span><div>dès <span className="pr">0</span> <span>FCFA / jour</span></div></div>
              </Link>
            ))}
          </div>
          <div className="swipe" aria-hidden="true"><span>Glissez pour voir les {d.categories.length}</span><b id="catN">1 / {d.categories.length}</b></div>
        </section>

        {/* S3 · véhicules les plus loués */}
        <section id="s3" className="sec" data-route="" data-amb="nuit">
          <div className="head row">
            <div><p className="kick">{d.abidjan} voitures disponibles à Abidjan</p><h2 className="h split">Ceux qui roulent le plus</h2></div>
            <Link href="/vehicules" className="btn-o">Voir les {d.total} véhicules<ArrowRight aria-hidden /></Link>
          </div>
          <div className="cards" id="cards">
            {d.populaires.map((c) => (
              <div className="tw" key={c.slug}>
                <article className="vc" data-cursor="Voir">
                  <div className="vph">
                    <Photo src={c.photo} cadrage={c.cadrage} alt={c.nom} sizes="(max-width: 900px) 100vw, 33vw" />
                    <span className={`pill${c.instantanee ? " ink" : ""}`}>{c.instantanee ? <Lightning aria-hidden /> : <Clock aria-hidden />}{c.instantanee ? "Instantanée" : "Sur demande"}</span>
                    <button className="fav" type="button" aria-label="Ajouter aux favoris" aria-pressed="false"><span><Heart aria-hidden /></span></button>
                  </div>
                  <div className="vb">
                    <div className="vt"><b><Link href={`/vehicule/${c.slug}`} className="lien-carte">{c.nom}</Link></b>{c.note !== null && <span><Star weight="fill" aria-hidden />{String(c.note).replace(".", ",")} <em>({c.avis})</em></span>}</div>
                    <div className="vm">{c.annee} · {c.boite} · {c.places} places</div>
                    <div className="vm"><MapPin aria-hidden />{c.lieu}</div>
                    <div className="vp"><b>{fmt(c.prix)} FCFA</b><span>/ jour</span></div>
                  </div>
                </article>
              </div>
            ))}
          </div>
          <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
            <filter id="ripple"><feTurbulence id="turb" type="fractalNoise" baseFrequency="0" numOctaves={2} seed={4} /><feDisplacementMap id="disp" in="SourceGraphic" scale={0} /></filter>
          </svg>
        </section>

        {/* S4 · comment ça marche (téléphone épinglé) */}
        <section id="s4" data-route="" data-amb="nuit">
          <div className="pinbox">
            <div className="pinleft">
              <p className="kick">Comment ça marche</p><h2 className="h split">Trois gestes, c&apos;est tout</h2>
              <ol className="steps">
                <li className="step"><span className="n">1</span><div><b>Cherchez</b><p>Une ville, deux dates.</p></div></li>
                <li className="step"><span className="n">2</span><div><b>Réservez</b><p>Le total affiché est le total payé.</p></div></li>
                <li className="step"><span className="n">3</span><div><b>Roulez</b><p>Clés remises au rendez-vous.</p></div></li>
              </ol>
              {/* Mobile : cartes empilées avec un mini écran chacune (le téléphone épinglé est réservé à l'ordinateur) */}
              <div className="gstack">
                <article className="g"><div className="hd"><span className="n">1</span><div><b>Cherchez</b><p>Une ville, deux dates.</p></div></div>
                  <div className="mini" aria-hidden="true"><div className="scr"><b className="ph-t">Où allez-vous ?</b><div className="f"><small>Ville</small>Abidjan, Cocody</div><div className="f"><small>Dates</small>3 jours</div><div className="b">Rechercher</div><div className="m">{d.abidjan} voitures disponibles</div></div></div></article>
                <article className="g"><div className="hd"><span className="n">2</span><div><b>Réservez</b><p>Le total affiché est le total payé.</p></div></div>
                  <div className="mini" aria-hidden="true"><div className="scr"><b className="ph-t">Hyundai Creta 2022</b><div className="m">Cocody · Sur demande</div><div className="row"><span>30 000 FCFA × 3 jours</span><span>90 000 FCFA</span></div><div className="row"><span>Caution, remise sur place</span><span>200 000 FCFA</span></div><div className="tot">90 000 FCFA</div><div className="b">Réserver</div></div></div></article>
                <article className="g"><div className="hd"><span className="n">3</span><div><b>Roulez</b><p>Clés remises au rendez-vous.</p></div></div>
                  <div className="mini" aria-hidden="true"><div className="scr s3"><div style={{ position: "relative", height: "68%" }}><Image src="/photos/photo-02-cliente-cle-en-main.jpg" alt="" fill sizes="90vw" style={{ objectFit: "cover", objectPosition: "60% 25%", height: "100%" }} /></div><div className="p3"><div className="tot" style={{ color: "#141414" }}>Clés en main</div><div className="m">Bonne route, Awa.</div></div></div></div></article>
              </div>
              <p className="caution" id="caution">La caution est remise au propriétaire avec les clés, jamais prélevée en ligne.</p>
            </div>
            <div className="phone" data-theme="jour" aria-hidden="true">
              <div className="notch" />
              <div className="scr s1"><b className="ph-t">Où allez-vous ?</b><div className="f"><small>Ville</small>Abidjan, Cocody</div><div className="f"><small>Dates</small>3 jours</div><div className="b">Rechercher</div><div className="m">{d.abidjan} voitures disponibles</div></div>
              <div className="scr s2"><b className="ph-t">Hyundai Creta 2022</b><div className="m">Cocody · Sur demande</div><div className="row"><span>30 000 FCFA × 3 jours</span><span>90 000 FCFA</span></div><div className="row"><span>Caution, remise sur place</span><span>200 000 FCFA</span></div><div className="tot">90 000 FCFA</div><div className="b">Réserver</div></div>
              <div className="scr s3"><div style={{ position: "relative", height: "68%" }}><Image src="/photos/photo-02-cliente-cle-en-main.jpg" alt="" fill sizes="320px" style={{ objectFit: "cover", objectPosition: "60% 25%", height: "100%" }} /></div><div className="p3"><div className="tot" style={{ color: "#141414" }}>Clés en main</div><div className="m">Bonne route, Awa.</div></div></div>
            </div>
          </div>
        </section>

        {/* S5 · carte des villes */}
        <section id="s5" className="sec" data-route="" data-amb="nuit" data-theme="nuit" style={{ background: "#141414", color: "#FAF8F3" }}>
          <div className="two">
            <div><p className="kick">Partout en Côte d&apos;Ivoire</p><h2 className="h split">{d.total} véhicules, {d.nbVilles} villes</h2>
              <div className="cities" id="cities">{d.villes.map((v) => <div className="city" key={v.nom}><b>{v.nom}</b><span className="c" data-v={v.vehicules}>0</span></div>)}</div>
            </div>
            <svg className="map" id="map" viewBox="0 0 520 560" role="img" aria-label="Carte de la Côte d'Ivoire et des villes desservies">
              <path id="contour" d={contour.d} fill="none" stroke="#CFC8BA" strokeWidth="1.5" strokeLinejoin="round" pathLength={1} strokeDasharray="1" strokeDashoffset="1" />
            </svg>
          </div>
        </section>

        {/* S6 · confiance (respiration crème) */}
        <section id="s6" className="sec" data-route="" data-amb="jour">
          <div className="head"><p className="kick">Roulez l&apos;esprit tranquille</p><h2 className="h split">La confiance, en chiffres</h2></div>
          <div className="stats">
            <div><div className="odo" data-v={String(d.proprietairesVerifies)} /><small>propriétaires vérifiés</small></div>
            <div><div className="odo" data-v="100%" /><small>des paiements confirmés par l&apos;agrégateur</small></div>
            <div><div className="odo" data-v="100%" /><small>des cautions affichées sur l&apos;annonce</small></div>
            <div><div className="odo" data-v="7/7" /><small>assistance WhatsApp</small></div>
          </div>
          <div className="marquee" aria-label="Moyens de paiement acceptés">
            <div className="track" id="track">
              {[0, 1, 2, 3].flatMap((k) => PAIEMENTS.map((p, i) => p.length === 2
                // eslint-disable-next-line @next/next/no-img-element -- petits SVG de paiement, rien à optimiser
                ? <img key={`${k}-${i}`} src={p[0]} alt={k ? "" : p[1]} aria-hidden={k ? true : undefined} />
                : <span key={`${k}-${i}`} className="tx" aria-hidden={k ? true : undefined}>{p[0]}</span>))}
            </div>
          </div>
          <div className="reviews">
            {d.avis.map((a, i) => (
              <div className="rv" key={i}>
                <div className="who"><span className="ini">{a.initiales}</span><div><b>{a.auteur}</b><small>{a.quand} · {a.vehicule}{a.commune ? ` · ${a.commune}` : ""}</small></div></div>
                <Etoiles note={a.note} /><p>{a.texte}</p>
              </div>
            ))}
          </div>
          {d.noteMoyenne !== null && <p className="note"><b>{String(d.noteMoyenne).replace(".", ",")} sur 5</b> · {d.nbAvis} avis, uniquement après une location terminée</p>}
        </section>

        {/* S7 · Zen */}
        <section id="s7" className="sec" data-route="" data-amb="nuit">
          <div className="two">
            <div><p className="kick">L&apos;assistant AUTOZEN</p><h2 className="h split">Demandez à Zen</h2><p className="lead">Zen cherche parmi les véhicules publiés, calcule le total et vous laisse réserver.</p></div>
            <div className="chat" aria-live="off">
              <div className="q" id="zq" /><div className="a" id="za" />
              <div className="zc" id="zc">
                {d.zen?.voitures.map((c) => (
                  <Link className="zcard" key={c.slug} href={`/vehicule/${c.slug}`}>
                    <div style={{ position: "relative", aspectRatio: "16/10", padding: 0, overflow: "hidden" }}><Photo src={c.photo} cadrage={c.cadrage} sizes="200px" /></div>
                    <div><b>{c.nom} {c.annee}</b><span>{fmt(c.prix)} FCFA / jour · {c.lieu.split(",")[0]}</span><span className="t">{fmt(c.prix * 3)} FCFA</span><span>pour 3 jours, caution à part</span></div>
                  </Link>
                ))}
              </div>
              <p className="mention">Zen ne propose que des véhicules publiés. La réservation et le paiement se font toujours par vous.</p>
            </div>
          </div>
        </section>

        {/* S8 · propriétaires + simulateur */}
        <section id="s8" className="sec" data-route="" data-amb="nuit">
          <div className="two">
            <figure className="owner"><div style={{ position: "relative", width: "100%", height: "100%" }}><Image src="/photos/photo-16-couple-voiture-parking.jpg" alt="Propriétaires devant leur voiture" fill sizes="(max-width: 900px) 100vw, 50vw" style={{ objectFit: "cover", objectPosition: "58% 60%" }} /></div></figure>
            <div className="sim"><p className="kick">Devenir propriétaire</p><h2 className="h split">Votre voiture travaille pour vous</h2>
              <div className="simbox" data-theme="jour">
                <label className="fld"><small>Catégorie</small>
                  <select id="cat" defaultValue={d.categories[indexSuv]?.prixMin}>{d.categories.map((c) => <option key={c.id} value={c.prixMin}>{c.nom} · {fmt(c.prixMin)} FCFA / jour</option>)}</select>
                </label>
                <label className="fld"><small>Jours loués par mois : <b id="dv">12</b></small><input type="range" id="days" min={1} max={30} defaultValue={12} /></label>
                <div className="gauge">
                  <svg viewBox="0 0 240 140" aria-hidden="true"><path d="M20 125 A100 100 0 0 1 220 125" fill="none" stroke="#DDD6C8" strokeWidth="14" strokeLinecap="round" /><path id="garc" d="M20 125 A100 100 0 0 1 220 125" fill="none" stroke="#D6002E" strokeWidth="14" strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset="1" /></svg>
                  <div className="gv" aria-live="polite"><span id="rev">0</span><small>FCFA nets par mois</small></div>
                </div>
                <p className="m">Commission {d.commission} % : vous recevez {100 - d.commission} % après chaque restitution.</p>
                <Link className="btn lg mag" data-cursor="Publier" href="/inscription/proprietaire">Publier mon véhicule</Link>
              </div>
            </div>
          </div>
        </section>

        {/* S9 · final + rideau */}
        <section id="s9" className="sec final" data-amb="nuit" data-theme="nuit">
          <p className="kick">{d.villes.map((v) => v.nom.split(" /")[0]).join(", ")}</p>
          <h2 className="h split xl">Le volant est à vous</h2>
          <Link className="btn lg mag" id="finalBtn" data-cursor="Réserver" href="/vehicules">Trouver ma voiture<ArrowRight aria-hidden /></Link>
        </section>
        <div className="curtain">
          <footer>
            <div className="fcols">
              <Image id="footLogo" src="/marque/logo-fond-sombre.webp" alt="AUTOZEN" width={1267} height={713} sizes="160px" style={{ width: "auto" }} />
              <div><b>Louer</b><Link href="/vehicules">Toutes les voitures</Link><Link href="/avec-chauffeur">Avec chauffeur</Link><Link href="/evenements">Événements</Link></div>
              <div><b>Propriétaires</b><Link href="/inscription/proprietaire">Publier mon véhicule</Link><Link href="/espace">Espace propriétaire</Link></div>
              <div><b>Aide</b><Link href="/assistance">Assistance WhatsApp 7 j / 7</Link><Link href="/conditions">Conditions</Link><Link href="/credits-photos">Crédits photos</Link></div>
            </div>
            <div className="big" id="bigWord" aria-hidden="true">AUTOZEN</div>
            <div className="frow"><span>Prenez le volant, on s&apos;occupe du reste.</span><span>Prix en FCFA · Côte d&apos;Ivoire · 2026</span></div>
          </footer>
        </div>
      </main>

      <Zen />
    </div>
  );
}
