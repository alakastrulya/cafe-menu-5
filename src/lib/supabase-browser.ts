"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Клиент для браузера с публичным (publishable) ключом.
// Что можно читать и менять, решают правила доступа в базе (RLS),
// поэтому этот ключ безопасно отдавать в браузер.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const isBrowserSupabaseConfigured = Boolean(url && key);

let client: SupabaseClient | null = null;

export function supabaseBrowser() {
  if (!url || !key) throw new Error("Supabase не настроен: заполните .env.local");
  client ??= createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "cafe-staff-auth" },
  });
  return client;
}
