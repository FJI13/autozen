"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useEffect, useState, type InputHTMLAttributes } from "react";
import { connecter, inscrireClient, inscrireProprietaire } from "@/lib/compte/actions";

// Formulaires de compte (logique de l'archive v1 : lib/compte/actions.ts, validation Zod côté serveur,
// limites de tentatives, champ piège anti-robots). Style v2 : classes .fld / .inp (components/commun.css).
// Inscription propriétaire (lot 6) : FormProprietaire ; compte créé « en attente », l'admin valide après les justificatifs.

type ChampProps = InputHTMLAttributes<HTMLInputElement> & { libelle: string; name: string; erreur?: string; aide?: string };

function Champ({ libelle, name, erreur, aide, ...reste }: ChampProps) {
  const id = `champ-${name}`;
  return (
    <label className="fld" htmlFor={id}>
      <small>{libelle}</small>
      <input id={id} name={name} className="inp" aria-invalid={!!erreur} aria-describedby={erreur || aide ? `${id}-info` : undefined} {...reste} />
      {(erreur || aide) && <span id={`${id}-info`} className={erreur ? "az-err" : "az-aide"}>{erreur ?? aide}</span>}
    </label>
  );
}

// Champ invisible : un humain ne le remplit jamais, un robot si
const Piege = () => <input type="text" name="site_web" tabIndex={-1} autoComplete="off" aria-hidden style={{ position: "absolute", left: -9999, width: 0, height: 0 }} />;

/** Page de retour après connexion (seulement un chemin interne : « /reserver/… », jamais une autre adresse). */
function useSuite() {
  const s = useSearchParams().get("suite") ?? "/";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
}

export function FormConnexion({ basculer }: { basculer?: () => void } = {}) {
  const [etat, agir, enCours] = useActionState(connecter, null);
  const suite = useSuite();
  return (
    <form action={agir} className="az-form" noValidate>
      <input type="hidden" name="suite" value={suite} />
      {etat?.message && <p className="az-alerte" role="alert">{etat.message}</p>}
      <Champ libelle="E-mail" name="email" type="email" autoComplete="email" required erreur={etat?.champs?.email} defaultValue={etat?.valeurs?.email} />
      <Champ libelle="Mot de passe" name="motDePasse" type="password" autoComplete="current-password" required erreur={etat?.champs?.motDePasse} />
      <button className="btn lg full" type="submit" disabled={enCours}>{enCours ? "Connexion…" : "Se connecter"}</button>
      <p className="az-aide">Pas encore de compte ? {basculer
        ? <button type="button" className="lien lienb" onClick={basculer}>Créer un compte</button>
        : <Link className="lien" href={`/inscription/client?suite=${encodeURIComponent(suite)}`}>Créer un compte</Link>}</p>
      <p className="az-aide">Vous avez un véhicule à louer ? <Link className="lien" href="/inscription/proprietaire">Devenir propriétaire</Link></p>
    </form>
  );
}

export function FormClient({ basculer }: { basculer?: () => void } = {}) {
  const [etat, agir, enCours] = useActionState(inscrireClient, null);
  const suite = useSuite();
  const e = etat?.champs ?? {}, v = etat?.valeurs ?? {};
  return (
    <form action={agir} className="az-form" noValidate style={{ position: "relative" }}>
      <Piege />
      <input type="hidden" name="suite" value={suite} />
      {etat?.message && <p className="az-alerte" role="alert">{etat.message}</p>}
      <div className="az-deux">
        <Champ libelle="Prénom" name="prenom" autoComplete="given-name" required erreur={e.prenom} defaultValue={v.prenom} />
        <Champ libelle="Nom" name="nom" autoComplete="family-name" required erreur={e.nom} defaultValue={v.nom} />
      </div>
      <Champ libelle="Téléphone" name="telephone" type="tel" inputMode="tel" autoComplete="tel" placeholder="07 00 00 00 00" required erreur={e.telephone} defaultValue={v.telephone} aide="Pour WhatsApp et le paiement Mobile Money." />
      <Champ libelle="E-mail" name="email" type="email" autoComplete="email" required erreur={e.email} defaultValue={v.email} />
      <Champ libelle="Mot de passe" name="motDePasse" type="password" autoComplete="new-password" minLength={8} required erreur={e.motDePasse} aide="8 caractères minimum." />
      <button className="btn lg full" type="submit" disabled={enCours}>{enCours ? "Création…" : "Créer mon compte"}</button>
      <p className="az-aide">Déjà un compte ? {basculer
        ? <button type="button" className="lien lienb" onClick={basculer}>Se connecter</button>
        : <Link className="lien" href={`/connexion?suite=${encodeURIComponent(suite)}`}>Se connecter</Link>}</p>
    </form>
  );
}

export type VilleZones = { id: string; nom: string; zones: { id: string; nom: string }[] };

