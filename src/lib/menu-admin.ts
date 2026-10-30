import "server-only";
import { revalidateTag } from "next/cache";
import type { AdminDictionary } from "@/i18n/admin";
import { canEditMenu, type Role } from "./roles";
import { supabaseAdmin } from "./supabase";

// Общая логика редактора меню: проверка полей, фото, сброс кеша.

export const PHOTO_BUCKET = "menu-photos";
export const ITEM_COLUMNS =
  "id, category_id, name, name_kk, name_en, description, description_kk, description_en, price, weight, emoji, image_url, available, sort";

const TEXT_FIELDS = ["name", "name_kk", "name_en", "description", "description_kk", "description_en", "weight", "emoji"] as const;
const ADMIN_FIELDS = [...TEXT_FIELDS, "price", "category_id"] as const;
const MAX_LENGTH: Record<string, number> = { weight: 20, emoji: 8, description: 300, description_kk: 300, description_en: 300 };

type Fail = { error: string; status: number };
const fail = (error: string, status = 400): Fail => ({ error, status });

// Проверяем поля блюда и приводим их к виду для базы.
// creating = true — новое блюдо: название, цена и категория обязательны.
export async function validateItemFields(
  fields: Record<string, unknown>,
  role: Role,
  t: AdminDictionary,
  creating = false,
): Promise<{ values: Record<string, unknown> } | Fail> {
  const values: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(fields)) {
    if (key === "available") {
      if (typeof value !== "boolean") return fail(t.errors.badAvailability);
      values.available = value;
      continue;
    }
    if (!(ADMIN_FIELDS as readonly string[]).includes(key)) return fail(t.errors.fieldLocked(key));
    if (!canEditMenu(role)) return fail(t.errors.adminOnly, 403);

    if (key === "price") {
      const price = Number(value);
      if (!Number.isInteger(price) || price < 0 || price > 10_000_000) return fail(t.errors.badPrice);
      values.price = price;
      continue;
    }
    if (key === "category_id") {
      if (typeof value !== "string") return fail(t.errors.categoryRequired);
      const { data } = await supabaseAdmin().from("categories").select("id").eq("id", value).maybeSingle();
      if (!data) return fail(t.errors.noSuchCategory);
      values.category_id = value;
      continue;
    }

    const text = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
    const max = MAX_LENGTH[key] ?? 80;
    if (text.length > max) return fail(t.errors.tooLong(max));
    if ((key === "name" || key === "name_kk" || key === "name_en") && !text) return fail(t.errors.nameRequired);
    if (key === "emoji") values.emoji = text || "🍽️";
    else if (key === "description") values.description = text; // пустое = без описания
    else values[key] = text || null; // пустой перевод = показываем русский вариант
  }

  if (creating) {
    if (!values.name || !values.name_kk || !values.name_en) return fail(t.errors.nameRequired);
    if (values.price === undefined) return fail(t.errors.priceRequired);
    if (!values.category_id) return fail(t.errors.categoryRequired);
  } else if (Object.keys(values).length === 0) {
    return fail(t.errors.noChanges);
  }
  return { values };
}

// Короткий id для нового блюда, например "hot-k3f9q2"
export function newItemId(categoryId: string) {
  const random = crypto.randomUUID().replace(/-/g, "").slice(0, 6);
  return `${categoryId.slice(0, 12)}-${random}`;
}

// Путь файла в хранилище по его публичной ссылке (чтобы удалить старое фото)
export function photoPathFromUrl(url: string | null | undefined) {
  if (!url) return null;
  const marker = `/object/public/${PHOTO_BUCKET}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length).split("?")[0]);
}

export async function removePhoto(url: string | null | undefined) {
  const path = photoPathFromUrl(url);
  if (!path) return;
  const { error } = await supabaseAdmin().storage.from(PHOTO_BUCKET).remove([path]);
  if (error) console.error("Не удалось удалить старое фото:", error.message);
}

// Гости увидят изменения при следующем открытии меню, без ожидания кеша
export function refreshGuestMenu() {
  revalidateTag("menu", { expire: 0 });
}
