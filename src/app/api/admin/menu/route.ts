import { requireStaff } from "@/lib/staff-auth";
import { createDish, deleteDish, listMenu, updateDish } from "@/lib/services/menu-service";
import { toResponse } from "@/lib/services/types";

// Редактор меню для панели персонала (логика — в lib/services/menu-service.ts, общая с Telegram-ботом).
// GET    — все блюда и категории
// POST   — новое блюдо: { item: {...} }               (администратор / владелец)
// PATCH  — изменить блюдо: { id, changes: {...} }      (официант — только available)
// DELETE — удалить блюдо: ?id=...                      (администратор / владелец)

async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? body : {};
  } catch {
    return {};
  }
}

export async function GET(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  return toResponse(await listMenu(), (data) => ({ role: staff.role, ...data }));
}

export async function POST(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const body = await readJson(request);
  if (!body.item || typeof body.item !== "object") return Response.json({ error: staff.t.errors.badRequest }, { status: 400 });
  return toResponse(await createDish(staff, body.item as Record<string, unknown>), (item) => ({ item }));
}

export async function PATCH(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const body = await readJson(request);
  if (typeof body.id !== "string" || !body.changes || typeof body.changes !== "object") {
    return Response.json({ error: staff.t.errors.badRequest }, { status: 400 });
  }
  return toResponse(await updateDish(staff, body.id, body.changes as Record<string, unknown>), (item) => ({ item }));
}

export async function DELETE(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return Response.json({ error: staff.t.errors.badRequest }, { status: 400 });
  return toResponse(await deleteDish(staff, id), () => ({ ok: true }));
}
