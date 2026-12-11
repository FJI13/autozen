"use client";

// Formulaire d'annonce en 5 étapes + aperçu : logique reprise de l'archive (testée en v1), habillage v2 (annonce.css).

import Image from "next/image";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { enregistrerAnnonce } from "@/lib/espace/annonce";
import { annonceSchema, ETAPE_DU_CHAMP, MAX_PHOTOS, type Annonce, type ResultatAnnonce } from "@/lib/espace/annonce-schema";
import { urlPhoto as photo } from "@/lib/photos";
import "./annonce.css";
import { createBrowserSupabase } from "@/lib/supabase/navigateur";
import { ArrowLeft, ArrowRight, Camera, CheckCircle } from "@phosphor-icons/react";

export type Referentiels = {
  categories: { id: string; nom: string; km_inclus_jour: number; chauffeur_impose: boolean }[];
  equipements: { id: string; nom: string }[];
  options: { id: string; nom: string; prix_fcfa: number; unite: string }[];
  politiques: { id: string; nom: string; resume: string }[];
  villes: { id: string; nom: string }[];
  zones: { id: string; nom: string; ville_id: string }[];
};

const ETAPES = ["Informations", "Photos", "Tarifs", "Services", "Conditions", "Aperçu"];
const f = new Intl.NumberFormat("fr-FR");
const sans = (e: Record<string, string>, ...cles: string[]) => Object.fromEntries(Object.entries(e).filter(([k]) => !cles.includes(k)));
const VIDE: Annonce = {
  categorie: "", marque: "", modele: "", annee: "", transmission: "automatique", carburant: "essence", places: "5",
  equipements: [], description: "", galerie: [], prix_jour: "", prix_semaine: "", caution: "0", km_inclus: "250",
  chauffeur_mode: "non", chauffeur_prix: "0", livraison: false, options: [], ville: "abidjan", zone: "", lieu: "",
  mode_reservation: "sur_demande", politique: "moderee",
};

/** Réduit la photo dans le navigateur (1 600 px de large au plus, WebP) : envoi rapide même sur un réseau mobile. */
async function compresser(fichier: File): Promise<Blob> {
  const image = await createImageBitmap(fichier);
  const echelle = Math.min(1, 1600 / image.width);
  const toile = document.createElement("canvas");
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  toile.getContext("2d")!.drawImage(image, 0, 0, toile.width, toile.height);
  image.close();
  const blob = await new Promise<Blob | null>((r) => toile.toBlob(r, "image/webp", 0.82));
  if (!blob) throw new Error("conversion");
  return blob;
}

function Champ({ libelle, erreur, aide, children }: { libelle: string; erreur?: string; aide?: string; children: React.ReactNode }) {
  return (
    <label className={`fld${erreur ? " bad" : ""}`}>
      <small>{libelle}</small>
      {children}
      {aide && <span className="fh">{aide}</span>}
      {erreur && <span role="alert" className="fe">{erreur}</span>}
    </label>
  );
}

function Choix({ actif, onClick, children }: { actif: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={actif}
      className={`choix${actif ? " on" : ""}`}>
      {children}
    </button>
  );
}

