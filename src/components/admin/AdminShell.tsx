"use client";

import { useEffect, useState } from "react";
import { canManageStaff, type Role } from "@/lib/roles";
import OrdersBoard from "./OrdersBoard";
import MenuEditor from "./MenuEditor";
import StaffManager from "./StaffManager";
import { AdminLangSwitcher, useAdmin } from "./lang";
import SettingsPage from "./SettingsPage";
import { unlockSound } from "./sound";

type Section = "orders" | "menu" | "staff" | "settings";

// Шапка панели с разделами. Доска заказов работает и в фоне, пока открыт
// другой раздел, — звук о новых заказах не пропадёт.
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
  const [section, setSection] = useState<Section>("orders");
  const [newCount, setNewCount] = useState(0);
  const sections: Section[] = canManageStaff(role) ? ["orders", "menu", "staff", "settings"] : ["orders", "menu", "settings"];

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
          {sections.map((key) => (
            <button
              key={key}
              onClick={() => setSection(key)}
              aria-current={section === key ? "page" : undefined}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 font-semibold sm:px-4 ${
                section === key ? "bg-ink text-cream" : "text-ink hover:bg-line"
              }`}
            >
              {key === "settings" ? (
                <>
                  <span aria-hidden>⚙️</span>
                  <span className="sr-only sm:not-sr-only">{t.tabs.settings}</span>
                </>
              ) : (
                t.tabs[key]
              )}
              {key === "orders" && newCount > 0 && (
                <span className="rounded-full bg-accent px-1.5 text-xs text-white tabular-nums">{newCount}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-3">
          <AdminLangSwitcher />
          <p className="text-right text-sm leading-tight">
            {staffName}
            <span className="block text-xs text-muted">{t.roles[role]}</span>
          </p>
          <button onClick={onSignOut} className="rounded-xl bg-paper px-3 py-2 text-sm font-medium hover:bg-line">
            {t.common.signOut}
          </button>
        </div>
      </header>

      <div hidden={section !== "orders"}>
        <OrdersBoard onNewCount={setNewCount} />
      </div>
      {section === "menu" && <MenuEditor />}
      {section === "staff" && <StaffManager />}
      {section === "settings" && <SettingsPage role={role} onProfileChange={onProfileChange} />}
    </div>
  );
}
