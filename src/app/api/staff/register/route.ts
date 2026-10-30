import { adminDictFor } from "@/i18n/admin";
import { isSupabaseConfigured, supabaseAdmin } from "@/lib/supabase";
import { cleanName, inviteExpired, MAX_PHONE_ATTEMPTS, normalizePhone, passwordOk, technicalEmail } from "@/lib/staff-admin";
import { passwordSignIn } from "@/lib/staff-login";

// Регистрация приглашённого сотрудника (без входа).
// { phone, code, password } → проверяем приглашение и код, создаём аккаунт,
// добавляем в staff с ролью из приглашения и сразу возвращаем сессию.

const json = Response.json;

export async function POST(request: Request) {
  const t = adminDictFor(request);
  if (!isSupabaseConfigured) return json({ error: t.errors.notConfigured }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  const phone = normalizePhone(body.phone);
  const code = String(body.code ?? "").replace(/\D/g, "");
  const password = body.password;
  if (!phone) return json({ error: t.errors.badPhone }, { status: 400 });
  if (!passwordOk(password)) return json({ error: t.errors.weakPassword }, { status: 400 });

  const db = supabaseAdmin();
  const { data: invite } = await db
    .from("staff_invites")
    .select("phone, name, last_name, role, code, attempts, created_at")
    .eq("phone", phone)
    .maybeSingle();

  if (!invite) return json({ error: t.errors.noInvite }, { status: 404 });
  if (inviteExpired(invite.created_at)) return json({ error: t.errors.inviteExpired }, { status: 410 });
  if (invite.attempts >= MAX_PHONE_ATTEMPTS) return json({ error: t.errors.tooManyAttempts }, { status: 429 });

  if (!invite.code || invite.code !== code) {
    const attempts = invite.attempts + 1;
    await db.from("staff_invites").update({ attempts }).eq("phone", phone);
    return json(
      { error: attempts >= MAX_PHONE_ATTEMPTS ? t.errors.tooManyAttempts : t.errors.badCode },
      { status: attempts >= MAX_PHONE_ATTEMPTS ? 429 : 403 },
    );
  }

  const email = technicalEmail(phone);
  const created = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // почта техническая, писем на неё не бывает
    user_metadata: { name: invite.name, phone },
  });
  if (created.error || !created.data.user) return json({ error: t.errors.saveFailed(created.error?.message ?? "") }, { status: 500 });

  const userId = created.data.user.id;
  const { error } = await db.from("staff").insert({
    user_id: userId,
    name: cleanName(invite.name),
    last_name: cleanName(invite.last_name),
    role: invite.role,
    phone,
    owner_since: invite.role === "owner" ? new Date().toISOString() : null,
  });
  if (error) {
    await db.auth.admin.deleteUser(userId);
    return json({ error: t.errors.saveFailed(error.message) }, { status: 500 });
  }

  await db.from("staff_invites").delete().eq("phone", phone);
  return json({ ok: true, session: await passwordSignIn(email, password) });
}
