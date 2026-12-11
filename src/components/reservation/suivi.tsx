"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { gsap } from "gsap";
import { CheckCircle, XCircle } from "@phosphor-icons/react";
import type { Fiche } from "@/lib/fiche";
import { payer } from "@/lib/paiement/actions";
import { fcfa, periode } from "@/lib/location";
import { Resume, Stepper } from "./reserver";
import "./reservation.css";

// Suivi v2 (maquette v2-reservation-v2, étapes « Demande envoyée », « Paiement », « Réservation confirmée »),
// piloté par le statut RÉEL de la réservation. Le moyen de paiement se choisit chez l'opérateur
// (simulateur tant que l'agrégateur n'est pas branché) : la page ne demande ni numéro ni carte.

export type ReservationSuivie = {
  reference: string; debut: string; fin: string; heureDepart: string; heureRetour: string;
  statut: string; paiement: string; moyen: string | null; motifRefus: string | null; expire: string | null;
  total: number; lignes: { libelle: string; montant: number }[]; caution: number;
};

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const long = (s: string) => { const [y, m, d] = s.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1, d)); return `${JOURS[t.getUTCDay()]} ${d} ${MOIS[m - 1]}`; };
const R = 44, C = 2 * Math.PI * R;

function Coche() {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const s = ref.current; if (!s) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { gsap.set(s.querySelectorAll(".tc,.tp"), { strokeDashoffset: 0 }); return; }
    const t = gsap.timeline({ delay: 0.35 }).fromTo(s.querySelector(".tc"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6, ease: "power2.inOut" })
      .fromTo(s.querySelector(".tp"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.4, ease: "power2.out" }, "-=.1");
    return () => { t.kill(); };
  }, []);
  return (
    <svg ref={ref} className="tick" viewBox="0 0 88 88" aria-hidden="true">
      <circle className="tc" cx="44" cy="44" r="40" fill="none" stroke="#1A7F3C" strokeWidth="4" pathLength={1} strokeDasharray="1" strokeDashoffset="1" />
      <path className="tp" d="M26 45 L39 58 L63 32" fill="none" stroke="#1A7F3C" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1" strokeDashoffset="1" />
    </svg>
  );
}

