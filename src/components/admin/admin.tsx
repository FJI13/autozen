"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  CalendarCheck, ChartBar, CheckCircle, Confetti, FileText, IdentificationCard, ListBullets, Megaphone, Plus, Tag, Wallet, Warning,
} from "@phosphor-icons/react";
import { Onglets, Vide } from "@/components/compte/espace-client";
import { Compteur, Fenetre } from "@/components/espace/espace-proprietaire";
import { annulerParAdmin, apercuAnnulationAdmin, changerEtapeLocation, enregistrerCodePromo, modererAnnonce, refuserCompte, resoudreLitige, validerCompte, virerProprietaire } from "@/lib/admin/actions";
import { MOTIFS_ANNULATION, MOTIFS_REFUS_ANNONCE, MOTIFS_REFUS_COMPTE, MOTIFS_SUSPENSION, MOYENS_VIREMENT } from "@/lib/admin/motifs";
import { periode } from "@/lib/location";
import { styleCadrage, type Cadrage } from "@/lib/photos";
import { fcfa } from "@/lib/location";
import "@/components/compte/compte.css";
import "./admin.css";

// Administration v2 (maquette v2-admin-v1, script 4) avec les VRAIES données (RLS est_admin).
// Lot 7a : tableau de bord (chiffres, files d'attente). Lot 7b : vérification des comptes propriétaires.
// Lot 7c : annonces. Lot 7d : réservations (remboursement calculé côté serveur). Lot 7e : versements (par propriétaire), codes promo, journal.
// Lot 7f : litiges (signalements des clients et propriétaires ; section hors maquette, même style).

export type DonneesAdmin = {
  vehicules: { id: string; slug: string; nom: string; statut: string; motif: string | null; prixJour: number; prixSemaine: number | null; caution: number; proprietaire: string; lieu: string; soumise: string; details: string; recuperation: string; photo: string; cadrage: Cadrage }[];
  reservations: { id: string; reference: string; statut: string; paiement: string; moyen: string | null; total: number; commission: number; net: number; rembourse: number | null;
    vehicule: string; proprietaire: string; client: string; debut: string; fin: string; jours: number; chauffeur: boolean; note: string | null }[];
  versements: { id: string; proprietaire: string; statut: string; montant: number; reservations: string[]; reference: string | null; demande: string; verse: string | null }[];
  promos: { code: string; remise: number; condition: string; actif: boolean }[];
  journal: { id: number; action: string; cible: string; motif: string | null; le: string }[];
  proprietaires: { id: string; nom: string; type: string; ville: string; statut: string; depuis: string; pieces: { id: string; type: string; nom: string; statut: string; lien: string | null }[] }[];
  litiges: { id: string; motif: string; par: string; le: string; reference: string; reservation: string; statut: string; decision: string | null; rembourse: number | null; resolu: string | null }[];
  evenements: { id: string; contact: string; type: string; date: string; vehicules: number }[];
};
type Section = "dash" | "ann" | "res" | "lit" | "ver" | "pro" | "log";

