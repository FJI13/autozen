import Link from "next/link";
import type { Metadata } from "next";
import { Apparitions } from "@/components/pages/mouvement";
import { CONTACT, lireReglages, numeroLisible } from "@/lib/plateforme";
import { fcfa } from "@/lib/format";
import "@/components/pages/pages.css";

export const metadata: Metadata = {
  title: "Conditions de location",
  description: "Les règles de la location sur AUTOZEN : réservation, paiement, caution, conducteur, carburant, annulation, avis et litiges.",
};

// Résumé des règles appliquées par la plateforme (table plateforme + fonctions en base). Aucune règle inventée.
export default async function PageConditions() {
  const r = await lireReglages();
  const part = 100 - r.commission;
  const blocs: [string, React.ReactNode][] = [
    ["Le rôle d'AUTOZEN", <p>AUTOZEN met en relation des clients et des propriétaires (particuliers ou agences) de véhicules en Côte d&apos;Ivoire. Les comptes propriétaires et les annonces sont publiés seulement après vérification par AUTOZEN : pièce d&apos;identité, carte grise et assurance pour un particulier ; registre du commerce (RCCM) et pièce du gérant pour une agence.</p>],
    ["Réservation", <><p><b>Sur demande</b> : le propriétaire répond sous 24 h. S&apos;il accepte, le client a 2 h pour payer.</p><p><b>Instantanée</b> : le client paie tout de suite, dans les 30 minutes.</p></>],
    ["Prix et paiement", <><p>Le client paie le prix affiché. AUTOZEN retient {r.commission} % et verse {part} % au propriétaire après la restitution du véhicule.</p><p>Paiement en ligne : {r.moyensPaiement.join(", ")}. Le paiement est confirmé par l&apos;opérateur.</p></>],
    ["Caution", <p>La caution est versée au propriétaire à la remise des clés (espèces ou Mobile Money) et rendue à la restitution si le véhicule revient en bon état. Son montant est indiqué sur chaque annonce.</p>],
    ["Conducteur", <p>{r.ageMinimum} ans minimum ({r.ageMinimumPrestige} ans pour la catégorie Prestige) et permis de conduire depuis au moins {r.anciennetePermis} ans. Documents : pièce d&apos;identité ou passeport, et permis de conduire. Ces conditions ne s&apos;appliquent pas quand un chauffeur conduit.</p>],
    ["Chauffeur", <p>Le prix du chauffeur est indiqué sur l&apos;annonce et s&apos;ajoute à la location. Hors d&apos;Abidjan, l&apos;hébergement du chauffeur est ajouté : {fcfa(r.hebergementChauffeur)} FCFA par nuit.</p>],
    ["Carburant et kilomètres", <p>Le véhicule est rendu au même niveau de carburant qu&apos;au départ. Chaque kilomètre au-delà du forfait de l&apos;annonce est facturé {fcfa(r.kmSupplementaire)} FCFA.</p>],
    ["Annulation par le client", <><p>Le remboursement dépend de la politique du véhicule, indiquée sur l&apos;annonce :</p>
      <p><b>Flexible</b> : 100 % plus de 24 h avant le début, 50 % moins de 24 h avant, 0 % après le début.</p>
      <p><b>Modérée</b> : 100 % plus de 5 jours avant, 50 % entre 5 jours et 24 h, 0 % moins de 24 h avant.</p>
      <p><b>Stricte</b> : 50 % plus de 7 jours avant, 0 % ensuite.</p></>],
    ["Annulation par le propriétaire", <p>Le client est remboursé à 100 %. Une pénalité de {r.penaliteProprietaire} % est retenue au propriétaire.</p>],
    ["Avis et litiges", <p>Un client peut laisser un avis seulement après une location terminée, une fois par location. En cas de problème, il le signale depuis <Link className="lien" href="/compte">Mon compte</Link> ; l&apos;équipe AUTOZEN étudie le signalement et tranche le litige.</p>],
    ["Événements", <p>Pour un événement (mariage, anniversaire, entreprise, tournage), la demande se fait sur la page <Link className="lien" href="/evenements">Événements</Link>. Il n&apos;y a pas de paiement en ligne : l&apos;équipe AUTOZEN prépare un devis.</p>],
    ["Contact", <p>WhatsApp ou appel : {CONTACT.numeros.map(numeroLisible).join(" ou ")}, {CONTACT.horaires}.{CONTACT.email ? <> E-mail : {CONTACT.email}.</> : null}</p>],
  ];
  return (
    <div className="az-pg">
      <Apparitions />
      <section className="hero seul">
        <div className="txt">
          <span className="kick">Conditions</span>
          <h1 className="h1">Conditions de <span className="az-accent">location</span></h1>
          <p className="lead">Les règles qui s&apos;appliquent à chaque location sur AUTOZEN, côté client et côté propriétaire.</p>
        </div>
      </section>
      <section className="sec" style={{ paddingTop: 0 }} aria-label="Conditions">
        <div className="faq conditions">
          {blocs.map(([titre, contenu]) => (
            <div key={titre} className="bloc" data-rv><h2>{titre}</h2><div className="rep">{contenu}</div></div>
          ))}
        </div>
      </section>
    </div>
  );
}
