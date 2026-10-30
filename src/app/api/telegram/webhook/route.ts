import { handleUpdate, type Update } from "@/lib/telegram/bot";
import { isTelegramConfigured } from "@/lib/telegram/api";

// Сюда Telegram присылает сообщения боту (webhook).
// Проверяем секрет из заголовка, чтобы чужие запросы не могли управлять ботом.
export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!isTelegramConfigured || !secret) return new Response("Bot is not configured", { status: 503 });
  if (request.headers.get("x-telegram-bot-api-secret-token") !== secret) return new Response("Forbidden", { status: 403 });

  let update: Update;
  try {
    update = await request.json();
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  try {
    await handleUpdate(update);
  } catch (e) {
    // Отвечаем 200 в любом случае: иначе Telegram будет повторять то же сообщение
    console.error("Telegram update failed:", e);
  }
  return Response.json({ ok: true });
}
