import "server-only";
import { createClient } from "@supabase/supabase-js";
import { LOGIN_LOCK_MINUTES, MAX_LOGIN_ATTEMPTS } from "./staff-admin";
import { supabaseAdmin } from "./supabase";

// Вход сотрудника по паролю — на сервере. Так можно входить по телефону:
// находим сотрудника по номеру, берём почту его аккаунта Supabase и проверяем пароль.

export type Session = { access_token: string; refresh_token: string; expires_in: number; expires_at?: number };

// Проверить пароль. Возвращает сессию или null, если пароль неверный.
export async function passwordSignIn(email: string, password: string): Promise<Session | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) return null;
  const { access_token, refresh_token, expires_in, expires_at } = data.session;
  return { access_token, refresh_token, expires_in, expires_at };
}

export async function authEmailOf(userId: string): Promise<string | null> {
  const { data } = await supabaseAdmin().auth.admin.getUserById(userId);
  return data.user?.email ?? null;
}

// Защита от подбора пароля: после 5 ошибок — пауза 15 минут
type LockRow = { user_id: string; login_attempts: number | null; login_locked_until: string | null };

export const isLocked = (row: LockRow) => !!row.login_locked_until && new Date(row.login_locked_until).getTime() > Date.now();

export async function registerFailure(row: LockRow) {
  const attempts = (row.login_attempts ?? 0) + 1;
  const lock = attempts >= MAX_LOGIN_ATTEMPTS;
  await supabaseAdmin()
    .from("staff")
    .update({
      login_attempts: lock ? 0 : attempts,
      login_locked_until: lock ? new Date(Date.now() + LOGIN_LOCK_MINUTES * 60_000).toISOString() : null,
    })
    .eq("user_id", row.user_id);
  return lock;
}

export async function clearFailures(userId: string) {
  await supabaseAdmin().from("staff").update({ login_attempts: 0, login_locked_until: null }).eq("user_id", userId);
}
