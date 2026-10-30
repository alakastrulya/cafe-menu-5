import { requireStaff } from "@/lib/staff-auth";
import { assignableRoles } from "@/lib/roles";
import { cancelInvite, changeRole, inviteStaff, listStaff, removeMember, resetMemberPassword } from "@/lib/services/staff-service";
import { toResponse } from "@/lib/services/types";

// Сотрудники (владелец и администратор). Правила — в lib/services/staff-service.ts.
// GET    — команда и приглашения
// POST   — пригласить: { name, last_name, phone, role }
// PATCH  — сменить роль: { user_id, role }  |  временный пароль: { user_id, action: "password" }
// DELETE — ?user_id=...  удалить сотрудника  |  ?invite=телефон  отменить приглашение

async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? body : {};
  } catch {
    return {};
  }
}

export async function GET(request: Request) {
  const me = await requireStaff(request);
  if (me instanceof Response) return me;
  return toResponse(await listStaff(me), (data) => ({
    me: { userId: me.userId, role: me.role, canAssign: assignableRoles(me.role) },
    site: (process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin).replace(/\/$/, ""),
    ...data,
  }));
}

export async function POST(request: Request) {
  const me = await requireStaff(request);
  if (me instanceof Response) return me;
  return toResponse(await inviteStaff(me, await readJson(request)), (invite) => ({ invite }));
}

export async function PATCH(request: Request) {
  const me = await requireStaff(request);
  if (me instanceof Response) return me;
  const body = await readJson(request);
  if (typeof body.user_id !== "string") return Response.json({ error: me.t.errors.badRequest }, { status: 400 });
  if (body.action === "password") return toResponse(await resetMemberPassword(me, body.user_id), (data) => data);
  return toResponse(await changeRole(me, body.user_id, body.role), (member) => ({ member }));
}

export async function DELETE(request: Request) {
  const me = await requireStaff(request);
  if (me instanceof Response) return me;
  const params = new URL(request.url).searchParams;
  if (params.get("invite")) return toResponse(await cancelInvite(me, params.get("invite")), () => ({ ok: true }));
  const userId = params.get("user_id");
  if (!userId) return Response.json({ error: me.t.errors.badRequest }, { status: 400 });
  return toResponse(await removeMember(me, userId), () => ({ ok: true }));
}
