import Image from "next/image";
import Link from "next/link";
import { MapPin } from "@phosphor-icons/react/dist/ssr";
import type { VehiculeCatalogue } from "@/lib/catalogue";
import { fcfa } from "@/lib/format";
import { styleCadrage } from "@/lib/photos";

const CATEGORIES: Record<string, string> = { prestige: "Prestige", van: "Van", suv: "SUV", "4x4": "4x4", berline: "Berline", citadine: "Citadine" };

/** Carte véhicule des pages d'information (.vc des maquettes), sans favori : nom, lieu, prix, et prix du chauffeur. */
export function CarteSimple({ v, chauffeur = false }: { v: VehiculeCatalogue; chauffeur?: boolean }) {
  return (
    <article className="vc" data-rv>
      <div className="vph">
        <Image src={v.photo} alt="" fill sizes="(max-width: 760px) 100vw, (max-width: 1100px) 45vw, 30vw" style={styleCadrage(v.cadrage)} />
        <span className="pill">{v.chauffeur === "obligatoire" ? "Toujours avec chauffeur" : CATEGORIES[v.categorie] ?? v.categorie}</span>
      </div>
      <div className="vb">
        <div className="vt"><b><Link href={`/vehicule/${v.slug}`}>{v.nom}</Link></b></div>
        <div className="vm">{v.annee} · {v.places} places</div>
        <div className="vm"><MapPin aria-hidden />{v.lieu}</div>
        <div className="vp"><b>{fcfa(v.prixJour)} FCFA</b><span>/ jour</span></div>
        {chauffeur && v.chauffeur !== "non" && (
          <div className="chf"><span>Chauffeur</span><b>+ {fcfa(v.prixChauffeur)} FCFA / jour</b></div>
        )}
      </div>
    </article>
  );
}
