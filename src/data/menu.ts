import type { Locale, Localized } from "@/i18n/config";

// Общие типы и запасное меню.
// Настоящее меню хранится в Supabase (таблицы categories и menu_items).
// Список ниже используется, только пока Supabase не подключён,
// и из него же сгенерированы переводы в supabase/schema.sql.

export type MenuItem = {
  id: string;
  categoryId: string;
  name: Localized;
  description: Localized;
  price: number; // в тенге
  weight?: string | null;
  emoji: string;
  imageUrl?: string | null;
  available: boolean;
};

export type Category = {
  id: string;
  name: Localized;
};

export type Menu = { categories: Category[]; items: MenuItem[] };

// Название заведения — на сайте, во вкладке браузера и в Telegram-боте
// Сколько порций одного блюда можно заказать за раз (проверяется и в корзине, и на сервере)
export const MAX_QTY = 99;

// Ссылки внизу страницы меню (Instagram и 2ГИС). Чтобы убрать ссылку — оставьте пустые кавычки "".
export const LINKS = {
  instagram: "https://www.instagram.com/kochevnik.kafee",
  map: "https://2gis.kz/semey/geo/70000001102837055",
};

export const CAFE_NAME: Localized = {
  ru: "Кемпинг «Кочевники»",
  kk: "«Кочевники» кемпингі",
  en: "Kochevniki Camping",
};
// Короткое название — для текстов бота
export const SHORT_NAME: Localized = { ru: "Кочевники", kk: "Кочевники", en: "Kochevniki" };

