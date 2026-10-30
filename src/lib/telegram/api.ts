import "server-only";

// Мини-клиент Telegram Bot API (без сторонних библиотек).

const token = process.env.TELEGRAM_BOT_TOKEN;
// Адрес API можно подменить только для автотестов
const base = process.env.TELEGRAM_API_BASE || "https://api.telegram.org";

export const isTelegramConfigured = Boolean(token);

export type InlineButton = { text: string; callback_data?: string; url?: string };
export type InlineKeyboard = { inline_keyboard: InlineButton[][] };
export type ReplyKeyboard = {
  keyboard: { text: string; request_contact?: boolean }[][];
  resize_keyboard?: boolean;
  is_persistent?: boolean;
  one_time_keyboard?: boolean;
};
export type Markup = InlineKeyboard | ReplyKeyboard | { remove_keyboard: true };

export async function tg<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T | null> {
  if (!token) return null;
  try {
    const res = await fetch(`${base}/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    const body = (await res.json()) as { ok: boolean; result?: T; description?: string };
    if (!body.ok) {
      // «message is not modified» — не ошибка: текст и кнопки уже такие
      if (!body.description?.includes("message is not modified")) console.error(`Telegram ${method}:`, body.description);
      return null;
    }
    return body.result ?? null;
  } catch (e) {
    console.error(`Telegram ${method}:`, e);
    return null;
  }
}

export function sendMessage(chatId: number, text: string, markup?: Markup) {
  return tg<{ message_id: number }>("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(markup ? { reply_markup: markup } : {}),
  });
}

export function editMessage(chatId: number, messageId: number, text: string, markup?: InlineKeyboard) {
  return tg("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    reply_markup: markup ?? { inline_keyboard: [] },
  });
}

export function answerCallback(id: string, text?: string, alert = false) {
  return tg("answerCallbackQuery", { callback_query_id: id, ...(text ? { text, show_alert: alert } : {}) });
}

// Скачать файл (фото), присланный в бот
export async function downloadFile(fileId: string): Promise<ArrayBuffer | null> {
  const file = await tg<{ file_path?: string }>("getFile", { file_id: fileId });
  if (!file?.file_path) return null;
  const res = await fetch(`${base}/file/bot${token}/${file.file_path}`);
  return res.ok ? res.arrayBuffer() : null;
}

let usernameCache: string | null = null;
export async function botUsername(): Promise<string | null> {
  if (usernameCache) return usernameCache;
  const me = await tg<{ username: string }>("getMe");
  usernameCache = me?.username ?? null;
  return usernameCache;
}

export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Приветственный стикер. Стикер берём из публичного набора по его имени —
// так file_id гарантированно подходит именно этому боту.
// Набор можно поменять в .env.local: TELEGRAM_WELCOME_STICKERS=ИмяНабора (имя — из ссылки t.me/addstickers/ИмяНабора)
let stickerCache: string | null | undefined;
async function welcomeStickerId(): Promise<string | null> {
  if (stickerCache !== undefined) return stickerCache;
  const set = await tg<{ stickers: { file_id: string; emoji?: string }[] }>("getStickerSet", {
    name: process.env.TELEGRAM_WELCOME_STICKERS || "UtyaDuck",
  });
  const stickers = set?.stickers ?? [];
  const hello = stickers.find((s) => s.emoji && ["👋", "😊", "🥰", "😁", "🤗"].includes(s.emoji)) ?? stickers[0];
  stickerCache = hello?.file_id ?? null;
  return stickerCache;
}

export async function sendWelcomeSticker(chatId: number) {
  const id = await welcomeStickerId();
  // Если набор недоступен — отправляем большой анимированный эмодзи
  if (!id || !(await tg("sendSticker", { chat_id: chatId, sticker: id }))) await tg("sendMessage", { chat_id: chatId, text: "👋" });
}
