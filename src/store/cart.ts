"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Localized } from "@/i18n/config";
import { MAX_QTY } from "@/data/menu";

// В корзине храним «снимок» блюда (название на всех языках, цена, эмодзи), чтобы
// корзина показывалась без загрузки меню. Итоговую цену всё равно пересчитывает сервер.
export type CartItemInfo = { id: string; name: Localized; price: number; emoji: string };
export type CartLine = CartItemInfo & { qty: number };
export type MyOrderRef = { id: string; number: number; createdAt: string };

type CartState = {
  items: Record<string, CartLine>;
  table: string | null;
  // true — номер стола пришёл из QR-кода, гость его не вводит и не меняет
  tableFromQr: boolean;
  comment: string;
  // Заказы, сделанные с этого устройства (для раздела «Мои заказы»)
  myOrders: MyOrderRef[];
  // Запоминаем контакты, чтобы не вводить их при каждом заказе
  phone: string;
  name: string;
  add: (item: CartItemInfo) => void;
  remove: (id: string) => void;
  setQty: (id: string, qty: number) => void;
  setTable: (table: string, fromQr?: boolean) => void;
  setComment: (comment: string) => void;
  clear: () => void;
  rememberOrder: (order: MyOrderRef, contact: { phone: string; name: string }) => void;
};

// Корзина сохраняется в localStorage, поэтому переживает закрытие вкладки.
export const useCart = create<CartState>()(
  persist(
    (set) => ({
      items: {},
      table: null,
      tableFromQr: false,
      comment: "",
      myOrders: [],
      phone: "",
      name: "",
      add: (item) =>
        set((s) => ({
          items: { ...s.items, [item.id]: { ...item, qty: Math.min(MAX_QTY, (s.items[item.id]?.qty ?? 0) + 1) } },
        })),
      remove: (id) =>
        set((s) => {
          const line = s.items[id];
          if (!line) return s;
          const next = { ...s.items };
          if (line.qty <= 1) delete next[id];
          else next[id] = { ...line, qty: line.qty - 1 };
          return { items: next };
        }),
      setQty: (id, qty) =>
        set((s) => {
          const line = s.items[id];
          if (!line) return s;
          const next = { ...s.items };
          const n = Math.min(MAX_QTY, Math.floor(qty));
          if (!(n > 0)) delete next[id];
          else next[id] = { ...line, qty: n };
          return { items: next };
        }),
      setTable: (table, fromQr = false) => set({ table, tableFromQr: fromQr }),
      setComment: (comment) => set({ comment }),
      clear: () => set({ items: {}, comment: "" }),
      rememberOrder: (order, contact) =>
        set((s) => ({
          myOrders: [order, ...s.myOrders.filter((o) => o.id !== order.id)].slice(0, 30),
          phone: contact.phone,
          name: contact.name,
        })),
    }),
    {
      name: "cafe-cart",
      version: 3,
      migrate: (persisted, version) => {
        const s = (persisted ?? {}) as Partial<CartState>;
        // v1: только количество — очищаем; v2: название строкой — делаем из него русское
        if (version < 2) return { ...s, items: {} };
        if (version < 3) {
          const items = Object.fromEntries(
            Object.entries(s.items ?? {}).map(([id, line]) => {
              const old = line as unknown as Omit<CartLine, "name"> & { name: Localized | string };
              return [id, { ...old, name: typeof old.name === "string" ? { ru: old.name } : old.name }];
            }),
          );
          return { ...s, items };
        }
        return s;
      },
    },
  ),
);

export function cartLines(items: Record<string, CartLine>) {
  return Object.values(items);
}

export function cartTotals(items: Record<string, CartLine>) {
  const lines = cartLines(items);
  return {
    count: lines.reduce((n, l) => n + l.qty, 0),
    total: lines.reduce((n, l) => n + l.qty * l.price, 0),
  };
}

// true только в браузере: до этого корзина из localStorage ещё не прочитана,
// и показываем «пустое» состояние, чтобы не было рассинхрона с сервером.
const noop = () => () => {};
export function useMounted() {
  return useSyncExternalStore(noop, () => true, () => false);
}
