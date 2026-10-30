"use client";

import Link from "next/link";
import { formatPrice } from "@/data/menu";
import { cartLines, cartTotals, type CartLine } from "@/store/cart";
import { href, tr } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import QtyControl from "./QtyControl";

// Корзина сбоку — видна только на широких экранах (ноутбук, планшет в альбомной ориентации)
export default function CartSidebar({ items }: { items: Record<string, CartLine> }) {
  const { lang, t } = useI18n();
  const lines = cartLines(items);
  const { total } = cartTotals(items);

  return (
    <aside className="sticky top-20 flex max-h-[calc(100dvh-6rem)] flex-col rounded-2xl bg-paper p-4">
      <h2 className="text-lg font-bold">{t.sidebar.title}</h2>

      {lines.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">
          {t.sidebar.empty}
          <br />
          {t.sidebar.emptyHint}
        </p>
      ) : (
        <>
          <ul className="-mx-1 mt-2 flex-1 divide-y divide-line overflow-y-auto px-1">
            {lines.map((item) => (
              <li key={item.id} className="flex items-center gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-tight">{tr(item.name, lang)}</p>
                  <p className="text-sm text-muted">{formatPrice(item.price * item.qty)}</p>
                </div>
                <QtyControl item={item} qty={item.qty} compact />
              </li>
            ))}
          </ul>
          <div className="mt-2 border-t border-line pt-3">
            <div className="mb-3 flex justify-between font-bold">
              <span>{t.total}</span>
              <span>{formatPrice(total)}</span>
            </div>
            <Link
              href={href(lang, "/cart")}
              className="block rounded-xl bg-accent py-3 text-center font-semibold text-white hover:bg-accent-dark"
            >
              {t.sidebar.checkout}
            </Link>
          </div>
        </>
      )}
    </aside>
  );
}
