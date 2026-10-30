import "server-only";
import { getItemsForOrder } from "./menu";
import { MAX_QTY } from "@/data/menu";
import { isSupabaseConfigured, supabaseAdmin } from "./supabase";

export type OrderLine = { id: string; name: string; price: number; qty: number; removed?: boolean };
export type OrderStatus = "new" | "cooking" | "served" | "cancelled";

export type Order = {
  id: string;
  number: number;
  table: string;
  phone: string;
  name: string;
  comment: string;
  lines: OrderLine[];
  total: number;
  status: OrderStatus;
  createdAt: string;
};

type OrderRow = {
  id: string;
  number: number;
  table_no: string;
  phone: string;
  name: string;
  comment: string;
  lines: OrderLine[];
  total: number;
  status: OrderStatus;
  created_at: string;
};

function toOrder(r: OrderRow): Order {
  return {
    id: r.id,
    number: r.number,
    table: r.table_no,
    phone: r.phone,
    name: r.name,
    comment: r.comment,
    // кто из сотрудников убрал позицию — гостю не показываем
    lines: r.lines.map(({ id, name, price, qty, removed }) => ({ id, name, price, qty, ...(removed ? { removed } : {}) })),
    total: r.total,
    status: r.status,
    createdAt: r.created_at,
  };
}

// Запасное хранилище в памяти — только пока Supabase не подключён
const memory = ((globalThis as unknown as { __orders?: Order[] }).__orders ??= []);

export type NewOrderInput = {
  table: string;
  phone?: string; // необязательно: поле убрано из корзины, старые версии страницы ещё могут его прислать
  name?: string;
  comment?: string;
  items: Record<string, number>;
};

// Коды ошибок — текст на нужном языке подставляет страница корзины
export type OrderError = { error: "table" | "empty" | "tooMany" | "unavailable" | "gone" | "save"; ids?: string[]; max?: number };

export async function createOrder(input: NewOrderInput): Promise<Order | OrderError> {
  const table = String(input.table ?? "").trim();
  if (!/^\d{1,3}$/.test(table)) return { error: "table" };

  // Телефон гостя больше не спрашиваем; если его всё же прислали — сохраняем, только если он похож на настоящий
  const phoneDigits = String(input.phone ?? "").replace(/\D/g, "");
  const phone = /^7\d{10}$/.test(phoneDigits) ? "+" + phoneDigits : "";

  const requested = Object.entries(input.items ?? {})
    .map(([id, q]) => [id, Math.floor(Number(q))] as const)
    .filter(([, qty]) => qty > 0)
    .slice(0, 100);
  if (requested.length === 0) return { error: "empty" };
  // Раньше слишком большое количество молча выбрасывалось и заказ «не проходил» — теперь говорим прямо
  const tooMany = requested.filter(([, qty]) => qty > MAX_QTY).map(([id]) => id);
  if (tooMany.length) return { error: "tooMany", ids: tooMany, max: MAX_QTY };

  // Цены и наличие берём из базы, а не из браузера, чтобы их нельзя было подменить
  const menuItems = await getItemsForOrder(requested.map(([id]) => id));
  const byId = new Map(menuItems.map((i) => [i.id, i]));

  const lines: OrderLine[] = [];
  const unavailable: string[] = [];
  for (const [id, qty] of requested) {
    const item = byId.get(id);
    if (!item) continue;
    if (!item.available) unavailable.push(id);
    else lines.push({ id, name: item.name.ru, price: item.price, qty });
  }
  if (unavailable.length) return { error: "unavailable", ids: unavailable };
  if (lines.length === 0) return { error: "gone" };

  const draft = {
    table_no: table,
    phone,
    name: String(input.name ?? "").trim().slice(0, 60),
    comment: String(input.comment ?? "").trim().slice(0, 300),
    lines,
    total: lines.reduce((n, l) => n + l.price * l.qty, 0),
  };

  if (!isSupabaseConfigured) {
    const order = toOrder({
      ...draft,
      id: crypto.randomUUID(),
      number: memory.length + 1,
      status: "new",
      created_at: new Date().toISOString(),
    });
    memory.push(order);
    return order;
  }

  const { data, error } = await supabaseAdmin().from("orders").insert(draft).select().single();
  if (error) {
    console.error("Ошибка сохранения заказа:", error);
    return { error: "save" };
  }
  return toOrder(data as OrderRow);
}

export async function getOrder(id: string): Promise<Order | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  if (!isSupabaseConfigured) return memory.find((o) => o.id === id) ?? null;

  const { data, error } = await supabaseAdmin().from("orders").select().eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toOrder(data as OrderRow) : null;
}

// Заказы по списку id (для раздела «Мои заказы»). id — длинный случайный UUID,
// поэтому чужой заказ подобрать нельзя.
export async function getOrdersByIds(ids: string[]): Promise<Order[]> {
  const valid = ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 30);
  if (valid.length === 0) return [];
  if (!isSupabaseConfigured) {
    return memory.filter((o) => valid.includes(o.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const { data, error } = await supabaseAdmin()
    .from("orders")
    .select()
    .in("id", valid)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data as OrderRow[]).map(toOrder);
}
