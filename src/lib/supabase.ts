import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Клиент для сервера с секретным ключом: обходит ограничения доступа (RLS),
// поэтому используется ТОЛЬКО в серверном коде (API, серверные компоненты).

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

// Пока ключи не вставлены в .env.local, сайт работает на локальных данных
export const isSupabaseConfigured = Boolean(url && secretKey);

let client: SupabaseClient | null = null;

export function supabaseAdmin() {
  if (!url || !secretKey) throw new Error("Supabase не настроен: заполните .env.local");
  client ??= createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
