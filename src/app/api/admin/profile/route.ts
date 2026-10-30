import { botDictionaries } from "@/i18n/bot";
import { isLocale } from "@/i18n/config";
import { cleanName, normalizePhone, passwordOk } from "@/lib/staff-admin";
import { requireStaff } from "@/lib/staff-auth";
import { authEmailOf, passwordSignIn } from "@/lib/staff-login";
import { supabaseAdmin } from "@/lib/supabase";
import { sendMessage } from "@/lib/telegram/api";

// Свой профиль (любой сотрудник).
// GET   — имя, фамилия, телефон, роль, подключён ли Telegram
// PATCH — { name, last_name }
// POST  — { action: "phone", phone, password }  |  { action: "password", current, password }
//         (смена телефона и пароля требует текущий пароль)

const json = Response.json;
const COLUMNS = "name, last_name, phone, email, role, telegram_chat_id, tg_lang";

async function profile(userId: string) {
  const { data } = await supabaseAdmin().from("staff").select(COLUMNS).eq("user_id", userId).single();
  return {
    name: data?.name ?? "",
    last_name: data?.last_name ?? "",
    phone: data?.phone ?? null,
    role: data?.role,
    telegram_linked: data?.telegram_chat_id != null,
  };
}

export async function GET(request: Request) {
  const me = await requireStaff(request);
  if (me instanceof Response) return me;
  return json({ profile: await profile(me.userId) });
}

export async function PATCH(request: Request) {
  const me = await requireStaff(request);
  if (me instanceof Response) return me;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const name = cleanName(body.name);
  if (!name) return json({ error: me.t.errors.nameMissing }, { status: 400 });
  const { error } = await supabaseAdmin().from("staff").update({ name, last_name: cleanName(body.last_name) }).eq("user_id", me.userId);
  if (error) return json({ error: me.t.errors.saveFailed(error.message) }, { status: 500 });
  return json({ profile: await profile(me.userId) });
}

export async function POST(request: Request) {
  const me = await requireStaff(request);
  if (me instanceof Response) return me;
  const { t } = me;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const db = supabaseAdmin();

  // Текущий пароль — подтверждение, что это действительно владелец аккаунта
  const current = String((body.action === "password" ? body.current : body.password) ?? "");
  const email = await authEmailOf(me.userId);
  if (!email || !current || !(await passwordSignIn(email, current))) return json({ error: t.errors.wrongPassword }, { status: 403 });

  if (body.action === "phone") {
    const phone = normalizePhone(body.phone);
    if (!phone) return json({ error: t.errors.badPhone }, { status: 400 });
    const { data: taken } = await db.from("staff").select("user_id").eq("phone", phone).neq("user_id", me.userId).maybeSingle();
    if (taken) return json({ error: t.errors.phoneTaken }, { status: 409 });
    const { error } = await db.from("staff").update({ phone }).eq("user_id", me.userId);
    if (error) return json({ error: t.errors.saveFailed(error.message) }, { status: 500 });
    return json({ profile: await profile(me.userId) });
  }

  if (body.action === "password") {
    if (!passwordOk(body.password)) return json({ error: t.errors.weakPassword }, { status: 400 });
    const { error } = await db.auth.admin.updateUserById(me.userId, { password: body.password });
    if (error) return json({ error: t.errors.saveFailed(error.message) }, { status: 500 });
    // Сообщим в Telegram — если пароль менял не сам сотрудник, он сразу узнает
    const { data } = await db.from("staff").select("telegram_chat_id, tg_lang").eq("user_id", me.userId).single();
    if (data?.telegram_chat_id) {
      const lang = isLocale(data.tg_lang) ? data.tg_lang : "ru";
      await sendMessage(Number(data.telegram_chat_id), botDictionaries[lang].security.passwordChanged);
    }
    return json({ ok: true });
  }

  return json({ error: t.errors.badRequest }, { status: 400 });
}
