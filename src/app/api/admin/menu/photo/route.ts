import { requireStaff } from "@/lib/staff-auth";
import { removeDishPhoto, setDishPhoto } from "@/lib/services/menu-service";
import { toResponse } from "@/lib/services/types";

// Фото блюда (администратор / владелец).
// POST   — form-data: id, file  → загрузить/заменить фото
// DELETE — ?id=...              → убрать фото (останется эмодзи)

export async function POST(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: staff.t.errors.badRequest }, { status: 400 });
  }
  const id = form.get("id");
  const file = form.get("file");
  if (typeof id !== "string" || !(file instanceof File)) return Response.json({ error: staff.t.errors.choosePhoto }, { status: 400 });
  return toResponse(await setDishPhoto(staff, id, await file.arrayBuffer(), file.type), (item) => ({ item }));
}

export async function DELETE(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return Response.json({ error: staff.t.errors.badRequest }, { status: 400 });
  return toResponse(await removeDishPhoto(staff, id), (item) => ({ item }));
}
