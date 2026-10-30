import "server-only";
import { canEditMenu } from "../roles";
import { supabaseAdmin } from "../supabase";
import { ITEM_COLUMNS, PHOTO_BUCKET, newItemId, refreshGuestMenu, removePhoto, validateItemFields } from "../menu-admin";
import { fail, ok, type Actor, type Result } from "./types";

// Все действия с меню — для сайта и для Telegram-бота одинаковые.

export type DishRow = {
  id: string;
  category_id: string;
  name: string;
  name_kk: string | null;
  name_en: string | null;
  description: string;
  description_kk: string | null;
  description_en: string | null;
  price: number;
  weight: string | null;
  emoji: string;
  image_url: string | null;
  available: boolean;
  sort: number;
};
export type CategoryRow = { id: string; name: string; name_kk: string | null; name_en: string | null; sort: number };

const CATEGORY_COLUMNS = "id, name, name_kk, name_en, sort";
const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

const editorOnly = (actor: Actor) => (canEditMenu(actor.role) ? null : fail(actor.t.errors.adminOnly, 403));

export async function listMenu(): Promise<Result<{ categories: CategoryRow[]; items: DishRow[] }>> {
  const db = supabaseAdmin();
  const [cats, items] = await Promise.all([
    db.from("categories").select(CATEGORY_COLUMNS).order("sort").order("id"),
    db.from("menu_items").select(ITEM_COLUMNS).order("sort"),
  ]);
  if (cats.error || items.error) return fail((cats.error ?? items.error)!.message, 500);
  return ok({ categories: cats.data as CategoryRow[], items: items.data as DishRow[] });
}

export async function getDish(id: string): Promise<DishRow | null> {
  const { data } = await supabaseAdmin().from("menu_items").select(ITEM_COLUMNS).eq("id", id).maybeSingle();
  return (data as DishRow) ?? null;
}

export async function getCategory(id: string): Promise<CategoryRow | null> {
  const { data } = await supabaseAdmin().from("categories").select(CATEGORY_COLUMNS).eq("id", id).maybeSingle();
  return (data as CategoryRow) ?? null;
}

// ---------- блюда ----------

export async function createDish(actor: Actor, fields: Record<string, unknown>): Promise<Result<DishRow>> {
  const denied = editorOnly(actor);
  if (denied) return denied;
  const v = await validateItemFields(fields, actor.role, actor.t, true);
  if ("error" in v) return fail(v.error, v.status);

  const db = supabaseAdmin();
  const { data: last } = await db.from("menu_items").select("sort").order("sort", { ascending: false }).limit(1);
  const { data, error } = await db
    .from("menu_items")
    .insert({
      description: "",
      emoji: "🍽️",
      available: true,
      ...v.values,
      id: newItemId(String(v.values.category_id)),
      sort: (last?.[0]?.sort ?? 0) + 1, // новое блюдо — в конец своей категории
    })
    .select(ITEM_COLUMNS)
    .single();
  if (error) return fail(actor.t.errors.saveFailed(error.message), 500);
  refreshGuestMenu();
  return ok(data as DishRow);
}

// Официант может менять только available — это проверяет validateItemFields
export async function updateDish(actor: Actor, id: string, changes: Record<string, unknown>): Promise<Result<DishRow>> {
  const v = await validateItemFields(changes, actor.role, actor.t);
  if ("error" in v) return fail(v.error, v.status);
  const { data, error } = await supabaseAdmin().from("menu_items").update(v.values).eq("id", id).select(ITEM_COLUMNS).maybeSingle();
  if (error) return fail(actor.t.errors.saveFailed(error.message), 500);
  if (!data) return fail(actor.t.errors.dishNotFound, 404);
  refreshGuestMenu();
  return ok(data as DishRow);
}

