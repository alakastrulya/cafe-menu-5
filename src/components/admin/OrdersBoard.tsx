"use client";

import { useEffect, useRef, useState } from "react";
import { formatPrice } from "@/data/menu";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { INTL_LOCALE } from "@/i18n/config";
import type { AdminDictionary } from "@/i18n/admin";
import { playNewOrderSound } from "./sound";
import { localName, useAdmin } from "./lang";
import { staffFetch } from "./api";

type Status = "new" | "cooking" | "served" | "cancelled";

type OrderRow = {
  id: string;
  number: number;
  table_no: string;
  phone: string;
  name: string;
  comment: string;
  lines: { id: string; name: string; price: number; qty: number; removed?: boolean; removed_by?: string }[];
  total: number;
  status: Status;
  created_at: string;
  cooking_by?: string | null;
  cooking_at?: string | null;
  served_by?: string | null;
  served_at?: string | null;
  cancelled_by?: string | null;
  cancelled_at?: string | null;
};

const COLUMNS = ["new", "cooking", "done"] as const;
type ColumnKey = (typeof COLUMNS)[number];
type DishNames = Record<string, { name: string; name_kk: string | null; name_en: string | null }>;

const HOURS_TO_SHOW = 18; // показываем заказы за текущую смену
const POLL_MS = 30_000; // запасное обновление, если realtime-соединение оборвётся
const LATE_MINUTES = 10; // после скольких минут новый заказ подсвечивается красным

