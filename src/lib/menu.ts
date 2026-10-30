import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fallbackMenu, type Menu, type MenuItem } from "@/data/menu";
import { tr, type Locale } from "@/i18n/config";
import { isSupabaseConfigured, supabaseAdmin } from "./supabase";

type ItemRow = {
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
};

const ITEM_COLUMNS =
  "id, category_id, name, name_kk, name_en, description, description_kk, description_en, price, weight, emoji, image_url, available";

function toItem(r: ItemRow): MenuItem {
  return {
    id: r.id,
    categoryId: r.category_id,
    name: { ru: r.name, kk: r.name_kk, en: r.name_en },
    description: { ru: r.description, kk: r.description_kk, en: r.description_en },
    price: r.price,
    weight: r.weight,
    emoji: r.emoji,
    imageUrl: r.image_url,
    available: r.available,
  };
}

// Меню кешируется на сервере на пару минут, чтобы страница открывалась
// мгновенно. Новые цены и «нет в наличии» появятся у гостей в течение
// нескольких минут (а после редактора меню — сразу, через тег "menu").
export async function getMenu(): Promise<Menu> {
  "use cache";
  cacheLife("minutes");
  cacheTag("menu");

  if (!isSupabaseConfigured) return fallbackMenu;

  const db = supabaseAdmin();
  const [cats, items] = await Promise.all([
    db.from("categories").select("id, name, name_kk, name_en").order("sort"),
    db
      .from("menu_items")
      .select(ITEM_COLUMNS)
      .order("sort"),
  ]);
  if (cats.error) throw new Error("Не удалось загрузить категории: " + cats.error.message);
  if (items.error) throw new Error("Не удалось загрузить меню: " + items.error.message);

  return {
    categories: (cats.data as { id: string; name: string; name_kk: string | null; name_en: string | null }[]).map(
      (c) => ({ id: c.id, name: { ru: c.name, kk: c.name_kk, en: c.name_en } }),
    ),
    items: (items.data as ItemRow[]).map(toItem),
  };
}

// Для оформления заказа берём свежие цены напрямую, без кеша
export async function getItemsForOrder(ids: string[]): Promise<MenuItem[]> {
  if (!isSupabaseConfigured) return fallbackMenu.items.filter((i) => ids.includes(i.id));
  const { data, error } = await supabaseAdmin()
    .from("menu_items")
    .select(ITEM_COLUMNS)
    .in("id", ids);
  if (error) throw new Error(error.message);
  return (data as ItemRow[]).map(toItem);
}

// Названия блюд в заказе хранятся на русском (как их видит кухня).
// Для гостя подставляем название на его языке по id блюда.
export async function localizeLines<T extends { id: string; name: string }>(lines: T[], locale: Locale): Promise<T[]> {
  if (locale === "ru") return lines;
  const menu = await getMenu();
  const byId = new Map(menu.items.map((i) => [i.id, i]));
  return lines.map((l) => {
    const item = byId.get(l.id);
    return item ? { ...l, name: tr(item.name, locale) } : l;
  });
}