/** Compte à rebours jusqu'à l'échéance RÉELLE (expire_le) : 30 min (instantanée) ou 2 h (après acceptation). */
function Minuteur({ fin, duree, onFin }: { fin: string; duree: number; onFin: () => void }) {
  const [reste, setReste] = useState(() => Math.max(0, +new Date(fin) - Date.now()));
  useEffect(() => {
    const t = setInterval(() => { const r = Math.max(0, +new Date(fin) - Date.now()); setReste(r); if (!r) { clearInterval(t); onFin(); } }, 1000);
    return () => clearInterval(t);
  }, [fin, onFin]);
  const s = Math.ceil(reste / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const texte = h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  const libelle = duree >= 3600e3 ? `${Math.round(duree / 3600e3)} heure${duree >= 7200e3 ? "s" : ""}` : `${Math.round(duree / 60e3)} minutes`;
  return (
    <div className={`timer${reste < 3e5 ? " warn" : ""}${!reste ? " over" : ""}`} role="timer" aria-live="off">
      <div className="ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r={R} fill="none" stroke="#DDD6C8" strokeWidth="8" /><circle id="ringArc" cx="50" cy="50" r={R} fill="none" stroke="#D6002E" strokeWidth="8" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - reste / duree)} /></svg><b style={{ fontSize: h ? 20 : undefined }}>{texte}</b></div>
      <p>{reste ? <>Vous avez <b>{libelle}</b> pour payer. Ensuite, les dates sont libérées.</> : <><b>Délai dépassé.</b> Les dates sont libérées. Recommencez la réservation depuis la fiche.</>}</p>
    </div>
  );
}

function BoutonPayer({ reference, total, bloque }: { reference: string; total: number; bloque: boolean }) {
  const [etat, agir, enCours] = useActionState(payer, null);
  return (
    <form action={agir} className="acts toujours">
      <input type="hidden" name="reference" value={reference} />
      <span />
      <button className="btn lg" type="submit" disabled={enCours || bloque}>{enCours ? "Ouverture du paiement…" : `Payer ${fcfa(total)} FCFA`}</button>
      {etat?.message && <p className="az-alerte" role="alert" style={{ gridColumn: "1/-1" }}>{etat.message}</p>}
    </form>
  );
}

function Reference({ texte }: { texte: string }) {
  const [affiche, setAffiche] = useState("");
  useEffect(() => {
    const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = [...texte].map((_, i) => setTimeout(() => setAffiche(texte.slice(0, i + 1)), RM ? 0 : 900 + i * 45));
    return () => t.forEach(clearTimeout);
  }, [texte]);
  return <p className="ref" aria-label={texte}>{affiche}</p>;
}

export function Suivi({ r, v }: { r: ReservationSuivie; v: Fiche }) {
  const router = useRouter();
  const [expire, setExpire] = useState(false);
  const proprio = v.proprietaire?.nom ?? "Le propriétaire";
  const [actif] = useState(() => !!r.expire && +new Date(r.expire) > Date.now());
  const etape = r.statut === "en_attente_proprietaire" ? 2 : r.statut === "en_attente_paiement" ? 2 : ["confirmee", "en_cours", "terminee"].includes(r.statut) ? 3 : 2;
  // Délai total de l'étape (pour l'anneau) : 2 h après acceptation, 30 min pour une instantanée
  const duree = v.instantanee ? 30 * 60e3 : 2 * 3600e3;
  const documents = v.conditions.documents.map((x) => x.toLowerCase());

  // Le statut change côté serveur (réponse du propriétaire, paiement) : la page se rafraîchit toute seule
  useEffect(() => {
    if (!["en_attente_proprietaire", "en_attente_paiement"].includes(r.statut)) return;
    const t = setInterval(() => router.refresh(), 15000);
    return () => clearInterval(t);
  }, [r.statut, router]);

  return (
    <div className="az-resa">
      <div className="rtop"><div className="crumb"><Link href="/vehicules">Retour au catalogue</Link></div><Stepper etape={etape} inst={v.instantanee} /></div>
      <div className="rwrap">
        <div className="form cream" data-theme="jour">
          {r.statut === "en_attente_proprietaire" && (
            <section className="stp done on">
              <Coche /><h2 className="h2">Demande envoyée</h2>
              <p className="lead" style={{ margin: 0, color: "#141414" }}>{proprio} répond sous 24 h{v.proprietaire?.tempsReponse ? ` (en général en ${v.proprietaire.tempsReponse})` : ""}. <b>Vous ne payez rien pour l&apos;instant.</b></p>
              <div className="blk"><b>La suite</b><ol className="next">
                <li className="ok">Demande {r.reference} envoyée pour le {periode(r.debut, r.fin)}, {fcfa(r.total)} FCFA.</li>
                <li>{proprio} accepte : vous êtes prévenu, et cette page s&apos;ouvre sur le paiement.</li>
                <li>Vous payez en ligne dans les 2 h, puis la réservation est confirmée.</li>
              </ol></div>
              <div className="acts toujours"><Link className="lnk" href={`/vehicule/${v.slug}`}>Voir la fiche</Link><Link className="btn-o" href="/vehicules" style={{ color: "#141414", borderColor: "#DDD6C8" }}>Retour au catalogue</Link></div>
            </section>
          )}

          {r.statut === "en_attente_paiement" && (
            <section className="stp on">
              <h2 className="h2">Paiement</h2>
              {!v.instantanee && <p className="accept"><CheckCircle weight="fill" aria-hidden />{proprio} a accepté votre demande.</p>}
              {r.paiement === "echoue" && <p className="az-alerte" role="alert">Le dernier paiement a été refusé (solde insuffisant ou annulation). Vous pouvez réessayer avant la fin du délai.</p>}
              {r.expire && <Minuteur fin={r.expire} duree={duree} onFin={() => setExpire(true)} />}
              <div className="blk"><b>Moyens acceptés</b>
                <p className="m">Orange Money, MTN MoMo, Moov Money, Wave ou carte bancaire : vous choisissez sur la page sécurisée de l&apos;opérateur et vous validez sur votre téléphone.</p>
              </div>
              <div className="lines">{r.lignes.map((l) => <div className="ln" key={l.libelle}><span>{l.libelle}</span><b>{fcfa(l.montant)} FCFA</b></div>)}</div>
              <div className="tot"><span>À payer maintenant</span><b>{fcfa(r.total)} FCFA</b></div>
              <p className="caut">La caution de {fcfa(r.caution)} FCFA n&apos;est pas payée ici : elle est remise à {proprio} avec les clés.</p>
              <BoutonPayer reference={r.reference} total={r.total} bloque={expire || !actif} />
            </section>
          )}

          {["confirmee", "en_cours", "terminee"].includes(r.statut) && (
            <section className="stp done on">
              <Coche /><h2 className="h2">Réservation confirmée</h2>
              <div><p className="m">Votre référence</p><Reference texte={r.reference} /></div>
              <p className="lead" style={{ margin: 0, color: "#141414" }}>Paiement de {fcfa(r.total)} FCFA confirmé{r.moyen ? ` par ${r.moyen}` : ""}.</p>
              <div className="blk"><b>Le jour du départ</b><ol className="next">
                <li>Rendez-vous le {long(r.debut)}{r.heureDepart ? ` à ${r.heureDepart.replace(":", " h ")}` : ""} : {v.recuperation}.</li>
                {documents.length > 0 && <li>Présentez {documents.join(" et votre ")}.</li>}
                <li>Remettez la caution de {fcfa(r.caution)} FCFA à {proprio}, qui vous la rend au retour, le {long(r.fin)}.</li>
              </ol></div>
              <div className="acts toujours"><Link className="lnk" href="/">Retour à l&apos;accueil</Link><Link className="btn" href="/compte">Mes réservations</Link></div>
            </section>
          )}

          {["expiree", "refusee", "annulee", "echouee"].includes(r.statut) && (
            <section className="stp on">
              <XCircle size={56} color="#C23B22" aria-hidden />
              <h2 className="h2">{r.statut === "refusee" ? "Demande refusée" : r.statut === "expiree" ? "Délai dépassé" : "Réservation annulée"}</h2>
              <p className="lead" style={{ margin: 0, color: "#141414" }}>
                {r.statut === "refusee" ? `${proprio} n’a pas pu accepter${r.motifRefus ? ` : ${r.motifRefus}` : ""}. Vous n’avez rien payé.`
                  : r.statut === "expiree" ? "Les dates ont été libérées. Vous pouvez refaire une réservation." : "Cette réservation n’est plus active."}
              </p>
              <div className="acts toujours"><span /><Link className="btn lg" href={`/vehicule/${v.slug}`}>Revoir le véhicule</Link></div>
            </section>
          )}
        </div>
        <Resume v={v} debut={r.debut} fin={r.fin} lignes={r.lignes} total={r.total} ouvert />
      </div>
    </div>
  );
}
