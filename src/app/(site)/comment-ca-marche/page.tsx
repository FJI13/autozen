import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { Coins, GasPump, IdentificationCard, ArrowsCounterClockwise } from "@phosphor-icons/react/dist/ssr";
import { Apparitions } from "@/components/pages/mouvement";
import { lireReglages } from "@/lib/plateforme";
import { lireCatalogue } from "@/lib/catalogue";
import { fcfa } from "@/lib/format";
import "@/components/pages/pages.css";

export const metadata: Metadata = {
  title: "Comment ça marche",
  description: "Louer une voiture avec AUTOZEN en 5 étapes : chercher, choisir, payer par Mobile Money ou carte, récupérer les clés, rendre le véhicule.",
};

export default async function PageCommentCaMarche() {
  const [r, { villes }] = await Promise.all([lireReglages(), lireCatalogue()]);
  return (
    <div className="az-pg">
      <Apparitions />
      <section className="hero">
        <div className="txt">
          <span className="kick">Comment ça marche</span>
          <h1 className="h1">Louer en cinq <span className="az-accent">étapes</span></h1>
          <p className="lead">Vous cherchez, vous choisissez, vous payez en ligne. Le propriétaire vous remet les clés, vous rendez le véhicule. AUTOZEN garde votre paiement jusqu&apos;à la restitution.</p>
          <div className="act">
            <Link className="btn" href="/vehicules">Trouver une voiture</Link>
            <Link className="btn-o" href="/proprietaires">Vous avez un véhicule ?</Link>
          </div>
        </div>
        <figure className="ph" data-rv>
          <Image src="/photos/photo-09-cles-tendues.jpg" alt="Des clés de voiture tendues à un client" fill sizes="(max-width: 760px) 100vw, 45vw" priority />
        </figure>
      </section>

      <section className="sec" aria-labelledby="t-etapes">
        <header><h2 id="t-etapes" className="h2">Le parcours</h2></header>
        <ol className="etapes">
          <li data-rv><b>Chercher</b><p>Choisissez la ville et vos dates. Le catalogue affiche le prix par jour et le total.</p></li>
          <li data-rv><b>Choisir et demander</b><p>Envoyez votre demande : le propriétaire répond sous 24 h. Avec la réservation instantanée, vous réservez tout de suite.</p></li>
          <li data-rv><b>Payer</b><p>{r.moyensPaiement.join(", ")}. Le paiement est confirmé par l&apos;opérateur. Vous avez 2 h après l&apos;accord du propriétaire (30 min en instantané).</p></li>
          <li data-rv><b>Récupérer les clés</b><p>Le propriétaire vous remet le véhicule. Vous lui versez la caution, en espèces ou par Mobile Money.</p></li>
          <li data-rv><b>Rendre le véhicule</b><p>Vous le rendez avec le même niveau de carburant. La caution vous est rendue si tout est en ordre.</p></li>
        </ol>
      </section>

      <div className="ile" data-theme="jour">
        <section className="sec" aria-labelledby="t-savoir">
          <header>
            <span className="kick">Avant de réserver</span>
            <h2 id="t-savoir" className="h2">Ce qu&apos;il faut savoir</h2>
          </header>
          <div className="savoir" data-rv>
            <div><Coins aria-hidden /><div><b>La caution</b><p>Versée au propriétaire à la remise des clés (espèces ou Mobile Money), rendue à la restitution si le véhicule revient en bon état. Son montant est indiqué sur chaque annonce.</p></div></div>
            <div><IdentificationCard aria-hidden /><div><b>Le conducteur</b><p>{r.ageMinimum} ans minimum ({r.ageMinimumPrestige} ans pour la catégorie Prestige) et permis depuis au moins {r.anciennetePermis} ans. Apportez votre pièce d&apos;identité ou passeport et votre permis. Avec un chauffeur, ces conditions ne s&apos;appliquent pas.</p></div></div>
            <div><GasPump aria-hidden /><div><b>Le carburant et les kilomètres</b><p>Rendez le véhicule au même niveau de carburant qu&apos;au départ. Chaque kilomètre au-delà du forfait de l&apos;annonce coûte {fcfa(r.kmSupplementaire)} FCFA.</p></div></div>
            <div><ArrowsCounterClockwise aria-hidden /><div><b>L&apos;annulation</b><p>Le remboursement dépend de la politique du véhicule, affichée sur l&apos;annonce. Si le propriétaire annule, vous êtes remboursé à 100 %.</p>
              <div className="pols">
                <div><b>Flexible</b><p>100 % plus de 24 h avant, 50 % moins de 24 h avant, 0 % après le début.</p></div>
                <div><b>Modérée</b><p>100 % plus de 5 jours avant, 50 % entre 5 jours et 24 h, 0 % moins de 24 h avant.</p></div>
                <div><b>Stricte</b><p>50 % plus de 7 jours avant, 0 % ensuite.</p></div>
              </div>
            </div></div>
          </div>
        </section>
      </div>

      <section className="sec" aria-labelledby="t-autre">
        <header>
          <span className="kick">De l&apos;autre côté</span>
          <h2 id="t-autre" className="h2">Les propriétaires</h2>
          <p>Chaque annonce et chaque compte propriétaire sont vérifiés par AUTOZEN avant d&apos;être publiés. Le propriétaire reçoit {100 - r.commission} % de la location après la restitution.</p>
        </header>
      </section>
      <aside className="appel" data-rv>
        <div><h2 className="h2">Prêt à partir ?</h2><p>{villes.map((v) => v.nom).join(", ")} : choisissez votre ville et vos dates.</p></div>
        <div className="act" style={{ width: "auto" }}>
          <Link className="btn" href="/vehicules">Trouver une voiture</Link>
          <Link className="btn-o" href="/proprietaires">Devenir propriétaire</Link>
        </div>
      </aside>
    </div>
  );
}