export async function deleteDish(actor: Actor, id: string): Promise<Result<true>> {
  const denied = editorOnly(actor);
  if (denied) return denied;
  // Старые заказы не пострадают: в них название и цена сохранены отдельно
  const { data, error } = await supabaseAdmin().from("menu_items").delete().eq("id", id).select("id, image_url").maybeSingle();
  if (error) return fail(actor.t.errors.saveFailed(error.message), 500);
  if (!data) return fail(actor.t.errors.dishNotFound, 404);
  await removePhoto(data.image_url);
  refreshGuestMenu();
  return ok(true);
}

export async function setDishPhoto(actor: Actor, id: string, bytes: ArrayBuffer, type: string): Promise<Result<DishRow>> {
  const denied = editorOnly(actor);
  if (denied) return denied;
  const ext = PHOTO_TYPES[type];
  if (!ext) return fail(actor.t.errors.photoType);
  if (bytes.byteLength > MAX_PHOTO_BYTES) return fail(actor.t.errors.photoTooBig);

  const db = supabaseAdmin();
  const { data: item } = await db.from("menu_items").select("id, image_url").eq("id", id).maybeSingle();
  if (!item) return fail(actor.t.errors.dishNotFound, 404);

  // Новое имя файла при каждой загрузке — чтобы телефоны гостей не показывали старое фото из кеша
  const path = `${id}/${Date.now()}.${ext}`;
  const upload = await db.storage.from(PHOTO_BUCKET).upload(path, bytes, { contentType: type, cacheControl: "31536000", upsert: false });
  if (upload.error) return fail(actor.t.errors.uploadFailed(upload.error.message), 500);
  const imageUrl = db.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;

  const { data, error } = await db.from("menu_items").update({ image_url: imageUrl }).eq("id", id).select(ITEM_COLUMNS).single();
  if (error) {
    await db.storage.from(PHOTO_BUCKET).remove([path]);
    return fail(actor.t.errors.saveFailed(error.message), 500);
  }
  await removePhoto(item.image_url);
  refreshGuestMenu();
  return ok(data as DishRow);
}

export async function removeDishPhoto(actor: Actor, id: string): Promise<Result<DishRow>> {
  const denied = editorOnly(actor);
  if (denied) return denied;
  const db = supabaseAdmin();
  const { data: item } = await db.from("menu_items").select("image_url").eq("id", id).maybeSingle();
  if (!item) return fail(actor.t.errors.dishNotFound, 404);
  const { data, error } = await db.from("menu_items").update({ image_url: null }).eq("id", id).select(ITEM_COLUMNS).single();
  if (error) return fail(actor.t.errors.saveFailed(error.message), 500);
  await removePhoto(item.image_url);
  refreshGuestMenu();
  return ok(data as DishRow);
}

// ---------- категории ----------

// Названия обязательны на всех трёх языках
function validateCategoryNames(actor: Actor, input: Record<string, unknown>, creating: boolean): Result<Record<string, string | null>> {
  const values: Record<string, string | null> = {};
  for (const key of ["name", "name_kk", "name_en"]) {
    if (!(key in input)) continue;
    const text = typeof input[key] === "string" ? (input[key] as string).trim().replace(/\s+/g, " ") : "";
    if (text.length > 40) return fail(actor.t.errors.tooLong(40));
    if (!text) return fail(actor.t.errors.nameRequired);
    values[key] = text;
  }
  if (creating && (!values.name || !values.name_kk || !values.name_en)) return fail(actor.t.errors.nameRequired);
  if (Object.keys(values).length === 0) return fail(actor.t.errors.noChanges);
  return ok(values);
}

export async function createCategory(actor: Actor, names: Record<string, unknown>): Promise<Result<CategoryRow>> {
  const denied = editorOnly(actor);
  if (denied) return denied;
  const v = validateCategoryNames(actor, names, true);
  if (!v.ok) return v;

  const db = supabaseAdmin();
  const { data: existing } = await db.from("categories").select("sort");
  const sort = Math.max(-1, ...(existing ?? []).map((c) => c.sort as number)) + 1;
  const id = "cat-" + crypto.randomUUID().replace(/-/g, "").slice(0, 6);
  const { data, error } = await db.from("categories").insert({ ...v.data, id, sort }).select(CATEGORY_COLUMNS).single();
  if (error) return fail(actor.t.errors.saveFailed(error.message), 500);
  refreshGuestMenu();
  return ok(data as CategoryRow);
}