export const fallbackMenu: Menu = {
  categories: [
    { id: "breakfast", name: { ru: "Завтраки", kk: "Таңғы ас", en: "Breakfast" } },
    { id: "salads", name: { ru: "Салаты", kk: "Салаттар", en: "Salads" } },
    { id: "hot", name: { ru: "Горячее", kk: "Ыстық тағамдар", en: "Main courses" } },
    { id: "desserts", name: { ru: "Десерты", kk: "Десерттер", en: "Desserts" } },
    { id: "drinks", name: { ru: "Напитки", kk: "Сусындар", en: "Drinks" } },
  ],
  items: [
    {
      id: "b1", categoryId: "breakfast", price: 2200, weight: "250 г", emoji: "🥞", available: true,
      name: { ru: "Сырники со сметаной", kk: "Қаймақпен сырниктер", en: "Syrniki with sour cream" },
      description: { ru: "Три сырника, сметана и ягодный соус", kk: "Үш сырник, қаймақ және жидек соусы", en: "Three cottage cheese pancakes, sour cream and berry sauce" },
    },
    {
      id: "b2", categoryId: "breakfast", price: 1900, weight: "280 г", emoji: "🍳", available: true,
      name: { ru: "Омлет с овощами", kk: "Көкөніс қосылған омлет", en: "Vegetable omelette" },
      description: { ru: "Три яйца, томаты, перец, зелень, тост", kk: "Үш жұмыртқа, қызанақ, бұрыш, көк шөп, тост", en: "Three eggs, tomatoes, peppers, herbs, toast" },
    },
    {
      id: "b3", categoryId: "breakfast", price: 1500, weight: "300 г", emoji: "🥣", available: true,
      name: { ru: "Овсяная каша", kk: "Сұлы ботқасы", en: "Oatmeal" },
      description: { ru: "На молоке, с бананом и мёдом", kk: "Сүтке пісірілген, банан және бал қосылған", en: "Cooked with milk, with banana and honey" },
    },
    {
      id: "s1", categoryId: "salads", price: 2900, weight: "260 г", emoji: "🥗", available: true,
      name: { ru: "Цезарь с курицей", kk: "Тауық етімен «Цезарь»", en: "Chicken Caesar" },
      description: { ru: "Романо, курица гриль, пармезан, гренки", kk: "Романо, грильдегі тауық еті, пармезан, гренкалар", en: "Romaine, grilled chicken, parmesan, croutons" },
    },
    {
      id: "s2", categoryId: "salads", price: 2500, weight: "250 г", emoji: "🫒", available: true,
      name: { ru: "Греческий", kk: "Грек салаты", en: "Greek salad" },
      description: { ru: "Свежие овощи, фета, маслины, орегано", kk: "Балғын көкөністер, фета, зәйтүн, орегано", en: "Fresh vegetables, feta, olives, oregano" },
    },
    {
      id: "s3", categoryId: "salads", price: 3400, weight: "240 г", emoji: "🥩", available: false,
      name: { ru: "Тёплый салат с говядиной", kk: "Сиыр етімен жылы салат", en: "Warm beef salad" },
      description: { ru: "Говядина, баклажан, кунжутный соус", kk: "Сиыр еті, баклажан, күнжіт соусы", en: "Beef, eggplant, sesame dressing" },
    },
    {
      id: "h1", categoryId: "hot", price: 2800, weight: "400 г", emoji: "🍜", available: true,
      name: { ru: "Лагман", kk: "Лағман", en: "Lagman" },
      description: { ru: "Домашняя лапша, говядина, овощи", kk: "Үй кеспесі, сиыр еті, көкөністер", en: "Hand-pulled noodles, beef, vegetables" },
    },
    {
      id: "h2", categoryId: "hot", price: 3200, weight: "350 г", emoji: "🍛", available: true,
      name: { ru: "Плов", kk: "Палау", en: "Plov" },
      description: { ru: "Рис, баранина, морковь, нут", kk: "Күріш, қой еті, сәбіз, ноқат", en: "Rice, lamb, carrots, chickpeas" },
    },
    {
      id: "h3", categoryId: "hot", price: 3100, weight: "320 г", emoji: "🍝", available: true,
      name: { ru: "Паста карбонара", kk: "Карбонара пастасы", en: "Pasta carbonara" },
      description: { ru: "Спагетти, бекон, сливочный соус, пармезан", kk: "Спагетти, бекон, кілегей соусы, пармезан", en: "Spaghetti, bacon, cream sauce, parmesan" },
    },
    {
      id: "h4", categoryId: "hot", price: 2600, weight: "5 шт", emoji: "🥟", available: true,
      name: { ru: "Манты", kk: "Манты", en: "Manti" },
      description: { ru: "5 штук, с тыквой и мясом", kk: "5 дана, асқабақ пен ет салынған", en: "5 dumplings with pumpkin and meat" },
    },
    {
      id: "d1", categoryId: "desserts", price: 1900, weight: "150 г", emoji: "🍰", available: true,
      name: { ru: "Чизкейк", kk: "Чизкейк", en: "Cheesecake" },
      description: { ru: "Классический нью-йорк", kk: "Классикалық «Нью-Йорк»", en: "Classic New York style" },
    },
    {
      id: "d2", categoryId: "desserts", price: 1700, weight: "160 г", emoji: "🍯", available: true,
      name: { ru: "Медовик", kk: "Балды торт", en: "Honey cake" },
      description: { ru: "Домашний, со сметанным кремом", kk: "Үйде пісірілген, қаймақ кремімен", en: "Homemade, with sour cream frosting" },
    },
    {
      id: "dr1", categoryId: "drinks", price: 1200, emoji: "☕", available: true,
      name: { ru: "Капучино", kk: "Капучино", en: "Cappuccino" },
      description: { ru: "300 мл", kk: "300 мл", en: "300 ml" },
    },
    {
      id: "dr2", categoryId: "drinks", price: 1400, emoji: "🫖", available: true,
      name: { ru: "Чай с чабрецом", kk: "Жебіршөп қосылған шай", en: "Thyme tea" },
      description: { ru: "Чайник 600 мл", kk: "Шәйнек, 600 мл", en: "Teapot, 600 ml" },
    },
    {
      id: "dr3", categoryId: "drinks", price: 1600, emoji: "🍹", available: true,
      name: { ru: "Лимонад облепиховый", kk: "Шырғанақ лимонады", en: "Sea buckthorn lemonade" },
      description: { ru: "500 мл", kk: "500 мл", en: "500 ml" },
    },
    {
      id: "dr4", categoryId: "drinks", price: 1800, emoji: "🍊", available: true,
      name: { ru: "Свежевыжатый апельсин", kk: "Жаңа сығылған апельсин шырыны", en: "Fresh orange juice" },
      description: { ru: "300 мл", kk: "300 мл", en: "300 ml" },
    },
  ],
};

export function formatPrice(value: number) {
  return value.toLocaleString("ru-RU").replace(/,/g, " ") + " ₸";
}

// «250 г» / «5 шт» -> единицы на нужном языке
export function formatWeight(weight: string, locale: Locale) {
  if (locale === "ru") return weight;
  const units: Record<string, Record<Exclude<Locale, "ru">, string>> = {
    "г": { kk: "г", en: "g" },
    "кг": { kk: "кг", en: "kg" },
    "мл": { kk: "мл", en: "ml" },
    "л": { kk: "л", en: "l" },
    "шт": { kk: "дана", en: "pcs" },
  };
  return weight.replace(/(\d)\s*(кг|г|мл|л|шт)\.?(?=\s|$)/g, (_, d: string, u: string) => `${d} ${units[u][locale]}`);
}
