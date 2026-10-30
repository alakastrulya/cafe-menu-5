import { INTL_LOCALE, type Locale } from "@/i18n/config";

// Цвета значков статуса (сам текст — в словарях src/i18n/dictionaries.ts)
export const STATUS_STYLE: Record<string, string> = {
  new: "bg-amber-100 text-amber-800",
  cooking: "bg-orange-100 text-orange-800",
  served: "bg-green-100 text-green-800",
  cancelled: "bg-neutral-200 text-neutral-600",
};

export function formatOrderTime(iso: string, locale: Locale, todayWord: string) {
  const d = new Date(iso);
  const intl = INTL_LOCALE[locale];
  const time = d.toLocaleTimeString(intl, { hour: "2-digit", minute: "2-digit" });
  const today = new Date().toDateString() === d.toDateString();
  return today ? `${todayWord}, ${time}` : `${d.toLocaleDateString(intl, { day: "numeric", month: "long" })}, ${time}`;
}
