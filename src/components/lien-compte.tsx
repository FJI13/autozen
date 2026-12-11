"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SignOut, UserCircle } from "@phosphor-icons/react";
import { createBrowserSupabase } from "@/lib/supabase/navigateur";
import { deconnecter } from "@/lib/compte/actions";
import "./lien-compte.css";

// Bouton du compte dans l'en-tête (commun et accueil). Les pages restent statiques : la session est lue
// dans le navigateur. Pas connecté : « Connexion ». Connecté : « Mon compte » (ou « Mon espace » pour un
// propriétaire, « Admin » pour l'administrateur) + petit menu avec la déconnexion.
type Etat = { connecte: false } | { connecte: true; role: string; nom: string };
const LIEN: Record<string, [string, string]> = { admin: ["/admin", "Admin"], proprietaire: ["/espace", "Mon espace"], client: ["/compte", "Mon compte"] };

export function LienCompte({ className, classeTexte }: { className: string; classeTexte?: string }) {
  const [etat, setEtat] = useState<Etat>({ connecte: false });
  const [ouvert, setOuvert] = useState(false);
  const boite = useRef<HTMLDivElement>(null);
  // La session peut être ouverte ou fermée CÔTÉ SERVEUR (connexion, inscription, déconnexion) : on la relit à chaque page
  const chemin = usePathname();

  useEffect(() => {
    const sb = createBrowserSupabase();
    let annule = false;
    const lire = async () => {
      const { data } = await sb.auth.getUser();
      if (annule) return;
      if (!data.user) { setEtat({ connecte: false }); return; }
      const { data: role } = await sb.rpc("mon_role");
      if (!annule) setEtat({ connecte: true, role: String(role ?? "client"), nom: data.user.email ?? "" });
    };
    lire();
    const { data: abonnement } = sb.auth.onAuthStateChange(() => { lire(); });
    return () => { annule = true; abonnement.subscription.unsubscribe(); };
  }, [chemin]);

  // Fermer le menu au clic à l'extérieur ou avec Échap
  useEffect(() => {
    if (!ouvert) return;
    const clic = (e: MouseEvent) => { if (!boite.current?.contains(e.target as Node)) setOuvert(false); };
    const touche = (e: KeyboardEvent) => { if (e.key === "Escape") setOuvert(false); };
    document.addEventListener("mousedown", clic); document.addEventListener("keydown", touche);
    return () => { document.removeEventListener("mousedown", clic); document.removeEventListener("keydown", touche); };
  }, [ouvert]);

  if (!etat.connecte) {
    return (
      <Link href="/connexion" className={className} aria-label="Connexion">
        <UserCircle size={22} aria-hidden /><span className={classeTexte}>Connexion</span>
      </Link>
    );
  }
  const [href, libelle] = LIEN[etat.role] ?? LIEN.client;
  return (
    <div className="az-compte" ref={boite}>
      <button type="button" className={className} aria-haspopup="menu" aria-expanded={ouvert} aria-label={libelle} onClick={() => setOuvert(!ouvert)}>
        <UserCircle size={22} weight="fill" aria-hidden /><span className={classeTexte}>{libelle}</span>
      </button>
      {ouvert && (
        <div className="az-compte-menu" role="menu" data-theme="jour">
          <p className="az-compte-nom">{etat.nom}</p>
          <Link role="menuitem" href={href} onClick={() => setOuvert(false)}>{libelle}</Link>
          <form action={deconnecter}><button role="menuitem" type="submit"><SignOut size={18} aria-hidden />Se déconnecter</button></form>
        </div>
      )}
    </div>
  );
}
