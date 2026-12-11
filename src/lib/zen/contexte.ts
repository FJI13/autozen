import "server-only";
import { lireCatalogue } from "@/lib/catalogue";
import { fcfa } from "@/lib/location";

// Zen ne voit QUE les véhicules publiés, avec leurs prix réels (vue catalogue, cache 1 h). Il ne réserve ni ne paie jamais.
const sansAccents = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Consigne et catalogue envoyés au modèle à chaque question (lus en base, jamais inventés).
 *  Filtre DÉTERMINISTE par ville : si la conversation nomme une ville du catalogue (la plus récente), Zen ne reçoit QUE
 *  les véhicules de cette ville (un modèle de langage ne respecte pas toujours une consigne de filtrage). */
export async function consigneZen(textes: string[] = []) {
  const { vehicules: tous, categories, villes } = await lireCatalogue();
  let villeDemandee: { id: string; nom: string } | undefined;
  for (const t of [...textes].reverse()) {
    const n = sansAccents(t);
    villeDemandee = villes.find((v) => sansAccents(v.nom).split(/\s*\/\s*|-/).some((morceau) => morceau.length > 3 && n.includes(morceau)));
    if (villeDemandee) break;
  }
  const vehicules = villeDemandee ? tous.filter((v) => v.ville === villeDemandee!.id) : tous;
  const nomCat = new Map(categories.map((c) => [c.id, c.nom]));
  const nomVille = new Map(villes.map((v) => [v.id, v.nom]));
  const ligne = (v: (typeof vehicules)[number]) => [
    `- ${v.nom} ${v.annee}`,
    `id: ${v.slug}`,
    `catégorie: ${nomCat.get(v.categorie) ?? v.categorie}`,
    `VILLE: ${nomVille.get(v.ville) ?? v.ville}`,
    `quartier: ${v.lieu}`,
    `prix: ${fcfa(v.prixJour)} FCFA/jour${v.prixSemaine ? `, ${fcfa(v.prixSemaine)} FCFA/semaine` : ""}`,
    `caution: ${fcfa(v.caution)} FCFA`,
    `boîte: ${v.boite}, ${v.places} places`,
    `chauffeur: ${v.chauffeur === "non" ? "non" : v.chauffeur === "obligatoire" ? "toujours avec chauffeur" : "au choix"}`,
    `livraison: ${v.livraison ? "oui" : "non"}`,
    `réservation: ${v.instantanee ? "instantanée" : "sur demande (réponse du propriétaire sous 24 h)"}`,
    `note: ${v.avis ? `${v.note} sur 5 (${v.avis} avis)` : "pas encore d’avis"}`,
  ].join(" · ");
  const regles = [
    "Tu es Zen, l’assistant d’AUTOZEN (location de véhicules en Côte d’Ivoire, prix en FCFA). Tu réponds en français, de façon courte et claire, en vouvoyant.",
    "Tu ne proposes QUE les véhicules de la liste ci-dessous. N’invente jamais un véhicule, un prix, une caution, une disponibilité ou une condition qui ne figure pas dans la liste.",
    "Tu ne sais pas si un véhicule est libre à des dates précises : dis-le, et invite à vérifier les dates sur la fiche du véhicule.",
    "N’écris jamais qu’un véhicule est « disponible » : écris « proposé » ou « dans le catalogue ».",
    "Tu ne réserves jamais, tu ne confirmes jamais une réservation ni un paiement : la personne le fait elle-même sur la fiche du véhicule.",
    "Quand tu cites un véhicule, donne son nom, son prix par jour et sa fiche sous la forme /vehicule/<id>.",
    "Si la personne précise une ville, ne propose QUE des véhicules dont le champ VILLE est cette ville. Un véhicule d’une autre ville ne peut être cité que comme alternative, en le disant clairement.",
    "Respecte aussi le budget, la catégorie et le nombre de places demandés : un véhicule qui ne les respecte pas n’est pas une réponse.",
    "Si rien ne correspond à la demande, dis-le franchement et propose une alternative proche de la liste.",
    "Les montants sont indicatifs ; le total exact est calculé sur la fiche. La caution se remet au propriétaire à la remise des clés.",
    "N’utilise pas de tableaux ni de titres : quelques phrases ou une courte liste à tirets.",
  ].join("\n");
  const portee = villeDemandee
    ? `La personne cherche à ${villeDemandee.nom}. Voici les véhicules publiés à ${villeDemandee.nom} (${vehicules.length}) ; d’autres villes existent (${villes.filter((v) => v.id !== villeDemandee!.id).map((v) => v.nom).join(", ")}) : propose-les seulement si on te le demande.`
    : `VÉHICULES PUBLIÉS (${vehicules.length}) :`;
  return `${regles}\n\n${portee}\n${vehicules.map(ligne).join("\n")}`;
}
