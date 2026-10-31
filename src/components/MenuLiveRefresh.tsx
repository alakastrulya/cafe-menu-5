"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { isBrowserSupabaseConfigured, supabaseBrowser } from "@/lib/supabase-browser";

// Меню у гостя обновляется само: как только в панели (или в Telegram-боте) поменяли
// фото, цену, наличие, название или категории, открытая страница меню подтягивает свежие данные.
// Работает через Supabase Realtime — нужно один раз включить его для таблиц меню
// (supabase/realtime-menu.sql). Без этого сайт работает как раньше, просто без автообновления.
//
// Ещё страница обновляется, когда гость возвращается на вкладку после перерыва.

const DEBOUNCE_MS = 1500; // ждём, пока сервер сбросит кеш меню, и собираем несколько правок в одно обновление
const STALE_AFTER_MS = 60_000; // гость вернулся на вкладку спустя минуту — обновим меню

export default function MenuLiveRefresh() {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), DEBOUNCE_MS);
    };

    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > STALE_AFTER_MS) router.refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);

    if (!isBrowserSupabaseConfigured) {
      return () => document.removeEventListener("visibilitychange", onVisibility);
    }
    const db = supabaseBrowser();
    const channel = db
      .channel("guest-menu")
      .on("postgres_changes", { event: "*", schema: "public", table: "menu_items" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "categories" }, refresh)
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      void db.removeChannel(channel);
    };
  }, [router]);

  return null;
}
