// Montants en FCFA : espace fine insécable entre les milliers (« 30 000 »), sans décimales.
const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

export const fcfa = (n: number) => nombre.format(n);

export const LIBELLES = {
  transmission: { automatique: "Automatique", manuelle: "Manuelle" } as Record<string, string>,
  carburant: { essence: "Essence", diesel: "Diesel", hybride: "Hybride", electrique: "Électrique" } as Record<string, string>,
  chauffeur: { non: "Sans chauffeur", optionnel: "Chauffeur en option", obligatoire: "Avec chauffeur" } as Record<string, string>,
};
