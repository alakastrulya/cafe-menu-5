"use client";

import { createContext, useContext } from "react";
import type { Locale } from "./config";
import { dictionaries, type Dictionary } from "./dictionaries";

const LangContext = createContext<Locale>("ru");

export function LangProvider({ lang, children }: { lang: Locale; children: React.ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

// В клиентских компонентах: const { lang, t } = useI18n();
export function useI18n(): { lang: Locale; t: Dictionary } {
  const lang = useContext(LangContext);
  return { lang, t: dictionaries[lang] };
}
