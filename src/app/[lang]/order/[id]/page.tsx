import { Suspense } from "react";
import Link from "next/link";
import { formatPrice } from "@/data/menu";
import { href, type Locale } from "@/i18n/config";
import { getLocale } from "@/i18n/server";
import { getDictionary } from "@/i18n/dictionaries";
import { getOrder } from "@/lib/orders";
import { localizeLines } from "@/lib/menu";
import LangSwitcher from "@/components/LangSwitcher";

async function OrderInfo({ id, lang }: { id: Promise<string>; lang: Locale }) {
  const t = getDictionary(lang);
  const order = await getOrder(await id);

  if (!order) {
    return (
      <div className="rounded-2xl bg-paper p-6 text-center">
        <p className="font-semibold">{t.order.notFound}</p>
        <Link href={href(lang)} className="mt-4 inline-block text-accent underline">
          {t.order.backToMenu}
        </Link>
      </div>
    );
  }

  const lines = await localizeLines(order.lines, lang);

  return (
    <>
      <div className="rounded-2xl bg-paper p-6 text-center">
        <p className="text-5xl">✅</p>
        <h1 className="mt-3 text-2xl font-bold">{t.order.accepted(order.number)}</h1>
        <p className="mt-1 text-muted">
          {t.menu.table(order.table)} · {t.order.sentToWaiter}
        </p>
      </div>

      <ul className="mt-4 divide-y divide-line rounded-2xl bg-paper px-4">
        {lines.map((l, i) => (
          <li key={`${l.id}-${i}`} className={`flex justify-between gap-3 py-3 ${l.removed ? "text-muted" : ""}`}>
            <span>
              <span className={l.removed ? "line-through" : ""}>
                {l.name} × {l.qty}
              </span>
              {l.removed && <span className="ml-1 text-xs text-red-700">· {t.menu.outOfStock}</span>}
            </span>
            <span className={`shrink-0 font-medium ${l.removed ? "line-through" : ""}`}>{formatPrice(l.price * l.qty)}</span>
          </li>
        ))}
        <li className="flex justify-between py-3 text-lg font-bold">
          <span>{t.total}</span>
          <span>{formatPrice(order.total)}</span>
        </li>
      </ul>
      {lines.some((l) => l.removed) && <p className="mt-3 rounded-2xl bg-red-50 p-4 text-sm text-red-700">{t.orders.removedNote}</p>}
      {order.comment && <p className="mt-3 rounded-2xl bg-paper p-4 text-sm text-muted">💬 {order.comment}</p>}
    </>
  );
}

export default async function OrderPage({ params }: PageProps<"/[lang]/order/[id]">) {
  // Номер заказа есть только при открытии страницы, поэтому заказ подгружается
  // внутри <Suspense>, а язык берём отдельно — он известен заранее
  const lang = await getLocale();
  const t = getDictionary(lang);
  const id = params.then((p) => p.id);

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-6 sm:py-12">
      <div className="mb-4 flex justify-end">
        <LangSwitcher />
      </div>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-paper" />}>
        <OrderInfo id={id} lang={lang} />
      </Suspense>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Link href={href(lang, "/orders")} className="block rounded-2xl bg-paper py-4 text-center font-semibold text-ink hover:bg-line">
          {t.menu.myOrders}
        </Link>
        <Link href={href(lang)} className="block rounded-2xl bg-ink py-4 text-center font-semibold text-cream hover:opacity-90">
          {t.order.orderMore}
        </Link>
      </div>
    </div>
  );
}
