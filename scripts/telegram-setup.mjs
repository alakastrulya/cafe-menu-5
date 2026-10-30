// Подключает бота к опубликованному сайту (один раз после публикации или смены адреса).
// Запуск: npm run bot:setup                         — адрес сайта из NEXT_PUBLIC_SITE_URL в .env.local
//         npm run bot:setup -- https://ваш-сайт.netlify.app — адрес сайта прямо в команде
try {
  process.loadEnvFile(".env.local");
} catch {}

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const site = (process.argv[2] || process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
const api = (process.env.TELEGRAM_API_BASE || "https://api.telegram.org") + `/bot${token}`;

if (!token || !secret || !site.startsWith("https://")) {
  console.error("Нужны TELEGRAM_BOT_TOKEN и TELEGRAM_WEBHOOK_SECRET в .env.local и адрес сайта https://…");
  console.error("Пример: npm run bot:setup -- https://kochevniki.netlify.app");
  process.exit(1);
}

const call = async (method, params = {}) => {
  const res = await fetch(`${api}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(params) });
  const body = await res.json();
  if (!body.ok) throw new Error(`${method}: ${body.description}`);
  return body.result;
};

await call("setWebhook", {
  url: `${site}/api/telegram/webhook`,
  secret_token: secret,
  allowed_updates: ["message", "callback_query"],
  drop_pending_updates: true,
});

const commands = {
  ru: [["start", "Начать / главное меню"], ["orders", "Активные заказы"], ["menu", "Меню"]],
  kk: [["start", "Бастау / басты мәзір"], ["orders", "Белсенді тапсырыстар"], ["menu", "Мәзір"]],
  en: [["start", "Start / main menu"], ["orders", "Active orders"], ["menu", "Menu"]],
};
for (const [lang, list] of Object.entries(commands)) {
  const payload = { commands: list.map(([command, description]) => ({ command, description })) };
  await call("setMyCommands", { ...payload, language_code: lang });
  if (lang === "ru") await call("setMyCommands", payload);
}

const me = await call("getMe");
console.log(`Готово: @${me.username} получает сообщения на ${site}/api/telegram/webhook`);
