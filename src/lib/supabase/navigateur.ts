"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./types";

/**
 * Client du navigateur lié à la session (cookies), soumis à la RLS.
 * Sert uniquement à envoyer les photos d'annonce directement dans Supabase Storage
 * (le fichier ne transite pas par notre serveur).
 */
export function createBrowserSupabase() {
  return createBrowserClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}
