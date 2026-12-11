import Link from "next/link";
import { EnTete } from "@/components/en-tete";
import { PiedDePage } from "@/components/pied-de-page";

export default function PageIntrouvable() {
  return (
    <>
    <EnTete />
    <div className="page"><main id="contenu">
    <div className="conteneur" style={{ display: "grid", gap: 20, padding: "120px var(--marge)" }}>
      <p className="kick">Erreur 404</p>
      <h1 className="h1">
        Route <span className="az-accent">introuvable</span>
      </h1>
      <p className="secondaire">Cette page n&apos;existe pas, ou pas encore.</p>
      <div>
        <Link href="/" className="btn">Retour à l&apos;accueil</Link>
      </div>
    </div>
    </main><PiedDePage /></div>
    </>
  );
}
