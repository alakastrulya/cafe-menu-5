import "server-only";
import { LOCALES, type Locale } from "@/i18n/config";

// Автоперевод названий и описаний.
// По умолчанию — MyMemory: бесплатно, без регистрации и без карты.
//   Лимит — 5 000 символов в день; если указать почту в TRANSLATE_EMAIL — 50 000 в день.
//   Одно блюдо с описанием — примерно 150 символов, так что хватает с запасом.
// Если в .env.local есть GOOGLE_TRANSLATE_API_KEY — используется Google (обычно переводит точнее).
// Выключить автоперевод совсем: TRANSLATE_PROVIDER=off

const googleKey = process.env.GOOGLE_TRANSLATE_API_KEY;
const provider: "google" | "mymemory" | "off" =
  process.env.TRANSLATE_PROVIDER === "off" ? "off" : googleKey && process.env.TRANSLATE_PROVIDER !== "mymemory" ? "google" : "mymemory";

// Адреса можно подменить только для автотестов
const googleBase = process.env.GOOGLE_TRANSLATE_API_BASE || "https://translation.googleapis.com";
const myMemoryBase = process.env.MYMEMORY_API_BASE || "https://api.mymemory.translated.net";

export const isTranslationEnabled = provider !== "off";

export type Translations = Partial<Record<Locale, string>>;

// ---------- Google ----------

type GoogleResponse = {
  data?: { translations?: { translatedText: string; detectedSourceLanguage?: string }[] };
  error?: { message?: string };
};

async function google(text: string, target: Locale, source?: Locale) {
  const res = await fetch(`${googleBase}/language/translate/v2?key=${encodeURIComponent(googleKey!)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ q: text, target, format: "text", ...(source ? { source } : {}) }),
    signal: AbortSignal.timeout(8000),
  });
  const body = (await res.json().catch(() => ({}))) as GoogleResponse;
  const tr = body.data?.translations?.[0];
  if (!res.ok || !tr) throw new Error(body.error?.message || `Google Translate: ${res.status}`);
  const detected = tr.detectedSourceLanguage?.slice(0, 2);
  return { text: tr.translatedText.trim(), detected: detected === "kk" || detected === "en" ? detected : "ru" } as const;
}

// ---------- MyMemory ----------

const MM_LANG: Record<Locale, string> = { kk: "kk-KZ", ru: "ru-RU", en: "en-GB" };

const decodeEntities = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

// MyMemory принимает до 500 байт за раз — длинное описание режем по предложениям
function chunks(text: string, maxBytes = 450): string[] {
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  if (bytes(text) <= maxBytes) return [text];
  const out: string[] = [];
  let current = "";
  for (const part of text.split(/(?<=[.!?;,])\s+/)) {
    const next = current ? `${current} ${part}` : part;
    if (bytes(next) <= maxBytes) current = next;
    else {
      if (current) out.push(current);
      current = part;
    }
  }
  if (current) out.push(current);
  return out;
}

type MyMemoryResponse = { responseData?: { translatedText?: string }; responseStatus?: number | string; responseDetails?: string };

async function myMemoryOne(text: string, from: Locale, to: Locale) {
  const params = new URLSearchParams({ q: text, langpair: `${MM_LANG[from]}|${MM_LANG[to]}` });
  if (process.env.TRANSLATE_EMAIL) params.set("de", process.env.TRANSLATE_EMAIL);
  const res = await fetch(`${myMemoryBase}/get?${params}`, { signal: AbortSignal.timeout(8000) });
  const body = (await res.json().catch(() => ({}))) as MyMemoryResponse;
  const out = body.responseData?.translatedText?.trim();
  // при исчерпанном лимите MyMemory присылает предупреждение вместо перевода
  if (!res.ok || Number(body.responseStatus) !== 200 || !out || /MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID LANGUAGE/i.test(out)) {
    throw new Error(`MyMemory: ${body.responseDetails || out || res.status}`);
  }
  return decodeEntities(out);
}

async function myMemory(text: string, from: Locale, to: Locale) {
  const parts = await Promise.all(chunks(text).map((part) => myMemoryOne(part, from, to)));
  return parts.join(" ");
}

// Язык текста для MyMemory (он сам не определяет): казахские буквы → қазақша, латиница → English
export function guessLanguage(text: string): Locale {
  if (/[әғқңөұүһіӘҒҚҢӨҰҮҺІ]/.test(text)) return "kk";
  if (/[а-яё]/i.test(text)) return "ru";
  return /[a-z]/i.test(text) ? "en" : "ru";
}

// ---------- общее ----------

// Перевести текст с языка `from` на остальные два языка.
// from = null — язык определяется автоматически (так бот понимает, на каком языке написали название).
// Возвращает null, если перевод выключен или не удался.
export async function translateText(
  text: string,
  from: Locale | null,
): Promise<{ from: Locale; translations: Translations } | null> {
  const source = text.trim();
  if (provider === "off" || !source) return null;
  try {
    let lang = from;
    const translations: Translations = {};
    if (provider === "google") {
      if (!lang) {
        // Сначала переводим на русский — заодно узнаём язык оригинала
        const first = await google(source, "ru");
        lang = first.detected;
        if (lang !== "ru") translations.ru = first.text;
      }
      const targets = LOCALES.filter((l) => l !== lang && !(l in translations));
      const results = await Promise.all(targets.map((l) => google(source, l, lang!)));
      targets.forEach((l, i) => (translations[l] = results[i].text));
    } else {
      lang ??= guessLanguage(source);
      const targets = LOCALES.filter((l) => l !== lang);
      const results = await Promise.all(targets.map((l) => myMemory(source, lang!, l)));
      targets.forEach((l, i) => (translations[l] = results[i]));
    }
    return { from: lang, translations };
  } catch (e) {
    console.error("Автоперевод:", e);
    return null;
  }
}