export function FormulaireAnnonce({
  referentiels: R,
  proprietaireId,
  dossier,
  id,
  initial,
}: {
  referentiels: Referentiels;
  proprietaireId: string;
  dossier: string;
  id?: string;
  initial?: Annonce;
}) {
  const [a, setA] = useState<Annonce>(initial ?? VIDE);
  const [etape, setEtape] = useState(0);
  const [vues, setVues] = useState(initial ? ETAPES.length - 1 : 0);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [envois, setEnvois] = useState(0);
  const [erreurPhoto, setErreurPhoto] = useState("");
  const [survol, setSurvol] = useState(false);
  const entree = useRef<HTMLInputElement>(null);
  const haut = useRef<HTMLDivElement>(null);
  const [resultat, envoyer, enCours] = useActionState(async (p: ResultatAnnonce, fd: FormData) => {
    const r = await enregistrerAnnonce(p, fd);
    if (r && !r.ok && r.champs) {
      setErreurs(r.champs);
      const premiere = Math.min(...Object.keys(r.champs).map((c) => ETAPE_DU_CHAMP[c] ?? 5));
      setEtape(premiere);
    }
    return r;
  }, null);

  const maj = <K extends keyof Annonce>(cle: K, valeur: Annonce[K]) => {
    setA((x) => ({ ...x, [cle]: valeur }));
    setErreurs((e) => sans(e, cle));
  };
  const bascule = (cle: "equipements" | "options", v: string) =>
    maj(cle, a[cle].includes(v) ? a[cle].filter((x) => x !== v) : [...a[cle], v]);
  const categorie = R.categories.find((c) => c.id === a.categorie);

  function choisirCategorie(cid: string) {
    const c = R.categories.find((x) => x.id === cid);
    setA((x) => ({
      ...x,
      categorie: cid,
      km_inclus: c ? String(c.km_inclus_jour) : x.km_inclus,
      chauffeur_mode: c?.chauffeur_impose ? "obligatoire" : x.chauffeur_mode,
    }));
    setErreurs((e) => sans(e, "categorie", "chauffeur_mode"));
  }

  /** Vérifie les champs de l'étape en cours (mêmes règles que le serveur). */
  function verifier(n: number) {
    const lu = annonceSchema.safeParse(a);
    const champs: Record<string, string> = {};
    if (!lu.success) for (const i of lu.error.issues) {
      const c = String(i.path[0]);
      if ((ETAPE_DU_CHAMP[c] ?? 5) <= n) champs[c] ??= i.message;
    }
    if (n >= 3 && categorie?.chauffeur_impose && a.chauffeur_mode !== "obligatoire") champs.chauffeur_mode = "Cette catégorie se loue toujours avec chauffeur.";
    setErreurs(champs);
    const premiere = Object.keys(champs).map((c) => ETAPE_DU_CHAMP[c] ?? 5);
    return premiere.length ? Math.min(...premiere) : null;
  }

  function aller(n: number) {
    if (n > etape) {
      const bloque = verifier(etape);
      if (bloque !== null) { setEtape(bloque); return; }
    }
    setEtape(n);
    setVues((v) => Math.max(v, n));
    haut.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function ajouterPhotos(fichiers: FileList | File[]) {
    setErreurPhoto("");
    const liste = [...fichiers].filter((x) => x.type.startsWith("image/"));
    const place = MAX_PHOTOS - a.galerie.length;
    if (!liste.length) return setErreurPhoto("Choisissez des photos (JPEG, PNG ou WebP).");
    if (place <= 0) return setErreurPhoto(`${MAX_PHOTOS} photos au plus.`);
    const sb = createBrowserSupabase();
    setEnvois((n) => n + Math.min(place, liste.length));
    for (const fichier of liste.slice(0, place)) {
      try {
        const blob = await compresser(fichier);
        const nom = `${proprietaireId}/${dossier}/${crypto.randomUUID()}.webp`;
        const { error } = await sb.storage.from("vehicules").upload(nom, blob, { contentType: "image/webp", cacheControl: "31536000" });
        if (error) throw error;
        setA((x) => ({ ...x, galerie: [...x.galerie, `stockage/${nom}`].slice(0, MAX_PHOTOS) }));
        setErreurs((e) => sans(e, "galerie"));
      } catch {
        setErreurPhoto(`« ${fichier.name} » n’a pas pu être envoyée (format non pris en charge ou connexion coupée). Réessayez.`);
      } finally {
        setEnvois((n) => n - 1);
      }
    }
    if (liste.length > place) setErreurPhoto(`Seules ${place} photo(s) ont été ajoutées : ${MAX_PHOTOS} au plus.`);
  }

  const deplacer = (i: number, vers: number) => {
    const g = [...a.galerie];
    const [p] = g.splice(i, 1);
    g.splice(vers, 0, p);
    maj("galerie", g);
  };

  if (resultat?.ok) {
    return (
      <div className="formc ann-ok" data-theme="jour">
        <p role="status" className="ann-titre"><CheckCircle weight="fill" aria-hidden />{resultat.message}</p>
        <p className="m">L’annonce est visible dans votre espace avec le statut « En attente de validation ».</p>
        <div className="ann-nav">
          <Link href="/espace" className="btn">Retour à mon espace</Link>
          {!id && <button type="button" onClick={() => window.location.reload()} className="btn-o">Ajouter un autre véhicule</button>}
        </div>
      </div>
    );
  }

  const nombre = (cle: keyof Annonce, libelle: string, aide?: string, suffixe = "FCFA") => (
    <Champ libelle={libelle} erreur={erreurs[cle]} aide={aide}>
      <span className="ann-num">
        <input inputMode="numeric" className="inp" value={String(a[cle])}
          onChange={(e) => maj(cle, e.target.value.replace(/\D/g, "") as Annonce[typeof cle])} />
        <span className="ann-suf">{suffixe}</span>
      </span>
    </Champ>
  );
  const zonesVille = R.zones.filter((z) => z.ville_id === a.ville);
  const prixJour = Number(a.prix_jour) || 0;

  return (
    <div ref={haut} className="ann">
      <ol className="ann-etapes" aria-label="Étapes">
        {ETAPES.map((nom, i) => (
          <li key={nom}>
            <button type="button" onClick={() => aller(i)} disabled={i > vues}
              aria-current={i === etape ? "step" : undefined}
              className={i === etape ? "on" : i <= vues ? "vu" : ""}>
              <span className="n">{String(i + 1).padStart(2, "0")}</span>{nom}
            </button>
          </li>
        ))}
      </ol>

      <div className="formc ann-corps" data-theme="jour">
        {etape === 0 && (
          <>
            <Champ libelle="Catégorie" erreur={erreurs.categorie}>
              <span className="choix-l">
                {R.categories.map((c) => <Choix key={c.id} actif={a.categorie === c.id} onClick={() => choisirCategorie(c.id)}>{c.nom}</Choix>)}
              </span>
            </Champ>
            <div className="g3">
              <Champ libelle="Marque" erreur={erreurs.marque}><input className="inp" value={a.marque} maxLength={40} placeholder="Toyota" onChange={(e) => maj("marque", e.target.value)} /></Champ>
              <Champ libelle="Modèle" erreur={erreurs.modele}><input className="inp" value={a.modele} maxLength={40} placeholder="RAV4" onChange={(e) => maj("modele", e.target.value)} /></Champ>
              {nombre("annee", "Année", undefined, "")}
            </div>
            <div className="g3">
              <Champ libelle="Boîte de vitesses" erreur={erreurs.transmission}>
                <select className="inp" value={a.transmission} onChange={(e) => maj("transmission", e.target.value as Annonce["transmission"])}>
                  <option value="automatique">Automatique</option><option value="manuelle">Manuelle</option>
                </select>
              </Champ>
              <Champ libelle="Carburant" erreur={erreurs.carburant}>
                <select className="inp" value={a.carburant} onChange={(e) => maj("carburant", e.target.value as Annonce["carburant"])}>
                  <option value="essence">Essence</option><option value="diesel">Diesel</option><option value="hybride">Hybride</option><option value="electrique">Électrique</option>
                </select>
              </Champ>
              {nombre("places", "Places", undefined, "places")}
            </div>
            <Champ libelle="Équipements" erreur={erreurs.equipements}>
              <span className="choix-l">
                {R.equipements.map((e) => <Choix key={e.id} actif={a.equipements.includes(e.id)} onClick={() => bascule("equipements", e.id)}>{e.nom}</Choix>)}
              </span>
            </Champ>
            <Champ libelle="Description (facultatif)" erreur={erreurs.description} aide={`${a.description.length} / 1 500 caractères`}>
              <textarea className="inp" maxLength={1500} value={a.description} placeholder="État, entretien, points forts, conditions particulières…"
                onChange={(e) => maj("description", e.target.value)} />
            </Champ>
          </>
        )}

        {etape === 1 && (
          <>
            <div
              onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
              onDragLeave={() => setSurvol(false)}
              onDrop={(e) => { e.preventDefault(); setSurvol(false); ajouterPhotos(e.dataTransfer.files); }}
              className={`ann-depot${survol ? " survol" : ""}`}
            >
              <Camera size={36} aria-hidden /><b>Glissez vos photos ici</b>
              <p className="m">ou</p>
              <button type="button" onClick={() => entree.current?.click()} disabled={a.galerie.length >= MAX_PHOTOS} className="btn-o">
                Choisir des photos
              </button>
              <input ref={entree} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
                onChange={(e) => { if (e.target.files) ajouterPhotos(e.target.files); e.target.value = ""; }} />
              <p className="m">{a.galerie.length} / {MAX_PHOTOS} · JPEG, PNG ou WebP · la première photo est la photo principale</p>
              {envois > 0 && <p role="status" className="ann-envoi">Envoi de {envois} photo{envois > 1 ? "s" : ""}…</p>}
            </div>
            {(erreurPhoto || erreurs.galerie) && <p role="alert" className="az-alerte">{erreurPhoto || erreurs.galerie}</p>}
            {a.galerie.length > 0 && (
              <ul className="ann-photos">
                {a.galerie.map((p, i) => (
                  <li key={p} className={i === 0 ? "princ" : ""}>
                    <div className="ann-ph">
                      <Image src={photo(p)} alt={`Photo ${i + 1}`} fill sizes="200px" style={{ objectFit: "cover" }} />
                      {i === 0 && <span className="pill ink">Principale</span>}
                    </div>
                    <div className="ann-ph-b">
                      <span>
                        <button type="button" onClick={() => deplacer(i, i - 1)} disabled={i === 0} aria-label="Avancer"><ArrowLeft aria-hidden /></button>
                        <button type="button" onClick={() => deplacer(i, i + 1)} disabled={i === a.galerie.length - 1} aria-label="Reculer"><ArrowRight aria-hidden /></button>
                      </span>
                      {i > 0 && <button type="button" onClick={() => deplacer(i, 0)} className="lnk">Principale</button>}
                      <button type="button" onClick={() => maj("galerie", a.galerie.filter((x) => x !== p))} className="lnk rouge">Retirer</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {etape === 2 && (
          <>
            <div className="g2">
              {nombre("prix_jour", "Prix par jour")}
              {nombre("prix_semaine", "Prix pour 7 jours (facultatif)",
                prixJour ? `Vide = remise automatique de 15 % (${f.format(Math.round(prixJour * 7 * 0.85))} FCFA)` : "Vide = remise automatique de 15 %")}
              {nombre("caution", "Caution", "Remise par le client à la prise du véhicule, rendue au retour. 0 = sans caution.")}
              {nombre("km_inclus", "Kilomètres inclus par jour", undefined, "km")}
            </div>
            {prixJour > 0 && (
              <p className="msg">
                Pour 1 jour loué à {f.format(prixJour)} FCFA, vous recevez <strong>{f.format(Math.round(prixJour * 0.85))} FCFA</strong> (commission AUTOZEN de 15 %).
              </p>
            )}
          </>
        )}

        {etape === 3 && (
          <>
            <Champ libelle="Chauffeur" erreur={erreurs.chauffeur_mode}
              aide={categorie?.chauffeur_impose ? `Les véhicules « ${categorie.nom} » se louent toujours avec chauffeur.` : undefined}>
              <span className="choix-l">
                {([["non", "Sans chauffeur"], ["optionnel", "Chauffeur au choix du client"], ["obligatoire", "Toujours avec chauffeur"]] as const).map(([v, l]) => (
                  <Choix key={v} actif={a.chauffeur_mode === v} onClick={() => !(categorie?.chauffeur_impose && v !== "obligatoire") && maj("chauffeur_mode", v)}>{l}</Choix>
                ))}
              </span>
            </Champ>
            {a.chauffeur_mode !== "non" && nombre("chauffeur_prix", "Prix du chauffeur par jour", "Hors Abidjan, l’hébergement du chauffeur est ajouté au prix (10 000 FCFA par nuit).")}
            <Champ libelle="Livraison du véhicule" erreur={erreurs.livraison}
              aide="Vous apportez le véhicule à l’adresse du client. Les frais de livraison vous reviennent en entier.">
              <span className="choix-l">
                <Choix actif={a.livraison} onClick={() => maj("livraison", true)}>Je propose la livraison</Choix>
                <Choix actif={!a.livraison} onClick={() => maj("livraison", false)}>Récupération sur place seulement</Choix>
              </span>
            </Champ>
            <Champ libelle="Options proposées au client" erreur={erreurs.options}>
              <span className="choix-l">
                {R.options.map((o) => (
                  <Choix key={o.id} actif={a.options.includes(o.id)} onClick={() => bascule("options", o.id)}>
                    {o.nom}{o.prix_fcfa > 0 ? ` · ${f.format(o.prix_fcfa)} FCFA / ${o.unite}` : ""}
                  </Choix>
                ))}
              </span>
            </Champ>
          </>
        )}

        {etape === 4 && (
          <>
            <div className="g2">
              <Champ libelle="Ville" erreur={erreurs.ville}>
                <select className="inp" value={a.ville} onChange={(e) => { maj("ville", e.target.value); maj("zone", ""); }}>
                  {R.villes.map((v) => <option key={v.id} value={v.id}>{v.nom}</option>)}
                </select>
              </Champ>
              {zonesVille.length > 0 && (
                <Champ libelle="Commune (facultatif)" erreur={erreurs.zone}>
                  <select className="inp" value={a.zone} onChange={(e) => maj("zone", e.target.value)}>
                    <option value="">—</option>
                    {zonesVille.map((z) => <option key={z.id} value={z.id}>{z.nom}</option>)}
                  </select>
                </Champ>
              )}
            </div>
            <Champ libelle="Lieu de remise des clés" erreur={erreurs.lieu} aide="Visible sur l’annonce : indiquez un quartier ou un repère connu, pas votre adresse exacte.">
              <input className="inp" value={a.lieu} maxLength={120} placeholder="Cocody Riviera 2, près du carrefour Anono" onChange={(e) => maj("lieu", e.target.value)} />
            </Champ>
            <Champ libelle="Mode de réservation" erreur={erreurs.mode_reservation}>
              <span className="choix-l">
                <Choix actif={a.mode_reservation === "sur_demande"} onClick={() => maj("mode_reservation", "sur_demande")}>Sur demande (j’accepte chaque location, sous 24 h)</Choix>
                <Choix actif={a.mode_reservation === "instantanee"} onClick={() => maj("mode_reservation", "instantanee")}>Instantanée (le client réserve et paie tout de suite)</Choix>
              </span>
            </Champ>
            <Champ libelle="Politique d’annulation" erreur={erreurs.politique}>
              <span className="g3">
                {R.politiques.map((p) => (
                  <button key={p.id} type="button" onClick={() => maj("politique", p.id as Annonce["politique"])} aria-pressed={a.politique === p.id}
                    className={`choix carte${a.politique === p.id ? " on" : ""}`}>
                    <b>{p.nom}</b>
                    <span className="m">{p.resume}</span>
                  </button>
                ))}
              </span>
            </Champ>
          </>
        )}

        {etape === 5 && (
          <div className="ann-apercu">
            <div>
              <div className="ann-ph">
                {a.galerie[0] && <Image src={photo(a.galerie[0])} alt="Photo principale" fill sizes="(max-width: 768px) 92vw, 400px" style={{ objectFit: "cover" }} />}
              </div>
              {a.galerie.length > 1 && (
                <div className="ann-mini">
                  {a.galerie.slice(1, 5).map((p) => <div key={p} className="ann-ph"><Image src={photo(p)} alt="" fill sizes="100px" style={{ objectFit: "cover" }} /></div>)}
                </div>
              )}
            </div>
            <div>
              <p className="kick">{categorie?.nom}</p>
              <p className="ann-nom">{a.marque} {a.modele}</p>
              <p className="m">{a.annee} · {a.transmission === "automatique" ? "Automatique" : "Manuelle"} · {a.carburant} · {a.places} places</p>
              <p className="ann-prix">{f.format(prixJour)} FCFA <span className="m">/ jour</span></p>
              <dl className="ann-dl">
                {[
                  ["Semaine", a.prix_semaine ? `${f.format(Number(a.prix_semaine))} FCFA` : "remise de 15 %"],
                  ["Caution", Number(a.caution) ? `${f.format(Number(a.caution))} FCFA` : "aucune"],
                  ["Kilomètres", `${a.km_inclus} km inclus par jour`],
                  ["Chauffeur", a.chauffeur_mode === "non" ? "non" : `${a.chauffeur_mode === "obligatoire" ? "toujours" : "au choix"} · ${f.format(Number(a.chauffeur_prix))} FCFA / jour`],
                  ["Livraison", a.livraison ? "oui" : "non"],
                  ["Lieu", `${a.lieu}, ${R.villes.find((v) => v.id === a.ville)?.nom ?? ""}`],
                  ["Réservation", a.mode_reservation === "instantanee" ? "instantanée" : "sur demande"],
                  ["Annulation", R.politiques.find((p) => p.id === a.politique)?.nom ?? a.politique],
                ].map(([k, v]) => (
                  <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
              {a.equipements.length > 0 && (
                <p className="m">{a.equipements.map((e) => R.equipements.find((x) => x.id === e)?.nom ?? e).join(" · ")}</p>
              )}
            </div>
            <p className="m ann-large">
              En envoyant, l’annonce passe « en attente de validation » : AUTOZEN vérifie les photos et les informations avant de la publier.
              {id ? " Une annonce déjà publiée quitte le catalogue le temps de cette vérification." : ""}
            </p>
          </div>
        )}

        {resultat && !resultat.ok && <p role="alert" className="az-alerte">{resultat.message}</p>}

        <form action={envoyer} className="ann-nav">
          <input type="hidden" name="donnees" value={JSON.stringify(a)} />
          {id && <input type="hidden" name="id" value={id} />}
          {etape > 0 && <button type="button" onClick={() => aller(etape - 1)} className="btn-o">Précédent</button>}
          {etape < ETAPES.length - 1 ? (
            <button type="button" onClick={() => aller(etape + 1)} disabled={envois > 0} className="btn">
              Suivant : {ETAPES[etape + 1]}
            </button>
          ) : (
            <button type="submit" disabled={enCours || envois > 0} className="btn">
              {enCours ? "Envoi…" : id ? "Envoyer les modifications" : "Envoyer l’annonce"}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
