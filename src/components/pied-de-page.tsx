import Image from "next/image";
import Link from "next/link";
import styles from "./pied-de-page.module.css";

const LIENS = [
  { href: "/comment-ca-marche", libelle: "Comment ça marche" },
  { href: "/assistance", libelle: "Assistance" },
  { href: "/proprietaires", libelle: "Devenir propriétaire" },
  { href: "/conditions", libelle: "Conditions" },
  { href: "/credits-photos", libelle: "Crédits photos" },
];

/** Pied de page sombre (maquettes v2 : .foot). */
export function PiedDePage() {
  return (
    <footer className={styles.pied} data-theme="nuit">
      <Image src="/marque/logo-fond-sombre.webp" alt="AUTOZEN" width={1267} height={713} sizes="80px" className={styles.logo} />
      <p>Prenez le volant, on s&apos;occupe du reste.</p>
      <nav aria-label="Liens utiles" className={styles.liens}>
        {LIENS.map((l) => (
          <Link key={l.href} href={l.href}>{l.libelle}</Link>
        ))}
      </nav>
      <p>Prix en FCFA · Côte d&apos;Ivoire · 2026</p>
    </footer>
  );
}
