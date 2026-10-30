import { after } from "next/server";
import { requireStaff } from "@/lib/staff-auth";
import { removeOrderLine, setOrderStatus } from "@/lib/services/order-service";
import { toResponse } from "@/lib/services/types";

// Смена статуса заказа из панели: { id, status }.
// Позиции нет в наличии: { id, removeLine: номер строки } — убирается из заказа и отмечается в меню.
// Идёт через сервер, чтобы заодно обновить сообщения о заказе в Telegram у всех сотрудников.
export async function PATCH(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {}
  if (typeof body.id !== "string") return Response.json({ error: staff.t.errors.badRequest }, { status: 400 });
  // Telegram-карточки обновляем уже после ответа — кнопка в панели срабатывает сразу
  const defer = (task: () => Promise<void>) => after(task);
  if (body.removeLine !== undefined) return toResponse(await removeOrderLine(staff, body.id, body.removeLine, { defer }), (order) => ({ order }));
  return toResponse(await setOrderStatus(staff, body.id, body.status, { defer }), (order) => ({ order }));
}
