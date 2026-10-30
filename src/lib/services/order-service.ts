import "server-only";
import { refreshGuestMenu } from "../menu-admin";
import { supabaseAdmin } from "../supabase";
import { fail, ok, type Actor, type Result } from "./types";
import { syncOrderMessages } from "../telegram/notify";

// Смена статуса заказа — с сайта и из Telegram. После смены обновляем
// сообщения о заказе у всех сотрудников в Telegram, чтобы никто не взял его повторно.

export type OrderStatus = "new" | "cooking" | "served" | "cancelled";
export const ORDER_STATUSES: OrderStatus[] = ["new", "cooking", "served", "cancelled"];

export type OrderRow = {
  id: string;
  number: number;
  table_no: string;
  phone: string;
  name: string;
  comment: string;
  // removed — позиции не оказалось в наличии: она остаётся в заказе зачёркнутой, но не входит в сумму
  lines: { id: string; name: string; price: number; qty: number; removed?: boolean; removed_by?: string }[];
  total: number;
  status: OrderStatus;
  created_at: string;
  // кто и когда менял статус
  cooking_by?: string | null;
  cooking_at?: string | null;
  served_by?: string | null;
  served_at?: string | null;
  cancelled_by?: string | null;
  cancelled_at?: string | null;
};

export async function getOrderRow(id: string): Promise<OrderRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await supabaseAdmin().from("orders").select().eq("id", id).maybeSingle();
  return (data as OrderRow) ?? null;
}

export async function activeOrders(): Promise<OrderRow[]> {
  const { data } = await supabaseAdmin().from("orders").select().in("status", ["new", "cooking"]).order("created_at").limit(20);
  return (data as OrderRow[]) ?? [];
}

// Кто и когда: «готовится» — Ерлан 12:05, «подано» — Дана 12:20
function stamp(status: OrderStatus, actor: Actor) {
  return status === "new" ? {} : { [`${status}_by`]: actor.name, [`${status}_at`]: new Date().toISOString() };
}

// defer — выполнить обновление Telegram-карточек после ответа (на сайте так кнопки срабатывают
// быстрее: не ждём, пока сообщения обновятся у всех сотрудников). Без defer — ждём, как раньше (бот).
type SyncOptions = { defer?: (task: () => Promise<void>) => void };
function syncLater(order: OrderRow, opts?: SyncOptions) {
  const task = async () => {
    try {
      await syncOrderMessages(order);
    } catch (e) {
      console.error("Telegram sync:", e);
    }
  };
  if (opts?.defer) {
    opts.defer(task);
    return;
  }
  return task();
}

export async function setOrderStatus(actor: Actor, id: string, status: unknown, opts?: SyncOptions): Promise<Result<OrderRow>> {
  if (!ORDER_STATUSES.includes(status as OrderStatus)) return fail(actor.t.errors.badRequest);
  const s = status as OrderStatus;
  const { data, error } = await supabaseAdmin().from("orders").update({ status: s, ...stamp(s, actor) }).eq("id", id).select().maybeSingle();
  if (error) return fail(actor.t.errors.saveFailed(error.message), 500);
  if (!data) return fail(actor.t.errors.badRequest, 404);
  await syncLater(data as OrderRow, opts);
  return ok(data as OrderRow);
}

// Позиции не оказалось в наличии: убираем её из заказа (сумма пересчитывается),
// а блюдо сразу отмечаем «нет в наличии», чтобы следующие гости его не заказали.
// Если убрали всё — заказ отменяется.
export async function removeOrderLine(actor: Actor, id: string, index: unknown, opts?: SyncOptions): Promise<Result<OrderRow>> {
  const order = await getOrderRow(id);
  if (!order) return fail(actor.t.errors.badRequest, 404);
  const i = Number(index);
  const line = Number.isInteger(i) ? order.lines[i] : undefined;
  if (!line || line.removed) return fail(actor.t.errors.badRequest);
  if (order.status !== "new" && order.status !== "cooking") return fail(actor.t.errors.orderClosed, 409);

  const lines = order.lines.map((l, j) => (j === i ? { ...l, removed: true, removed_by: actor.name } : l));
  const left = lines.filter((l) => !l.removed);
  const total = left.reduce((sum, l) => sum + l.price * l.qty, 0);
  const changes: Record<string, unknown> = { lines, total };
  if (!left.length) Object.assign(changes, { status: "cancelled", ...stamp("cancelled", actor) });

  const db = supabaseAdmin();
  // защита от одновременного нажатия двумя сотрудниками: обновляем, только если заказ не менялся
  const { data, error } = await db.from("orders").update(changes).eq("id", id).eq("total", order.total).select().maybeSingle();
  if (error) return fail(actor.t.errors.saveFailed(error.message), 500);
  if (!data) return fail(actor.t.errors.orderChanged, 409);

  const dish = await db.from("menu_items").update({ available: false }).eq("id", line.id).select("id");
  if (dish.data?.length) refreshGuestMenu();
  await syncLater(data as OrderRow, opts);
  return ok(data as OrderRow);
}
