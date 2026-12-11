import { Accueil } from "@/components/accueil/accueil";
import { lireDonneesAccueil } from "@/lib/donnees-accueil";

export default async function PageAccueil() {
  const donnees = await lireDonneesAccueil();
  return <Accueil d={donnees} />;
}
