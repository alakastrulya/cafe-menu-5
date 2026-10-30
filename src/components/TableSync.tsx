"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useCart, useMounted } from "@/store/cart";
import { useI18n } from "@/i18n/client";

// Читает номер стола из ссылки QR-кода (?table=5) и запоминает его.
export default function TableSync() {
  const params = useSearchParams();
  const setTable = useCart((s) => s.setTable);
  const table = useCart((s) => s.table);
  const mounted = useMounted();
  const { t } = useI18n();

  const fromUrl = params.get("table");
  useEffect(() => {
    if (fromUrl && /^\d{1,3}$/.test(fromUrl)) setTable(fromUrl);
  }, [fromUrl, setTable]);

  const shown = fromUrl ?? (mounted ? table : null);
  if (!shown) return null;
  return (
    <span className="shrink-0 whitespace-nowrap rounded-full bg-ink px-3 py-1 text-sm font-medium text-cream">
      {t.menu.table(shown)}
    </span>
  );
}
