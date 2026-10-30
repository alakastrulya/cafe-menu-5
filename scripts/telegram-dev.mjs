// Бот на своём компьютере (без публичного адреса): забирает сообщения у Telegram
// и передаёт их в локальный сайт. Запуск: npm run dev — в одном терминале,
// npm run bot:dev — во втором.
try {
  process.loadEnvFile(".env.local");
} catch {}

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const site = process.env.BOT_DEV_SITE || "http://localhost:3000";
const api = (process.env.TELEGRAM_API_BASE || "https://api.telegram.org") + `/bot${token}`;

if (!token || !secret) {
  console.error("Заполните TELEGRAM_BOT_TOKEN и TELEGRAM_WEBHOOK_SECRET в .env.local");
  process.exit(1);
}

const call = async (method, params = {}) => {
  const res = await fetch(`${api}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(params) });
  return res.json();
};

// Пока работает этот скрипт, webhook должен быть выключен
await call("deleteWebhook");
const me = await call("getMe");
console.log(`Бот @${me.result?.username} слушает сообщения и передаёт их на ${site} (Ctrl+C — остановить)`);

let offset = 0;
for (;;) {
  try {
    const { result = [] } = await call("getUpdates", { offset, timeout: 25, allowed_updates: ["message", "callback_query"] });
    for (const update of result) {
      offset = update.update_id + 1;
      const res = await fetch(`${site}/api/telegram/webhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-telegram-bot-api-secret-token": secret },
        body: JSON.stringify(update),
      });
      if (!res.ok) console.error("Сайт ответил", res.status, await res.text());
    }
  } catch (e) {
    console.error("Ошибка связи, пробую снова…", e.message);
    await new Promise((r) => setTimeout(r, 3000));
  }
}
