import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { CalendarCheck, Coins, HandCoins, ShieldCheck, Tag, ChartLineUp } from "@phosphor-icons/react/dist/ssr";
import { Apparitions } from "@/components/pages/mouvement";
import { Simulateur } from "@/components/pages/simulateur";
import { lireReglages } from "@/lib/plateforme";
import "@/components/pages/pages.css";

export const metadata: Metadata = {
  title: "Devenir propriétaire",
  description: "Particulier ou agence, publiez vos véhicules sur AUTOZEN : vous fixez votre prix, vous acceptez chaque demande et vous recevez votre part après la restitution.",
};

export default async function PageProprietaires() {
  const r = await lireReglages();
  const part = 100 - r.commission;
  return (
    <div className="az-pg">
      <Apparitions />
      <section className="hero">
        <div className="txt">
          <span className="kick">Devenir propriétaire</span>
          <h1 className="h1">Votre voiture <span className="az-accent">travaille</span> pour vous</h1>
          <p className="lead">Particulier ou agence, publiez vos véhicules sur AUTOZEN. Vous fixez votre prix, vous acceptez chaque demande, et vous recevez {part} % de chaque location après la restitution.</p>
          <div className="act">
            <Link className="btn" href="/inscription/proprietaire">Créer mon espace propriétaire</Link>
            <Link className="btn-o" href="/connexion?suite=/espace">J&apos;ai déjà un compte</Link>
          </div>
        </div>
        <figure className="ph" data-rv>
          <Image src="/photos/photo-11-homme-devant-berline-noire.jpg" alt="Un propriétaire devant sa berline noire" fill sizes="(max-width: 760px) 100vw, 45vw" priority />
        </figure>
      </section>

      <section className="sec nuit" aria-labelledby="t-args">
        <header><h2 id="t-args" className="h2">Pourquoi AUTOZEN</h2></header>
        <div className="args">
          <div className="arg" data-rv><Tag aria-hidden /><b>Vous fixez votre prix</b><p>Prix par jour, prix à la semaine, caution et kilomètres inclus : c&apos;est vous qui décidez.</p></div>
          <div className="arg" data-rv><HandCoins aria-hidden /><b>{part} % pour vous</b><p>AUTOZEN retient {r.commission} %. Votre part vous est versée après la restitution du véhicule.</p></div>
          <div className="arg" data-rv><CalendarCheck aria-hidden /><b>Vous gardez la main</b><p>Vous acceptez ou refusez chaque demande sous 24 h. Ou activez la réservation instantanée si vous préférez.</p></div>
          <div className="arg" data-rv><ShieldCheck aria-hidden /><b>Paiement encaissé avant</b><p>Le client paie AUTOZEN en ligne avant la remise des clés.</p></div>
          <div className="arg" data-rv><Coins aria-hidden /><b>La caution vous revient</b><p>Le client vous la verse directement à la remise des clés et la récupère au retour si tout est en ordre.</p></div>
          <div className="arg" data-rv><ChartLineUp aria-hidden /><b>Un espace complet</b><p>Demandes, calendrier pour bloquer vos dates, revenus et virements, au même endroit.</p></div>
        </div>
      </section>

      <div className="ile" data-theme="jour">
        <section className="sec" aria-labelledby="t-sim">
          <div className="duo">
            <header style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <span className="kick">Simulateur</span>
              <h2 id="t-sim" className="h2">Combien pouvez-vous gagner ?</h2>
              <p className="lead">Prix par jour × jours loués par mois × {part} %. Le calcul est indicatif.</p>
            </header>
            <Simulateur part={part} />
          </div>
        </section>
      </div>

      <section className="sec" aria-labelledby="t-etapes">
        <header><span className="kick">Les étapes</span><h2 id="t-etapes" className="h2">En ligne en cinq étapes</h2></header>
        <ol className="etapes">
          <li data-rv><b>Créer votre compte</b><p>Particulier ou agence, en quelques minutes.</p></li>
          <li data-rv><b>Envoyer vos justificatifs</b><p>Particulier : pièce d&apos;identité, carte grise, assurance. Agence : registre du commerce (RCCM) et pièce du gérant.</p></li>
          <li data-rv><b>Ajouter votre véhicule</b><p>Photos, prix, caution, conditions.</p></li>
          <li data-rv><b>Validation par AUTOZEN</b><p>Votre compte et votre annonce sont vérifiés avant d&apos;être publiés.</p></li>
          <li data-rv><b>Premières demandes</b><p>Vous répondez depuis votre espace, le client paie en ligne.</p></li>
        </ol>
      </section>

      <aside className="appel" data-rv>
        <div><h2 className="h2">Prêt à publier ?</h2><p>Créez votre espace propriétaire, puis ajoutez votre premier véhicule.</p></div>
        <Link className="btn" href="/inscription/proprietaire">Créer mon espace propriétaire</Link>
      </aside>
    </div>
  );
}
