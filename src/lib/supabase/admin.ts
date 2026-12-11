import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./env";
import type { Database } from "./types";

/**
 * Client à clé secrète : CONTOURNE la RLS.
 * Réservé aux routes serveur qui en ont besoin (inscription, webhook de paiement)
 * après avoir vérifié l'utilisateur et les entrées. Jamais importé côté client.
 */
export function createAdminClient() {
  const cle = process.env.SUPABASE_SECRET_KEY;
  if (!cle) throw new Error("Variable d'environnement manquante : SUPABASE_SECRET_KEY (voir .env.example).");
  return createClient<Database>(SUPABASE_URL, cle, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
