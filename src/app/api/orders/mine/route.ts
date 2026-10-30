import { getOrdersByIds } from "@/lib/orders";
import { localizeLines } from "@/lib/menu";
import { isLocale } from "@/i18n/config";

export async function POST(request: Request) {
  try {
    const { ids, lang } = (await request.json()) as { ids?: unknown; lang?: string };
    if (!Array.isArray(ids)) return Response.json({ error: "Некорректный запрос" }, { status: 400 });
    const orders = await getOrdersByIds(ids.map(String));
    // Телефон гостя в ответ не отдаём — он для статуса заказа не нужен
    const locale = isLocale(lang) ? lang : "ru";
    return Response.json({
      orders: await Promise.all(
        orders.map(async (o) => ({ ...o, phone: undefined, lines: await localizeLines(o.lines, locale) })),
      ),
    });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Не удалось загрузить заказы" }, { status: 500 });
  }
}
