import Image from "next/image";
import type { Metadata } from "next";
import { Apparitions } from "@/components/pages/mouvement";
import { CarteSimple } from "@/components/pages/carte-simple";
import { FormulaireDevis } from "@/components/pages/formulaire-devis";
import { lireCatalogue } from "@/lib/catalogue";
import "@/components/pages/pages.css";

export const metadata: Metadata = {
  title: "Événements",
  description: "Mariage, anniversaire, entreprise, tournage : demandez un devis à AUTOZEN pour plusieurs véhicules, avec ou sans chauffeur.",
};

export default async function PageEvenements() {
  const { vehicules } = await lireCatalogue();
  // Inspiration : Prestige et Van publiés, un exemplaire par modèle, du plus spacieux au plus prestigieux
  const vus = new Set<string>();
  const inspiration = vehicules
    .filter((v) => v.categorie === "prestige" || v.categorie === "van")
    .sort((a, b) => (a.categorie === b.categorie ? b.prixJour - a.prixJour : a.categorie === "van" ? -1 : 1))
    .filter((v) => !vus.has(v.nom) && vus.add(v.nom))
    .slice(0, 6);

  return (
    <div className="az-pg">
      <Apparitions />
      <section className="hero">
        <div className="txt">
          <span className="kick">Événements</span>
          <h1 className="h1">Votre grand jour, nos <span className="az-accent">voitures</span></h1>
          <p className="lead">Mariage, anniversaire, entreprise, tournage : dites-nous la date, la ville et le nombre de véhicules. L&apos;équipe AUTOZEN prépare votre devis et vous rappelle.</p>
          <div className="usages">
            <span>Mariage</span><span>Anniversaire</span><span>Entreprise</span><span>Tournage</span><span>Autre</span>
          </div>
        </div>
        <figure className="ph" data-rv>
          <Image src="/photos/photo-08-chauffeur-parapluie-hotel.jpg" alt="Un chauffeur accueille ses passagers devant un hôtel" fill sizes="(max-width: 760px) 100vw, 45vw" priority />
        </figure>
      </section>

      <div className="ile" data-theme="jour">
        <section className="sec" aria-labelledby="t-devis">
          <div className="duo">
            <header style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <span className="kick">Devis sur mesure</span>
              <h2 id="t-devis" className="h2">Comment ça se passe</h2>
              <ol className="etapes" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
                <li data-rv><b>Vous envoyez la demande</b><p>Date, ville, nombre de véhicules, avec ou sans chauffeur.</p></li>
                <li data-rv><b>L&apos;équipe vous rappelle</b><p>Elle précise vos besoins et prépare le devis.</p></li>
                <li data-rv><b>Vous recevez le devis</b><p>Pas de paiement en ligne pour un événement : tout se décide avec l&apos;équipe AUTOZEN.</p></li>
              </ol>
            </header>
            <FormulaireDevis />
          </div>
        </section>
      </div>

      {inspiration.length > 0 && (
        <section className="sec" aria-labelledby="t-inspi">
          <header>
            <span className="kick">Pour vous inspirer</span>
            <h2 id="t-inspi" className="h2">Prestige et vans</h2>
            <p>Quelques véhicules publiés sur AUTOZEN. Leur disponibilité à votre date est confirmée dans le devis.</p>
          </header>
          <div className="grille">{inspiration.map((v) => <CarteSimple key={v.id} v={v} chauffeur />)}</div>
        </section>
      )}
    </div>
  );
}
