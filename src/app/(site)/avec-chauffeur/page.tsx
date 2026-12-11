import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { Airplane, Briefcase, Heart, Sun, IdentificationBadge, Bed, SteeringWheel } from "@phosphor-icons/react/dist/ssr";
import { Apparitions, Chiffre } from "@/components/pages/mouvement";
import { CarteSimple } from "@/components/pages/carte-simple";
import { lireCatalogue } from "@/lib/catalogue";
import { lireReglages } from "@/lib/plateforme";
import { fcfa } from "@/lib/format";
import "@/components/pages/pages.css";

export const metadata: Metadata = {
  title: "Location avec chauffeur",
  description: "Louez un véhicule avec chauffeur en Côte d'Ivoire : rendez-vous d'affaires, aéroport, mariage, week-end. Prix du chauffeur affiché sur chaque annonce.",
};

export default async function PageAvecChauffeur() {
  const [{ vehicules }, r] = await Promise.all([lireCatalogue(), lireReglages()]);
  const avec = vehicules.filter((v) => v.chauffeur !== "non");
  const toujours = avec.filter((v) => v.chauffeur === "obligatoire").length;
  const prix = avec.map((v) => v.prixChauffeur).filter((p) => p > 0);
  const min = prix.length ? Math.min(...prix) : 0, max = prix.length ? Math.max(...prix) : 0;
  // Une sélection variée : un véhicule par catégorie, du moins cher au plus cher, 6 au plus
  const vus = new Set<string>();
  const selection = [...avec].sort((a, b) => a.prixJour - b.prixJour).filter((v) => !vus.has(v.categorie) && vus.add(v.categorie)).slice(0, 6);

  return (
    <div className="az-pg">
      <Apparitions />
      <section className="hero">
        <div className="txt">
          <span className="kick">Avec chauffeur</span>
          <h1 className="h1">Vous montez, il <span className="az-accent">conduit</span></h1>
          <p className="lead">Pour un rendez-vous, l&apos;aéroport, un mariage ou un week-end, louez le véhicule et son chauffeur sur la même annonce. Le prix du chauffeur s&apos;ajoute à la location, affiché avant de réserver.</p>
          <div className="act">
            <Link className="btn" href="/vehicules?chauffeur=avec">Voir les véhicules avec chauffeur</Link>
          </div>
        </div>
        <figure className="ph" data-rv>
          <Image src="/photos/photo-06-chauffeur-parapluie-portiere.jpg" alt="Un chauffeur tient la portière et un parapluie" fill sizes="(max-width: 760px) 100vw, 45vw" priority />
        </figure>
      </section>

      <section className="sec" aria-label="En chiffres">
        <div className="stats" data-rv>
          <div><b><Chiffre valeur={avec.length} /></b><small>véhicules sur {vehicules.length} se louent avec chauffeur</small></div>
          <div><b><Chiffre valeur={avec.length - toujours} /></b><small>avec chauffeur au choix</small></div>
          <div><b><Chiffre valeur={toujours} /></b><small>toujours avec chauffeur</small></div>
          <div><b>{fcfa(min)} à {fcfa(max)}</b><small>FCFA par jour pour le chauffeur</small></div>
        </div>
      </section>

      <div className="ile" data-theme="jour">
        <section className="sec" aria-labelledby="t-comment">
          <header><span className="kick">Comment ça se passe</span><h2 id="t-comment" className="h2">Simple et clair</h2></header>
          <div className="args">
            <div className="arg" data-rv><SteeringWheel aria-hidden /><b>Le prix du chauffeur est affiché</b><p>Sur chaque annonce, de {fcfa(min)} à {fcfa(max)} FCFA par jour, en plus de la location. Vous voyez le total avant de payer.</p></div>
            <div className="arg" data-rv><IdentificationBadge aria-hidden /><b>Pas besoin de permis</b><p>Quand un chauffeur conduit, il n&apos;y a pas de condition d&apos;âge ni de permis pour vous.</p></div>
            <div className="arg" data-rv><Bed aria-hidden /><b>Hors d&apos;Abidjan</b><p>Si vous partez hors d&apos;Abidjan, l&apos;hébergement du chauffeur est ajouté : {fcfa(r.hebergementChauffeur)} FCFA par nuit.</p></div>
          </div>
        </section>
      </div>

      <section className="sec" aria-labelledby="t-usages">
        <header><h2 id="t-usages" className="h2">Pour quelles occasions ?</h2></header>
        <div className="usages" data-rv>
          <span><Briefcase aria-hidden />Rendez-vous d&apos;affaires</span>
          <span><Airplane aria-hidden />Aéroport</span>
          <span><Heart aria-hidden />Mariage</span>
          <span><Sun aria-hidden />Week-end à Assinie</span>
        </div>
      </section>

      <section className="sec" aria-labelledby="t-vehicules">
        <header>
          <span className="kick">Quelques véhicules</span>
          <h2 id="t-vehicules" className="h2">Avec chauffeur, en ce moment</h2>
          <p>Prix par jour de la location, puis prix du chauffeur. Disponibilité selon vos dates, sur la fiche.</p>
        </header>
        <div className="grille">{selection.map((v) => <CarteSimple key={v.id} v={v} chauffeur />)}</div>
      </section>

      <aside className="appel" data-rv>
        <div><h2 className="h2">Trouvez votre chauffeur</h2><p>Choisissez votre ville et vos dates : le filtre « Avec chauffeur » est déjà activé.</p></div>
        <Link className="btn" href="/vehicules?chauffeur=avec">Voir les véhicules avec chauffeur</Link>
      </aside>
    </div>
  );
}
