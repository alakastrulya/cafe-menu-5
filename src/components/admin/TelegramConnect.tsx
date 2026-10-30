"use client";

import { useEffect, useState } from "react";
import { staffFetch } from "./api";
import { useAdmin } from "./lang";

type Status = { configured: boolean; linked: boolean; username: string | null };

// Telegram-бот (кнопка «Telegram» в шапке панели): подключить бота к своему аккаунту одной ссылкой
export default function TelegramConnect() {
  const { t } = useAdmin();
  const [status, setStatus] = useState<Status | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    staffFetch<Status>("/api/admin/telegram")
      .then((s) => !cancelled && setStatus(s))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Вернулись из Telegram на вкладку — обновим статус, вдруг уже подключились
  useEffect(() => {
    const onFocus = () => staffFetch<Status>("/api/admin/telegram").then(setStatus).catch(() => {});
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  async function createLink() {
    setBusy(true);
    setError(null);
    try {
      const { url } = await staffFetch<{ url: string }>("/api/admin/telegram", { method: "POST" });
      setLink(url);
      window.open(url, "_blank", "noopener");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try {
      await staffFetch("/api/admin/telegram", { method: "DELETE" });
      setStatus((s) => (s ? { ...s, linked: false } : s));
      setLink(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="text-left">
      {!status ? (
        <p className="text-sm text-muted">{t.common.loading}</p>
      ) : !status.configured ? (
        <p className="text-sm text-muted">{t.telegram.notConfigured}</p>
      ) : status.linked ? (
        <>
          <p className="text-sm text-muted">✅ {t.telegram.connected}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {status.username && (
              <a href={`https://t.me/${status.username}`} target="_blank" rel="noopener" className="rounded-xl bg-[#2aabee] px-3 py-2 text-sm font-semibold text-white">
                {t.telegram.open}
              </a>
            )}
            <button disabled={busy} onClick={disconnect} className="rounded-xl px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50">
              {t.telegram.disconnect}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">{t.telegram.about}</p>
          <button
            disabled={busy}
            onClick={createLink}
            className="mt-3 rounded-xl bg-[#2aabee] px-4 py-2.5 font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            {t.telegram.open}
          </button>
          <p className="mt-2 text-xs text-muted">{t.telegram.hint}</p>
          {link && (
            <a href={link} target="_blank" rel="noopener" className="mt-1 block break-all text-xs text-[#1d6fa5] underline">
              {link}
            </a>
          )}
        </>
      )}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
