import Link from "next/link";
import type { Metadata } from "next";
import { Plus, WhatsappLogo, EnvelopeSimple, Clock, Phone } from "@phosphor-icons/react/dist/ssr";
import { Apparitions } from "@/components/pages/mouvement";
import { CONTACT, lireReglages, numeroLisible } from "@/lib/plateforme";
import { fcfa } from "@/lib/format";
import "@/components/pages/pages.css";

export const metadata: Metadata = {
  title: "Assistance",
  description: "Questions fréquentes sur la location AUTOZEN : paiement, caution, annulation, conditions du conducteur, panne ou accident.",
};

export default async function PageAssistance() {
  const r = await lireReglages();
  // Réponses tirées uniquement des règles de la plateforme (table plateforme + cahier des charges)
  const questions: [string, React.ReactNode][] = [
    ["Comment payer ma location ?", <>
      <p>En ligne : {r.moyensPaiement.join(", ")}. Le paiement est confirmé par l&apos;opérateur, pas par la page.</p>
      <p>Réservation sur demande : vous payez dans les 2 h qui suivent l&apos;accord du propriétaire. Réservation instantanée : vous payez tout de suite (30 min).</p>
    </>],
    ["Comment fonctionne la caution ?", <p>Vous la versez au propriétaire à la remise des clés, en espèces ou par Mobile Money. Elle vous est rendue à la restitution si le véhicule revient en bon état. Son montant est affiché sur chaque annonce.</p>],
    ["Puis-je annuler ? Serai-je remboursé ?", <>
      <p>Le remboursement dépend de la politique du véhicule, indiquée sur l&apos;annonce :</p>
      <p><b>Flexible</b> : 100 % plus de 24 h avant, 50 % moins de 24 h avant, 0 % après le début. <b>Modérée</b> : 100 % plus de 5 jours avant, 50 % entre 5 jours et 24 h, 0 % moins de 24 h avant. <b>Stricte</b> : 50 % plus de 7 jours avant, 0 % ensuite.</p>
      <p>Si le propriétaire annule, vous êtes remboursé à 100 %.</p>
    </>],
    ["Quelles sont les conditions pour conduire ?", <p>{r.ageMinimum} ans minimum ({r.ageMinimumPrestige} ans pour la catégorie Prestige) et permis depuis au moins {r.anciennetePermis} ans. Documents : pièce d&apos;identité ou passeport, et permis de conduire. Ces conditions ne s&apos;appliquent pas quand un chauffeur conduit.</p>],
    ["Carburant et kilomètres : comment ça marche ?", <p>Rendez le véhicule au même niveau de carburant qu&apos;au départ. Chaque kilomètre au-delà du forfait de l&apos;annonce coûte {fcfa(r.kmSupplementaire)} FCFA.</p>],
    ["Que faire en cas de panne ou d'accident ?", <p>Mettez-vous en sécurité, puis signalez le problème depuis <Link className="lien" href="/compte">Mon compte</Link>, sur la location concernée (« Signaler un problème »). L&apos;équipe AUTOZEN étudie le signalement et tranche le litige.</p>],
    ["En combien de temps le propriétaire répond-il ?", <p>Sous 24 h pour une réservation sur demande. Vous ne payez qu&apos;après son accord. Avec la réservation instantanée, il n&apos;y a pas d&apos;attente.</p>],
    ["Comment laisser un avis ?", <p>Après une location terminée, depuis <Link className="lien" href="/compte">Mon compte</Link>. Un avis ne peut être laissé qu&apos;une fois par location.</p>],
  ];
  const aFournir = (v: string | null, quoi: string) => v ?? `[${quoi} à fournir]`;

  return (
    <div className="az-pg">
      <Apparitions />
      <section className="hero seul">
        <div className="txt">
          <span className="kick">Assistance</span>
          <h1 className="h1">On vous <span className="az-accent">répond</span></h1>
          <p className="lead">Les réponses aux questions les plus fréquentes, et comment nous joindre.</p>
        </div>
      </section>

      <section className="sec" aria-labelledby="t-faq" style={{ paddingTop: 0 }}>
        <h2 id="t-faq" className="kick">Questions fréquentes</h2>
        <div className="faq" data-rv>
          {questions.map(([q, rep], i) => (
            <details key={q} open={i === 0}>
              <summary>{q}<Plus aria-hidden /></summary>
              <div className="rep">{rep}</div>
            </details>
          ))}
        </div>
      </section>

      <div className="ile" data-theme="jour">
        <section className="sec" aria-labelledby="t-contact">
          <header><span className="kick">Contact</span><h2 id="t-contact" className="h2">Nous écrire</h2></header>
          <div className="contact">
            <div data-rv><WhatsappLogo aria-hidden /><b>WhatsApp</b>
              {CONTACT.numeros.map((n) => <a key={n} className="lien num" href={`https://wa.me/${n.replace("+", "")}`} target="_blank" rel="noopener noreferrer">{numeroLisible(n)}<span className="sr"> (WhatsApp, nouvel onglet)</span></a>)}</div>
            <div data-rv><Phone aria-hidden /><b>Appeler</b>
              {CONTACT.numeros.map((n) => <a key={n} className="lien num" href={`tel:${n}`}>{numeroLisible(n)}</a>)}</div>
            <div data-rv><EnvelopeSimple aria-hidden /><b>E-mail</b>{CONTACT.email ? <a className="lien num" href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a> : <span>{aFournir(CONTACT.email, "adresse e-mail")}</span>}</div>
            <div data-rv><Clock aria-hidden /><b>Horaires</b><span>{CONTACT.horaires}, sur WhatsApp</span></div>
          </div>
        </section>
      </div>
    </div>
  );
}
