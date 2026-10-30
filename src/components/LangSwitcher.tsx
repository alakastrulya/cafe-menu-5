"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LOCALES, LOCALE_COOKIE, LOCALE_LABELS, type Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";

// Переключатель языка: открывает ту же страницу на другом языке.
// На телефоне — компактный выпадающий список «РУС ▾», на планшете и шире — кнопки ҚАЗ / РУС / ENG.
// Корзина и номер стола хранятся на телефоне, поэтому при смене языка не теряются.
export default function LangSwitcher() {
  return (
    // На страницах с адресом, известным только при открытии (например, /order/…),
    // сначала показываем ссылки в меню, и сразу подменяем на точные
    <Suspense fallback={<Switcher target={(l) => `/${l}`} />}>
      <CurrentPageSwitcher />
    </Suspense>
  );
}

function CurrentPageSwitcher() {
  const pathname = usePathname();
  const rest = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "");
  return <Switcher target={(l) => `/${l}${rest}`} />;
}

function Switcher({ target }: { target: (l: Locale) => string }) {
  return (
    <>
      <div className="sm:hidden">
        <Dropdown target={target} />
      </div>
      <div className="hidden sm:block">
        <Pills target={target} />
      </div>
    </>
  );
}

function Pills({ target }: { target: (l: Locale) => string }) {
  const { lang, t } = useI18n();
  return (
    <nav aria-label={t.language} className="flex shrink-0 rounded-full bg-paper p-0.5 text-xs font-semibold">
      {LOCALES.map((l) => (
        <Link
          key={l}
          href={target(l)}
          replace
          scroll={false}
          onClick={() => rememberLocale(l)}
          lang={l}
          hrefLang={l}
          title={LOCALE_LABELS[l].full}
          aria-current={l === lang ? "true" : undefined}
          className={`rounded-full px-2.5 py-1.5 transition-colors ${
            l === lang ? "bg-ink text-cream" : "text-muted hover:text-ink"
          }`}
        >
          {LOCALE_LABELS[l].short}
        </Link>
      ))}
    </nav>
  );
}

function Dropdown({ target }: { target: (l: Locale) => string }) {
  const { lang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Закрываем по нажатию мимо списка или клавишей Esc
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`${t.language}: ${LOCALE_LABELS[lang].full}`}
        className="flex items-center gap-1 rounded-full bg-paper px-3 py-1.5 text-xs font-semibold text-ink"
      >
        {LOCALE_LABELS[lang].short}
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden className={`transition-transform ${open ? "rotate-180" : ""}`}>
          <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <nav
          aria-label={t.language}
          className="absolute right-0 z-30 mt-1.5 w-36 overflow-hidden rounded-2xl bg-paper py-1 shadow-lg ring-1 ring-line"
        >
          {LOCALES.map((l) => (
            <Link
              key={l}
              href={target(l)}
              replace
              scroll={false}
              onClick={() => {
                rememberLocale(l);
                setOpen(false);
              }}
              lang={l}
              hrefLang={l}
              aria-current={l === lang ? "true" : undefined}
              className={`flex items-center justify-between px-4 py-2.5 text-sm ${
                l === lang ? "font-semibold text-ink" : "text-ink hover:bg-cream"
              }`}
            >
              {LOCALE_LABELS[l].full}
              {l === lang && <span aria-hidden>✓</span>}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

// Запоминаем выбор, чтобы следующий QR-код сразу открылся на этом языке
function rememberLocale(l: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
}
