"use client";

import { useCart, type CartItemInfo } from "@/store/cart";
import { useI18n } from "@/i18n/client";

export default function QtyControl({
  item,
  qty,
  compact = false,
}: {
  item: CartItemInfo;
  qty: number;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const add = useCart((s) => s.add);
  const remove = useCart((s) => s.remove);
  const btn = compact ? "h-8 w-8" : "h-9 w-9";
  const info = { id: item.id, name: item.name, price: item.price, emoji: item.emoji };

  if (qty === 0) {
    return (
      <button
        onClick={() => add(info)}
        className="shrink-0 whitespace-nowrap rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-dark active:bg-accent-dark"
      >
        {t.menu.add}
      </button>
    );
  }

  return (
    <div className="flex shrink-0 items-center rounded-full bg-accent text-white">
      <button
        onClick={() => remove(item.id)}
        aria-label={t.menu.removeOne}
        className={`${btn} rounded-full text-lg font-semibold hover:bg-accent-dark active:bg-accent-dark`}
      >
        −
      </button>
      <span className="min-w-6 text-center text-sm font-semibold tabular-nums">{qty}</span>
      <button
        onClick={() => add(info)}
        aria-label={t.menu.addOne}
        className={`${btn} rounded-full text-lg font-semibold hover:bg-accent-dark active:bg-accent-dark`}
      >
        +
      </button>
    </div>
  );
}
