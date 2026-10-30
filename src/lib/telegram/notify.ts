import "server-only";
import { formatPrice } from "@/data/menu";
import { botDictionaries } from "@/i18n/bot";
import { INTL_LOCALE, isLocale, type Locale } from "@/i18n/config";
import { supabaseAdmin } from "../supabase";
import type { OrderRow } from "../services/order-service";
import { editMessage, escapeHtml, isTelegramConfigured, sendMessage, type InlineKeyboard } from "./api";

// Сообщения о заказах в Telegram: уведомление о новом заказе всем подключённым
// сотрудникам и обновление этих сообщений, когда кто-то меняет статус.

type DishNames = Record<string, { name: string; name_kk: string | null; name_en: string | null }>;

export async function dishNames(): Promise<DishNames> {
  const { data } = await supabaseAdmin().from("menu_items").select("id, name, name_kk, name_en");
  return Object.fromEntries((data ?? []).map((d) => [d.id, d]));
}

function lineName(line: { id: string; name: string }, names: DishNames, lang: Locale) {
  const d = names[line.id];
  if (!d) return line.name;
  return (lang === "kk" ? d.name_kk : lang === "en" ? d.name_en : null) || d.name || line.name;
}

export function orderText(order: OrderRow, lang: Locale, names: DishNames) {
  const t = botDictionaries[lang].orders;
  const time = (iso: string) => new Date(iso).toLocaleTimeString(INTL_LOCALE[lang], { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Almaty" });
  const rows = [
    `<b>${escapeHtml(t.title(order.number, order.table_no))}</b> · ${time(order.created_at)}`,
    t.status[order.status],
    "",
    ...order.lines.map((l) =>
      l.removed
        ? `<s>${l.qty}× ${escapeHtml(lineName(l, names, lang))}</s> — ${t.outOfStock}${l.removed_by ? ` (${escapeHtml(l.removed_by)})` : ""}`
        : `${l.qty}× ${escapeHtml(lineName(l, names, lang))}`,
    ),
  ];
  if (order.comment) rows.push("", `💬 <i>${escapeHtml(order.comment)}</i>`);
  rows.push("", `👤 ${escapeHtml([order.name, order.phone].filter(Boolean).join(" · "))}`, `💰 <b>${formatPrice(order.total)}</b>`);
  // Кто что нажимал — чтобы потом можно было разобраться
  const history = (["cooking", "served", "cancelled"] as const)
    .filter((s) => order[`${s}_by`])
    .map((s) => `${t.status[s]} — ${escapeHtml(order[`${s}_by`]!)}${order[`${s}_at`] ? ` · ${time(order[`${s}_at`]!)}` : ""}`);
  if (history.length) rows.push("", ...history.map((h) => `<i>${h}</i>`));
  return rows.join("\n");
}

// Кнопки: новый → «Готовится» / «Отменить»; готовится → «Подано» / «Отменить»; дальше — без кнопок
export function orderKeyboard(order: OrderRow, lang: Locale): InlineKeyboard {
  const t = botDictionaries[lang].orders;
  const id = order.id;
  const missing = [{ text: t.removeLine, callback_data: `o:${id}:rm` }];
  if (order.status === "new") {
    return { inline_keyboard: [[{ text: t.toCooking, callback_data: `o:${id}:cooking` }, { text: t.cancel, callback_data: `o:${id}:ask` }], missing] };
  }
  if (order.status === "cooking") {
    return { inline_keyboard: [[{ text: t.toServed, callback_data: `o:${id}:served` }, { text: t.cancel, callback_data: `o:${id}:ask` }], missing] };
  }
  return { inline_keyboard: [] };
}

type Recipient = { telegram_chat_id: number; tg_lang: string | null };
const langOf = (r: Recipient): Locale => (isLocale(r.tg_lang) ? r.tg_lang : "ru");

// Отправить карточку заказа в чат и запомнить сообщение, чтобы потом обновлять его
export async function sendOrderCard(chatId: number, lang: Locale, order: OrderRow, names?: DishNames) {
  const msg = await sendMessage(chatId, orderText(order, lang, names ?? (await dishNames())), orderKeyboard(order, lang));
  if (msg) {
    await supabaseAdmin()
      .from("telegram_messages")
      .upsert({ order_id: order.id, chat_id: chatId, message_id: msg.message_id }, { onConflict: "order_id,chat_id" });
  }
}

export async function notifyNewOrder(order: OrderRow) {
  if (!isTelegramConfigured) return;
  const { data } = await supabaseAdmin()
    .from("staff")
    .select("telegram_chat_id, tg_lang")
    .not("telegram_chat_id", "is", null)
    .eq("tg_notify", true);
  const recipients = (data ?? []) as Recipient[];
  if (!recipients.length) return;
  const names = await dishNames();
  await Promise.all(recipients.map((r) => sendOrderCard(r.telegram_chat_id, langOf(r), order, names)));
}

// Статус изменился (на сайте или в боте) — обновляем карточку заказа у всех
export async function syncOrderMessages(order: OrderRow) {
  if (!isTelegramConfigured) return;
  const db = supabaseAdmin();
  const { data: messages } = await db.from("telegram_messages").select("chat_id, message_id").eq("order_id", order.id);
  if (!messages?.length) return;
  const { data: staff } = await db
    .from("staff")
    .select("telegram_chat_id, tg_lang")
    .in("telegram_chat_id", messages.map((m) => m.chat_id));
  const langs = new Map((staff as Recipient[] | null)?.map((s) => [Number(s.telegram_chat_id), langOf(s)]) ?? []);
  const names = await dishNames();
  await Promise.all(
    messages.map((m) => {
      const lang = langs.get(Number(m.chat_id)) ?? "ru";
      return editMessage(Number(m.chat_id), Number(m.message_id), orderText(order, lang, names), orderKeyboard(order, lang));
    }),
  );
}
