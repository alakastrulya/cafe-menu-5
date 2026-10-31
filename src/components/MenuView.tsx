"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { formatPrice, formatWeight, LINKS, type Menu } from "@/data/menu";
import { href, tr } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { cartTotals, useCart, useMounted } from "@/store/cart";
import QtyControl from "./QtyControl";
import CartSidebar from "./CartSidebar";
import MenuLiveRefresh from "./MenuLiveRefresh";

// Раскладка по ширине экрана:
//  телефон (<640px)        — одна колонка, карточки в строку, корзина плашкой снизу
//  планшет (640–1023px)    — две колонки карточек, плашка снизу
//  ноутбук и шире (≥1024px) — сетка 2–3 колонки + корзина закреплена справа
const footerLink =
  "flex items-center gap-2 rounded-full bg-paper px-4 py-2.5 text-sm font-semibold text-ink ring-1 ring-line hover:bg-line";

export default function MenuView({ menu }: { menu: Menu }) {
  const { items: menuItems } = menu;
  // Пустые категории (например, только что созданные в панели) гостям не показываем
  const categories = useMemo(
    () => menu.categories.filter((c) => menuItems.some((i) => i.categoryId === c.id)),
    [menu.categories, menuItems],
  );
  const { lang, t } = useI18n();
  const mounted = useMounted();
  const cartItems = useCart((s) => s.items);
  const cart = mounted ? cartItems : {};
  const { count, total } = cartTotals(cart);

  const [active, setActive] = useState(categories[0]?.id ?? "");
  const tabsRef = useRef<HTMLDivElement>(null);

  // Подсвечиваем категорию, до которой долистал гость
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length) setActive(visible[0].target.id.replace("cat-", ""));
      },
      { rootMargin: "-120px 0px -60% 0px" },
    );
    categories.forEach((c) => {
      const el = document.getElementById(`cat-${c.id}`);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [categories]);

  useEffect(() => {
    const tabs = tabsRef.current;
    const tab = tabs?.querySelector<HTMLElement>(`[data-cat="${active}"]`);
    if (tabs && tab) {
      tabs.scrollTo({ left: tab.offsetLeft - tabs.clientWidth / 2 + tab.clientWidth / 2, behavior: "smooth" });
    }
  }, [active]);

  return (
    <>
      <MenuLiveRefresh />
      <nav
        ref={tabsRef}
        className="no-scrollbar sticky top-0 z-10 flex gap-2 overflow-x-auto border-b border-line bg-cream/95 px-4 py-3 backdrop-blur sm:px-6 lg:px-8"
      >
        {categories.map((c) => (
          <a
            key={c.id}
            href={`#cat-${c.id}`}
            data-cat={c.id}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition-colors sm:text-base ${
              active === c.id ? "bg-ink text-cream" : "bg-paper text-ink hover:bg-line"
            }`}
          >
            {tr(c.name, lang)}
          </a>
        ))}
      </nav>

      <div className="px-4 sm:px-6 lg:grid lg:grid-cols-[1fr_320px] lg:gap-8 lg:px-8">
        <main className="pb-32 lg:pb-12">
          {categories.map((c) => (
            <section key={c.id} id={`cat-${c.id}`} className="scroll-mt-16 pt-6">
              <h2 className="mb-3 text-xl font-bold sm:text-2xl">{tr(c.name, lang)}</h2>
              <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
                {menuItems
                  .filter((i) => i.categoryId === c.id)
                  // Блюда «нет в наличии» — в конце категории (порядок остальных не меняется)
                  .sort((a, b) => Number(b.available) - Number(a.available))
                  .map((item) => (
                    <li
                      key={item.id}
                      className={`flex gap-3 rounded-2xl bg-paper p-3 sm:flex-col sm:gap-0 ${item.available ? "" : "opacity-50"}`}
                    >
                      {item.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- фото сжато при загрузке в панели
                        <img
                          src={item.imageUrl}
                          alt={tr(item.name, lang)}
                          loading="lazy"
                          decoding="async"
                          className="h-20 w-20 shrink-0 rounded-xl bg-cream object-cover sm:h-40 sm:w-full"
                        />
                      ) : (
                        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-cream text-4xl sm:h-40 sm:w-full sm:text-6xl">
                          {item.emoji}
                        </div>
                      )}
                      <div className="flex min-w-0 flex-1 flex-col sm:pt-3">
                        <h3 className="font-semibold leading-tight">{tr(item.name, lang)}</h3>
                        <p className="mt-0.5 text-sm leading-snug text-muted">{tr(item.description, lang)}</p>
                        <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-2">
                          <div className="whitespace-nowrap">
                            <span className="font-bold">{formatPrice(item.price)}</span>
                            {item.weight && <span className="ml-1.5 text-xs text-muted">{formatWeight(item.weight, lang)}</span>}
                          </div>
                          {item.available ? (
                            <QtyControl item={item} qty={cart[item.id]?.qty ?? 0} />
                          ) : (
                            <span className="text-sm text-muted">{t.menu.outOfStock}</span>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
              </ul>
            </section>
          ))}

          {/* Ссылки на Instagram и 2ГИС (адреса — LINKS в src/data/menu.ts) */}
          {(LINKS.instagram || LINKS.map) && (
            <footer className="mt-10 flex flex-wrap justify-center gap-2 border-t border-line pt-6">
              {LINKS.instagram && (
                <a href={LINKS.instagram} target="_blank" rel="noopener" className={footerLink}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                  </svg>
                  {t.menu.instagram}
                </a>
              )}
              {LINKS.map && (
                <a href={LINKS.map} target="_blank" rel="noopener" className={footerLink}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                    <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
                    <circle cx="12" cy="9.5" r="2.5" />
                  </svg>
                  {t.menu.map}
                </a>
              )}
            </footer>
          )}
        </main>

        <div className="hidden pt-6 lg:block">
          <CartSidebar items={cart} />
        </div>
      </div>

      {count > 0 && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-20 mx-auto max-w-xl px-4 lg:hidden">
          <Link
            href={href(lang, "/cart")}
            className="flex items-center justify-between rounded-2xl bg-ink px-5 py-4 text-cream shadow-lg active:opacity-90"
          >
            <span className="flex items-center gap-2 font-semibold">
              <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-1.5 text-sm">
                {count}
              </span>
              {t.menu.cart}
            </span>
            <span className="font-bold">{formatPrice(total)}</span>
          </Link>
        </div>
      )}
    </>
  );
}