/** Inscription propriétaire : particulier ou agence, ville et commune (listes de la base), puis renvoi vers /espace. */
export function FormProprietaire({ villes }: { villes: VilleZones[] }) {
  const [etat, agir, enCours] = useActionState(inscrireProprietaire, null);
  const e = etat?.champs ?? {}, v = etat?.valeurs ?? {};
  const [type, setType] = useState<"particulier" | "agence">(v.type === "agence" ? "agence" : "particulier");
  const [ville, setVille] = useState(v.ville ?? villes[0]?.id ?? "");
  const zones = villes.find((x) => x.id === ville)?.zones ?? [];
  return (
    <form action={agir} className="az-form" noValidate style={{ position: "relative" }}>
      <Piege />
      <input type="hidden" name="type" value={type} />
      {etat?.message && <p className="az-alerte" role="alert">{etat.message}</p>}
      <div className="fld" role="radiogroup" aria-label="Vous êtes">
        <small>Vous êtes</small>
        <div className="az-deux">
          {(["particulier", "agence"] as const).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={type === t} className={type === t ? "btn" : "btn-o"} onClick={() => setType(t)}>
              {t === "particulier" ? "Un particulier" : "Une agence"}
            </button>
          ))}
        </div>
      </div>
      {type === "particulier" ? (
        <div className="az-deux">
          <Champ libelle="Prénom" name="prenom" autoComplete="given-name" required erreur={e.prenom} defaultValue={v.prenom} />
          <Champ libelle="Nom" name="nom" autoComplete="family-name" required erreur={e.nom} defaultValue={v.nom} />
        </div>
      ) : (
        <Champ libelle="Nom de l’agence" name="nom" autoComplete="organization" required erreur={e.nom} defaultValue={v.nom} aide="Tel qu’il figure au registre du commerce." />
      )}
      <div className="az-deux">
        <label className="fld" htmlFor="champ-ville">
          <small>Ville</small>
          <select id="champ-ville" name="ville" className="inp" value={ville} onChange={(x) => setVille(x.target.value)}>
            {villes.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
          </select>
          {e.ville && <span className="az-err">{e.ville}</span>}
        </label>
        <label className="fld" htmlFor="champ-zone">
          <small>Commune (facultatif)</small>
          <select id="champ-zone" name="zone" className="inp" defaultValue={v.zone ?? ""} key={ville} disabled={!zones.length}>
            <option value="">–</option>
            {zones.map((z) => <option key={z.id} value={z.id}>{z.nom}</option>)}
          </select>
          {e.zone && <span className="az-err">{e.zone}</span>}
        </label>
      </div>
      <Champ libelle="Téléphone" name="telephone" type="tel" inputMode="tel" autoComplete="tel" placeholder="07 00 00 00 00" required erreur={e.telephone} defaultValue={v.telephone} aide="Pour recevoir les demandes de location." />
      <Champ libelle="E-mail" name="email" type="email" autoComplete="email" required erreur={e.email} defaultValue={v.email} />
      <Champ libelle="Mot de passe" name="motDePasse" type="password" autoComplete="new-password" minLength={8} required erreur={e.motDePasse} aide="8 caractères minimum." />
      <button className="btn lg full" type="submit" disabled={enCours}>{enCours ? "Création…" : "Créer mon espace propriétaire"}</button>
      <p className="az-aide">Votre compte est vérifié par AUTOZEN après l’envoi de vos justificatifs. Déjà un compte ? <Link className="lien" href="/connexion?suite=%2Fespace">Se connecter</Link></p>
    </form>
  );
}

/** Écran d'accès au moment de RÉSERVER : deux choix clairs, « Première réservation » (inscription) ou
 *  « J'ai déjà un compte » (connexion). Le navigateur se souvient qu'un compte a déjà servi ici : la fois
 *  suivante, il ouvre directement la connexion. Après l'un ou l'autre, retour à la réservation (paramètre « suite »). */
export function AccesReservation() {
  const [mode, setMode] = useState<"nouveau" | "client">("nouveau");
  useEffect(() => { try { if (localStorage.getItem("az-compte")) setMode("client"); } catch {} }, []);
  const retenir = () => { try { localStorage.setItem("az-compte", "1"); } catch {} };
  return (
    <div className="az-acces-choix" onSubmitCapture={retenir}>
      <div className="az-seg" role="tablist" aria-label="Votre situation">
        <button type="button" role="tab" aria-selected={mode === "nouveau"} onClick={() => setMode("nouveau")}>Première réservation</button>
        <button type="button" role="tab" aria-selected={mode === "client"} onClick={() => setMode("client")}>J&apos;ai déjà un compte</button>
      </div>
      <p className="az-aide az-intro">{mode === "nouveau"
        ? "Créez votre compte en une minute : il sert à suivre votre réservation et à payer en toute sécurité. Vous revenez ensuite directement à votre réservation."
        : "Vous avez déjà réservé sur AUTOZEN ? Connectez-vous : vous revenez ensuite directement à votre réservation."}</p>
      {mode === "nouveau" ? <FormClient basculer={() => setMode("client")} /> : <FormConnexion basculer={() => setMode("nouveau")} />}
    </div>
  );
}
