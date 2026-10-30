"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useCart } from "@/store/cart";

// Читает номер стола из ссылки QR-кода (?table=5) и запоминает его.
// В меню ничего не показывает — номер стола гость видит в корзине.
export default function TableSync() {
  const params = useSearchParams();
  const setTable = useCart((s) => s.setTable);

  const fromUrl = params.get("table");
  useEffect(() => {
    if (fromUrl && /^\d{1,3}$/.test(fromUrl)) setTable(fromUrl, true);
  }, [fromUrl, setTable]);

  return null;
}
