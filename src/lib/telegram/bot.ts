import "server-only";
import { formatPrice, formatWeight, SHORT_NAME } from "@/data/menu";
import { adminDictionaries, type AdminDictionary } from "@/i18n/admin";
import { botDictionaries, PICK_LANGUAGE, type BotDictionary } from "@/i18n/bot";
import { LOCALES, LOCALE_LABELS, isLocale, tr, type Locale } from "@/i18n/config";
import { asRole, assignableRoles, canEditMenu, canManageRole, canManageStaff, fullName, type Role } from "../roles";
import { normalizePhone } from "../staff-admin";
import { supabaseAdmin } from "../supabase";
import { guessLanguage, translateText, type Translations } from "../translate";
import * as menu from "../services/menu-service";
import * as staffSvc from "../services/staff-service";
import { activeOrders, getOrderRow, removeOrderLine, setOrderStatus } from "../services/order-service";
import type { Actor, Result } from "../services/types";
import {
  answerCallback,
  downloadFile,
  editMessage,
  escapeHtml,
  sendMessage,
  sendWelcomeSticker,
  type InlineButton,
  type InlineKeyboard,
} from "./api";
import { dishNames, orderKeyboard, orderText, sendOrderCard } from "./notify";

// Telegram-бот для сотрудников. Те же права, что и на сайте:
// владелец и администратор — меню и сотрудники, официант — заказы и наличие блюд.
// Навигация — кнопками под сообщениями; когда нужно что-то ввести (цену, название, фото),
// бот запоминает это в staff.tg_state и ждёт следующего сообщения.
// После каждого изменения бот явно подтверждает его: строкой «✅ …» над обновлённой
// карточкой и всплывающим уведомлением.

// ---------- типы Telegram ----------

type TgUser = { id: number; first_name?: string; language_code?: string };
type TgPhoto = { file_id: string; width: number; height: number; file_size?: number };
type TgMessage = {
  message_id: number;
  chat: { id: number; type: string };
  from?: TgUser;
  text?: string;
  contact?: { phone_number: string; user_id?: number };
  photo?: TgPhoto[];
};
type TgCallback = { id: string; from: TgUser; data?: string; message?: { message_id: number; chat: { id: number } } };
export type Update = { message?: TgMessage; callback_query?: TgCallback };

// Что бот ждёт от сотрудника
type InputState =
  | { k: "price" | "weight" | "photo"; id: string }
  | { k: "dishText"; id: string; f: string }
  | { k: "catText"; id: string; f: string }
  | { k: "newDishName"; cat: string }
  | { k: "newDishPrice"; cat: string; name?: string; names?: Record<string, string>; filled?: Translations }
  | { k: "newCat" }
  | { k: "newNames"; target: "cat" | "dish"; cat?: string; names: Record<string, string>; filled: Translations; missing: Locale[] }
  | { k: "invName" }
  | { k: "invLastName"; name: string }
  | { k: "invPhone"; name: string; last_name: string }
  | { k: "invRole"; name: string; last_name: string; phone: string };

type StaffRow = {
  user_id: string;
  name: string;
  last_name: string | null;
  role: string;
  owner_since: string | null;
  phone: string | null;
  tg_lang: string | null;
  tg_notify: boolean;
  tg_state: InputState | null;
};

type Ctx = {
  chatId: number;
  staff: StaffRow;
  role: Role;
  lang: Locale;
  b: BotDictionary;
  t: AdminDictionary;
  actor: Actor;
  toast?: string; // всплывающее подтверждение после нажатия кнопки
};

const STAFF_COLUMNS = "user_id, name, last_name, role, owner_since, phone, tg_lang, tg_notify, tg_state";
const LANG_FIELD: Record<Locale, string> = { kk: "_kk", ru: "", en: "_en" };

// ---------- общие помощники ----------

function guessLang(code?: string): Locale {
  const c = (code ?? "").slice(0, 2);
  return c === "kk" || c === "en" ? c : "ru";
}

function makeCtx(chatId: number, staff: StaffRow): Ctx {
  const lang: Locale = isLocale(staff.tg_lang) ? staff.tg_lang : "ru";
  const role = asRole(staff.role);
  const t = adminDictionaries[lang];
  return { chatId, staff, role, lang, b: botDictionaries[lang], t, actor: { userId: staff.user_id, name: fullName(staff), role, ownerSince: staff.owner_since, t } };
}

async function staffByChat(chatId: number): Promise<StaffRow | null> {
  const { data } = await supabaseAdmin().from("staff").select(STAFF_COLUMNS).eq("telegram_chat_id", chatId).maybeSingle();
  return (data as StaffRow) ?? null;
}

async function setState(ctx: Ctx, state: InputState | null) {
  ctx.staff.tg_state = state;
  await supabaseAdmin().from("staff").update({ tg_state: state }).eq("user_id", ctx.staff.user_id);
}

const local = (row: { name: string; name_kk?: string | null; name_en?: string | null }, lang: Locale) =>
  (lang === "kk" ? row.name_kk : lang === "en" ? row.name_en : null) || row.name;

const btn = (text: string, data: string): InlineButton => ({ text, callback_data: data.slice(0, 64) });
const cancelKb = (ctx: Ctx): InlineKeyboard => ({ inline_keyboard: [[btn(ctx.b.common.cancel, "x")]] });
const place = (lang: Locale) => tr(SHORT_NAME, lang);

function mainKeyboard(ctx: Ctx) {
  const k = ctx.b.kb;
  return {
    keyboard: [[{ text: k.orders }, { text: k.menu }], canManageStaff(ctx.role) ? [{ text: k.staff }, { text: k.settings }] : [{ text: k.settings }]],
    resize_keyboard: true,
    is_persistent: true,
  };
}

const languageKeyboard = (): InlineKeyboard => ({ inline_keyboard: [LOCALES.map((l) => btn(LOCALE_LABELS[l].full, `L:${l}`))] });

