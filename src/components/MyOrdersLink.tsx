"use client";

import Link from "next/link";
import { useCart, useMounted } from "@/store/cart";
import { useI18n } from "@/i18n/client";
import { href } from "@/i18n/config";

// Ссылка «Мои заказы» в шапке — появляется после первого заказа
export default function MyOrdersLink() {
  const mounted = useMounted();
  const count = useCart((s) => s.myOrders.length);
  const { lang, t } = useI18n();
  if (!mounted || count === 0) return null;

  return (
    <Link
      href={href(lang, "/orders")}
      className="shrink-0 whitespace-nowrap rounded-full bg-paper px-3 py-1.5 text-xs font-semibold text-ink hover:bg-line"
    >
      {t.menu.myOrders}
    </Link>
  );
}
