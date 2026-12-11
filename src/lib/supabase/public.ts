import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./env";
import type { Database } from "./types";

/**
 * Client anonyme sans cookies, pour les données publiques (catalogue, référentiels, avis).
 * Ne dépend pas de la requête : compatible avec « use cache ». Soumis à la RLS (rôle anon).
 */
export function createPublicClient() {
  return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