// Показать экран: если пришли с кнопки — меняем то же сообщение, иначе отправляем новое.
// notice — строка-подтверждение над содержимым («✅ Цена изменена…»)
async function show(ctx: Ctx, msgId: number | undefined, text: string, kb: InlineKeyboard, notice?: string) {
  // первая строка подтверждения — жирным, остальные (автоперевод) — обычным текстом
  const [head, ...rest] = (notice ?? "").split("\n");
  const body = notice ? `<b>${head}</b>${rest.length ? `\n${rest.join("\n")}` : ""}\n\n${text}` : text;
  if (msgId) await editMessage(ctx.chatId, msgId, body, kb);
  else await sendMessage(ctx.chatId, body, kb);
}

async function report<T>(ctx: Ctx, result: Result<T>): Promise<T | null> {
  if (result.ok) return result.data;
  await sendMessage(ctx.chatId, `⚠️ ${escapeHtml(result.error)}`);
  return null;
}

// Приветствие с объяснением, что можно делать с этой ролью
async function sendWelcome(ctx: Ctx) {
  const { b } = ctx;
  const text = [
    b.start.welcome(escapeHtml(ctx.staff.name || ""), place(ctx.lang), ctx.t.roles[ctx.role]),
    "",
    b.start.can,
    ...b.start.abilities[ctx.role],
    "",
    b.start.buttonsBelow,
  ].join("\n");
  await sendMessage(ctx.chatId, text, mainKeyboard(ctx));
}

// ---------- точка входа ----------

export async function handleUpdate(update: Update) {
  if (update.callback_query) return handleCallback(update.callback_query);
  if (update.message) return handleMessage(update.message);
}

// ---------- подключение ----------

async function pendingLang(chatId: number): Promise<Locale | null> {
  const { data } = await supabaseAdmin().from("telegram_pending").select("lang").eq("chat_id", chatId).maybeSingle();
  return isLocale(data?.lang) ? data.lang : null;
}

// Привязать Telegram к сотруднику. Возвращает его данные для дальнейших сообщений.
async function linkChat(userId: string, chatId: number, lang: Locale | null): Promise<StaffRow | null> {
  const db = supabaseAdmin();
  await db.from("staff").update({ telegram_chat_id: null }).eq("telegram_chat_id", chatId); // один Telegram — один сотрудник
  const { data: current } = await db.from("staff").select("tg_lang").eq("user_id", userId).single();
  await db
    .from("staff")
    .update({
      telegram_chat_id: chatId,
      tg_lang: lang ?? current?.tg_lang ?? "ru",
      tg_link_token: null,
      tg_link_expires: null,
      tg_state: null,
    })
    .eq("user_id", userId);
  await db.from("telegram_pending").delete().eq("chat_id", chatId);
  return staffByChat(chatId);
}

