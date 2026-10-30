"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatPrice } from "@/data/menu";
import { cartLines, cartTotals, useCart, useMounted } from "@/store/cart";
import QtyControl from "@/components/QtyControl";
import LangSwitcher from "@/components/LangSwitcher";
import { href, tr } from "@/i18n/config";
import { useI18n } from "@/i18n/client";

// Ошибку храним кодом, чтобы при смене языка она тоже перевелась
type CartError = { code: string; ids?: string[] };

function formatKzPhone(raw: string) {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("8")) d = "7" + d.slice(1);
  if (!d.startsWith("7")) d = "7" + d;
  d = d.slice(0, 11);
  const p = d.slice(1);
  let out = "+7";
  if (p.length > 0) out += " " + p.slice(0, 3);
  if (p.length > 3) out += " " + p.slice(3, 6);
  if (p.length > 6) out += " " + p.slice(6, 8);
  if (p.length > 8) out += " " + p.slice(8, 10);
  return out;
}

export default function CartPage() {
  const router = useRouter();
  const { lang, t } = useI18n();
  const mounted = useMounted();
  const { items, table, comment, setComment, setTable, clear } = useCart();

  const savedPhone = useCart((s) => s.phone);
  const savedName = useCart((s) => s.name);
  const rememberOrder = useCart((s) => s.rememberOrder);
  const [phone, setPhone] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<CartError | null>(null);

  if (!mounted) return null;

  // Пока гость ничего не ввёл, подставляем номер и имя с прошлого заказа
  const phoneValue = phone ?? (savedPhone || "+7 ");
  const nameValue = name ?? savedName;

  const lines = cartLines(items);
  const { total } = cartTotals(items);
  const phoneDigits = phoneValue.replace(/\D/g, "");
  const canSubmit = lines.length > 0 && !!table && phoneDigits.length === 11 && !sending;

  async function submit() {
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: Object.fromEntries(lines.map((l) => [l.id, l.qty])),
          table,
          phone: phoneDigits,
          name: nameValue,
          comment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError({ code: data.error ?? "send", ids: data.ids });
        setSending(false);
        return;
      }
      rememberOrder(
        { id: data.id, number: data.number, createdAt: new Date().toISOString() },
        { phone: phoneValue, name: nameValue },
      );
      clear();
      router.push(href(lang, `/order/${data.id}`));
    } catch {
      setError({ code: "send" });
      setSending(false);
    }
  }

  function errorText(e: CartError) {
    switch (e.code) {
      case "table":
      case "phone":
      case "empty":
      case "gone":
        return t.errors[e.code];
      case "unavailable": {
        const names = (e.ids ?? []).map((id) => (items[id] ? tr(items[id].name, lang) : id)).join(", ");
        return t.errors.unavailable(names);
      }
      default:
        return t.errors.send;
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 pb-44 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12 lg:pt-10">
      <header className="mb-4 flex items-center gap-3 lg:mb-6">
        <Link href={href(lang)} aria-label={t.backToMenu} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-paper text-xl hover:bg-line">
          ←
        </Link>
        <h1 className="min-w-0 flex-1 text-2xl font-bold sm:text-3xl">{t.cart.title}</h1>
        <LangSwitcher />
      </header>

      {lines.length === 0 ? (
        <div className="mx-auto max-w-md rounded-2xl bg-paper p-8 text-center">
          <p className="text-4xl">🛒</p>
          <p className="mt-2 font-semibold">{t.cart.empty}</p>
          <Link href={href(lang)} className="mt-4 inline-block rounded-full bg-accent px-5 py-2 font-semibold text-white">
            {t.cart.openMenu}
          </Link>
        </div>
      ) : (
        <div className="lg:grid lg:grid-cols-[1fr_360px] lg:items-start lg:gap-8">
          <div>
          <ul className="divide-y divide-line rounded-2xl bg-paper px-3 sm:px-4">
            {lines.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-3 sm:py-4">
                <span className="text-2xl">{item.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium leading-tight">{tr(item.name, lang)}</p>
                  <p className="text-sm text-muted">{formatPrice(item.price * item.qty)}</p>
                </div>
                <QtyControl item={item} qty={item.qty} />
              </li>
            ))}
          </ul>

          <section className="mt-6 grid gap-4 rounded-2xl bg-paper p-4 sm:grid-cols-2 sm:p-5">
            <label className="block">
              <span className="text-sm font-medium">{t.cart.tableNumber}</span>
              <input
                inputMode="numeric"
                value={table ?? ""}
                onChange={(e) => setTable(e.target.value.replace(/\D/g, "").slice(0, 3))}
                placeholder={t.cart.tablePlaceholder}
                className="mt-1 w-full rounded-xl border border-line bg-cream px-3 py-2.5 outline-none focus:border-accent"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium">{t.cart.whatsapp}</span>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phoneValue}
                onChange={(e) => setPhone(formatKzPhone(e.target.value))}
                className="mt-1 w-full rounded-xl border border-line bg-cream px-3 py-2.5 tabular-nums outline-none focus:border-accent"
              />
              <span className="mt-1 block text-xs text-muted">
                {t.cart.whatsappHint}
              </span>
            </label>
            <label className="block">
              <span className="text-sm font-medium">{t.cart.name} <span className="font-normal text-muted">{t.cart.optional}</span></span>
              <input
                value={nameValue}
                onChange={(e) => setName(e.target.value)}
                autoComplete="given-name"
                className="mt-1 w-full rounded-xl border border-line bg-cream px-3 py-2.5 outline-none focus:border-accent"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-sm font-medium">{t.cart.comment}</span>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={2}
                placeholder={t.cart.commentPlaceholder}
                className="mt-1 w-full resize-none rounded-xl border border-line bg-cream px-3 py-2.5 outline-none focus:border-accent"
              />
            </label>
          </section>

          {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{errorText(error)}</p>}

          </div>

          {/* На телефоне и планшете — закреплено снизу, на ноутбуке — карточка справа */}
          <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-cream/95 px-4 pt-3 backdrop-blur sm:px-6 lg:sticky lg:bottom-auto lg:top-10 lg:z-0 lg:rounded-2xl lg:border-0 lg:bg-paper lg:p-5">
            <div className="mx-auto max-w-xl lg:max-w-none">
            <div className="mb-3 flex justify-between text-lg font-bold">
              <span>{t.total}</span>
              <span>{formatPrice(total)}</span>
            </div>
            <button
              onClick={submit}
              disabled={!canSubmit}
              className="w-full rounded-2xl bg-accent py-4 font-semibold text-white hover:bg-accent-dark active:bg-accent-dark disabled:opacity-40"
            >
              {sending ? t.cart.sending : t.cart.submit}
            </button>
            <p className="mt-2 text-center text-xs text-muted">{t.cart.payOnSite}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
