// Outils partagés (serveur et navigateur) : dates de location et prix indicatif.

const MC = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const jourUTC = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };

export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const fcfa = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(n);

/** Nombre de jours de location entre deux dates AAAA-MM-JJ (0 si invalide). */
export function nuits(debut?: string | null, fin?: string | null) {
  if (!debut || !fin || !/^\d{4}-\d{2}-\d{2}$/.test(debut) || !/^\d{4}-\d{2}-\d{2}$/.test(fin)) return 0;
  return Math.max(0, Math.round((+jourUTC(fin) - +jourUTC(debut)) / 864e5));
}

/** « 12 au 15 nov. » ou « 28 nov. au 2 déc. » */
export function periode(debut: string, fin: string) {
  const A = jourUTC(debut), B = jourUTC(fin);
  return A.getUTCMonth() === B.getUTCMonth()
    ? `${A.getUTCDate()} au ${B.getUTCDate()} ${MC[B.getUTCMonth()]}`
    : `${A.getUTCDate()} ${MC[A.getUTCMonth()]} au ${B.getUTCDate()} ${MC[B.getUTCMonth()]}`;
}

/** Dates par défaut : dans 7 jours, pour 3 jours. */
export function datesParDefaut() {
  const d = new Date(Date.now() + 7 * 864e5);
  return { debut: iso(d), fin: iso(new Date(+d + 3 * 864e5)) };
}

/** Prix indicatif de n jours : semaines au prix semaine, jours restants au prix jour (règle des maquettes).
 *  Le prix FINAL est toujours calculé en base (calculer_prix) au moment de réserver. */
export function prixLocation(v: { prixJour: number; prixSemaine: number | null }, n: number) {
  return Math.floor(n / 7) * (v.prixSemaine ?? v.prixJour * 7) + (n % 7) * v.prixJour;
}
