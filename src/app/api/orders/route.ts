import { after } from "next/server";
import { createOrder, type NewOrderInput } from "@/lib/orders";
import { getOrderRow } from "@/lib/services/order-service";
import { notifyNewOrder } from "@/lib/telegram/notify";
import { isTelegramConfigured } from "@/lib/telegram/api";

export async function POST(request: Request) {
  let body: NewOrderInput;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "empty" }, { status: 400 });
  }

  try {
    const result = await createOrder(body);
    if ("error" in result) return Response.json(result, { status: 400 });
    // Уведомление сотрудникам в Telegram — после ответа гостю, чтобы не задерживать его
    if (isTelegramConfigured) {
      after(async () => {
        const row = await getOrderRow(result.id);
        if (row) await notifyNewOrder(row).catch((e) => console.error("Telegram notify:", e));
      });
    }
    return Response.json({ id: result.id, number: result.number });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "save" }, { status: 500 });
  }
}
