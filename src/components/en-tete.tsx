"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { List, X } from "@phosphor-icons/react";
import { LienCompte } from "./lien-compte";
import styles from "./en-tete.module.css";

export const LIENS = [
  { href: "/vehicules", libelle: "Louer" },
  { href: "/avec-chauffeur", libelle: "Avec chauffeur" },
  { href: "/evenements", libelle: "Événements" },
  { href: "/proprietaires", libelle: "Devenir propriétaire" },
];

/** Bouton compte + menu hamburger (mobile). Partagé par l'en-tête des pages et celui de l'accueil. */
export function ActionsEnTete({ classeCompte, classeTexte }: { classeCompte?: string; classeTexte?: string }) {
  const chemin = usePathname();
  // Le menu mémorise la page où il a été ouvert : il se ferme tout seul quand on change de page
  const [ouvertSur, setOuvertSur] = useState<string | null>(null);
  const menuOuvert = ouvertSur === chemin;
  const setMenuOuvert = (ouvrir: boolean) => setOuvertSur(ouvrir ? chemin : null);

  // Fermer avec Échap
  useEffect(() => {
    if (!menuOuvert) return;
    const surTouche = (e: KeyboardEvent) => e.key === "Escape" && setOuvertSur(null);
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [menuOuvert]);

  const actif = (href: string) => chemin === href || chemin.startsWith(href + "/");

  return (
    <div className={styles.actions}>
      <LienCompte className={classeCompte ?? `btn-o ${styles.connexion}`} classeTexte={classeTexte ?? styles.texteConnexion} />
      <button
        type="button"
        className={`btn-o ${styles.boutonMenu}`}
        aria-label={menuOuvert ? "Fermer le menu" : "Ouvrir le menu"}
        aria-expanded={menuOuvert}
        aria-controls="menu-mobile"
        onClick={() => setMenuOuvert(!menuOuvert)}
      >
        {menuOuvert ? <X size={22} aria-hidden /> : <List size={22} aria-hidden />}
      </button>

      {menuOuvert && (
        <nav id="menu-mobile" className={styles.menuMobile} aria-label="Navigation principale" data-lenis-prevent>
          {LIENS.map((l) => (
            <Link key={l.href} href={l.href} className={actif(l.href) ? styles.actif : undefined}>
              {l.libelle}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

/** En-tête fixe sombre (maquettes v2 : #top, 72 px ordinateur / 56 px mobile). */
export function EnTete() {
  const chemin = usePathname();
  const actif = (href: string) => chemin === href || chemin.startsWith(href + "/");

  return (
    <header className={styles.entete} data-theme="nuit">
      <Link href="/" className={styles.logo} aria-label="AUTOZEN, accueil">
        <Image src="/marque/logo-fond-sombre.webp" alt="AUTOZEN" width={1267} height={713} sizes="80px" priority />
      </Link>

      <nav className={styles.nav} aria-label="Navigation principale">
        {LIENS.map((l) => (
          <Link key={l.href} href={l.href} className={actif(l.href) ? styles.actif : undefined} aria-current={actif(l.href) ? "page" : undefined}>
            {l.libelle}
          </Link>
        ))}
      </nav>

      <ActionsEnTete />
    </header>
  );
}

/** En-tête affiché pendant le chargement d'une page dynamique (même hauteur, sans lien actif). */
export function EnTeteSquelette() {
  return (
    <header className={styles.entete} data-theme="nuit">
      <Link href="/" className={styles.logo} aria-label="AUTOZEN, accueil">
        <Image src="/marque/logo-fond-sombre.webp" alt="AUTOZEN" width={1267} height={713} sizes="80px" priority />
      </Link>
      <nav className={styles.nav} aria-label="Navigation principale">
        {LIENS.map((l) => <Link key={l.href} href={l.href}>{l.libelle}</Link>)}
      </nav>
    </header>
  );
}
