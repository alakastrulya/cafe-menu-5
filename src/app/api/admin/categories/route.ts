import { requireStaff } from "@/lib/staff-auth";
import { createCategory, deleteCategory, moveCategory, reorderCategories, updateCategory } from "@/lib/services/menu-service";
import { toResponse } from "@/lib/services/types";

// Категории меню (администратор / владелец).
// POST   — новая категория: { name, name_kk, name_en }
// PATCH  — { id, changes: { name, name_kk, name_en } } | { id, move: "up" | "down" } | { order: [id, …] }
// DELETE — ?id=...  (только пустую категорию)

async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? body : {};
  } catch {
    return {};
  }
}

export async function POST(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  return toResponse(await createCategory(staff, await readJson(request)), (category) => ({ category }));
}

export async function PATCH(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const body = await readJson(request);
  if (Array.isArray(body.order)) return toResponse(await reorderCategories(staff, body.order), (categories) => ({ categories }));
  if (typeof body.id !== "string") return Response.json({ error: staff.t.errors.badRequest }, { status: 400 });
  if (body.move === "up" || body.move === "down") {
    return toResponse(await moveCategory(staff, body.id, body.move), (categories) => ({ categories }));
  }
  if (!body.changes || typeof body.changes !== "object") return Response.json({ error: staff.t.errors.badRequest }, { status: 400 });
  return toResponse(await updateCategory(staff, body.id, body.changes as Record<string, unknown>), (category) => ({ category }));
}

export async function DELETE(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return Response.json({ error: staff.t.errors.badRequest }, { status: 400 });
  return toResponse(await deleteCategory(staff, id), () => ({ ok: true }));
}
