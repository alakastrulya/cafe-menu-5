"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LOCALES, LOCALE_COOKIE, LOCALE_LABELS, type Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";

// Переключатель ҚАЗ / РУС / ENG: открывает ту же страницу на другом языке.
// Корзина и номер стола хранятся на телефоне, поэтому при смене языка не теряются.
export default function LangSwitcher() {
  return (
    // На страницах с адресом, известным только при открытии (например, /order/…),
    // сначала показываем кнопки, ведущие в меню, и сразу подменяем на точные ссылки
    <Suspense fallback={<Pills target={(l) => `/${l}`} />}>
      <CurrentPageSwitcher />
    </Suspense>
  );
}

function CurrentPageSwitcher() {
  const pathname = usePathname();
  const rest = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "");
  return <Pills target={(l) => `/${l}${rest}`} />;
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

// Запоминаем выбор, чтобы следующий QR-код сразу открылся на этом языке
function rememberLocale(l: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
}
