"use client";

import { supabaseBrowser } from "@/lib/supabase-browser";
import { currentAdminLang } from "./lang";

// Запрос к серверным API панели с токеном входа сотрудника.
// Заголовок x-lang — чтобы сервер ответил на языке панели.
export async function staffFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabaseBrowser().auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(path, {
    ...init,
    headers: {
      // для фото (FormData) браузер сам выставит нужный Content-Type
      ...(typeof init.body === "string" ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "x-lang": currentAdminLang(),
      ...init.headers,
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Ошибка ${res.status}`);
  return body as T;
}

export class PhotoError extends Error {
  constructor(public code: "open" | "process") {
    super(code);
  }
}

// Уменьшаем фото с телефона (часто 3–5 МБ) до ~1200 px и ~200 КБ перед загрузкой,
// чтобы меню у гостей открывалось быстро даже на мобильном интернете
export async function shrinkPhoto(file: File, maxSide = 1200): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new PhotoError("open");
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new PhotoError("process");
  ctx.fillStyle = "#fff"; // прозрачный фон PNG -> белый
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob) throw new PhotoError("process");
  return blob;
}
