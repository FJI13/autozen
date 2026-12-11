"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChatCircle, PaperPlaneRight, X } from "@phosphor-icons/react";
import "./zen.css";

// Zen v2 : bouton flottant de la maquette (accueil) + panneau de discussion (bas d'écran sur mobile, carte sur ordinateur).
// Logique de l'archive : /api/zen (catalogue publié lu en base, cascade de modèles, quota par adresse IP).
// Zen propose uniquement des véhicules publiés ; la réservation et le paiement se font toujours par la personne, sur la fiche.

type Echange = { role: "user" | "zen"; texte: string };
const DEPART: Echange[] = [
  { role: "zen", texte: "Bonjour, je suis Zen. Dites-moi votre besoin : ville, budget par jour, nombre de places, avec ou sans chauffeur." },
];
const IDEES = ["Un SUV à Abidjan, moins de 40 000 FCFA par jour", "Une voiture avec chauffeur pour un mariage", "La moins chère pour 3 jours"];

// Les fiches citées (/vehicule/<id>) deviennent des liens ; le reste reste du texte (jamais de HTML injecté).
function avecLiens(texte: string) {
  const morceaux = texte.replace(/\*\*/g, "").split(/(\/vehicule\/[a-z0-9-]+)/g);
  return morceaux.map((m, i) => {
    if (/^\/vehicule\/[a-z0-9-]+$/.test(m)) return <Link key={i} href={m} className="lnk">voir la fiche</Link>;
    // « fiche : /vehicule/x » donnerait « fiche voir la fiche » : on retire le mot « fiche » juste avant un lien
    return i + 1 < morceaux.length ? m.replace(/(sa |la )?fiche\s*[:\-–]?\s*$/i, "") : m;
  });
}

export function Zen({ haut = false }: { haut?: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  const [echanges, setEchanges] = useState<Echange[]>(DEPART);
  const [saisie, setSaisie] = useState("");
  const [occupe, setOccupe] = useState(false);
  const fil = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!ouvert) return;
    champ.current?.focus();
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") { setOuvert(false); bouton.current?.focus(); } };
    addEventListener("keydown", echap);
    return () => removeEventListener("keydown", echap);
  }, [ouvert]);
  useEffect(() => { fil.current?.scrollTo({ top: fil.current.scrollHeight, behavior: "smooth" }); }, [echanges, occupe]);

  async function envoyer(texte: string) {
    const t = texte.trim();
    if (!t || occupe) return;
    const suite = [...echanges, { role: "user" as const, texte: t.slice(0, 500) }];
    setEchanges(suite); setSaisie(""); setOccupe(true);
    try {
      const r = await fetch("/api/zen", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: suite.filter((m, i) => i > 0 || m.role === "user").slice(-10) }),
      });
      const j = (await r.json()) as { texte: string };
      setEchanges((x) => [...x, { role: "zen", texte: j.texte || "Je n’ai pas pu répondre. Réessayez." }]);
    } catch {
      setEchanges((x) => [...x, { role: "zen", texte: "Connexion impossible. Réessayez dans un instant." }]);
    } finally {
      setOccupe(false);
    }
  }

  return (
    <>
      {!ouvert && (
        <button ref={bouton} className={`zen-btn${haut ? " haut" : ""}`} type="button" aria-label="Demander à Zen" onClick={() => setOuvert(true)}>
          <ChatCircle aria-hidden />Zen
        </button>
      )}
      {ouvert && (
        <section className="zen-panel" data-theme="jour" role="dialog" aria-label="Zen, l’assistant AUTOZEN">
          <header><div><b>Zen</b><span>Assistant AUTOZEN</span></div>
            <button className="x" type="button" aria-label="Fermer Zen" onClick={() => { setOuvert(false); setTimeout(() => bouton.current?.focus(), 50); }}><X aria-hidden /></button></header>
          <div className="zen-fil" ref={fil} aria-live="polite" data-lenis-prevent>
            {echanges.map((m, i) => <p key={i} className={m.role === "user" ? "bulle-moi" : "bulle-zen"}>{m.role === "zen" ? avecLiens(m.texte) : m.texte}</p>)}
            {echanges.length === 1 && !occupe && (
              <div className="zen-idees">{IDEES.map((x) => <button key={x} type="button" onClick={() => envoyer(x)}>{x}</button>)}</div>
            )}
            {occupe && <p className="bulle-zen ecrit">Zen écrit…</p>}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); envoyer(saisie); }}>
            <label className="sr" htmlFor="zen-saisie">Votre question</label>
            <input ref={champ} id="zen-saisie" className="inp" value={saisie} onChange={(e) => setSaisie(e.target.value)} maxLength={500} placeholder="Votre besoin en une phrase" autoComplete="off" />
            <button className="btn" type="submit" disabled={occupe || !saisie.trim()} aria-label="Envoyer"><PaperPlaneRight aria-hidden /></button>
          </form>
          <p className="zen-note">Zen ne propose que des véhicules publiés. Vous réservez et payez vous-même, sur la fiche. <Link className="lnk" href="/vehicules">Tout le catalogue</Link></p>
        </section>
      )}
    </>
  );
}
