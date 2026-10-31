// Языки сайта. Порядок = порядок кнопок в переключателе.
export const LOCALES = ["kk", "ru", "en"] as const;
export type Locale = (typeof LOCALES)[number];

// Язык, если по настройкам телефона не удалось понять, какой нужен.
// Чтобы по умолчанию всегда был казахский, поменяйте на "kk".
export const DEFAULT_LOCALE: Locale = "ru";

// Cookie, в которой запоминаем выбор гостя
export const LOCALE_COOKIE = "NEXT_LOCALE";

export const LOCALE_LABELS: Record<Locale, { short: string; full: string }> = {
  kk: { short: "ҚАЗ", full: "Қазақша" },
  ru: { short: "РУС", full: "Русский" },
  en: { short: "ENG", full: "English" },
};

// Для форматирования дат и времени
export const INTL_LOCALE: Record<Locale, string> = { kk: "kk-KZ", ru: "ru-RU", en: "en-GB" };

export function isLocale(value: string | undefined | null): value is Locale {
  return !!value && (LOCALES as readonly string[]).includes(value);
}

// Текст на нескольких языках. Казахский и английский можно не заполнять —
// тогда покажется русский вариант.
export type Localized = { ru: string; kk?: string | null; en?: string | null };

export function tr(text: Localized, locale: Locale): string {
  return text[locale] || text.ru;
}

// Ссылка с учётом языка: href("kk", "/cart") -> "/kk/cart"
export function href(locale: Locale, path: string = "/") {
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}
