import { createAdminClient } from "@/lib/supabase/admin";
import { consigneZen } from "@/lib/zen/contexte";

// Zen : même cascade de modèles gratuits que Crunchy Food (Groq d'abord, puis OpenRouter).
// Clés GROQ_API_KEY et OPENROUTER_API_KEY dans site/.env.local (jamais dans le code). Un fournisseur sans clé est sauté.
type Fournisseur = { url: string; cle: string | undefined };
const GROQ: Fournisseur = { url: "https://api.groq.com/openai/v1/chat/completions", cle: process.env.GROQ_API_KEY };
const OPENROUTER: Fournisseur = { url: "https://openrouter.ai/api/v1/chat/completions", cle: process.env.OPENROUTER_API_KEY };
const MODELES: { fournisseur: Fournisseur; id: string }[] = [
  { fournisseur: GROQ, id: "qwen/qwen3.8-27b" },
  { fournisseur: GROQ, id: "openai/gpt-oss-120b" },
  { fournisseur: GROQ, id: "openai/gpt-oss-20b" },
  { fournisseur: OPENROUTER, id: "nvidia/nemotron-3-ultra-550b-a55b:free" },
  { fournisseur: OPENROUTER, id: "nvidia/nemotron-3.5-super-vl:free" },
  { fournisseur: OPENROUTER, id: "google/gemma-4-31b-it:free" },
  { fournisseur: OPENROUTER, id: "openrouter/free" },
];
const MAX_MESSAGES = 10;
const MAX_CARACTERES = 500;
const QUOTA_PAR_JOUR = 20; // questions par adresse IP sur 24 h, comptées en base (table tentatives) : valable sur plusieurs serveurs

/** Compteur en base partagé par toutes les instances du site (même mécanisme que la connexion, migration 4). */
async function quotaAtteint(ip: string) {
  const { data, error } = await createAdminClient().rpc("tentative_permise", { p_cle: `zen:${ip}`, p_max: QUOTA_PAR_JOUR, p_fenetre: 86_400 });
  if (error) {
    console.error("zen quota", error.code, error.message);
    return false; // en cas de panne du compteur, on ne bloque pas Zen
  }
  return data === false;
}

type Message = { role: "user" | "zen"; texte: string };

export async function POST(requete: Request) {
  if (!MODELES.some((m) => m.fournisseur.cle)) {
    return Response.json({ texte: "Zen n’est pas encore activé. Écrivez-nous sur WhatsApp en attendant." }, { status: 503 });
  }
  let corps: { messages?: Message[] };
  try {
    corps = await requete.json();
  } catch {
    return Response.json({ texte: "Message illisible." }, { status: 400 });
  }
  const messages = (corps.messages ?? []).slice(-MAX_MESSAGES).filter((m) => m && typeof m.texte === "string");
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return Response.json({ texte: "Posez votre question." }, { status: 400 });
  }
  // La limite vaut pour les messages de la personne ; les réponses précédentes de Zen sont seulement raccourcies (sinon la
  // conversation se bloquait dès qu'une réponse de Zen dépassait 500 caractères, trouvé au test du lot 7g)
  for (const m of messages) if (m.role !== "user") m.texte = m.texte.slice(0, 1500);
  if (messages.some((m) => m.role === "user" && m.texte.length > MAX_CARACTERES)) {
    return Response.json({ texte: `Votre message dépasse ${MAX_CARACTERES} caractères.` }, { status: 400 });
  }
  const ip = requete.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "inconnue";
  if (await quotaAtteint(ip)) {
    return Response.json({ texte: "Vous avez atteint la limite de questions pour aujourd’hui. Revenez demain, ou écrivez-nous sur WhatsApp." }, { status: 429 });
  }

  const consigne = await consigneZen(messages.filter((m) => m.role === "user").map((m) => m.texte));
  const historique = messages.map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.texte }));
  let texte = "";
  // Essaie chaque modèle dans l'ordre : si l'un est saturé ou indisponible, le suivant répond
  for (const { fournisseur, id: modele } of MODELES) {
    if (!fournisseur.cle) continue;
    const reponse = await fetch(fournisseur.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${fournisseur.cle}`, "X-Title": "AUTOZEN Zen" },
      body: JSON.stringify({
        model: modele,
        messages: [{ role: "system", content: consigne }, ...historique],
        temperature: 0.3,
        max_tokens: 600,
      }),
    });
    if (!reponse.ok) {
      console.error("zen modèle", modele, reponse.status, (await reponse.text()).slice(0, 200));
      continue;
    }
    const j = await reponse.json();
    texte = (j?.choices?.[0]?.message?.content ?? "").trim();
    if (texte) break;
  }
  if (!texte) {
    return Response.json({ texte: "Zen est très sollicité ou indisponible. Réessayez dans un instant." }, { status: 502 });
  }
  return Response.json({ texte });
}