export async function updateCategory(actor: Actor, id: string, names: Record<string, unknown>): Promise<Result<CategoryRow>> {
  const denied = editorOnly(actor);
  if (denied) return denied;
  const v = validateCategoryNames(actor, names, false);
  if (!v.ok) return v;
  const { data, error } = await supabaseAdmin().from("categories").update(v.data).eq("id", id).select(CATEGORY_COLUMNS).maybeSingle();
  if (error) return fail(actor.t.errors.saveFailed(error.message), 500);
  if (!data) return fail(actor.t.errors.categoryNotFound, 404);
  refreshGuestMenu();
  return ok(data as CategoryRow);
}

// Переставляем категорию на одну позицию и заново нумеруем порядок
export async function moveCategory(actor: Actor, id: string, dir: "up" | "down"): Promise<Result<CategoryRow[]>> {
  const denied = editorOnly(actor);
  if (denied) return denied;
  const db = supabaseAdmin();
  const { data, error } = await db.from("categories").select(CATEGORY_COLUMNS).order("sort").order("id");
  if (error) return fail(error.message, 500);
  const list = data as CategoryRow[];
  const from = list.findIndex((c) => c.id === id);
  if (from === -1) return fail(actor.t.errors.categoryNotFound, 404);
  const to = dir === "up" ? from - 1 : from + 1;
  if (to < 0 || to >= list.length) return ok(list);

  const [moved] = list.splice(from, 1);
  list.splice(to, 0, moved);
  for (const [i, c] of list.entries()) {
    if (c.sort === i) continue;
    const res = await db.from("categories").update({ sort: i }).eq("id", c.id);
    if (res.error) return fail(actor.t.errors.saveFailed(res.error.message), 500);
    c.sort = i;
  }
  refreshGuestMenu();
  return ok(list);
}

// Новый порядок категорий целиком (перетаскивание в панели): ids — все категории в нужном порядке
export async function reorderCategories(actor: Actor, ids: unknown): Promise<Result<CategoryRow[]>> {
  const denied = editorOnly(actor);
  if (denied) return denied;
  const db = supabaseAdmin();
  const { data, error } = await db.from("categories").select(CATEGORY_COLUMNS).order("sort").order("id");
  if (error) return fail(error.message, 500);
  const list = data as CategoryRow[];
  const order = Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [];
  if (order.length !== list.length || new Set(order).size !== list.length || !list.every((c) => order.includes(c.id))) {
    return fail(actor.t.errors.badRequest);
  }
  const next = order.map((id, i) => ({ ...list.find((c) => c.id === id)!, sort: i }));
  for (const c of next) {
    if (list.find((x) => x.id === c.id)!.sort === c.sort) continue;
    const res = await db.from("categories").update({ sort: c.sort }).eq("id", c.id);
    if (res.error) return fail(actor.t.errors.saveFailed(res.error.message), 500);
  }
  refreshGuestMenu();
  return ok(next);
}

// Удаляем только пустую категорию, чтобы случайно не потерять блюда
export async function deleteCategory(actor: Actor, id: string): Promise<Result<true>> {
  const denied = editorOnly(actor);
  if (denied) return denied;
  const db = supabaseAdmin();
  const { count } = await db.from("menu_items").select("id", { count: "exact", head: true }).eq("category_id", id);
  if (count) return fail(actor.t.errors.categoryNotEmpty(count), 409);
  const { data, error } = await db.from("categories").delete().eq("id", id).select("id").maybeSingle();
  if (error) return fail(actor.t.errors.saveFailed(error.message), 500);
  if (!data) return fail(actor.t.errors.categoryNotFound, 404);
  refreshGuestMenu();
  return ok(true);
}
