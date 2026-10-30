"use client";

import { useState } from "react";
import { useCart, type CartItemInfo } from "@/store/cart";
import { useI18n } from "@/i18n/client";
import { MAX_QTY } from "@/data/menu";

// Кнопки «− 2 +». В корзине (editable) число можно вписать с клавиатуры —
// чтобы не нажимать «+» шестьдесят раз, если стол заказывает много порций.
export default function QtyControl({
  item,
  qty,
  compact = false,
  editable = false,
}: {
  item: CartItemInfo;
  qty: number;
  compact?: boolean;
  editable?: boolean;
}) {
  const { t } = useI18n();
  const add = useCart((s) => s.add);
  const remove = useCart((s) => s.remove);
  const setQty = useCart((s) => s.setQty);
  const [draft, setDraft] = useState<string | null>(null);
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

  // Пустое поле или 0 при выходе из поля — оставляем 1 (убрать блюдо можно кнопкой «−»)
  const commit = () => {
    if (draft === null) return;
    const n = parseInt(draft, 10);
    setQty(item.id, Number.isFinite(n) && n > 0 ? n : 1);
    setDraft(null);
  };

  return (
    <div className="flex shrink-0 items-center rounded-full bg-accent text-white">
      <button
        onClick={() => remove(item.id)}
        aria-label={t.menu.removeOne}
        className={`${btn} rounded-full text-lg font-semibold hover:bg-accent-dark active:bg-accent-dark`}
      >
        −
      </button>
      {editable ? (
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          aria-label={t.cart.qty}
          value={draft ?? String(qty)}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 2))}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          className="w-8 rounded-md bg-transparent text-center text-sm font-semibold tabular-nums outline-none focus:bg-white/20"
        />
      ) : (
        <span className="min-w-6 text-center text-sm font-semibold tabular-nums">{qty}</span>
      )}
      <button
        onClick={() => add(info)}
        disabled={qty >= MAX_QTY}
        aria-label={t.menu.addOne}
        className={`${btn} rounded-full text-lg font-semibold hover:bg-accent-dark active:bg-accent-dark disabled:opacity-40`}
      >
        +
      </button>
    </div>
  );
}
