import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { reglerSimulation } from "@/lib/paiement/actions";
import { simulateurActif } from "@/lib/paiement/fournisseur";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Simulateur de paiement" };

const f = new Intl.NumberFormat("fr-FR");
const MOYENS = ["Orange Money", "MTN MoMo", "Moov Money", "Wave", "Carte bancaire"];

// Remplace la page de l'agrégateur pendant les tests en local (PAIEMENT_SIMULATEUR=1). Introuvable sinon.
async function Simulateur({ searchParams }: { searchParams: PageProps<"/paiement/simulateur">["searchParams"] }) {
  if (!simulateurActif()) notFound();
  const sp = await searchParams;
  const transaction = String(sp.transaction ?? "");
  const reference = String(sp.reference ?? "");
  // Lu avec la session du client : il ne voit que ses propres paiements (RLS)
  const { data: p } = await (await createClient()).from("paiements").select("montant_fcfa, statut").eq("transaction", transaction).maybeSingle();
  if (!p) notFound();
  return (
    <div className="mx-auto max-w-md">
      <p className="border border-[#f5a524]/50 bg-[#f5a524]/10 px-4 py-3 text-13">
        Simulateur de paiement : page de TEST, aucun argent n’est débité. Elle sera remplacée par celle de l’agrégateur (CinetPay ou autre).
      </p>
      <p className="legende mt-8">Réservation {reference}</p>
      <h1 className="titre mt-2 text-56">{f.format(p.montant_fcfa)} <span className="text-24 text-gris">FCFA</span></h1>
      {p.statut !== "initie" ? (
        <p className="mt-6 text-15 text-gris">Ce paiement a déjà été traité.</p>
      ) : (
        <form action={reglerSimulation} className="mt-8 space-y-3">
          <input type="hidden" name="transaction" value={transaction} />
          <input type="hidden" name="reference" value={reference} />
          {MOYENS.map((m) => (
            <button key={m} type="submit" name="moyen" value={m} className="bouton bouton-secondaire w-full justify-between">
              Payer avec {m} <span aria-hidden>→</span>
            </button>
          ))}
          <button type="submit" name="moyen" value="refus" className="mt-4 w-full py-3 text-13 text-erreur hover:underline">
            Simuler un paiement refusé (solde insuffisant)
          </button>
        </form>
      )}
    </div>
  );
}

export default function Page(props: PageProps<"/paiement/simulateur">) {
  return (
    <section className="px-(--gouttiere) py-16">
      <Suspense fallback={<p className="legende">Chargement…</p>}>
        <Simulateur searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
