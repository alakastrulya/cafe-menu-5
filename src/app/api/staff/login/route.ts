import { adminDictFor } from "@/i18n/admin";
import { normalizeEmail, normalizePhone } from "@/lib/staff-admin";
import { authEmailOf, clearFailures, isLocked, passwordSignIn, registerFailure } from "@/lib/staff-login";
import { isSupabaseConfigured, supabaseAdmin } from "@/lib/supabase";

// Вход в панель: { login: телефон (или старая почта), password } → сессия Supabase.
// Панель сохраняет сессию у себя (supabase.auth.setSession) и дальше работает как обычно.

const json = Response.json;

export async function POST(request: Request) {
  const t = adminDictFor(request);
  if (!isSupabaseConfigured) return json({ error: t.errors.notConfigured }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as { login?: unknown; password?: unknown };
  const login = String(body.login ?? "").trim();
  const password = typeof body.password === "string" ? body.password : "";
  if (!login || !password) return json({ error: t.login.wrong }, { status: 400 });

  // Телефон — основной способ. Почта — для тех, кто был добавлен до входа по телефону.
  const db = supabaseAdmin();
  const columns = "user_id, email, login_attempts, login_locked_until";
  let row = null;
  if (login.includes("@")) {
    const email = normalizeEmail(login);
    if (email) row = (await db.from("staff").select(columns).ilike("email", email).maybeSingle()).data;
  } else {
    const phone = normalizePhone(login);
    if (phone) row = (await db.from("staff").select(columns).eq("phone", phone).maybeSingle()).data;
  }
  if (!row) return json({ error: t.login.wrong }, { status: 401 });
  if (isLocked(row)) return json({ error: t.errors.loginLocked }, { status: 429 });

  const email = await authEmailOf(row.user_id);
  const session = email ? await passwordSignIn(email, password) : null;
  if (!session) {
    const locked = await registerFailure(row);
    return json({ error: locked ? t.errors.loginLocked : t.login.wrong }, { status: locked ? 429 : 401 });
  }
  await clearFailures(row.user_id);
  return json({ session });
}
