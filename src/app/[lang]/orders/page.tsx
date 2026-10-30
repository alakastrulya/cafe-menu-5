"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatPrice } from "@/data/menu";
import { STATUS_STYLE, formatOrderTime } from "@/data/orderStatus";
import { href } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import LangSwitcher from "@/components/LangSwitcher";
import { useCart, useMounted } from "@/store/cart";

type MyOrder = {
  id: string;
  number: number;
  table: string;
  comment: string;
  lines: { id: string; name: string; price: number; qty: number; removed?: boolean }[];
  total: number;
  status: string;
  createdAt: string;
};

const REFRESH_MS = 15_000;

async function fetchMyOrders(ids: string[], lang: string): Promise<MyOrder[]> {
  const res = await fetch("/api/orders/mine", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids, lang }),
  });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()).orders;
}

export default function MyOrdersPage() {
  const { lang, t } = useI18n();
  const mounted = useMounted();
  const refs = useCart((s) => s.myOrders);
  const [fetched, setFetched] = useState<MyOrder[] | null>(null);
  const [error, setError] = useState(false);

  const ids = mounted ? refs.map((r) => r.id) : null;
  const idsKey = ids?.join(",") ?? "";

  // Нет сохранённых заказов — сразу показываем пустой экран, без запроса
  const orders = !mounted ? null : idsKey ? fetched : [];
  const hasActive = orders?.some((o) => o.status === "new" || o.status === "cooking") ?? false;

  // Загружаем заказы при открытии, а пока есть незавершённые — обновляем статусы каждые 15 секунд
  useEffect(() => {
    if (!idsKey) return;
    let cancelled = false;
    const load = () =>
      fetchMyOrders(idsKey.split(","), lang)
        .then((list) => {
          if (cancelled) return;
          setFetched(list);
          setError(false);
        })
        .catch(() => !cancelled && setError(true));

    load();
    const timer = hasActive ? setInterval(load, REFRESH_MS) : undefined;
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [idsKey, hasActive, lang]);

  const active = orders?.filter((o) => o.status === "new" || o.status === "cooking") ?? [];
  const past = orders?.filter((o) => o.status !== "new" && o.status !== "cooking") ?? [];

  return (
    <div className="mx-auto max-w-3xl px-4 pb-12 pt-4 sm:px-6 sm:pt-6 lg:pt-10">
      <header className="mb-4 flex items-center gap-3 lg:mb-6">
        <Link
          href={href(lang)}
          aria-label={t.backToMenu}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-paper text-xl hover:bg-line"
        >
          ←
        </Link>
        <h1 className="min-w-0 flex-1 text-2xl font-bold sm:text-3xl">{t.orders.title}</h1>
        <LangSwitcher />
      </header>

      {error && (
        <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {t.orders.loadError}
        </p>
      )}

      {orders === null ? (
        <div className="space-y-3">
          <div className="h-32 animate-pulse rounded-2xl bg-paper" />
          <div className="h-32 animate-pulse rounded-2xl bg-paper" />
        </div>
      ) : orders.length === 0 ? (
        <div className="mx-auto max-w-md rounded-2xl bg-paper p-8 text-center">
          <p className="text-4xl">🧾</p>
          <p className="mt-2 font-semibold">{t.orders.none}</p>
          <p className="mt-1 text-sm text-muted">{t.orders.noneHint}</p>
          <Link href={href(lang)} className="mt-4 inline-block rounded-full bg-accent px-5 py-2 font-semibold text-white">
            {t.cart.openMenu}
          </Link>
        </div>
      ) : (
        <>
          {active.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-3 text-lg font-bold">{t.orders.current}</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {active.map((o) => (
                  <OrderCard key={o.id} order={o} />
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted">{t.orders.autoUpdate}</p>
            </section>
          )}
          {past.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-bold">{t.orders.earlier}</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {past.map((o) => (
                  <OrderCard key={o.id} order={o} />
                ))}
              </ul>
            </section>
          )}
          <Link
            href={href(lang)}
            className="mt-6 block rounded-2xl bg-ink py-4 text-center font-semibold text-cream hover:opacity-90 sm:mx-auto sm:max-w-sm"
          >
            {t.order.orderMore}
          </Link>
        </>
      )}
    </div>
  );
}

function OrderCard({ order }: { order: MyOrder }) {
  const { lang, t } = useI18n();
  const status = order.status in t.status ? (order.status as keyof typeof t.status) : "new";
  return (
    <li className="rounded-2xl bg-paper p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-bold">{t.orders.number(order.number)}</p>
          <p className="text-sm text-muted">
            {t.menu.table(order.table)} · {formatOrderTime(order.createdAt, lang, t.orders.today)}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${STATUS_STYLE[status]}`}>
          {t.status[status]}
        </span>
      </div>
      <ul className="mt-3 space-y-1 text-sm">
        {order.lines.map((l, i) => (
          <li key={`${l.id}-${i}`} className={`flex justify-between gap-2 ${l.removed ? "text-muted" : ""}`}>
            <span className="min-w-0">
              <span className={l.removed ? "line-through" : ""}>{l.name}</span> <span className="text-muted">× {l.qty}</span>
              {l.removed && <span className="ml-1 text-xs text-red-700">· {t.menu.outOfStock}</span>}
            </span>
            <span className={`shrink-0 tabular-nums ${l.removed ? "line-through" : ""}`}>{formatPrice(l.price * l.qty)}</span>
          </li>
        ))}
      </ul>
      {order.lines.some((l) => l.removed) && <p className="mt-2 text-xs text-red-700">{t.orders.removedNote}</p>}
      {order.comment && <p className="mt-2 text-sm text-muted">💬 {order.comment}</p>}
      <div className="mt-3 flex justify-between border-t border-line pt-3 font-bold">
        <span>{t.total}</span>
        <span>{formatPrice(order.total)}</span>
      </div>
    </li>
  );
}
