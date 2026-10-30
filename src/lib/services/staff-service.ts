import "server-only";
import { asRole, assignableRoles, canManageMember, canManageRole, canManageStaff, fullName, ROLES, type Role } from "../roles";
import { cleanName, inviteExpired, MAX_PHONE_ATTEMPTS, normalizePhone, randomCode, randomPassword } from "../staff-admin";
import { supabaseAdmin } from "../supabase";
import { fail, ok, type Actor, type Result } from "./types";

// Сотрудники и приглашения — для сайта и Telegram-бота одинаковые правила:
// администратор работает только с официантами; владелец — со всеми, кроме себя
// и тех владельцев, которые стали владельцами раньше него.

export type Member = {
  user_id: string;
  name: string;
  last_name: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  owner_since: string | null;
  created_at: string;
  telegram_linked: boolean;
  can_manage?: boolean; // может ли текущий сотрудник им управлять
};
export type Invite = {
  phone: string;
  name: string;
  last_name: string;
  role: Role;
  code: string;
  created_at: string;
  expired: boolean;
  locked: boolean;
};

const MEMBER_COLUMNS = "user_id, name, last_name, email, phone, role, owner_since, created_at, telegram_chat_id";
const INVITE_COLUMNS = "phone, name, last_name, role, code, attempts, created_at";

function toMember(r: Record<string, unknown>): Member {
  const m = {
    user_id: r.user_id as string,
    name: (r.name as string) ?? "",
    last_name: (r.last_name as string) ?? "",
    email: (r.email as string) ?? null,
    phone: (r.phone as string) ?? null,
    role: asRole(r.role),
    owner_since: (r.owner_since as string) ?? null,
    created_at: r.created_at as string,
    telegram_linked: r.telegram_chat_id != null,
  };
  return { ...m, full_name: fullName(m) };
}
function toInvite(r: Record<string, unknown>): Invite {
  return {
    phone: r.phone as string,
    name: (r.name as string) ?? "",
    last_name: (r.last_name as string) ?? "",
    role: asRole(r.role),
    code: (r.code as string) ?? "",
    created_at: r.created_at as string,
    expired: inviteExpired(r.created_at as string),
    locked: (r.attempts as number) >= MAX_PHONE_ATTEMPTS,
  };
}

const managerOnly = (actor: Actor) => (canManageStaff(actor.role) ? null : fail(actor.t.errors.noAccess, 403));
const ref = (actor: Actor) => ({ userId: actor.userId, role: actor.role, ownerSince: actor.ownerSince ?? null });
export const canManage = (actor: Actor, m: Member) => canManageMember(ref(actor), { userId: m.user_id, role: m.role, ownerSince: m.owner_since });

async function ownersCount() {
  const { count } = await supabaseAdmin().from("staff").select("user_id", { count: "exact", head: true }).eq("role", "owner");
  return count ?? 0;
}

export async function listStaff(actor: Actor): Promise<Result<{ staff: Member[]; invites: Invite[] }>> {
  const denied = managerOnly(actor);
  if (denied) return denied;
  const db = supabaseAdmin();
  const [staff, invites] = await Promise.all([
    db.from("staff").select(MEMBER_COLUMNS).order("created_at"),
    db.from("staff_invites").select(INVITE_COLUMNS).order("created_at"),
  ]);
  if (staff.error || invites.error) return fail((staff.error ?? invites.error)!.message, 500);
  const members = staff.data.map(toMember).map((m) => ({ ...m, can_manage: canManage(actor, m) }));
  // Код приглашения видит только тот, кто может этим приглашением управлять
  const visible = invites.data.map(toInvite).map((i) => (canManageRole(actor.role, i.role) ? i : { ...i, code: "" }));
  return ok({ staff: members, invites: visible });
}

export async function getMember(userId: string): Promise<Member | null> {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return null;
  const { data } = await supabaseAdmin().from("staff").select(MEMBER_COLUMNS).eq("user_id", userId).maybeSingle();
  return data ? toMember(data) : null;
}

// Приглашение по телефону. Сотрудник регистрируется сам: вводит этот телефон,
// шестизначный код из приглашения и придумывает пароль.
export async function inviteStaff(actor: Actor, input: Record<string, unknown>): Promise<Result<Invite>> {
  const denied = managerOnly(actor);
  if (denied) return denied;
  const { t } = actor;
  const phone = normalizePhone(input.phone);
  const name = cleanName(input.name);
  const lastName = cleanName(input.last_name);
  const role = (ROLES as readonly string[]).includes(String(input.role)) ? (input.role as Role) : null;
  if (!name) return fail(t.errors.nameMissing);
  if (!phone) return fail(t.errors.badPhone);
  if (!role || !assignableRoles(actor.role).includes(role)) return fail(t.errors.roleNotAllowed, 403);

  const db = supabaseAdmin();
  const { data: existing } = await db.from("staff").select("user_id").eq("phone", phone).maybeSingle();
  if (existing) return fail(t.errors.alreadyStaff, 409);

  // Повторное приглашение того же телефона обновляет данные, даёт новый код и сбрасывает попытки
  const { data: old } = await db.from("staff_invites").select("role").eq("phone", phone).maybeSingle();
  if (old && !canManageRole(actor.role, asRole(old.role))) return fail(t.errors.cannotManage, 403);

  const { data, error } = await db
    .from("staff_invites")
    .upsert(
      { phone, name, last_name: lastName, role, code: randomCode(), invited_by: actor.userId, attempts: 0, created_at: new Date().toISOString() },
      { onConflict: "phone" },
    )
    .select(INVITE_COLUMNS)
    .single();
  if (error) return fail(t.errors.saveFailed(error.message), 500);
  return ok(toInvite(data));
}

