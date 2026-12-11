import { NextResponse } from "next/server";
import { fournisseurActif } from "@/lib/paiement/fournisseur";
import { createAdminClient } from "@/lib/supabase/admin";

// Notification de paiement envoyée par l'agrégateur (serveur à serveur, sans session : laissée libre par src/proxy.ts).
// 1. Authentification par signature (sinon 401). 2. Application en base : montant relu, idempotente (migration 7).
export async function POST(requete: Request) {
  const fournisseur = fournisseurActif();
  if (!fournisseur) return NextResponse.json({ erreur: "paiement non configuré" }, { status: 503 });

  let n;
  try {
    n = await fournisseur.lireNotification(requete);
  } catch {
    n = null;
  }
  if (!n) return NextResponse.json({ erreur: "notification refusée" }, { status: 401 });

  const { data, error } = await createAdminClient().rpc("confirmer_paiement", {
    p_transaction: n.transaction,
    p_reussi: n.reussi,
    p_montant: n.montant,
    p_moyen: n.moyen as string, // null pour un refus : accepté par la base, les types générés ne le disent pas
    p_brut: n.brut as never,
  });
  if (error) {
    console.error("notification paiement", error.code, error.message);
    return NextResponse.json({ erreur: "traitement impossible" }, { status: 500 }); // l'agrégateur réessaiera
  }
  return NextResponse.json({ resultat: data });
}