async function sendIntro(chatId: number, lang: Locale) {
  const b = botDictionaries[lang];
  await sendMessage(chatId, b.start.intro(place(lang)), {
    keyboard: [[{ text: b.start.shareButton, request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  });
}

// ---------- сообщения ----------

async function handleMessage(msg: TgMessage) {
  const chatId = msg.chat.id;
  const guess = guessLang(msg.from?.language_code);
  if (msg.chat.type !== "private") {
    await sendMessage(chatId, botDictionaries[guess].start.privateOnly);
    return;
  }
  const text = msg.text?.trim() ?? "";

  // /start [код из панели]: стикер → (подключение по коду) → выбор языка
  if (text.startsWith("/start")) {
    await sendWelcomeSticker(chatId);
    const token = text.split(/\s+/)[1];
    if (token) {
      const { data } = await supabaseAdmin()
        .from("staff")
        .select("user_id, tg_link_expires")
        .eq("tg_link_token", token)
        .maybeSingle();
      if (data?.tg_link_expires && new Date(data.tg_link_expires).getTime() > Date.now()) {
        await linkChat(data.user_id, chatId, await pendingLang(chatId));
      } else {
        await sendMessage(chatId, botDictionaries[guess].start.badLink);
      }
    }
    const staff = await staffByChat(chatId);
    if (staff) await setState(makeCtx(chatId, staff), null);
    await sendMessage(chatId, PICK_LANGUAGE, languageKeyboard());
    return;
  }

  // Поделился номером
  if (msg.contact) {
    const lang = (await pendingLang(chatId)) ?? guess;
    const b = botDictionaries[lang];
    if (msg.contact.user_id !== msg.from?.id) return void (await sendMessage(chatId, b.start.foreignContact));
    const phone = normalizePhone(msg.contact.phone_number);
    const { data } = phone ? await supabaseAdmin().from("staff").select("user_id").eq("phone", phone).maybeSingle() : { data: null };
    if (!data) return void (await sendMessage(chatId, b.start.notFound, { remove_keyboard: true }));
    const staff = await linkChat(data.user_id, chatId, lang);
    if (staff) await sendWelcome(makeCtx(chatId, staff));
    return;
  }

  const staff = await staffByChat(chatId);
  if (!staff) {
    // Ещё не подключён: сначала язык, потом объяснение, как подключиться
    const lang = await pendingLang(chatId);
    if (lang) return sendIntro(chatId, lang);
    return void (await sendMessage(chatId, PICK_LANGUAGE, languageKeyboard()));
  }
  const ctx = makeCtx(chatId, staff);

  // Кнопки нижней клавиатуры (на любом из трёх языков)
  const action = mainAction(text);
  if (action) {
    if (ctx.staff.tg_state) await setState(ctx, null);
    if (action === "orders") return showOrders(ctx);
    if (action === "menu") return showCategories(ctx);
    if (action === "staff") return showStaff(ctx);
    return showSettings(ctx);
  }
  if (text === "/orders") return showOrders(ctx);
  if (text === "/menu") return showCategories(ctx);

  if (ctx.staff.tg_state) return handleInput(ctx, msg);
  await sendMessage(chatId, ctx.b.common.unknown, mainKeyboard(ctx));
}

function mainAction(text: string): "orders" | "menu" | "staff" | "settings" | null {
  for (const l of LOCALES) {
    const k = botDictionaries[l].kb;
    if (text === k.orders) return "orders";
    if (text === k.menu) return "menu";
    if (text === k.staff) return "staff";
    if (text === k.settings) return "settings";
  }
  return null;
}

// ---------- ввод данных ----------

async function handleInput(ctx: Ctx, msg: TgMessage) {
  const state = ctx.staff.tg_state!;
  const { b } = ctx;
  const text = msg.text?.trim() ?? "";

  if (state.k === "photo") {
    const photo = msg.photo?.filter((p) => (p.file_size ?? 0) <= 3 * 1024 * 1024).at(-1);
    if (!photo) return void (await sendMessage(ctx.chatId, b.prompt.needPhoto, cancelKb(ctx)));
    const bytes = await downloadFile(photo.file_id);
    if (!bytes) return void (await sendMessage(ctx.chatId, b.prompt.needPhoto, cancelKb(ctx)));
    const dish = await report(ctx, await menu.setDishPhoto(ctx.actor, state.id, bytes, "image/jpeg"));
    await setState(ctx, null);
    if (dish) await showDish(ctx, dish.id, undefined, b.done.photo);
    return;
  }

  if (!text) return void (await sendMessage(ctx.chatId, b.prompt.needText, cancelKb(ctx)));
  const clear = text === "-";

  switch (state.k) {
    case "price": {
      const price = Number(text.replace(/[\s₸]/g, ""));
      if (!Number.isInteger(price) || price < 0) return void (await sendMessage(ctx.chatId, b.prompt.notNumber, cancelKb(ctx)));
      const before = await menu.getDish(state.id);
      if (!(await report(ctx, await menu.updateDish(ctx.actor, state.id, { price })))) return;
      await setState(ctx, null);
      return showDish(ctx, state.id, undefined, b.done.price(before ? formatPrice(before.price) : "—", formatPrice(price)));
    }
    case "weight": {
      const dish = await report(ctx, await menu.updateDish(ctx.actor, state.id, { weight: clear ? "" : text }));
      if (!dish) return;
      await setState(ctx, null);
      return showDish(ctx, state.id, undefined, b.done.weight(dish.weight ? escapeHtml(dish.weight) : null));
    }
    case "dishText": {
      const dish = await report(ctx, await menu.updateDish(ctx.actor, state.id, { [state.f]: clear ? "" : text }));
      if (!dish) return;
      await setState(ctx, null);
      const lang = langOfField(state.f);
      const isName = state.f.startsWith("name");
      const value = (dish as unknown as Record<string, string | null>)[state.f] || null;
      const notice = isName
        ? b.done.name(LOCALE_LABELS[lang].full, value ? escapeHtml(value) : null)
        : b.done.description(LOCALE_LABELS[lang].full, value ? "ok" : null);
      // Пустые соседние языки заполняем автопереводом
      const base = isName ? "name" : "description";
      const filled = value ? await fillMissing(ctx, dish as unknown as Record<string, unknown>, base, lang, value, (changes) => menu.updateDish(ctx.actor, dish.id, changes), isName ? 80 : 300) : {};
      const auto = autoNotice(ctx, filled, (l) => `m:${isName ? "nl" : "dl"}:${dish.id}:${l}`);
      return showDish(ctx, state.id, undefined, notice + auto.text, auto.rows);
    }
    case "catText": {
      const cat = await report(ctx, await menu.updateCategory(ctx.actor, state.id, { [state.f]: clear ? "" : text }));
      if (!cat) return;
      await setState(ctx, null);
      const lang = langOfField(state.f);
      const value = (cat as unknown as Record<string, string | null>)[state.f] || null;
      const filled = value ? await fillMissing(ctx, cat as unknown as Record<string, unknown>, "name", lang, value, (changes) => menu.updateCategory(ctx.actor, cat.id, changes), 40) : {};
      const auto = autoNotice(ctx, filled, (l) => `m:crl:${cat.id}:${l}`);
      return showCategory(ctx, state.id, undefined, b.done.name(LOCALE_LABELS[lang].full, value ? escapeHtml(value) : null) + auto.text, auto.rows);
    }
    // Название нужно на всех трёх языках: пишут на любом, остальные переводим;
    // если перевод не удался — спрашиваем недостающие языки по очереди
    case "newCat": {
      const { names, filled } = await namesFrom(text, 40);
      return afterNames(ctx, { target: "cat", names, filled });
    }
    case "newDishName": {
      const { names, filled } = await namesFrom(text, 80);
      return afterNames(ctx, { target: "dish", cat: state.cat, names, filled });
    }
    case "newNames": {
      const [lang, ...rest] = state.missing;
      const names = { ...state.names, ["name" + LANG_FIELD[lang]]: text.slice(0, state.target === "cat" ? 40 : 80) };
      return afterNames(ctx, { target: state.target, cat: state.cat, names, filled: state.filled, missing: rest });
    }
    case "newDishPrice": {
      const price = Number(text.replace(/[\s₸]/g, ""));
      if (!Number.isInteger(price) || price < 0) return void (await sendMessage(ctx.chatId, b.prompt.notNumber, cancelKb(ctx)));
      const names = state.names ?? { name: state.name ?? "" };
      const dish = await report(ctx, await menu.createDish(ctx.actor, { ...names, price, category_id: state.cat }));
      await setState(ctx, null);
      if (!dish) return;
      const auto = autoNotice(ctx, state.filled ?? {}, (l) => `m:nl:${dish.id}:${l}`);
      return showDish(ctx, dish.id, undefined, b.done.dishCreated(escapeHtml(local(dish, ctx.lang))) + auto.text, auto.rows);
    }
    case "invName":
      await setState(ctx, { k: "invLastName", name: text });
      return void (await sendMessage(ctx.chatId, b.staff.askLastName, cancelKb(ctx)));
    case "invLastName":
      await setState(ctx, { k: "invPhone", name: state.name, last_name: clear ? "" : text });
      return void (await sendMessage(ctx.chatId, b.staff.askPhone, cancelKb(ctx)));
    case "invPhone": {
      const roles = assignableRoles(ctx.role);
      if (roles.length === 1) return finishInvite(ctx, { ...state, phone: text, role: roles[0] });
      await setState(ctx, { k: "invRole", name: state.name, last_name: state.last_name, phone: text });
      return void (await sendMessage(ctx.chatId, b.staff.askRole, {
        inline_keyboard: [...roles.map((r) => [btn(ctx.t.roles[r], `s:ir:${r}`)]), [btn(b.common.cancel, "x")]],
      }));
    }
    case "invRole":
      return void (await sendMessage(ctx.chatId, b.staff.askRole, cancelKb(ctx)));
  }
}

// Все три названия есть? Категорию создаём, для блюда спрашиваем цену. Нет — спрашиваем недостающее.
async function afterNames(
  ctx: Ctx,
  s: { target: "cat" | "dish"; cat?: string; names: Record<string, string>; filled: Translations; missing?: Locale[] },
) {
  const { b } = ctx;
  const missing = s.missing ?? LOCALES.filter((l) => !s.names["name" + LANG_FIELD[l]]?.trim());
  if (missing.length) {
    await setState(ctx, { k: "newNames", target: s.target, cat: s.cat, names: s.names, filled: s.filled, missing });
    return void (await sendMessage(ctx.chatId, b.prompt.missingName(LOCALE_LABELS[missing[0]].full), cancelKb(ctx)));
  }
  if (s.target === "dish") {
    await setState(ctx, { k: "newDishPrice", cat: s.cat!, names: s.names, filled: s.filled });
    return void (await sendMessage(ctx.chatId, b.prompt.newDishPrice, cancelKb(ctx)));
  }
  const cat = await report(ctx, await menu.createCategory(ctx.actor, s.names));
  if (!cat) return;
  await setState(ctx, null);
  const auto = autoNotice(ctx, s.filled, (l) => `m:crl:${cat.id}:${l}`);
  return showCategory(ctx, cat.id, undefined, b.done.categoryCreated(escapeHtml(local(cat, ctx.lang))) + auto.text, auto.rows);
}

// ---------- автоперевод ----------

// Новое название на любом языке → поля name / name_kk / name_en
async function namesFrom(text: string, max: number): Promise<{ names: Record<string, string>; filled: Translations }> {
  const res = await translateText(text, null);
  if (!res) return { names: { ["name" + LANG_FIELD[guessLanguage(text)]]: text.slice(0, max) }, filled: {} };
  const names: Record<string, string> = { ["name" + LANG_FIELD[res.from]]: text.slice(0, max) };
  for (const [l, v] of Object.entries(res.translations) as [Locale, string][]) if (v) names["name" + LANG_FIELD[l]] = v.slice(0, max);
  return { names, filled: res.translations };
}

// После правки на одном языке заполняем пустые поля на других языках
async function fillMissing(
  ctx: Ctx,
  row: Record<string, unknown>,
  base: "name" | "description",
  from: Locale,
  text: string,
  save: (changes: Record<string, string>) => Promise<Result<unknown>>,
  max: number,
): Promise<Translations> {
  const empty = LOCALES.filter((l) => l !== from && !String(row[base + LANG_FIELD[l]] ?? "").trim());
  if (!empty.length) return {};
  const res = await translateText(text, from);
  if (!res) return {};
  const changes: Record<string, string> = {};
  const filled: Translations = {};
  for (const l of empty) {
    const v = res.translations[l]?.slice(0, max);
    if (v) changes[base + LANG_FIELD[l]] = filled[l] = v;
  }
  if (!Object.keys(changes).length || !(await save(changes)).ok) return {};
  return filled;
}

// Строки «✨ Автоперевод — проверьте: …» и кнопки «✏️ Исправить: Қазақша»
function autoNotice(ctx: Ctx, filled: Translations, callback: (l: Locale) => string): { text: string; rows: InlineButton[][] } {
  const langs = LOCALES.filter((l) => filled[l]);
  if (!langs.length) return { text: "", rows: [] };
  const lines = langs.map((l) => `${LOCALE_LABELS[l].full}: «${escapeHtml(filled[l]!)}»`);
  return {
    text: `\n${ctx.b.auto.title}\n${lines.join("\n")}`,
    rows: [langs.map((l) => btn(ctx.b.auto.fix(LOCALE_LABELS[l].full), callback(l)))],
  };
}

function langOfField(field: string): Locale {
  return field.endsWith("_kk") ? "kk" : field.endsWith("_en") ? "en" : "ru";
}

async function finishInvite(ctx: Ctx, data: { name: string; last_name: string; phone: string; role: Role }) {
  const invite = await report(ctx, await staffSvc.inviteStaff(ctx.actor, data));
  if (!invite) {
    // Неверная почта или телефон — начнём заново, чтобы не путаться
    await setState(ctx, { k: "invName" });
    return void (await sendMessage(ctx.chatId, ctx.b.staff.askName, cancelKb(ctx)));
  }
  await setState(ctx, null);
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
  await sendMessage(ctx.chatId, ctx.b.staff.invited(escapeHtml(fullName(invite)), `${site}/admin?code=${invite.code}`, invite.code));
}

// ---------- кнопки под сообщениями ----------

async function handleCallback(cb: TgCallback) {
  const chatId = cb.message?.chat.id ?? cb.from.id;
  const msgId = cb.message?.message_id;
  const data = cb.data ?? "";
  const [scope, action, a, c] = data.split(":");

  // Выбор языка — доступен и до подключения
  if (scope === "L" && isLocale(action)) return chooseLanguage(cb, chatId, msgId, action);

  const staff = await staffByChat(chatId);
  if (!staff) {
    await answerCallback(cb.id, botDictionaries[(await pendingLang(chatId)) ?? guessLang(cb.from.language_code)].start.removed, true);
    return;
  }
  const ctx = makeCtx(chatId, staff);

  try {
    if (scope === "x") {
      await setState(ctx, null);
      ctx.toast = ctx.b.common.cancelled;
      if (msgId) await editMessage(chatId, msgId, ctx.b.common.cancelled);
      return;
    }
    if (scope === "o") await orderAction(ctx, msgId, action, a);
    else if (scope === "m") await menuAction(ctx, msgId, action, a, c);
    else if (scope === "s") await staffAction(ctx, msgId, action, a, data);
    else if (scope === "set") await settingsAction(ctx, msgId, action, a);
  } finally {
    await answerCallback(cb.id, ctx.toast);
  }
}

async function chooseLanguage(cb: TgCallback, chatId: number, msgId: number | undefined, lang: Locale) {
  const db = supabaseAdmin();
  const staff = await staffByChat(chatId);
  const label = botDictionaries[lang].done.language;
  await answerCallback(cb.id, label);
  if (msgId) await editMessage(chatId, msgId, label);
  if (staff) {
    await db.from("staff").update({ tg_lang: lang }).eq("user_id", staff.user_id);
    return sendWelcome(makeCtx(chatId, { ...staff, tg_lang: lang }));
  }
  await db.from("telegram_pending").upsert({ chat_id: chatId, lang }, { onConflict: "chat_id" });
  await sendIntro(chatId, lang);
}

// ---------- заказы ----------

async function showOrders(ctx: Ctx) {
  const orders = await activeOrders();
  if (!orders.length) return void (await sendMessage(ctx.chatId, ctx.b.orders.none, mainKeyboard(ctx)));
  await sendMessage(ctx.chatId, ctx.b.orders.header(orders.length));
  const names = await dishNames();
  for (const order of orders) await sendOrderCard(ctx.chatId, ctx.lang, order, names);
}

async function orderAction(ctx: Ctx, msgId: number | undefined, id: string, action: string) {
  const order = await getOrderRow(id);
  if (!order || !msgId) return;
  const names = await dishNames();
  const t = ctx.b.orders;
  if (action === "ask") {
    if (order.status !== "new" && order.status !== "cooking") return editMessage(ctx.chatId, msgId, orderText(order, ctx.lang, names), orderKeyboard(order, ctx.lang));
    return editMessage(ctx.chatId, msgId, `${orderText(order, ctx.lang, names)}\n\n<b>${t.confirmCancel(order.number)}</b>`, {
      inline_keyboard: [[btn(t.yesCancel, `o:${id}:cancelled`), btn(t.keep, `o:${id}:keep`)]],
    });
  }
  if (action === "keep") return editMessage(ctx.chatId, msgId, orderText(order, ctx.lang, names), orderKeyboard(order, ctx.lang));

  // «Чего-то нет в наличии» — показываем позиции заказа кнопками
  if (action === "rm") {
    if (order.status !== "new" && order.status !== "cooking") return editMessage(ctx.chatId, msgId, orderText(order, ctx.lang, names), orderKeyboard(order, ctx.lang));
    const rows = order.lines
      .map((l, i) => ({ l, i }))
      .filter(({ l }) => !l.removed)
      .map(({ l, i }) => [btn(`🚫 ${l.qty}× ${local(names[l.id] ?? { name: l.name }, ctx.lang)}`, `o:${id}:r${i}`)]);
    return editMessage(ctx.chatId, msgId, `${orderText(order, ctx.lang, names)}\n\n<b>${t.chooseLine}</b>`, {
      inline_keyboard: [...rows, [btn(t.back, `o:${id}:keep`)]],
    });
  }
  if (/^r\d+$/.test(action)) {
    const line = order.lines[Number(action.slice(1))];
    const updated = await report(ctx, await removeOrderLine(ctx.actor, id, Number(action.slice(1))));
    if (!updated) return;
    ctx.toast = t.lineRemoved(line ? local(names[line.id] ?? { name: line.name }, ctx.lang) : "");
    return editMessage(ctx.chatId, msgId, orderText(updated, ctx.lang, names), orderKeyboard(updated, ctx.lang));
  }

  const updated = await report(ctx, await setOrderStatus(ctx.actor, id, action));
  if (!updated) return;
  ctx.toast = ctx.b.done.order(updated.number, t.status[updated.status]);
  // setOrderStatus уже обновил карточку у всех; на случай, если эта карточка не записана — обновим и её
  await editMessage(ctx.chatId, msgId, orderText(updated, ctx.lang, names), orderKeyboard(updated, ctx.lang));
}

// ---------- меню ----------

async function showCategories(ctx: Ctx, msgId?: number, notice?: string) {
  const res = await menu.listMenu();
  if (!res.ok) return void (await report(ctx, res));
  const { categories, items } = res.data;
  const rows: InlineButton[][] = [];
  for (let i = 0; i < categories.length; i += 2) {
    rows.push(
      categories.slice(i, i + 2).map((c) => {
        const n = items.filter((d) => d.category_id === c.id).length;
        const off = items.some((d) => d.category_id === c.id && !d.available) ? " ⛔" : "";
        return btn(`${local(c, ctx.lang)} (${n})${off}`, `m:c:${c.id}`);
      }),
    );
  }
  if (canEditMenu(ctx.role)) rows.push([btn(ctx.b.menu.addCategory, "m:nc")]);
  const text = categories.length ? ctx.b.menu.title : `${ctx.b.menu.title}\n\n${ctx.b.menu.empty}`;
  await show(ctx, msgId, canEditMenu(ctx.role) ? text : `${text}\n${ctx.b.menu.waiterHint}`, { inline_keyboard: rows }, notice);
}

async function showCategory(ctx: Ctx, catId: string, msgId?: number, notice?: string, extra: InlineButton[][] = []) {
  const res = await menu.listMenu();
  if (!res.ok) return void (await report(ctx, res));
  const cat = res.data.categories.find((c) => c.id === catId);
  if (!cat) return showCategories(ctx, msgId, notice);
  const dishes = res.data.items.filter((d) => d.category_id === catId);
  const { b } = ctx;
  const rows: InlineButton[][] = [...extra, ...dishes.map((d) => [btn(`${d.available ? "✅" : "⛔"} ${local(d, ctx.lang)} · ${formatPrice(d.price)}`, `m:d:${d.id}`)])];
  if (canEditMenu(ctx.role)) {
    rows.push([btn(b.menu.addDish, `m:nd:${catId}`)]);
    rows.push([btn(b.menu.rename, `m:cr:${catId}`)]);
    if (!dishes.length) rows.push([btn(b.menu.deleteCategory, `m:cdel:${catId}`)]);
  }
  rows.push([btn(b.menu.toCategories, "m:cats")]);
  const names = [cat.name_kk, cat.name, cat.name_en].filter(Boolean).map((s) => escapeHtml(s!)).join(" · ");
  const text = `${b.menu.category(escapeHtml(local(cat, ctx.lang)), `${names}\n${ctx.t.menu.dishes(dishes.length)}`)}${dishes.length ? "" : `\n\n${b.menu.noDishes}`}`;
  await show(ctx, msgId, text, { inline_keyboard: rows }, notice);
}

function dishText(ctx: Ctx, d: menu.DishRow) {
  const { b } = ctx;
  const none = `<i>${b.menu.noTranslation}</i>`;
  const desc = (ctx.lang === "kk" ? d.description_kk : ctx.lang === "en" ? d.description_en : null) || d.description;
  return [
    `${d.emoji} <b>${escapeHtml(local(d, ctx.lang))}</b>`,
    "",
    `Қазақша: ${d.name_kk ? escapeHtml(d.name_kk) : none}`,
    `Русский: ${escapeHtml(d.name)}`,
    `English: ${d.name_en ? escapeHtml(d.name_en) : none}`,
    "",
    `📝 ${desc ? escapeHtml(desc) : `<i>${b.menu.noDescription}</i>`}`,
    `💰 ${formatPrice(d.price)}${d.weight ? ` · ${escapeHtml(formatWeight(d.weight, ctx.lang))}` : ""}`,
    d.available ? b.menu.available : b.menu.unavailable,
    ...(d.image_url ? [b.menu.photoYes] : []),
  ].join("\n");
}

async function showDish(ctx: Ctx, id: string, msgId?: number, notice?: string, extra: InlineButton[][] = []) {
  const d = await menu.getDish(id);
  if (!d) return showCategories(ctx, msgId, notice);
  const { b } = ctx;
  const rows: InlineButton[][] = [...extra, [btn(d.available ? b.menu.markOut : b.menu.markIn, `m:av:${id}`)]];
  if (canEditMenu(ctx.role)) {
    rows.push([btn(b.menu.price, `m:p:${id}`), btn(b.menu.weight, `m:w:${id}`)]);
    rows.push([btn(b.menu.name, `m:n:${id}`), btn(b.menu.description, `m:ds:${id}`)]);
    rows.push(d.image_url ? [btn(b.menu.photo, `m:ph:${id}`), btn(b.menu.removePhoto, `m:rp:${id}`)] : [btn(b.menu.photo, `m:ph:${id}`)]);
    rows.push([btn(b.menu.move, `m:mv:${id}`), btn(b.menu.delete, `m:del:${id}`)]);
  }
  rows.push([btn(b.common.back, `m:c:${d.category_id}`)]);
  await show(ctx, msgId, dishText(ctx, d), { inline_keyboard: rows }, notice);
}

// Выбор языка для названия / описания: Қазақша → Русский → English
function langButtons(prefix: string) {
  return LOCALES.map((l) => btn(LOCALE_LABELS[l].full, `${prefix}:${l}`));
}

async function prompt(ctx: Ctx, state: InputState, text: string) {
  await setState(ctx, state);
  await sendMessage(ctx.chatId, text, cancelKb(ctx));
}

async function menuAction(ctx: Ctx, msgId: number | undefined, action: string, a?: string, c?: string) {
  const { b } = ctx;
  switch (action) {
    case "cats":
      return showCategories(ctx, msgId);
    case "c":
      return showCategory(ctx, a!, msgId);
    case "d":
      return showDish(ctx, a!, msgId);
    case "av": {
      const d = await menu.getDish(a!);
      if (!d) return;
      const updated = await report(ctx, await menu.updateDish(ctx.actor, d.id, { available: !d.available }));
      if (!updated) return;
      const notice = updated.available ? b.done.available : b.done.unavailable;
      ctx.toast = notice;
      return showDish(ctx, d.id, msgId, notice);
    }
  }

  // Дальше — только администратор и владелец (сервисы всё равно проверят ещё раз)
  if (!canEditMenu(ctx.role)) return void (await sendMessage(ctx.chatId, `⚠️ ${escapeHtml(ctx.t.errors.adminOnly)}`));

  switch (action) {
    case "p": {
      const d = await menu.getDish(a!);
      return d && prompt(ctx, { k: "price", id: d.id }, b.prompt.price(formatPrice(d.price)));
    }
    case "w":
      return prompt(ctx, { k: "weight", id: a! }, `${b.prompt.weight}\n${b.common.clearHint}`);
    case "n":
      return show(ctx, msgId, b.menu.chooseLang(b.menu.whatName), { inline_keyboard: [langButtons(`m:nl:${a}`), [btn(b.common.back, `m:d:${a}`)]] });
    case "ds":
      return show(ctx, msgId, b.menu.chooseLang(b.menu.whatDescription), { inline_keyboard: [langButtons(`m:dl:${a}`), [btn(b.common.back, `m:d:${a}`)]] });
    case "nl":
    case "dl": {
      const d = await menu.getDish(a!);
      if (!d || !isLocale(c)) return;
      const f = (action === "nl" ? "name" : "description") + LANG_FIELD[c];
      const current = (d as unknown as Record<string, string | null>)[f];
      const text = (action === "nl" ? b.prompt.name : b.prompt.description)(LOCALE_LABELS[c].full, current ? escapeHtml(current) : "—");
      return prompt(ctx, { k: "dishText", id: d.id, f }, action === "nl" ? text : `${text}\n${b.common.clearHint}`);
    }
    case "ph":
      return prompt(ctx, { k: "photo", id: a! }, b.prompt.photo);
    case "rp":
      if (await report(ctx, await menu.removeDishPhoto(ctx.actor, a!))) {
        ctx.toast = b.done.photoRemoved;
        return showDish(ctx, a!, msgId, b.done.photoRemoved);
      }
      return;
    case "mv": {
      const res = await menu.listMenu();
      if (!res.ok) return;
      return show(ctx, msgId, b.menu.chooseCategory, {
        inline_keyboard: [...res.data.categories.map((cat) => [btn(local(cat, ctx.lang), `m:mt:${a}:${cat.id}`)]), [btn(b.common.back, `m:d:${a}`)]],
      });
    }
    case "mt": {
      if (!(await report(ctx, await menu.updateDish(ctx.actor, a!, { category_id: c })))) return;
      const cat = await menu.getCategory(c!);
      const notice = b.done.moved(escapeHtml(cat ? local(cat, ctx.lang) : ""));
      ctx.toast = notice;
      return showDish(ctx, a!, msgId, notice);
    }
    case "del": {
      const d = await menu.getDish(a!);
      if (!d) return;
      return show(ctx, msgId, b.menu.confirmDelete(escapeHtml(local(d, ctx.lang))), {
        inline_keyboard: [[btn(b.menu.yesDelete, `m:delok:${a}`), btn(b.common.no, `m:d:${a}`)]],
      });
    }
    case "delok": {
      const d = await menu.getDish(a!);
      if (d && (await report(ctx, await menu.deleteDish(ctx.actor, d.id)))) {
        const notice = b.done.dishDeleted(escapeHtml(local(d, ctx.lang)));
        ctx.toast = notice;
        return showCategory(ctx, d.category_id, msgId, notice);
      }
      return;
    }
    case "nd": {
      const cat = await menu.getCategory(a!);
      return cat && prompt(ctx, { k: "newDishName", cat: cat.id }, b.prompt.newDishName(escapeHtml(local(cat, ctx.lang))));
    }
    case "nc":
      return prompt(ctx, { k: "newCat" }, b.prompt.newCategory);
    case "cr":
      return show(ctx, msgId, b.menu.chooseLang(b.menu.whatName), { inline_keyboard: [langButtons(`m:crl:${a}`), [btn(b.common.back, `m:c:${a}`)]] });
    case "crl": {
      const cat = await menu.getCategory(a!);
      if (!cat || !isLocale(c)) return;
      const f = "name" + LANG_FIELD[c];
      const current = (cat as unknown as Record<string, string | null>)[f];
      const text = b.prompt.name(LOCALE_LABELS[c].full, current ? escapeHtml(current) : "—");
      return prompt(ctx, { k: "catText", id: cat.id, f }, text);
    }
    case "cdel": {
      const cat = await menu.getCategory(a!);
      if (!cat) return;
      return show(ctx, msgId, b.menu.confirmDeleteCategory(escapeHtml(local(cat, ctx.lang))), {
        inline_keyboard: [[btn(b.menu.yesDelete, `m:cdelok:${a}`), btn(b.common.no, `m:c:${a}`)]],
      });
    }
    case "cdelok": {
      const cat = await menu.getCategory(a!);
      if (cat && (await report(ctx, await menu.deleteCategory(ctx.actor, cat.id)))) {
        const notice = b.done.categoryDeleted(escapeHtml(local(cat, ctx.lang)));
        ctx.toast = notice;
        return showCategories(ctx, msgId, notice);
      }
      return;
    }
  }
}

// ---------- сотрудники ----------

const ROLE_ICON: Record<Role, string> = { owner: "👑", admin: "🛠", waiter: "🧑‍🍳" };

function fmtPhone(d: string | null) {
  return d && d.length === 11 ? `+${d[0]} ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9)}` : (d ?? "");
}

const who = (m: staffSvc.Member) => m.full_name || m.email || fmtPhone(m.phone);

async function showStaff(ctx: Ctx, msgId?: number, notice?: string) {
  const res = await staffSvc.listStaff(ctx.actor);
  if (!res.ok) return void (await report(ctx, res));
  const { b, t } = ctx;
  const order: Record<Role, number> = { owner: 0, admin: 1, waiter: 2 };
  const team = [...res.data.staff].sort((x, y) => order[x.role] - order[y.role]);
  const lines = [b.staff.title, ""];
  for (const m of team) {
    const self = m.user_id === ctx.staff.user_id ? ` (${b.staff.you})` : "";
    lines.push(`${ROLE_ICON[m.role]} <b>${escapeHtml(who(m))}</b>${self} — ${t.roles[m.role]}${m.telegram_linked ? " · 📱" : ""}`);
    if (m.phone) lines.push(`    ${fmtPhone(m.phone)}`);
  }
  if (res.data.invites.length) {
    lines.push("", b.staff.pending);
    for (const i of res.data.invites) {
      const status = i.locked ? ` · ${t.staff.locked}` : i.expired ? ` · ${t.staff.expired}` : i.code ? ` · ${b.staff.code(i.code)}` : "";
      lines.push(`• ${escapeHtml(fullName(i) || fmtPhone(i.phone))} — ${t.roles[i.role]} · ${fmtPhone(i.phone)}${status}`);
    }
  }
  const manageable = team.filter((m) => m.can_manage);
  if (manageable.length) lines.push("", `<i>${b.staff.hint}</i>`);
  const rows: InlineButton[][] = manageable.map((m) => [btn(b.staff.member(who(m)), `s:m:${m.user_id}`)]);
  for (const i of res.data.invites) {
    if (canManageRole(ctx.role, i.role)) rows.push([btn(b.staff.cancelInvite(fullName(i) || fmtPhone(i.phone)), `s:ci:${i.phone}`)]);
  }
  rows.push([btn(b.staff.invite, "s:inv")]);
  await show(ctx, msgId, lines.join("\n"), { inline_keyboard: rows }, notice);
}

async function showMember(ctx: Ctx, userId: string, msgId?: number, notice?: string) {
  const m = await staffSvc.getMember(userId);
  if (!m) return showStaff(ctx, msgId, notice);
  const { b, t } = ctx;
  const manage = staffSvc.canManage(ctx.actor, m);
  const text = [
    `${ROLE_ICON[m.role]} <b>${escapeHtml(who(m))}</b> — ${t.roles[m.role]}`,
    m.phone ? `📞 ${fmtPhone(m.phone)}` : "",
    m.telegram_linked ? `📱 ${b.staff.tg}` : "",
    !manage && m.role === "owner" && m.user_id !== ctx.staff.user_id ? b.staff.senior : "",
  ]
    .filter(Boolean)
    .join("\n");
  const rows: InlineButton[][] = [];
  if (manage && ctx.role === "owner") {
    for (const r of assignableRoles(ctx.role)) if (r !== m.role) rows.push([btn(b.staff.makeRole(t.roles[r]), `s:role:${m.user_id}:${r}`)]);
  }
  if (manage) {
    rows.push([btn(b.staff.tempPassword, `s:pw:${m.user_id}`)]);
    rows.push([btn(b.staff.remove, `s:rm:${m.user_id}`)]);
  }
  rows.push([btn(b.common.back, "s:list")]);
  await show(ctx, msgId, text, { inline_keyboard: rows }, notice);
}

async function staffAction(ctx: Ctx, msgId: number | undefined, action: string, a: string | undefined, raw: string) {
  const { b, t } = ctx;
  if (!canManageStaff(ctx.role)) return void (await sendMessage(ctx.chatId, `⚠️ ${escapeHtml(t.errors.noAccess)}`));
  switch (action) {
    case "list":
      return showStaff(ctx, msgId);
    case "m":
      return showMember(ctx, a!, msgId);
    case "role": {
      const m = await report(ctx, await staffSvc.changeRole(ctx.actor, a!, raw.split(":")[3]));
      if (!m) return;
      const notice = b.staff.roleChanged(escapeHtml(who(m)), t.roles[m.role]);
      ctx.toast = notice;
      return showMember(ctx, a!, msgId, notice);
    }
    case "rm": {
      const m = await staffSvc.getMember(a!);
      if (!m) return;
      return show(ctx, msgId, b.staff.confirmRemove(escapeHtml(who(m))), {
        inline_keyboard: [[btn(b.staff.yesRemove, `s:rmok:${a}`), btn(b.common.no, `s:m:${a}`)]],
      });
    }
    case "rmok": {
      const m = await report(ctx, await staffSvc.removeMember(ctx.actor, a!));
      if (!m) return;
      const notice = b.staff.removed(escapeHtml(who(m)));
      ctx.toast = notice;
      return showStaff(ctx, msgId, notice);
    }
    case "pw": {
      const m = await staffSvc.getMember(a!);
      if (!m) return;
      return show(ctx, msgId, b.staff.confirmTempPassword(escapeHtml(who(m))), {
        inline_keyboard: [[btn(b.staff.yesTempPassword, `s:pwok:${a}`), btn(b.common.no, `s:m:${a}`)]],
      });
    }
    case "pwok": {
      const res = await report(ctx, await staffSvc.resetMemberPassword(ctx.actor, a!));
      if (!res) return;
      await showMember(ctx, a!, msgId);
      // пароль — отдельным сообщением, чтобы его было удобно скопировать
      return void (await sendMessage(ctx.chatId, b.staff.tempPasswordDone(escapeHtml(who(res.member)), res.password)));
    }
    case "ci": {
      if (!(await report(ctx, await staffSvc.cancelInvite(ctx.actor, a)))) return;
      ctx.toast = b.staff.inviteCancelled;
      return showStaff(ctx, msgId, b.staff.inviteCancelled);
    }
    case "inv":
      return prompt(ctx, { k: "invName" }, b.staff.askName);
    case "ir": {
      const state = ctx.staff.tg_state;
      if (state?.k !== "invRole") return void (await sendMessage(ctx.chatId, b.common.stale));
      if (msgId) await editMessage(ctx.chatId, msgId, `${b.staff.askRole} ${t.roles[asRole(a)]}`);
      return finishInvite(ctx, { name: state.name, last_name: state.last_name, phone: state.phone, role: asRole(a) });
    }
  }
}

// ---------- настройки ----------

async function showSettings(ctx: Ctx, msgId?: number, notice?: string) {
  const { b } = ctx;
  await show(
    ctx,
    msgId,
    b.settings.title(ctx.t.roles[ctx.role], ctx.staff.tg_notify),
    {
      inline_keyboard: [
        LOCALES.map((l) => btn(`${l === ctx.lang ? "✓ " : ""}${LOCALE_LABELS[l].full}`, `set:lang:${l}`)),
        [btn(ctx.staff.tg_notify ? b.settings.notifyOff : b.settings.notifyOn, "set:notify")],
        [btn(b.settings.help, "set:help")],
        [btn(b.settings.unlink, "set:unlink")],
      ],
    },
    notice,
  );
}

async function settingsAction(ctx: Ctx, msgId: number | undefined, action: string, a?: string) {
  const db = supabaseAdmin();
  switch (action) {
    case "lang":
      if (!isLocale(a)) return;
      if (a === ctx.lang) return showSettings(ctx, msgId);
      return changeLanguage(ctx, msgId, a);
    case "notify": {
      const value = !ctx.staff.tg_notify;
      await db.from("staff").update({ tg_notify: value }).eq("user_id", ctx.staff.user_id);
      const notice = value ? ctx.b.done.notifyOn : ctx.b.done.notifyOff;
      ctx.toast = notice;
      return showSettings({ ...ctx, staff: { ...ctx.staff, tg_notify: value } }, msgId, notice);
    }
    case "help":
      return sendWelcome(ctx);
    case "unlink":
      return show(ctx, msgId, ctx.b.settings.confirmUnlink, {
        inline_keyboard: [[btn(ctx.b.settings.unlinkYes, "set:unlinkok")], [btn(ctx.b.settings.unlinkNo, "set:show")]],
      });
    case "unlinkok":
      await db.from("staff").update({ telegram_chat_id: null, tg_state: null }).eq("user_id", ctx.staff.user_id);
      if (msgId) await editMessage(ctx.chatId, msgId, ctx.b.settings.unlinked);
      await sendMessage(ctx.chatId, "👋", { remove_keyboard: true });
      return;
    case "show":
      return showSettings(ctx, msgId);
  }
}

// Смена языка из настроек
async function changeLanguage(ctx: Ctx, msgId: number | undefined, lang: Locale) {
  await supabaseAdmin().from("staff").update({ tg_lang: lang }).eq("user_id", ctx.staff.user_id);
  const next = makeCtx(ctx.chatId, { ...ctx.staff, tg_lang: lang });
  ctx.toast = next.b.done.language;
  await sendMessage(ctx.chatId, next.b.done.language, mainKeyboard(next)); // новая нижняя клавиатура на этом языке
  return showSettings(next, msgId);
}