export async function cancelInvite(actor: Actor, rawPhone: unknown): Promise<Result<true>> {
  const denied = managerOnly(actor);
  if (denied) return denied;
  const phone = normalizePhone(rawPhone);
  const db = supabaseAdmin();
  const { data: invite } = phone ? await db.from("staff_invites").select("role").eq("phone", phone).maybeSingle() : { data: null };
  if (!phone || !invite) return fail(actor.t.errors.inviteNotFound, 404);
  if (!canManageRole(actor.role, asRole(invite.role))) return fail(actor.t.errors.cannotManage, 403);
  const { error } = await db.from("staff_invites").delete().eq("phone", phone);
  if (error) return fail(actor.t.errors.saveFailed(error.message), 500);
  return ok(true);
}

export async function changeRole(actor: Actor, userId: string, rawRole: unknown): Promise<Result<Member>> {
  const denied = managerOnly(actor);
  if (denied) return denied;
  const { t } = actor;
  const role = (ROLES as readonly string[]).includes(String(rawRole)) ? (rawRole as Role) : null;
  if (!role) return fail(t.errors.badRequest);
  if (userId === actor.userId) return fail(t.errors.cannotSelf, 403);

  const member = await getMember(userId);
  if (!member) return fail(t.errors.memberNotFound, 404);
  if (member.role === "owner" && !canManage(actor, member)) return fail(t.errors.seniorOwner, 403);
  if (!canManage(actor, member) || !assignableRoles(actor.role).includes(role)) return fail(t.errors.roleNotAllowed, 403);
  if (member.role === "owner" && role !== "owner" && (await ownersCount()) <= 1) return fail(t.errors.lastOwner, 409);
  if (member.role === role) return ok(member);

  // Время назначения владельцем — от него зависит, кто из владельцев старше
  const ownerSince = role === "owner" ? new Date().toISOString() : null;
  const { data, error } = await supabaseAdmin()
    .from("staff")
    .update({ role, owner_since: ownerSince })
    .eq("user_id", userId)
    .select(MEMBER_COLUMNS)
    .single();
  if (error) return fail(t.errors.saveFailed(error.message), 500);
  return ok(toMember(data));
}

export async function removeMember(actor: Actor, userId: string): Promise<Result<Member>> {
  const denied = managerOnly(actor);
  if (denied) return denied;
  const { t } = actor;
  if (userId === actor.userId) return fail(t.errors.cannotSelf, 403);
  const member = await getMember(userId);
  if (!member) return fail(t.errors.memberNotFound, 404);
  if (member.role === "owner" && !canManage(actor, member)) return fail(t.errors.seniorOwner, 403);
  if (!canManage(actor, member)) return fail(t.errors.cannotManage, 403);
  if (member.role === "owner" && (await ownersCount()) <= 1) return fail(t.errors.lastOwner, 409);

  // Удаляем и аккаунт входа: так человек точно не войдёт, а его телефон можно пригласить снова.
  // Запись в staff удалится вместе с аккаунтом (on delete cascade).
  const db = supabaseAdmin();
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) {
    const fallback = await db.from("staff").delete().eq("user_id", userId);
    if (fallback.error) return fail(t.errors.saveFailed(error.message), 500);
  }
  return ok(member);
}

// Руководитель задаёт сотруднику временный пароль (если тот забыл пароль, а Telegram не подключён)
export async function resetMemberPassword(actor: Actor, userId: string): Promise<Result<{ member: Member; password: string }>> {
  const denied = managerOnly(actor);
  if (denied) return denied;
  const { t } = actor;
  const member = await getMember(userId);
  if (!member) return fail(t.errors.memberNotFound, 404);
  if (!canManage(actor, member)) return fail(member.role === "owner" ? t.errors.seniorOwner : t.errors.cannotManage, 403);
  const password = randomPassword();
  const db = supabaseAdmin();
  const { error } = await db.auth.admin.updateUserById(userId, { password });
  if (error) return fail(t.errors.saveFailed(error.message), 500);
  await db.from("staff").update({ login_attempts: 0, login_locked_until: null }).eq("user_id", userId);
  return ok({ member, password });
}