const date = (d: string) => new Date(d.length === 10 ? d + "T12:00:00Z" : d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const PIECE: Record<string, string> = { piece_identite: "Pièce d’identité", carte_grise: "Carte grise", assurance: "Attestation d’assurance", rccm: "Registre du commerce (RCCM)" };
const ETAT_PIECE: Record<string, [string, string]> = { en_attente: ["À examiner", "#B45309"], accepte: ["Accepté", "#1A7F3C"], refuse: ["Refusé", "#C23B22"] };

/** Fenêtre « Vérifier le compte » (maquette) : informations, justificatifs (liens temporaires), valider ou refuser avec motif. */
function VerifierCompte({ p, onFermer, onFait }: { p: DonneesAdmin["proprietaires"][number] | null; onFermer: () => void; onFait: (m: string) => void }) {
  const router = useRouter();
  const [refus, setRefus] = useState(false);
  const [motif, setMotif] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  useEffect(() => { setRefus(false); setMotif(""); setErreur(null); }, [p?.id]);
  const agir = (refuser: boolean) => {
    if (!p) return;
    if (refuser && !motif) { setErreur("Le motif est obligatoire."); return; }
    demarrer(async () => {
      const r = refuser ? await refuserCompte(p.id, motif) : await validerCompte(p.id);
      if (!r.ok) { setErreur(r.message); return; }
      onFait(r.message.replace("Compte vérifié.", `${p.nom} est vérifié.`)); onFermer(); router.refresh();
    });
  };
  return (
    <Fenetre ouvert={!!p} titre="Vérifier le compte" onFermer={onFermer}
      pied={refus
        ? <><button className="btn-o" type="button" onClick={() => setRefus(false)} disabled={enCours}>Retour</button><button className="btn" type="button" onClick={() => agir(true)} disabled={enCours}>{enCours ? "Un instant…" : "Confirmer le refus"}</button></>
        : <><button className="btn-o" type="button" onClick={() => setRefus(true)} disabled={enCours}>Refuser</button><button className="btn" type="button" onClick={() => agir(false)} disabled={enCours}>{enCours ? "Un instant…" : "Valider le compte"}</button></>}>
      {p && (
        <>
          <dl className="adm-dl">
            <dt>Nom</dt><dd><b>{p.nom}</b></dd>
            <dt>Type</dt><dd>{p.type === "agence" ? "Agence" : "Particulier"}</dd>
            <dt>Ville</dt><dd>{p.ville}</dd>
            <dt>Inscrit le</dt><dd>{date(p.depuis)}</dd>
            <dt>Justificatifs</dt>
            <dd>{p.pieces.length ? p.pieces.map((j) => (
              <span key={j.id} className="adm-piece">
                <FileText aria-hidden />
                {j.lien ? <a className="lnk" href={j.lien} target="_blank" rel="noopener noreferrer">{PIECE[j.type] ?? j.type}</a> : <span>{PIECE[j.type] ?? j.type}</span>}
                <span className="pill" style={{ color: (ETAT_PIECE[j.statut] ?? ["", "#141414"])[1] }}>{(ETAT_PIECE[j.statut] ?? [j.statut])[0]}</span>
              </span>
            )) : <span className="m">Aucun justificatif envoyé pour l&apos;instant.</span>}</dd>
          </dl>
          {!refus && p.pieces.some((j) => j.statut === "en_attente") && <p className="m">Valider le compte accepte aussi ses justificatifs en attente.</p>}
          {refus && (
            <label className={`fld${erreur ? " bad" : ""}`}>
              <small>Motif du refus</small>
              <select className="inp" value={motif} onChange={(e) => { setMotif(e.target.value); setErreur(null); }} autoFocus>
                <option value="">Choisir</option>
                {MOTIFS_REFUS_COMPTE.map((m) => <option key={m}>{m}</option>)}
              </select>
              <span className="fh">Le propriétaire voit le motif dans son espace.</span>
              <span className="fe">{erreur}</span>
            </label>
          )}
          {erreur && !refus && <p className="az-alerte" role="alert">{erreur}</p>}
        </>
      )}
    </Fenetre>
  );
}

const ST_ANNONCE: Record<string, [string, string]> = {
  en_attente: ["À modérer", "#B45309"], publie: ["Publiée", "#1A7F3C"], suspendu: ["Suspendue", "#C23B22"], refuse: ["Refusée", "#C23B22"], brouillon: ["Brouillon", "#6B655A"],
};
type Vehicule = DonneesAdmin["vehicules"][number];
type Proprio = DonneesAdmin["proprietaires"][number];

/** Fenêtres de modération (maquette) : approuver (bloqué si le compte n'est pas vérifié), refuser / suspendre (motif + message). */
function Moderation({ cas, proprio, onFermer, onFait, onVerifier }: {
  cas: { v: Vehicule; action: "publier" | "refuser" | "suspendre" } | null; proprio?: Proprio; onFermer: () => void; onFait: (m: string) => void; onVerifier: (id: string) => void;
}) {
  const router = useRouter();
  const [motif, setMotif] = useState("");
  const [message, setMessage] = useState("");
  const [erreurs, setErreurs] = useState<{ motif?: string; message?: string; autre?: string }>({});
  const [enCours, demarrer] = useTransition();
  useEffect(() => { setMotif(""); setMessage(""); setErreurs({}); }, [cas?.v.id, cas?.action]);
  const v = cas?.v, action = cas?.action;
  const nonVerifie = action === "publier" && proprio?.statut !== "verifie";
  const valider = () => {
    if (!v || !action) return;
    if (action !== "publier") {
      const e = { motif: motif ? undefined : "Le motif est obligatoire.", message: message.trim().length >= 5 ? undefined : "Écrivez quelques mots." };
      setErreurs(e); if (e.motif || e.message) return;
    }
    demarrer(async () => {
      const r = await modererAnnonce(v.id, action, motif || undefined, message || undefined);
      if (!r.ok) { setErreurs({ autre: r.message }); return; }
      onFait(action === "publier" ? `${v.nom} est publiée.` : r.message); onFermer(); router.refresh();
    });
  };
  const titre = action === "publier" ? (v?.statut === "suspendu" ? "Réactiver l’annonce" : "Approuver l’annonce") : action === "suspendre" ? "Suspendre l’annonce" : "Refuser l’annonce";
  return (
    <Fenetre ouvert={!!cas} titre={titre} onFermer={onFermer}
      pied={nonVerifie
        ? <><button className="btn-o" type="button" onClick={onFermer}>Fermer</button><button className="btn" type="button" onClick={() => { if (proprio) { onFermer(); setTimeout(() => onVerifier(proprio.id), 280); } }}>Vérifier le compte</button></>
        : <><button className="btn-o" type="button" onClick={onFermer} disabled={enCours}>Annuler</button><button className="btn" type="button" onClick={valider} disabled={enCours}>{enCours ? "Un instant…" : action === "publier" ? (v?.statut === "suspendu" ? "Réactiver" : "Approuver et publier") : action === "suspendre" ? "Suspendre" : "Refuser l’annonce"}</button></>}>
      {v && action === "publier" && (
        <>
          <dl className="adm-dl">
            <dt>Véhicule</dt><dd><b>{v.nom}</b></dd>
            <dt>Propriétaire</dt><dd>{proprio?.nom ?? "–"}</dd>
            <dt>Prix</dt><dd>{fcfa(v.prixJour)} FCFA / jour{v.prixSemaine ? ` · ${fcfa(v.prixSemaine)} la semaine` : ""}</dd>
            <dt>Caution</dt><dd>{fcfa(v.caution)} FCFA</dd>
            <dt>Récupération</dt><dd>{v.recuperation}</dd>
          </dl>
          {nonVerifie && <p className="adm-warn"><Warning weight="fill" aria-hidden /><span>Le compte de {proprio?.nom} n&apos;est pas encore vérifié. Vérifiez-le d&apos;abord : une annonce ne peut pas être publiée sans propriétaire vérifié.</span></p>}
        </>
      )}
      {v && action !== "publier" && (
        <>
          <p><b>{v.nom}</b> · {proprio?.nom}</p>
          <label className={`fld${erreurs.motif ? " bad" : ""}`}>
            <small>Motif</small>
            <select className="inp" value={motif} onChange={(e) => { setMotif(e.target.value); setErreurs((x) => ({ ...x, motif: undefined })); }}>
              <option value="">Choisir</option>
              {(action === "suspendre" ? MOTIFS_SUSPENSION : MOTIFS_REFUS_ANNONCE).map((m) => <option key={m}>{m}</option>)}
            </select>
            <span className="fe">{erreurs.motif}</span>
          </label>
          <label className={`fld${erreurs.message ? " bad" : ""}`}>
            <small>Message au propriétaire</small>
            <textarea className="inp" maxLength={250} value={message} placeholder="Ce qu’il doit corriger." onChange={(e) => { setMessage(e.target.value); setErreurs((x) => ({ ...x, message: undefined })); }} />
            <span className="fh">Il le voit dans son espace, sur la carte du véhicule.</span>
            <span className="fe">{erreurs.message}</span>
          </label>
        </>
      )}
      {erreurs.autre && <p className="az-alerte" role="alert">{erreurs.autre}</p>}
    </Fenetre>
  );
}

type Resa = DonneesAdmin["reservations"][number];
const ST_RESA: Record<string, [string, string]> = {
  en_attente_proprietaire: ["Attente propriétaire", "#B45309"], en_attente_paiement: ["Attente paiement", "#B45309"], confirmee: ["Confirmée", "#1A7F3C"],
  en_cours: ["En cours", "#1A7F3C"], terminee: ["Terminée", "#141414"], annulee: ["Annulée", "#C23B22"], refusee: ["Refusée", "#C23B22"], expiree: ["Expirée", "#6B655A"], echouee: ["Échouée", "#C23B22"],
};
const paiementTexte = (r: Resa) => r.paiement === "confirme" ? (r.moyen ?? "Payé") : r.paiement === "rembourse" ? "Remboursé 100 %" : r.paiement === "rembourse_partiel" ? `Remboursé ${r.rembourse ?? ""} %` : r.paiement === "en_attente" ? "En attente opérateur" : r.paiement === "echoue" ? "Échoué" : "Pas encore payé";
const POLITIQUE: Record<string, string> = { flexible: "flexible", moderee: "modérée", stricte: "stricte" };

/** Fenêtres des réservations (maquette) : démarrer (2 cases), restituer, annuler (qui annule, remboursement calculé côté serveur). */
function ActionReservation({ cas, vehicule, proprio, onFermer, onFait }: {
  cas: { r: Resa; action: "en_cours" | "terminee" | "annulee" } | null; vehicule?: Vehicule; proprio?: Proprio; onFermer: () => void; onFait: (m: string) => void;
}) {
  const router = useRouter();
  const [cases, setCases] = useState({ cles: false, caution: false });
  const [qui, setQui] = useState<"client" | "proprietaire">("client");
  const [motif, setMotif] = useState("");
  const [apercu, setApercu] = useState<Awaited<ReturnType<typeof apercuAnnulationAdmin>> | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const r = cas?.r, action = cas?.action;
  useEffect(() => {
    setCases({ cles: false, caution: false }); setQui("client"); setMotif(""); setErreur(null); setApercu(null);
    if (cas?.action === "annulee") apercuAnnulationAdmin(cas.r.id).then(setApercu);
  }, [cas]);
  const paye = apercu?.ok ? apercu.paye : 0;
  const pct = !apercu?.ok || paye === 0 ? 0 : qui === "proprietaire" ? 100 : apercu.pourcentClient;
  const valider = () => {
    if (!r || !action) return;
    if (action === "en_cours" && (!cases.cles || !cases.caution)) { setErreur("Cochez les deux cases."); return; }
    if (action === "annulee" && !motif) { setErreur("Le motif est obligatoire."); return; }
    demarrer(async () => {
      const res = action === "annulee" ? await annulerParAdmin(r.id, qui, motif) : await changerEtapeLocation(r.id, action);
      if (!res.ok) { setErreur(res.message); return; }
      onFait(action === "en_cours" ? `${r.reference} est en cours.` : action === "terminee" ? `Restitution validée. ${fcfa(r.net)} FCFA à virer à ${proprio?.nom ?? "au propriétaire"}.` : res.message);
      onFermer(); router.refresh();
    });
  };
  const titre = action === "en_cours" ? "Démarrer la location" : action === "terminee" ? "Restituer le véhicule" : paye ? "Annuler avec remboursement" : "Annuler la réservation";
  const libelle = action === "en_cours" ? "Démarrer" : action === "terminee" ? "Valider la restitution" : paye ? "Annuler et rembourser" : "Annuler la réservation";
  return (
    <Fenetre ouvert={!!cas} titre={titre} onFermer={onFermer}
      pied={<><button className="btn-o" type="button" onClick={onFermer} disabled={enCours}>{action === "annulee" ? "Garder" : "Annuler"}</button><button className="btn" type="button" onClick={valider} disabled={enCours || (action === "annulee" && !apercu)}>{enCours ? "Un instant…" : libelle}</button></>}>
      {r && (
        <>
          <p><b>{r.reference}</b> · {vehicule?.nom ?? "Véhicule"} · {periode(r.debut, r.fin)}{action === "annulee" && paye ? ` · payé ${fcfa(paye)} FCFA${apercu?.ok && apercu.moyen ? ` par ${apercu.moyen}` : ""}` : ""}</p>
          {action === "en_cours" && (
            <>
              <p className="m">Confirmez que les clés ont été remises et que la caution de {fcfa(vehicule?.caution ?? 0)} FCFA a été versée à {proprio?.nom ?? "le propriétaire"}.</p>
              <label className="adm-chk"><input type="checkbox" checked={cases.cles} onChange={(e) => { setCases((c) => ({ ...c, cles: e.target.checked })); setErreur(null); }} />Clés remises, état des lieux de départ fait</label>
              <label className="adm-chk"><input type="checkbox" checked={cases.caution} onChange={(e) => { setCases((c) => ({ ...c, caution: e.target.checked })); setErreur(null); }} />Caution remise au propriétaire</label>
            </>
          )}
          {action === "terminee" && <p className="m">Versement au propriétaire : <b>{fcfa(r.net)} FCFA</b> ({fcfa(r.total)} FCFA moins la commission de {fcfa(r.commission)} FCFA). Il passe « À virer ».</p>}
          {action === "annulee" && (
            <>
              {!apercu && <p className="m">Calcul du remboursement…</p>}
              {apercu && !apercu.ok && <p className="az-alerte">{apercu.message}</p>}
              {apercu?.ok && paye === 0 && <p>Rien n&apos;a été payé : aucun remboursement.</p>}
              {apercu?.ok && paye > 0 && (
                <>
                  <div className="fld"><small>Qui annule ?</small>
                    <div className="choix-l">
                      {(["client", "proprietaire"] as const).map((w) => <button key={w} type="button" className={`choix${qui === w ? " on" : ""}`} aria-pressed={qui === w} onClick={() => setQui(w)}>{w === "client" ? "Le client" : "Le propriétaire"}</button>)}
                    </div>
                  </div>
                  <p className="m">{qui === "client" ? `Politique ${POLITIQUE[apercu.politique] ?? apercu.politique} · ${apercu.heures > 48 ? `départ dans ${Math.round(apercu.heures / 24)} jours` : apercu.heures > 0 ? `départ dans ${Math.round(apercu.heures)} h` : "location déjà commencée"} : ${apercu.pourcentClient} % remboursés.` : "Annulation par le propriétaire : le client est remboursé à 100 %."}</p>
                  <div className="adm-rln"><span>Payé</span><b>{fcfa(paye)} FCFA</b></div>
                  <div className="adm-rln"><span>Remboursement</span><b>{pct} %</b></div>
                  <div className="adm-rtot"><span>Remboursé au client</span><b>{fcfa(Math.round((paye * pct) / 100))} FCFA</b></div>
                </>
              )}
              <label className={`fld${erreur === "Le motif est obligatoire." ? " bad" : ""}`}>
                <small>Motif</small>
                <select className="inp" value={motif} onChange={(e) => { setMotif(e.target.value); setErreur(null); }}>
                  <option value="">Choisir</option>
                  {MOTIFS_ANNULATION.map((m) => <option key={m}>{m}</option>)}
                </select>
                <span className="fh">Le client et le propriétaire voient le motif.</span>
                <span className="fe">{erreur}</span>
              </label>
            </>
          )}
          {erreur && !(action === "annulee" && erreur === "Le motif est obligatoire.") && <p className="az-alerte" role="alert">{erreur}</p>}
        </>
      )}
    </Fenetre>
  );
}

const ACTIONS_JOURNAL: Record<string, string> = {
  proprietaire_verifier: "Compte propriétaire vérifié", proprietaire_refuser: "Compte propriétaire refusé", proprietaire_suspendre: "Compte propriétaire suspendu",
  justificatif_accepte: "Justificatif accepté", justificatif_refuse: "Justificatif refusé",
  annonce_publier: "Annonce publiée", annonce_refuser: "Annonce refusée", annonce_suspendre: "Annonce suspendue",
  reservation_en_cours: "Location démarrée", reservation_terminee: "Restitution validée", reservation_annulee: "Réservation annulée",
  versement_cree: "Versement créé", versement_demande: "Versement demandé par le propriétaire", versement_verse: "Versement viré", versement_effectue: "Versement viré",
  code_promo_enregistre: "Code promo enregistré", litige_resolu: "Litige résolu", litige_ouvert: "Litige ouvert",
};

/** Fenêtre « Marquer le versement viré » (maquette) : moyen + référence obligatoire. */
function Virement({ cas, onFermer, onFait }: { cas: { proprietaire: Proprio; montant: number; locations: number } | null; onFermer: () => void; onFait: (m: string) => void }) {
  const router = useRouter();
  const [moyen, setMoyen] = useState(MOYENS_VIREMENT[0]);
  const [reference, setReference] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  useEffect(() => { setMoyen(MOYENS_VIREMENT[0]); setReference(""); setErreur(null); }, [cas?.proprietaire.id]);
  const valider = () => {
    if (!cas) return;
    if (reference.trim().length < 4) { setErreur("La référence est obligatoire."); return; }
    demarrer(async () => {
      const r = await virerProprietaire(cas.proprietaire.id, moyen, reference);
      if (!r.ok) { setErreur(r.message); return; }
      onFait(`Versement à ${cas.proprietaire.nom} marqué viré.`); onFermer(); router.refresh();
    });
  };
  return (
    <Fenetre ouvert={!!cas} titre="Marquer le versement viré" onFermer={onFermer}
      pied={<><button className="btn-o" type="button" onClick={onFermer} disabled={enCours}>Annuler</button><button className="btn" type="button" onClick={valider} disabled={enCours}>{enCours ? "Un instant…" : "Marquer viré"}</button></>}>
      {cas && (
        <>
          <p><b>{fcfa(cas.montant)} FCFA</b> à {cas.proprietaire.nom} · {cas.locations} location{cas.locations > 1 ? "s" : ""}</p>
          <label className="fld"><small>Moyen</small>
            <select className="inp" value={moyen} onChange={(e) => setMoyen(e.target.value)}>{MOYENS_VIREMENT.map((m) => <option key={m}>{m}</option>)}</select></label>
          <label className={`fld${erreur ? " bad" : ""}`}><small>Référence du virement</small>
            <input className="inp" value={reference} autoComplete="off" placeholder="Référence donnée par la banque ou l’opérateur" onChange={(e) => { setReference(e.target.value); setErreur(null); }} />
            <span className="fh">Visible par le propriétaire dans ses revenus.</span><span className="fe">{erreur}</span></label>
        </>
      )}
    </Fenetre>
  );
}

/** Fenêtre « Nouveau code promo » (maquette) : créé INACTIF. */
function NouveauCode({ ouvert, onFermer, onFait }: { ouvert: boolean; onFermer: () => void; onFait: (m: string) => void }) {
  const router = useRouter();
  const [c, setC] = useState({ code: "", remise: "", condition: "" });
  const [erreurs, setErreurs] = useState<{ code?: string; remise?: string; condition?: string; autre?: string }>({});
  const [enCours, demarrer] = useTransition();
  useEffect(() => { if (ouvert) { setC({ code: "", remise: "", condition: "" }); setErreurs({}); } }, [ouvert]);
  const valider = () => {
    const code = c.code.trim().toUpperCase(), remise = Number(c.remise);
    const e = {
      code: /^[A-Z0-9]{4,16}$/.test(code) ? undefined : "Lettres et chiffres, 4 à 16 caractères.",
      remise: Number.isInteger(remise) && remise >= 1 && remise <= 50 ? undefined : "Entre 1 et 50 %.",
      condition: c.condition.trim().length >= 3 ? undefined : "Indiquez une condition.",
    };
    setErreurs(e); if (e.code || e.remise || e.condition) return;
    demarrer(async () => {
      const r = await enregistrerCodePromo(code, remise, c.condition, false, true);
      if (!r.ok) { setErreurs(r.message.includes("existe") ? { code: r.message } : { autre: r.message }); return; }
      onFait(`${code} créé, inactif. Activez-le quand il est prêt.`); onFermer(); router.refresh();
    });
  };
  const champ = (cle: "code" | "remise" | "condition", libelle: string, aide: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label className={`fld${erreurs[cle] ? " bad" : ""}`}><small>{libelle}</small>
      <input className="inp" value={c[cle]} onChange={(e) => { setC((x) => ({ ...x, [cle]: e.target.value })); setErreurs((x) => ({ ...x, [cle]: undefined })); }} {...props} />
      {aide && <span className="fh">{aide}</span>}<span className="fe">{erreurs[cle]}</span></label>
  );
  return (
    <Fenetre ouvert={ouvert} titre="Nouveau code promo" onFermer={onFermer}
      pied={<><button className="btn-o" type="button" onClick={onFermer} disabled={enCours}>Annuler</button><button className="btn" type="button" onClick={valider} disabled={enCours}>{enCours ? "Un instant…" : "Créer le code"}</button></>}>
      {champ("code", "Code", "Lettres et chiffres, 4 à 16 caractères.", { placeholder: "EXEMPLE20", autoComplete: "off", style: { textTransform: "uppercase" } })}
      {champ("remise", "Remise (%)", "Entre 1 et 50 %.", { type: "number", min: 1, max: 50, inputMode: "numeric", placeholder: "10" })}
      {champ("condition", "Condition", "", { placeholder: "Première réservation" })}
      {erreurs.autre && <p className="az-alerte" role="alert">{erreurs.autre}</p>}
    </Fenetre>
  );
}

type Litige = DonneesAdmin["litiges"][number];
const parQui = (l: Litige) => l.par === "client" ? "le client" : l.par === "proprietaire" ? "le propriétaire" : "l’équipe";

/** Fenêtre « Résoudre le litige » : remboursement 0 / 50 / 100 % (montant affiché) + décision obligatoire. */
function ResoudreLitige({ cas, resa, onFermer, onFait }: { cas: Litige | null; resa?: Resa; onFermer: () => void; onFait: (m: string) => void }) {
  const router = useRouter();
  const [pct, setPct] = useState<number | null>(null);
  const [decision, setDecision] = useState("");
  const [erreurs, setErreurs] = useState<{ pct?: string; decision?: string; autre?: string }>({});
  const [enCours, demarrer] = useTransition();
  useEffect(() => { setPct(null); setDecision(""); setErreurs({}); }, [cas?.id]);
  const paye = resa && resa.paiement === "confirme" ? resa.total : 0;
  const valider = () => {
    if (!cas) return;
    const e = { pct: pct === null ? "Choisissez le remboursement." : undefined, decision: decision.trim().length >= 10 ? undefined : "Décrivez la décision (10 caractères au moins)." };
    setErreurs(e); if (e.pct || e.decision) return;
    demarrer(async () => {
      const r = await resoudreLitige(cas.id, pct!, decision);
      if (!r.ok) { setErreurs({ autre: r.message }); return; }
      onFait(r.message); onFermer(); router.refresh();
    });
  };
  return (
    <Fenetre ouvert={!!cas} titre="Résoudre le litige" onFermer={onFermer}
      pied={<><button className="btn-o" type="button" onClick={onFermer} disabled={enCours}>Annuler</button><button className="btn" type="button" onClick={valider} disabled={enCours}>{enCours ? "Un instant…" : "Enregistrer la décision"}</button></>}>
      {cas && (
        <>
          <p><b>{cas.reference}</b> · signalé par {parQui(cas)} le {date(cas.le)}</p>
          <p className="adm-motif">{cas.motif}</p>
          <div className={`fld${erreurs.pct ? " bad" : ""}`}><small>Remboursement au client</small>
            <div className="choix-l">
              {[0, 50, 100].map((n) => <button key={n} type="button" className={`choix${pct === n ? " on" : ""}`} aria-pressed={pct === n} onClick={() => { setPct(n); setErreurs((x) => ({ ...x, pct: undefined })); }}>{n} %</button>)}
            </div>
            <span className="fh">{paye ? `Payé ${fcfa(paye)} FCFA${pct !== null ? ` · remboursé ${fcfa(Math.round((paye * pct) / 100))} FCFA` : ""}.` : "Rien n’a été payé sur cette réservation (ou déjà remboursé)."}</span>
            <span className="fe">{erreurs.pct}</span>
          </div>
          <label className={`fld${erreurs.decision ? " bad" : ""}`}><small>Décision</small>
            <textarea className="inp" maxLength={500} value={decision} placeholder="Ce qui a été constaté et ce qui est décidé." onChange={(e) => { setDecision(e.target.value); setErreurs((x) => ({ ...x, decision: undefined })); }} />
            <span className="fh">Le client la voit sur sa réservation, dans son compte.</span><span className="fe">{erreurs.decision}</span></label>
          {erreurs.autre && <p className="az-alerte" role="alert">{erreurs.autre}</p>}
        </>
      )}
    </Fenetre>
  );
}

export function Administration({ d }: { d: DonneesAdmin }) {
  const [section, setSection] = useState<Section>("dash");
  const [toast, setToast] = useState<string | null>(null);
  const [examen, setExamen] = useState<string | null>(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); }, [toast]);
  const fermer = useCallback(() => setExamen(null), []);
  const [ongletAnn, setOngletAnn] = useState<"en_attente" | "publie" | "autres">("en_attente");
  const [moderation, setModeration] = useState<{ v: Vehicule; action: "publier" | "refuser" | "suspendre" } | null>(null);
  const fermerModeration = useCallback(() => setModeration(null), []);
  type OngletResa = "actives" | "en_cours" | "confirmee" | "terminee" | "annulee";
  const [ongletResa, setOngletResa] = useState<OngletResa>("actives");
  const [recherche, setRecherche] = useState("");
  const [limite, setLimite] = useState(15);
  const [actionResa, setActionResa] = useState<{ r: Resa; action: "en_cours" | "terminee" | "annulee" } | null>(null);
  const fermerResa = useCallback(() => setActionResa(null), []);
  const FILTRES_RESA: Record<OngletResa, (r: Resa) => boolean> = {
    actives: (r) => ["en_cours", "confirmee", "en_attente_proprietaire", "en_attente_paiement"].includes(r.statut),
    en_cours: (r) => r.statut === "en_cours", confirmee: (r) => r.statut === "confirmee", terminee: (r) => r.statut === "terminee",
    annulee: (r) => ["annulee", "echouee", "refusee", "expiree"].includes(r.statut),
  };
  const vehiculeDe = (id: string) => d.vehicules.find((v) => v.id === id);
  const [ongletLit, setOngletLit] = useState<"ouvert" | "resolu">("ouvert");
  const [litige, setLitige] = useState<Litige | null>(null);
  const fermerLitige = useCallback(() => setLitige(null), []);
  const litigesOuverts = d.litiges.filter((l) => l.statut === "ouvert");
  type OngletVer = "a_virer" | "du" | "vire";
  const [ongletVer, setOngletVer] = useState<OngletVer>("a_virer");
  const [virement, setVirement] = useState<{ proprietaire: Proprio; montant: number; locations: number } | null>(null);
  const fermerVirement = useCallback(() => setVirement(null), []);
  const [nouveauCode, setNouveauCode] = useState(false);
  const fermerCode = useCallback(() => setNouveauCode(false), []);
  const [basculeEnCours, demarrerBascule] = useTransition();
  const routeur = useRouter();
  // Interrupteur immédiat (état local), annulé si la base refuse
  const [actifs, setActifs] = useState<Record<string, boolean>>({});
  const estActif = (c: DonneesAdmin["promos"][number]) => actifs[c.code] ?? c.actif;
  const basculer = (code: DonneesAdmin["promos"][number]) => {
    const avant = estActif(code);
    setActifs((x) => ({ ...x, [code.code]: !avant }));
    demarrerBascule(async () => {
      const r = await enregistrerCodePromo(code.code, code.remise, code.condition || "Sans condition", !avant);
      if (!r.ok) { setActifs((x) => ({ ...x, [code.code]: avant })); setToast(r.message); return; }
      setToast(`${code.code} ${avant ? "désactivé" : "activé"}.`); routeur.refresh();
    });
  };
  // Versements : « à virer » = terminées + payées, dans aucun versement VIRÉ ; regroupées par propriétaire (un versement par propriétaire en base)
  const versementDe = new Map(d.versements.flatMap((v) => v.reservations.map((id) => [id, v] as const)));
  const aVirerL = d.reservations.filter((r) => r.statut === "terminee" && r.paiement === "confirme" && versementDe.get(r.id)?.statut !== "verse");
  const dusL = d.reservations.filter((r) => ["confirmee", "en_cours"].includes(r.statut));
  const virees = d.reservations.filter((r) => versementDe.get(r.id)?.statut === "verse");
  const parProprio = [...new Set(aVirerL.map((r) => r.proprietaire))].map((id) => {
    const L = aVirerL.filter((r) => r.proprietaire === id);
    return { p: d.proprietaires.find((x) => x.id === id), L, total: L.reduce((s, r) => s + r.net, 0), demande: d.versements.find((v) => v.proprietaire === id && v.statut === "en_attente") };
  }).sort((a, b) => b.total - a.total);

  // Chiffres (mêmes règles que la maquette, sur les vraies données)
  const paye = (s: string) => ["terminee", "en_cours", "confirmee"].includes(s);
  const payees = d.reservations.filter((r) => paye(r.statut));
  const ca = payees.reduce((s, r) => s + r.total, 0)
    + d.reservations.filter((r) => r.statut === "annulee" && ["confirme", "rembourse_partiel"].includes(r.paiement)).reduce((s, r) => s + Math.round(r.total * (100 - (r.rembourse ?? 100)) / 100), 0);
  const commissions = payees.reduce((s, r) => s + r.commission, 0);
  const vire = new Set(d.versements.filter((v) => v.statut === "verse").flatMap((v) => v.reservations));
  const aVirer = d.reservations.filter((r) => r.statut === "terminee" && r.paiement === "confirme" && !vire.has(r.id)).reduce((s, r) => s + r.net, 0);
  const aRestitution = d.reservations.filter((r) => r.statut === "en_cours").reduce((s, r) => s + r.net, 0);
  const nb = (s: string) => d.reservations.filter((r) => r.statut === s).length;
  const nbV = (s: string) => d.vehicules.filter((v) => v.statut === s).length;

  const comptes = d.proprietaires.filter((p) => p.statut === "en_attente");
  const annonces = d.vehicules.filter((v) => v.statut === "en_attente");
  const proprio = (id: string) => d.proprietaires.find((p) => p.id === id);
  const sections = [
    { id: "dash" as const, label: "Tableau de bord", icone: <ChartBar aria-hidden />, n: comptes.length + annonces.length + litigesOuverts.length },
    { id: "ann" as const, label: "Annonces", icone: <Megaphone aria-hidden />, n: annonces.length },
    { id: "res" as const, label: "Réservations", icone: <CalendarCheck aria-hidden /> },
    { id: "lit" as const, label: "Litiges", icone: <Warning aria-hidden />, n: litigesOuverts.length },
    { id: "ver" as const, label: "Versements", icone: <Wallet aria-hidden /> },
    { id: "pro" as const, label: "Codes promo", icone: <Tag aria-hidden /> },
    { id: "log" as const, label: "Journal", icone: <ListBullets aria-hidden /> },
  ];
  const titre = sections.find((s) => s.id === section)!.label;
  const file = (icone: React.ReactNode, titreFile: string, items: React.ReactNode[], vide: string) => (
    <div className="q">
      <div className="qh"><b>{icone}{titreFile}</b><span className={`qn${items.length ? " hot" : ""}`}>{items.length}</span></div>
      {items.length ? items : <div className="qempty">{vide}</div>}
    </div>
  );

  return (
    <div className="az-cpt az-adm">
      <div className="shell">
        <aside className="snav" data-lenis-prevent>
          <Onglets items={sections} actif={section} onChange={setSection} vertical />
          <p className="who">Connecté en administrateur. Chaque action est inscrite au journal.</p>
        </aside>
        <div className="amain">
          <div className="ahead"><div><p className="kick">Administration</p><h1>{titre}</h1></div></div>
          <div className="mob-tabs adm-mob"><Onglets items={sections} actif={section} onChange={setSection} /></div>

          {section === "dash" && (
            <section className="apage on">
              <div className="kpis">
                <div className="kpi"><small>Véhicules publiés</small><b><Compteur valeur={nbV("publie")} /></b><span>{annonces.length} à modérer · {nbV("suspendu")} suspendu{nbV("suspendu") > 1 ? "s" : ""} · {d.vehicules.length} au total</span></div>
                <div className="kpi"><small>Réservations</small><b><Compteur valeur={d.reservations.length} /></b><span>{nb("en_cours")} en cours · {nb("confirmee")} confirmées · {nb("en_attente_proprietaire") + nb("en_attente_paiement")} en attente · {nb("terminee")} terminées</span></div>
                <div className="kpi"><small>Chiffre d&apos;affaires</small><b><Compteur valeur={ca} /><em>FCFA</em></b><span>Réservations payées, hors montants remboursés</span></div>
                <div className="kpi"><small>Commissions 15 %</small><b><Compteur valeur={commissions} /><em>FCFA</em></b><span>Sur les réservations payées</span></div>
                <div className="kpi red"><small>Versements dus</small><b><Compteur valeur={aVirer + aRestitution} /><em>FCFA</em></b>
                  <span>{aVirer ? `${fcfa(aVirer)} FCFA à virer maintenant, ${fcfa(aRestitution)} FCFA à la restitution des locations en cours` : `À la restitution des ${nb("en_cours")} locations en cours`}</span></div>
              </div>
              <h2 className="h2" style={{ fontSize: 32 }}>Files d&apos;attente</h2>
              <div className="queues">
                {file(<IdentificationCard aria-hidden />, "Comptes propriétaires à vérifier", comptes.map((p) => (
                  <div className="qi" key={p.id}>
                    <div><b>{p.nom}</b><div className="m">{p.type === "agence" ? "Agence" : "Particulier"} · inscrit le {date(p.depuis)} · {p.pieces.length} justificatif{p.pieces.length > 1 ? "s" : ""}</div></div>
                    <button className="btn-o" type="button" onClick={() => setExamen(p.id)}>Examiner</button>
                  </div>
                )), "Aucun compte en attente.")}
                {file(<Megaphone aria-hidden />, "Annonces à modérer", annonces.map((v) => (
                  <div className="qi" key={v.id}>
                    <div><b>{v.nom}</b><div className="m">{proprio(v.proprietaire)?.nom ?? "Propriétaire"} · {v.lieu} · {fcfa(v.prixJour)} FCFA / jour · soumise le {date(v.soumise)}</div></div>
                    <button className="btn-o" type="button" onClick={() => setSection("ann")}>Modérer</button>
                  </div>
                )), "Aucune annonce en attente.")}
                {file(<Warning aria-hidden />, "Litiges", litigesOuverts.map((l) => (
                  <div className="qi" key={l.id}>
                    <div><b>{l.reference}</b><div className="m">Signalé par {parQui(l)} le {date(l.le)} · {l.motif}</div></div>
                    <button className="btn-o" type="button" onClick={() => { setSection("lit"); setOngletLit("ouvert"); }}>Traiter</button>
                  </div>
                )), "Aucun litige ouvert.")}
                {file(<Confetti aria-hidden />, "Demandes d’événements", d.evenements.map((e) => (
                  <div className="qi" key={e.id}>
                    <div><b>{e.contact}</b><div className="m">{e.type} · {date(e.date)} · {e.vehicules} véhicule{e.vehicules > 1 ? "s" : ""}</div></div>
                  </div>
                )), "Aucune demande de devis.")}
              </div>
            </section>
          )}

          {section === "ann" && (
            <section className="apage on">
              <Onglets items={[
                { id: "en_attente" as const, label: "À modérer", n: annonces.length },
                { id: "publie" as const, label: "Publiées", n: nbV("publie") },
                { id: "autres" as const, label: "Suspendues ou refusées", n: nbV("suspendu") + nbV("refuse") },
              ]} actif={ongletAnn} onChange={setOngletAnn} />
              <div className="panel">
                <table className="tbl2">
                  <thead><tr><th>Photo</th><th>Véhicule</th><th>Propriétaire</th><th>Ville</th><th className="r">Prix / jour</th><th>Statut</th><th className="r"><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody>
                    {d.vehicules.filter((v) => ongletAnn === "autres" ? ["suspendu", "refuse"].includes(v.statut) : v.statut === ongletAnn).map((v) => {
                      const o = proprio(v.proprietaire);
                      const [lib, coul] = ST_ANNONCE[v.statut] ?? [v.statut, "#141414"];
                      return (
                        <tr key={v.id}>
                          <td><div className="th"><Image src={v.photo} alt="" fill sizes="64px" style={styleCadrage(v.cadrage)} /></div></td>
                          <td><b>{v.nom}</b><small>{v.details}</small></td>
                          <td>{o?.nom ?? "–"}<small>{o?.statut === "verifie" ? "Compte vérifié" : <span style={{ color: "#B45309", fontWeight: 700 }}>Compte à vérifier</span>}</small></td>
                          <td className="nw">{v.lieu}</td>
                          <td className="r">{fcfa(v.prixJour)}<small>caution {fcfa(v.caution)}</small></td>
                          <td><span className="pill" style={{ color: coul }}>{lib}</span>{v.motif && v.statut !== "publie" && <small>{v.motif}</small>}</td>
                          <td><div className="act">
                            {v.statut === "en_attente" && <><button className="btn-o" type="button" onClick={() => setModeration({ v, action: "refuser" })}>Refuser</button><button className="btn" type="button" onClick={() => setModeration({ v, action: "publier" })}>Approuver</button></>}
                            {v.statut === "publie" && <button className="btn-o" type="button" onClick={() => setModeration({ v, action: "suspendre" })}>Suspendre</button>}
                            {v.statut === "suspendu" && <button className="btn-o" type="button" onClick={() => setModeration({ v, action: "publier" })}>Réactiver</button>}
                          </div></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {!d.vehicules.some((v) => ongletAnn === "autres" ? ["suspendu", "refuse"].includes(v.statut) : v.statut === ongletAnn) && <Vide icone={<Megaphone size={40} aria-hidden />} titre="Aucune annonce ici" />}
              </div>
            </section>
          )}

          {section === "res" && (() => {
            const q = recherche.trim().toLowerCase();
            const toutes = d.reservations.filter(FILTRES_RESA[ongletResa])
              .filter((r) => !q || `${r.reference} ${vehiculeDe(r.vehicule)?.nom ?? ""} ${proprio(r.proprietaire)?.nom ?? ""} ${r.client}`.toLowerCase().includes(q))
              .sort((a, b) => ["terminee", "annulee"].includes(ongletResa) ? b.debut.localeCompare(a.debut) : a.debut.localeCompare(b.debut));
            const liste = toutes.slice(0, limite);
            return (
              <section className="apage on">
                <Onglets items={(Object.keys(FILTRES_RESA) as OngletResa[]).map((id) => ({ id, label: { actives: "Actives", en_cours: "En cours", confirmee: "À démarrer", terminee: "Terminées", annulee: "Annulées ou échouées" }[id], n: d.reservations.filter(FILTRES_RESA[id]).length }))}
                  actif={ongletResa} onChange={(id) => { setOngletResa(id); setLimite(15); }} />
                <div className="panel">
                  <div className="ptools"><span className="m">{toutes.length} réservation{toutes.length > 1 ? "s" : ""}</span>
                    <input className="inp" type="search" placeholder="Référence, véhicule, propriétaire" aria-label="Rechercher une réservation" value={recherche} onChange={(e) => { setRecherche(e.target.value); setLimite(15); }} /></div>
                  <table className="tbl2">
                    <thead><tr><th>Référence</th><th>Véhicule</th><th>Dates</th><th className="r">Montant (FCFA)</th><th>Paiement</th><th>Statut</th><th className="r"><span className="sr-only">Actions</span></th></tr></thead>
                    <tbody>
                      {liste.map((r) => {
                        const [lib, coul] = ST_RESA[r.statut] ?? [r.statut, "#141414"];
                        return (
                          <tr key={r.id}>
                            <td className="nw"><b>{r.reference}</b><small>{r.client}</small></td>
                            <td>{vehiculeDe(r.vehicule)?.nom ?? "Véhicule"}<small>{proprio(r.proprietaire)?.nom ?? ""}</small></td>
                            <td className="nw">{periode(r.debut, r.fin)} {r.fin.slice(0, 4)}<small>{r.jours} jour{r.jours > 1 ? "s" : ""}{r.chauffeur ? " · chauffeur" : ""}</small></td>
                            <td className="r">{fcfa(r.total)}<small>com. {fcfa(r.commission)}</small></td>
                            <td>{paiementTexte(r)}{r.note && <small>{r.note}</small>}</td>
                            <td><span className="pill" style={{ color: coul }}>{lib}</span></td>
                            <td><div className="act">
                              {r.statut === "confirmee" && <><button className="btn-o" type="button" onClick={() => setActionResa({ r, action: "annulee" })}>Annuler</button><button className="btn" type="button" onClick={() => setActionResa({ r, action: "en_cours" })}>Démarrer</button></>}
                              {r.statut === "en_cours" && <button className="btn" type="button" onClick={() => setActionResa({ r, action: "terminee" })}>Restituer</button>}
                              {["en_attente_proprietaire", "en_attente_paiement"].includes(r.statut) && <button className="btn-o" type="button" onClick={() => setActionResa({ r, action: "annulee" })}>Annuler</button>}
                            </div></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {!liste.length && <p className="m" style={{ padding: "28px 16px", margin: 0 }}>Aucune réservation{q ? " pour cette recherche" : ""}.</p>}
                  {toutes.length > limite && <div className="more"><button className="btn-o" type="button" onClick={() => setLimite((l) => l + 15)}>Afficher plus ({toutes.length - limite} restantes)</button></div>}
                </div>
              </section>
            );
          })()}

          {section === "lit" && (() => {
            const liste = d.litiges.filter((l) => l.statut === ongletLit);
            return (
              <section className="apage on">
                <p className="m" style={{ margin: 0 }}>Problèmes signalés par les clients et les propriétaires depuis leur espace. L&apos;équipe recontacte les deux parties puis enregistre la décision.</p>
                <Onglets items={[{ id: "ouvert" as const, label: "Ouverts", n: litigesOuverts.length }, { id: "resolu" as const, label: "Résolus", n: d.litiges.length - litigesOuverts.length }]} actif={ongletLit} onChange={setOngletLit} />
                <div className="panel">
                  <table className="tbl2">
                    <thead><tr><th>Réservation</th><th>Signalé</th><th>Motif</th><th className="r">Payé (FCFA)</th><th>{ongletLit === "ouvert" ? "Statut" : "Décision"}</th><th className="r"><span className="sr-only">Actions</span></th></tr></thead>
                    <tbody>{liste.map((l) => {
                      const r = d.reservations.find((x) => x.id === l.reservation);
                      return (
                        <tr key={l.id}>
                          <td className="nw"><b>{l.reference}</b><small>{r ? `${vehiculeDe(r.vehicule)?.nom ?? ""} · ${proprio(r.proprietaire)?.nom ?? ""}` : ""}</small></td>
                          <td className="nw">par {parQui(l)}<small>{date(l.le)}</small></td>
                          <td style={{ maxWidth: 360 }}>{l.motif}</td>
                          <td className="r">{r ? fcfa(r.total) : "–"}<small>{r ? paiementTexte(r) : ""}</small></td>
                          <td>{l.statut === "ouvert" ? <span className="pill" style={{ color: "#B45309" }}>Ouvert</span> : <><span className="pill" style={{ color: "#1A7F3C" }}>{l.rembourse ?? 0} % remboursés</span><small>{l.decision}</small></>}</td>
                          <td><div className="act">{l.statut === "ouvert" && <button className="btn" type="button" onClick={() => setLitige(l)}>Résoudre</button>}</div></td>
                        </tr>
                      );
                    })}</tbody>
                  </table>
                  {!liste.length && <p className="m" style={{ padding: "28px 16px", margin: 0 }}>{ongletLit === "ouvert" ? "Aucun litige ouvert." : "Aucun litige résolu."}</p>}
                </div>
              </section>
            );
          })()}

          {section === "ver" && (
            <section className="apage on">
              <div className="kpis" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
                <div className="kpi red"><small>À virer</small><b><Compteur valeur={aVirerL.reduce((s, r) => s + r.net, 0)} /><em>FCFA</em></b><span>Restitutions validées</span></div>
                <div className="kpi"><small>Dus à la restitution</small><b><Compteur valeur={dusL.reduce((s, r) => s + r.net, 0)} /><em>FCFA</em></b><span>Locations confirmées ou en cours</span></div>
                <div className="kpi"><small>Virés</small><b><Compteur valeur={d.versements.filter((v) => v.statut === "verse").reduce((s, v) => s + v.montant, 0)} /><em>FCFA</em></b><span>85 % des locations terminées</span></div>
              </div>
              <Onglets items={[{ id: "a_virer" as const, label: "À virer", n: parProprio.length }, { id: "du" as const, label: "Dus à la restitution", n: dusL.length }, { id: "vire" as const, label: "Virés", n: virees.length }]} actif={ongletVer} onChange={setOngletVer} />
              <div className="panel">
                {ongletVer === "a_virer" ? (
                  <table className="tbl2">
                    <thead><tr><th>Propriétaire</th><th>Locations</th><th>Dernière restitution</th><th className="r">À verser</th><th>Statut</th><th className="r"><span className="sr-only">Actions</span></th></tr></thead>
                    <tbody>{parProprio.map(({ p, L, total, demande }) => (
                      <tr key={p?.id ?? L[0].proprietaire}>
                        <td><b>{p?.nom ?? "Propriétaire"}</b><small>{p?.type === "agence" ? "Agence" : "Particulier"}</small></td>
                        <td>{L.length} location{L.length > 1 ? "s" : ""}<small>{L.slice(0, 3).map((r) => r.reference).join(", ")}{L.length > 3 ? "…" : ""}</small></td>
                        <td className="nw">{date(L.map((r) => r.fin).sort().at(-1)!)}</td>
                        <td className="r"><b>{fcfa(total)} FCFA</b></td>
                        <td>{demande ? <><span className="pill" style={{ color: "#B45309" }}>Demandé</span><small>le {date(demande.demande)}</small></> : <span className="pill" style={{ color: "#141414" }}>À virer</span>}</td>
                        <td><div className="act">{p && <button className="btn" type="button" onClick={() => setVirement({ proprietaire: p, montant: total, locations: L.length })}>Marquer viré</button>}</div></td>
                      </tr>
                    ))}</tbody>
                  </table>
                ) : (
                  <table className="tbl2">
                    <thead><tr><th>Propriétaire</th><th>Réservation</th><th>Restitution</th><th className="r">Payé (FCFA)</th><th className="r">À verser</th><th>Statut</th></tr></thead>
                    <tbody>{(ongletVer === "du" ? dusL : virees).sort((a, b) => b.fin.localeCompare(a.fin)).map((r) => {
                      const v = versementDe.get(r.id);
                      return (
                        <tr key={r.id}>
                          <td><b>{proprio(r.proprietaire)?.nom ?? "–"}</b></td>
                          <td className="nw">{r.reference}<small>{vehiculeDe(r.vehicule)?.nom ?? ""}</small></td>
                          <td className="nw">{date(r.fin)}<small>{ongletVer === "du" ? "restitution prévue" : "restitué"}</small></td>
                          <td className="r">{fcfa(r.total)}<small>− {fcfa(r.commission)}</small></td>
                          <td className="r"><b>{fcfa(r.net)} FCFA</b></td>
                          <td>{ongletVer === "du" ? <span className="pill" style={{ color: "#6B655A" }}>Dû</span> : <><span className="pill" style={{ color: "#1A7F3C" }}>Viré</span><small>{v?.reference ?? ""}{v?.verse ? ` · ${date(v.verse)}` : ""}</small></>}</td>
                        </tr>
                      );
                    })}</tbody>
                  </table>
                )}
                {((ongletVer === "a_virer" && !parProprio.length) || (ongletVer === "du" && !dusL.length) || (ongletVer === "vire" && !virees.length)) && <p className="m" style={{ padding: "28px 16px", margin: 0 }}>Rien ici pour le moment.</p>}
              </div>
            </section>
          )}

          {section === "pro" && (
            <section className="apage on">
              <div className="ahead"><p className="m" style={{ margin: 0 }}>Codes saisis par le client au paiement. Un nouveau code est créé inactif.</p>
                <button className="btn" type="button" onClick={() => setNouveauCode(true)}><Plus aria-hidden />Nouveau code</button></div>
              <div className="panel">
                <table className="tbl2">
                  <thead><tr><th>Code</th><th className="r">Remise</th><th>Condition</th><th>Statut</th><th className="r"><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody>{d.promos.map((c) => (
                    <tr key={c.code}>
                      <td><b className="adm-code">{c.code}</b></td>
                      <td className="r"><b>{c.remise} %</b></td>
                      <td>{c.condition}</td>
                      <td><span className="pill" style={{ color: estActif(c) ? "#1A7F3C" : "#C23B22" }}>{estActif(c) ? "Actif" : "Inactif"}</span></td>
                      <td><div className="act"><label className="adm-sw"><span className="m">{estActif(c) ? "Désactiver" : "Activer"}</span>
                        <input className="sw" type="checkbox" checked={estActif(c)} disabled={basculeEnCours} onChange={() => basculer(c)} aria-label={`${estActif(c) ? "Désactiver" : "Activer"} ${c.code}`} /></label></div></td>
                    </tr>
                  ))}</tbody>
                </table>
                {!d.promos.length && <p className="m" style={{ padding: "28px 16px", margin: 0 }}>Aucun code.</p>}
              </div>
            </section>
          )}

          {section === "log" && (
            <section className="apage on">
              <p className="m" style={{ margin: 0 }}>Les 100 dernières actions de l&apos;administration, enregistrées en base.</p>
              <div className="panel">
                <ul className="log">{d.journal.length ? d.journal.map((j) => (
                  <li key={j.id}><time>{new Date(j.le).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
                    <span className="by">{ACTIONS_JOURNAL[j.action] ?? j.action}</span><span>{j.motif ?? ""}</span></li>
                )) : <li>Aucune action pour l&apos;instant.</li>}</ul>
              </div>
            </section>
          )}

        </div>
      </div>
      <VerifierCompte p={d.proprietaires.find((p) => p.id === examen) ?? null} onFermer={fermer} onFait={setToast} />
      <Virement cas={virement} onFermer={fermerVirement} onFait={setToast} />
      <ResoudreLitige cas={litige} resa={litige ? d.reservations.find((r) => r.id === litige.reservation) : undefined} onFermer={fermerLitige} onFait={setToast} />
      <NouveauCode ouvert={nouveauCode} onFermer={fermerCode} onFait={setToast} />
      <ActionReservation cas={actionResa} vehicule={actionResa ? vehiculeDe(actionResa.r.vehicule) : undefined} proprio={actionResa ? proprio(actionResa.r.proprietaire) : undefined} onFermer={fermerResa} onFait={setToast} />
      <Moderation cas={moderation} proprio={moderation ? proprio(moderation.v.proprietaire) : undefined} onFermer={fermerModeration} onFait={setToast} onVerifier={setExamen} />
      {toast && <div className="toast on" role="status" aria-live="polite" style={{ opacity: 1, position: "fixed", left: 0, right: 0 }}><CheckCircle weight="fill" aria-hidden />{toast}</div>}
    </div>
  );
}