export default function OrdersBoard({ onNewCount }: { onNewCount?: (n: number) => void }) {
  const [orders, setOrders] = useState<Record<string, OrderRow>>({});
  const [loaded, setLoaded] = useState(false);
  const [live, setLive] = useState<"connecting" | "online" | "offline">("connecting");
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<ColumnKey>("new");
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<{ kind: "load" | "status"; msg: string } | null>(null);
  const [dishNames, setDishNames] = useState<DishNames>({});
  const { lang, t } = useAdmin();

  // Статусы, которые сотрудник только что нажал и сервер ещё не подтвердил.
  // Пока ответа нет, запоздавшие обновления (realtime, опрос) со старым статусом не применяем —
  // иначе заказ «прыгал»: «Подано» → снова «Готовится» на секунду → «Подано».
  const pending = useRef(new Map<string, { status: Status; seq: number }>());
  const seq = useRef(0);

  // Названия блюд на всех языках — чтобы кухня видела заказ на языке панели
  // (в самом заказе название сохранено на русском)
  useEffect(() => {
    let cancelled = false;
    staffFetch<{ items: { id: string; name: string; name_kk: string | null; name_en: string | null }[] }>("/api/admin/menu")
      .then((data) => !cancelled && setDishNames(Object.fromEntries(data.items.map((i) => [i.id, i]))))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Первая загрузка + подписка на изменения в реальном времени
  useEffect(() => {
    const db = supabaseBrowser();
    let cancelled = false;
    const refresh = () =>
      fetchShiftOrders()
        .then((rows) => {
          if (cancelled) return;
          setError(null);
          setOrders((prev) => Object.fromEntries(rows.map((o) => [o.id, keepPending(pending.current, prev[o.id], o)])));
          setLoaded(true);
        })
        .catch((e: Error) => !cancelled && setError({ kind: "load", msg: e.message }));
    refresh();

    const channel = db
      .channel("orders-board")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, (payload) => {
        if (payload.eventType === "DELETE") return;
        const row = payload.new as OrderRow;
        setOrders((prev) => ({ ...prev, [row.id]: keepPending(pending.current, prev[row.id], row) }));
        if (payload.eventType === "INSERT") {
          playNewOrderSound();
          setFresh((prev) => new Set(prev).add(row.id));
          setTimeout(() => setFresh((prev) => { const n = new Set(prev); n.delete(row.id); return n; }), 8000);
        }
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setLive("online");
          refresh(); // подтягиваем то, что могли пропустить, пока не было связи
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setLive("offline");
        }
      });

    const poll = setInterval(refresh, POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 20_000);
    return () => {
      cancelled = true;
      clearInterval(poll);
      clearInterval(tick);
      void db.removeChannel(channel);
    };
  }, []);

  // Позиции нет в наличии: убираем из заказа, блюдо отмечается «нет в наличии» в меню
  async function removeLine(order: OrderRow, index: number, name: string) {
    if (!confirm(t.orders.confirmLineOut(name))) return;
    try {
      const { order: updated } = await staffFetch<{ order: OrderRow }>("/api/admin/orders", {
        method: "PATCH",
        body: JSON.stringify({ id: order.id, removeLine: index }),
      });
      setOrders((prev) => ({ ...prev, [updated.id]: updated }));
    } catch (e) {
      setError({ kind: "status", msg: (e as Error).message });
    }
  }

  async function setStatus(order: OrderRow, status: Status) {
    if (status === "cancelled" && !confirm(t.orders.confirmCancel(order.number, order.table_no))) return;
    const mySeq = ++seq.current;
    pending.current.set(order.id, { status, seq: mySeq });
    setOrders((prev) => ({ ...prev, [order.id]: { ...(prev[order.id] ?? order), status } })); // сразу показываем изменение
    // Через сервер — чтобы карточка заказа обновилась и у всех в Telegram
    try {
      const { order: updated } = await staffFetch<{ order: OrderRow }>("/api/admin/orders", {
        method: "PATCH",
        body: JSON.stringify({ id: order.id, status }),
      });
      // Если за это время нажали следующий статус — ждём уже его ответа
      if (pending.current.get(order.id)?.seq !== mySeq) return;
      pending.current.delete(order.id);
      setOrders((prev) => ({ ...prev, [order.id]: updated })); // с отметкой, кто и когда нажал
    } catch (e) {
      if (pending.current.get(order.id)?.seq !== mySeq) return;
      pending.current.delete(order.id);
      setOrders((prev) => ({ ...prev, [order.id]: order }));
      setError({ kind: "status", msg: (e as Error).message });
    }
  }

  const all = Object.values(orders);
  const byColumn: Record<ColumnKey, OrderRow[]> = {
    new: all.filter((o) => o.status === "new").sort(byOldest),
    cooking: all.filter((o) => o.status === "cooking").sort(byOldest),
    done: all.filter((o) => o.status === "served" || o.status === "cancelled").sort(byNewest).slice(0, 30),
  };

  // Количество новых заказов во вкладке браузера — видно, даже если открыта другая вкладка
  const newCount = byColumn.new.length;
  useEffect(() => {
    document.title = newCount > 0 ? t.orders.docTitle(newCount) : t.common.panelTitle;
    onNewCount?.(newCount);
  }, [newCount, onNewCount, t]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          <span className={live === "online" ? "text-green-700" : live === "offline" ? "text-red-700" : "text-muted"}>
            {live === "online" ? t.orders.online : live === "offline" ? t.orders.offline : t.orders.connecting}
          </span>
        </p>
        <p className="text-xs text-muted">{t.orders.soundHint}</p>
      </div>

      {error && (
        <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error.kind === "load" ? t.orders.loadError(error.msg) : t.orders.statusError(error.msg)}
        </p>
      )}

      {/* На телефоне — вкладки, на ноутбуке — три колонки рядом */}
      <nav className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-paper p-1 lg:hidden">
        {COLUMNS.map((c) => (
          <button
            key={c}
            onClick={() => setTab(c)}
            className={`rounded-lg py-2 text-sm font-medium ${tab === c ? "bg-ink text-cream" : "text-ink"}`}
          >
            {t.orders.columns[c].title}
            <span className="ml-1 tabular-nums opacity-70">{byColumn[c].length}</span>
          </button>
        ))}
      </nav>

      {!loaded ? (
        <p className="py-10 text-center text-muted">{t.orders.loading}</p>
      ) : (
        <div className="lg:grid lg:grid-cols-3 lg:items-start lg:gap-5">
          {COLUMNS.map((c) => (
            <section key={c} className={tab === c ? "block" : "hidden lg:block"}>
              <h2 className="mb-3 hidden items-center gap-2 text-lg font-bold lg:flex">
                {t.orders.columns[c].title}
                <span className="rounded-full bg-paper px-2 text-sm tabular-nums">{byColumn[c].length}</span>
              </h2>
              {byColumn[c].length === 0 ? (
                <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">
                  {t.orders.columns[c].empty}
                </p>
              ) : (
                <ul className="space-y-3">
                  {byColumn[c].map((o) => (
                    <OrderCard
                      key={o.id}
                      order={o}
                      now={now}
                      fresh={fresh.has(o.id)}
                      onStatus={setStatus}
                      onRemoveLine={removeLine}
                      t={t}
                      intl={INTL_LOCALE[lang]}
                      dishName={(l) => (dishNames[l.id] ? localName(dishNames[l.id], lang) : l.name)}
                    />
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function OrderCard({
  order,
  now,
  fresh,
  onStatus,
  onRemoveLine,
  t,
  intl,
  dishName,
}: {
  order: OrderRow;
  now: number;
  fresh: boolean;
  onStatus: (o: OrderRow, s: Status) => void;
  onRemoveLine: (o: OrderRow, index: number, name: string) => void;
  t: AdminDictionary;
  intl: string;
  dishName: (line: OrderRow["lines"][number]) => string;
}) {
  const minutes = Math.max(0, Math.floor((now - new Date(order.created_at).getTime()) / 60_000));
  const late = order.status === "new" && minutes >= LATE_MINUTES;
  const done = order.status === "served" || order.status === "cancelled";

  return (
    <li
      className={`rounded-2xl bg-paper p-4 transition-shadow ${fresh ? "ring-4 ring-accent/60" : ""} ${
        done ? "opacity-70" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-2xl font-bold leading-none">{t.orders.table(order.table_no)}</p>
          <p className="mt-1 text-sm text-muted">
            №{order.number} ·{" "}
            <span className={late ? "font-semibold text-red-700" : ""}>
              {minutes === 0 ? t.orders.justNow : t.orders.minutesAgo(minutes)}
            </span>{" "}
            · {new Date(order.created_at).toLocaleTimeString(intl, { hour: "2-digit", minute: "2-digit" })}
          </p>
        </div>
        {order.status === "cancelled" && (
          <span className="rounded-full bg-neutral-200 px-2.5 py-1 text-xs font-semibold text-neutral-600">{t.orders.badgeCancelled}</span>
        )}
        {order.status === "served" && (
          <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-800">{t.orders.badgeServed}</span>
        )}
      </div>

      <ul className="mt-3 space-y-1">
        {order.lines.map((l, i) => (
          <li key={`${l.id}-${i}`} className={`flex items-start gap-2 ${l.removed ? "text-muted" : ""}`}>
            <span className={`w-7 shrink-0 font-bold tabular-nums ${l.removed ? "line-through" : ""}`}>{l.qty}×</span>
            <span className="min-w-0 flex-1">
              <span className={l.removed ? "line-through" : ""}>{dishName(l)}</span>
              {l.removed && (
                <span className="ml-1 text-xs text-red-700">
                  · {t.orders.lineOut}
                  {l.removed_by ? ` (${l.removed_by})` : ""}
                </span>
              )}
            </span>
            {!l.removed && !done && (
              <button
                onClick={() => onRemoveLine(order, i, dishName(l))}
                title={t.orders.markLineOut}
                className="shrink-0 rounded-lg px-2 py-0.5 text-xs text-muted hover:bg-red-50 hover:text-red-700"
              >
                🚫 {t.orders.markLineOut}
              </button>
            )}
          </li>
        ))}
      </ul>

      {order.comment && (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">💬 {order.comment}</p>
      )}

      <div className="mt-3 flex items-end justify-between gap-2 border-t border-line pt-3 text-sm">
        <div className="min-w-0 text-muted">
          {order.name && <p className="truncate">{order.name}</p>}
          {order.phone && (
            <a href={`tel:${order.phone}`} className="tabular-nums underline-offset-2 hover:underline">
              {order.phone}
            </a>
          )}
        </div>
        <p className="shrink-0 text-base font-bold">{formatPrice(order.total)}</p>
      </div>

      <History order={order} t={t} intl={intl} />

      {!done && (
        <div className="mt-3 flex gap-2">
          {order.status === "new" && (
            <button
              onClick={() => onStatus(order, "cooking")}
              className="flex-1 rounded-xl bg-accent py-2.5 font-semibold text-white hover:bg-accent-dark"
            >
              {t.orders.toCooking}
            </button>
          )}
          {order.status === "cooking" && (
            <button
              onClick={() => onStatus(order, "served")}
              className="flex-1 rounded-xl bg-green-700 py-2.5 font-semibold text-white hover:bg-green-800"
            >
              {t.orders.toServed}
            </button>
          )}
          <button
            onClick={() => onStatus(order, "cancelled")}
            className="rounded-xl bg-cream px-3 py-2.5 text-sm font-medium text-muted hover:bg-line"
          >
            {t.orders.cancel}
          </button>
        </div>
      )}
    </li>
  );
}

// Кто и когда нажимал «Готовится», «Подано», «Отменить»
function History({ order, t, intl }: { order: OrderRow; t: AdminDictionary; intl: string }) {
  const time = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString(intl, { hour: "2-digit", minute: "2-digit" }) : "");
  const rows = (["cooking", "served", "cancelled"] as const)
    .filter((s) => order[`${s}_by`])
    .map((s) => ({ s, text: t.orders.history[s](order[`${s}_by`]!, time(order[`${s}_at`])) }));
  if (!rows.length) return null;
  return (
    <ul className="mt-2 space-y-0.5 text-xs text-muted">
      {rows.map((r) => (
        <li key={r.s}>{r.text}</li>
      ))}
    </ul>
  );
}

// Пока нажатый статус не подтверждён сервером, оставляем карточку как есть.
// И не откатываемся на запоздавшую старую версию заказа: статусы идут только вперёд
// («кто и когда нажал» не стирается, убранные позиции не возвращаются).
function keepPending(pending: Map<string, { status: Status }>, prev: OrderRow | undefined, row: OrderRow) {
  if (!prev) return row;
  const p = pending.get(row.id);
  if (p && row.status !== p.status) return prev;
  return progress(row) < progress(prev) ? prev : row;
}
function progress(o: OrderRow) {
  const stamps = [o.cooking_at, o.served_at, o.cancelled_at].filter(Boolean).length;
  return stamps + o.lines.filter((l) => l.removed).length;
}

async function fetchShiftOrders(): Promise<OrderRow[]> {
  const since = new Date(Date.now() - HOURS_TO_SHOW * 3600_000).toISOString();
  const { data, error } = await supabaseBrowser()
    .from("orders")
    .select()
    .gte("created_at", since)
    .order("created_at")
    .limit(300);
  if (error) throw new Error(error.message);
  return data as OrderRow[];
}

function byOldest(a: OrderRow, b: OrderRow) {
  return a.created_at.localeCompare(b.created_at);
}
function byNewest(a: OrderRow, b: OrderRow) {
  return b.created_at.localeCompare(a.created_at);
}
