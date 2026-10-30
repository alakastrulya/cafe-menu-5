import { adminDictFor } from "@/i18n/admin";
import { botDictionaries } from "@/i18n/bot";
import { isLocale } from "@/i18n/config";
import { normalizePhone, passwordOk, randomCode, RESET_CODE_MINUTES, sha256 } from "@/lib/staff-admin";
import { clearFailures } from "@/lib/staff-login";
import { isSupabaseConfigured, supabaseAdmin } from "@/lib/supabase";
import { isTelegramConfigured, sendMessage } from "@/lib/telegram/api";

// «Забыли пароль?» — код приходит в Telegram-бот.
// { step: "send", phone }                      → отправить код (если Telegram подключён)
// { step: "confirm", phone, code, password }   → проверить код и задать новый пароль

const json = Response.json;
const MAX_CODE_ATTEMPTS = 5;
const RESEND_SECONDS = 60;

export async function POST(request: Request) {
  const t = adminDictFor(request);
  if (!isSupabaseConfigured) return json({ error: t.errors.notConfigured }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const phone = normalizePhone(body.phone);
  if (!phone) return json({ error: t.errors.badPhone }, { status: 400 });

  const db = supabaseAdmin();
  const { data: staff } = await db
    .from("staff")
    .select("user_id, telegram_chat_id, tg_lang, reset_code_hash, reset_expires, reset_attempts")
    .eq("phone", phone)
    .maybeSingle();

  if (body.step === "send") {
    if (!staff || !staff.telegram_chat_id || !isTelegramConfigured) return json({ error: t.reset.noTelegram }, { status: 404 });
    // не чаще раза в минуту
    const sentAt = staff.reset_expires ? new Date(staff.reset_expires).getTime() - RESET_CODE_MINUTES * 60_000 : 0;
    if (Date.now() - sentAt < RESEND_SECONDS * 1000) return json({ error: t.reset.tooSoon }, { status: 429 });

    const code = randomCode();
    const lang = isLocale(staff.tg_lang) ? staff.tg_lang : "ru";
    const sent = await sendMessage(Number(staff.telegram_chat_id), botDictionaries[lang].security.resetCode(code, RESET_CODE_MINUTES));
    if (!sent) return json({ error: t.reset.sendFailed }, { status: 502 });
    await db
      .from("staff")
      .update({
        reset_code_hash: await sha256(`${staff.user_id}:${code}`),
        reset_expires: new Date(Date.now() + RESET_CODE_MINUTES * 60_000).toISOString(),
        reset_attempts: 0,
      })
      .eq("user_id", staff.user_id);
    return json({ ok: true });
  }

  if (body.step === "confirm") {
    const code = String(body.code ?? "").replace(/\D/g, "");
    if (!passwordOk(body.password)) return json({ error: t.errors.weakPassword }, { status: 400 });
    if (!staff?.reset_code_hash || !staff.reset_expires || new Date(staff.reset_expires).getTime() < Date.now()) {
      return json({ error: t.reset.expired }, { status: 410 });
    }
    if ((staff.reset_attempts ?? 0) >= MAX_CODE_ATTEMPTS) return json({ error: t.reset.expired }, { status: 429 });
    if ((await sha256(`${staff.user_id}:${code}`)) !== staff.reset_code_hash) {
      await db.from("staff").update({ reset_attempts: (staff.reset_attempts ?? 0) + 1 }).eq("user_id", staff.user_id);
      return json({ error: t.errors.badCode }, { status: 403 });
    }
    const { error } = await db.auth.admin.updateUserById(staff.user_id, { password: body.password });
    if (error) return json({ error: t.errors.saveFailed(error.message) }, { status: 500 });
    await db.from("staff").update({ reset_code_hash: null, reset_expires: null, reset_attempts: 0 }).eq("user_id", staff.user_id);
    await clearFailures(staff.user_id);
    return json({ ok: true });
  }

  return json({ error: t.errors.badRequest }, { status: 400 });
}
