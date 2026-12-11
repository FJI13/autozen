"use client";

// Justificatifs du propriétaire (logique de l'archive, habillage v2). Bucket PRIVÉ « justificatifs » (migration 12).

import { useRouter } from "next/navigation";
import { useActionState, useRef, useState } from "react";
import type { EtatReponse } from "@/lib/espace/actions";
import { enregistrerJustificatif, retirerJustificatif } from "@/lib/espace/justificatifs";
import { createBrowserSupabase } from "@/lib/supabase/navigateur";

const ACCEPTES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const EXTENSION: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Envoi d'une pièce : le fichier part directement dans le bucket privé, puis le serveur l'enregistre. */
export function EnvoiJustificatif({ type, proprietaireId }: { type: string; proprietaireId: string }) {
  const router = useRouter();
  const entree = useRef<HTMLInputElement>(null);
  const [etat, setEtat] = useState<EtatReponse>(null);
  const [enCours, setEnCours] = useState(false);

  async function envoyer(fichier: File) {
    setEtat(null);
    if (!ACCEPTES.includes(fichier.type)) return setEtat({ ok: false, message: "Format accepté : PDF, JPEG, PNG ou WebP." });
    if (fichier.size > 10 * 1024 * 1024) return setEtat({ ok: false, message: "Fichier trop lourd (10 Mo au plus)." });
    setEnCours(true);
    try {
      const chemin = `${proprietaireId}/${type}-${crypto.randomUUID()}.${EXTENSION[fichier.type]}`;
      const { error } = await createBrowserSupabase().storage.from("justificatifs").upload(chemin, fichier, { contentType: fichier.type });
      if (error) return setEtat({ ok: false, message: "L’envoi a échoué (connexion coupée ?). Réessayez." });
      const r = await enregistrerJustificatif(type, chemin, fichier.name);
      setEtat(r);
      if (r?.ok) router.refresh();
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="just-envoi">
      <button type="button" onClick={() => entree.current?.click()} disabled={enCours} className="btn-o">
        {enCours ? "Envoi…" : "Envoyer un fichier"}
      </button>
      <input ref={entree} type="file" accept={ACCEPTES.join(",")} hidden
        onChange={(e) => { const x = e.target.files?.[0]; if (x) envoyer(x); e.target.value = ""; }} />
      {etat && <p role={etat.ok ? "status" : "alert"} className={etat.ok ? "az-ok" : "az-alerte"}>{etat.message}</p>}
    </div>
  );
}

export function RetirerJustificatif({ id }: { id: string }) {
  const [etat, agir, enCours] = useActionState(retirerJustificatif, null);
  return (
    <form action={agir} className="just-retirer">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={enCours} className="lnk rouge">{enCours ? "…" : "Retirer"}</button>
      {etat && !etat.ok && <span role="alert" className="az-alerte">{etat.message}</span>}
    </form>
  );
}
