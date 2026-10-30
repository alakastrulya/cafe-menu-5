"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { LOCALES, LOCALE_LABELS, type Locale } from "@/i18n/config";
import { adminDictionaries, type AdminDictionary } from "@/i18n/admin";

// Язык панели персонала — свой у каждого устройства (кассы, телефона официанта)
function guessLocale(): Locale {
  if (typeof navigator === "undefined") return "ru";
  const tag = navigator.language.slice(0, 2).toLowerCase();
  return tag === "kk" || tag === "en" ? tag : "ru";
}

const useAdminLangStore = create<{ lang: Locale; setLang: (l: Locale) => void }>()(
  persist(
    (set) => ({
      lang: guessLocale(),
      setLang: (lang) => set({ lang }),
    }),
    { name: "cafe-admin-lang" },
  ),
);

export function useAdmin(): { lang: Locale; t: AdminDictionary; setLang: (l: Locale) => void } {
  const { lang, setLang } = useAdminLangStore();
  return { lang, t: adminDictionaries[lang], setLang };
}

// Для запросов к серверу (сообщения об ошибках придут на языке панели)
export function currentAdminLang(): Locale {
  return useAdminLangStore.getState().lang;
}

// Компактный выбор языка — выпадающий список, чтобы не занимать место в шапке
export function AdminLangSwitcher() {
  const { lang, t, setLang } = useAdmin();
  return (
    <label className="relative flex shrink-0 items-center rounded-xl bg-paper text-sm font-semibold hover:bg-line">
      <span className="pointer-events-none absolute left-2.5" aria-hidden>
        🌐
      </span>
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value as Locale)}
        aria-label={t.common.language}
        className="cursor-pointer appearance-none bg-transparent py-2 pl-8 pr-7 outline-none"
      >
        {LOCALES.map((l) => (
          <option key={l} value={l} lang={l}>
            {LOCALE_LABELS[l].short} · {LOCALE_LABELS[l].full}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-2.5 text-xs text-muted" aria-hidden>
        ▾
      </span>
    </label>
  );
}

// Название на языке панели: «name» (русский) + переводы name_kk / name_en
export function localName(row: { name: string; name_kk?: string | null; name_en?: string | null }, lang: Locale) {
  if (lang === "kk") return row.name_kk || row.name;
  if (lang === "en") return row.name_en || row.name;
  return row.name;
}
