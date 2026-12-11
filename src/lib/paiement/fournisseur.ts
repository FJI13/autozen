import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

// Un fournisseur de paiement (agrégateur) se résume à deux choses :
//  1. l'adresse où envoyer le client pour payer une transaction ;
//  2. la lecture d'une notification reçue, AUTHENTIFIÉE (signature), sinon null.
// Le reste (montant relu en base, idempotence, confirmation) est commun : migration 7 + /api/paiement/notification.
// Aujourd'hui : « simulateur » (local, pour tester). Demain : CinetPay ou autre, même interface.

export type Notification = { transaction: string; reussi: boolean; montant: number; moyen: string | null; brut: unknown };
export type Fournisseur = {
  nom: "simulateur" | "cinetpay" | "paydunya" | "fedapay";
  urlPaiement(t: { transaction: string; montant: number; reference: string }): string;
  lireNotification(requete: Request): Promise<Notification | null>;
};

export const ENTETE_SIGNATURE = "x-autozen-signature";

const corpsSimulateur = z.object({
  transaction: z.string().regex(/^AZP[0-9a-f]{32}$/),
  reussi: z.boolean(),
  montant: z.number().int().positive(),
  moyen: z.string().max(40).nullable(),
});

function secretSimulateur() {
  const s = process.env.PAIEMENT_SECRET_SIMULATEUR;
  if (!s || s.length < 32) throw new Error("PAIEMENT_SECRET_SIMULATEUR manquant ou trop court (voir .env.example).");
  return s;
}

/** Signature HMAC-SHA256 du corps brut (le simulateur s'en sert pour signer, la route pour vérifier). */
export function signer(corps: string) {
  return createHmac("sha256", secretSimulateur()).update(corps).digest("hex");
}

function signatureValide(corps: string, recue: string | null) {
  if (!recue) return false;
  const attendue = Buffer.from(signer(corps), "hex");
  const donnee = Buffer.from(recue, "hex");
  return donnee.length === attendue.length && timingSafeEqual(donnee, attendue); // comparaison à temps constant
}

const simulateur: Fournisseur = {
  nom: "simulateur",
  urlPaiement: ({ transaction, reference }) => `/paiement/simulateur?transaction=${transaction}&reference=${encodeURIComponent(reference)}`,
  async lireNotification(requete) {
    const corps = await requete.text();
    if (!signatureValide(corps, requete.headers.get(ENTETE_SIGNATURE))) return null;
    const a = corpsSimulateur.safeParse(JSON.parse(corps));
    if (!a.success) return null;
    return { ...a.data, brut: a.data };
  },
};

export const simulateurActif = () => process.env.PAIEMENT_FOURNISSEUR === "simulateur" && process.env.PAIEMENT_SIMULATEUR === "1";

/** Fournisseur configuré, ou null si le paiement n'est pas encore branché. */
export function fournisseurActif(): Fournisseur | null {
  if (simulateurActif()) return simulateur;
  // CinetPay / PayDunya / FedaPay : à brancher ici quand le compte marchand du porteur existera (lot 5, suite)
  return null;
}
