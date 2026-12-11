import Image from "next/image";
import type { Metadata } from "next";
import { ArrowSquareOut } from "@phosphor-icons/react/dist/ssr";
import { Apparitions } from "@/components/pages/mouvement";
import credits from "@/data/credits-photos.json";
import creditsVehiculesBrut from "@/data/credits-vehicules.json";

type CreditVehicule = { fichier: string; vehicule: string; auteur: string; licence: string; licence_url: string; source: string };
const creditsVehicules = creditsVehiculesBrut as CreditVehicule[];
import "@/components/pages/pages.css";

export const metadata: Metadata = {
  title: "Crédits photos",
  description: "Les photos des véhicules viennent de Wikimedia Commons (licences libres), les photos de personnes de Pexels. Merci à leurs auteurs.",
};

export default function PageCreditsPhotos() {
  return (
    <div className="az-pg">
      <Apparitions />
      <section className="hero seul">
        <div className="txt">
          <span className="kick">Crédits photos</span>
          <h1 className="h1">Merci aux <span className="az-accent">photographes</span></h1>
          <p className="lead">Les photos des modèles de véhicules viennent de Wikimedia Commons, sous licence libre : chaque auteur et chaque licence sont cités ci-dessous. Les photos de personnes viennent de Pexels. Merci à leurs auteurs. Les photos envoyées par les propriétaires leur appartiennent.</p>
        </div>
      </section>
      <section className="sec" aria-labelledby="t-vehicules" style={{ paddingTop: 0 }}>
        <header><h2 id="t-vehicules" className="h2">Les véhicules</h2><p>{creditsVehicules.length} photos, Wikimedia Commons. Photos recadrées et réduites pour le site.</p></header>
        <ul className="credits">
          {creditsVehicules.map((c) => (
            <li key={c.fichier} data-rv>
              <div className="ph"><Image src={`/${c.fichier}`} alt={c.vehicule} fill sizes="(max-width: 420px) 100vw, (max-width: 760px) 50vw, 25vw" /></div>
              <div className="t">
                <span>{c.vehicule}</span>
                <b>{c.auteur}</b>
                <span>{c.licence_url ? <a href={c.licence_url} target="_blank" rel="noopener noreferrer license">{c.licence}<span className="sr"> (nouvel onglet)</span></a> : c.licence}</span>
                <a href={c.source} target="_blank" rel="noopener noreferrer">Voir sur Wikimedia Commons<ArrowSquareOut aria-hidden /><span className="sr">(nouvel onglet)</span></a>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="sec" aria-labelledby="t-personnes" style={{ paddingTop: 0 }}>
        <header><h2 id="t-personnes" className="h2">Les personnes</h2><p>{credits.length} photos, Pexels. Licence Pexels : gratuite, usage commercial, sans attribution obligatoire.</p></header>
        <ul className="credits">
          {credits.map((c, i) => (
            <li key={c.fichier} data-rv>
              <div className="ph"><Image src={`/${c.fichier}`} alt="" fill sizes="(max-width: 420px) 100vw, (max-width: 760px) 50vw, 25vw" /></div>
              <div className="t">
                <span>Photo {i + 1}</span>
                <b>{c.auteur}</b>
                <a href={c.source} target="_blank" rel="noopener noreferrer">Voir sur Pexels<ArrowSquareOut aria-hidden /><span className="sr">(nouvel onglet)</span></a>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
