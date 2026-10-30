"use client";

import { useEffect, useRef, useState } from "react";
import { canManageStaff, type Role } from "@/lib/roles";
import OrdersBoard from "./OrdersBoard";
import MenuEditor from "./MenuEditor";
import StaffManager from "./StaffManager";
import { AdminLangSwitcher, useAdmin } from "./lang";
import SettingsPage from "./SettingsPage";
import TelegramConnect from "./TelegramConnect";
import { staffFetch } from "./api";
import { unlockSound } from "./sound";

type Tab = "orders" | "menu" | "staff";
type Section = Tab | "settings";

// Шапка панели: слева разделы, справа — Telegram, язык и меню профиля
// (там «Профиль и настройки» и «Выйти»). Доска заказов работает и в фоне,
// пока открыт другой раздел, — звук о новых заказах не пропадёт.
export default function AdminShell({
  staffName,
  role,
  onSignOut,
  onProfileChange,
}: {
  staffName: string;
  role: Role;
  onSignOut: () => void;
  onProfileChange: (fullName: string) => void;
}) {
  const { t } = useAdmin();
  const [section, setSectionState] = useState<Section>("orders");
  // Разделы, которые уже открывали, остаются в памяти (просто скрыты) —
  // повторное открытие мгновенное, без новой загрузки
  const [visited, setVisited] = useState<Set<Section>>(() => new Set(["orders"]));
  const setSection = (s: Section) => {
    setSectionState(s);
    setVisited((v) => (v.has(s) ? v : new Set(v).add(s)));
  };
  const [newCount, setNewCount] = useState(0);
  const tabs: Tab[] = canManageStaff(role) ? ["orders", "menu", "staff"] : ["orders", "menu"];

  // Браузер включает звук только после действия пользователя — первое касание страницы его разблокирует
  useEffect(() => {
    const unlock = () => unlockSound();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  return (
    <div className="min-h-dvh px-4 pb-10 pt-4 sm:px-6 lg:px-8">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav className="flex rounded-xl bg-paper p-1">
          {tabs.map((key) => (
            <button
              key={key}
              onClick={() => setSection(key)}
              aria-current={section === key ? "page" : undefined}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 font-semibold sm:px-4 ${
                section === key ? "bg-ink text-cream" : "text-ink hover:bg-line"
              }`}
            >
              {t.tabs[key]}
              {key === "orders" && newCount > 0 && (
                <span className="rounded-full bg-accent px-1.5 text-xs text-white tabular-nums">{newCount}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="relative flex items-center gap-2 max-sm:w-full max-sm:justify-end">
          <TelegramButton />
          <AdminLangSwitcher />
          <ProfileMenu
            staffName={staffName}
            role={role}
            active={section === "settings"}
            onSettings={() => setSection("settings")}
            onSignOut={onSignOut}
          />
        </div>
      </header>

      <div hidden={section !== "orders"}>
        <OrdersBoard onNewCount={setNewCount} />
      </div>
      {visited.has("menu") && (
        <div hidden={section !== "menu"}>
          <MenuEditor />
        </div>
      )}
      {visited.has("staff") && (
        <div hidden={section !== "staff"}>
          <StaffManager />
        </div>
      )}
      {section === "settings" && <SettingsPage role={role} onProfileChange={onProfileChange} />}
    </div>
  );
}

// Выпадающая панель под кнопкой: закрывается по нажатию мимо или клавишей Esc
function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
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
  return { open, setOpen, ref };
}

// На телефоне панель растягивается на всю ширину строки с кнопками, шире — висит под своей кнопкой
const panel = "absolute right-0 top-full z-40 mt-2 rounded-2xl bg-paper shadow-xl ring-1 ring-line max-sm:left-0";

function TelegramIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M21.9 4.3 18.8 19c-.2 1-.8 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.3.3-.5.5-1 .5l.3-4.7 8.6-7.8c.4-.3-.1-.5-.6-.2L7 13l-4.6-1.4c-1-.3-1-1 .2-1.5L20.5 3c.8-.3 1.6.2 1.4 1.3Z" />
    </svg>
  );
}

// Кнопка «Telegram» в шапке — как раньше: подключить бота можно в два нажатия.
// Зелёная точка — бот уже подключён.
function TelegramButton() {
  const { t } = useAdmin();
  const { open, setOpen, ref } = usePopover();
  const [linked, setLinked] = useState(false);

  useEffect(() => {
    const check = () =>
      staffFetch<{ linked: boolean }>("/api/admin/telegram")
        .then((s) => setLinked(!!s.linked))
        .catch(() => {});
    check();
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, []);

  return (
    <div ref={ref} className="sm:relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="relative flex items-center gap-1.5 rounded-xl bg-[#2aabee] px-3 py-2 text-sm font-semibold text-white hover:opacity-90"
      >
        <TelegramIcon />
        <span className="max-sm:sr-only">{t.telegram.button}</span>
        {linked && (
          <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-green-500 ring-2 ring-cream" aria-label={t.telegram.linked} />
        )}
      </button>
      {open && (
        <div className={`${panel} p-4 sm:w-96`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{t.telegram.title}</h2>
            <button onClick={() => setOpen(false)} aria-label={t.telegram.close} className="rounded-lg px-2 py-1 text-muted hover:bg-cream">
              ✕
            </button>
          </div>
          <TelegramConnect />
        </div>
      )}
    </div>
  );
}

// Меню профиля: имя и роль на кнопке, внутри — «Профиль и настройки» и «Выйти»
function ProfileMenu({
  staffName,
  role,
  active,
  onSettings,
  onSignOut,
}: {
  staffName: string;
  role: Role;
  active: boolean;
  onSettings: () => void;
  onSignOut: () => void;
}) {
  const { t } = useAdmin();
  const { open, setOpen, ref } = usePopover();
  const initial = (staffName.trim()[0] ?? "?").toUpperCase();

  return (
    <div ref={ref} className="sm:relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex items-center gap-2 rounded-xl py-1.5 pl-1.5 pr-2.5 text-left hover:bg-line ${active ? "bg-line" : "bg-paper"}`}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-cream">{initial}</span>
        <span className="hidden max-w-40 leading-tight sm:block">
          <span className="block truncate text-sm font-semibold">{staffName}</span>
          <span className="block text-xs text-muted">{t.roles[role]}</span>
        </span>
        <span className="text-xs text-muted" aria-hidden>
          ▾
        </span>
      </button>
      {open && (
        <div role="menu" className={`${panel} overflow-hidden sm:w-64`}>
          <div className="border-b border-line px-4 py-3">
            <p className="truncate font-semibold">{staffName}</p>
            <p className="text-sm text-muted">{t.roles[role]}</p>
          </div>
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSettings();
            }}
            className="flex w-full items-center gap-2.5 px-4 py-3 text-left font-medium hover:bg-cream"
          >
            <span aria-hidden>⚙️</span>
            {t.settings.menuButton}
          </button>
          <button
            role="menuitem"
            onClick={onSignOut}
            className="flex w-full items-center gap-2.5 border-t border-line px-4 py-3 text-left font-medium text-red-700 hover:bg-red-50"
          >
            <span aria-hidden>↩</span>
            {t.common.signOut}
          </button>
        </div>
      )}
    </div>
  );
}
