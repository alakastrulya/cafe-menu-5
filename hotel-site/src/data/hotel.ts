import type { Localized } from "@/i18n/config";

// ─────────────────────────────────────────────────────────────────────────────
// ВСЕ ДАННЫЕ ГОСТИНИЦЫ — В ЭТОМ ФАЙЛЕ.
// Строки с пометкой «ЗАГЛУШКА» замените настоящими данными, когда их даст компания.
// Казахский и английский можно не заполнять — тогда покажется русский текст.
//
// Почему данные лежат в файле, а не в базе (Supabase, как у кафе):
// номера и цены меняются редко, а без базы сайт не хранит ничего о гостях
// и не зависит от зарубежного сервера. Подробно — в README, раздел «Почему так».
// ─────────────────────────────────────────────────────────────────────────────

export const HOTEL_NAME: Localized = {
  ru: "Гостиница «Название»", // ЗАГЛУШКА
  kk: "«Атауы» қонақүйі", // ЗАГЛУШКА
  en: "“Name” Hotel", // ЗАГЛУШКА
};

export const HOTEL_TAGLINE: Localized = {
  ru: "Уютные номера рядом с природой", // ЗАГЛУШКА
  kk: "Табиғат аясындағы жайлы бөлмелер", // ЗАГЛУШКА
  en: "Cozy rooms close to nature", // ЗАГЛУШКА
};

export const HOTEL_ABOUT: Localized = {
  ru: "Здесь будет короткий рассказ о гостинице: где она находится, чем отличается и кому подойдёт.", // ЗАГЛУШКА
  kk: "Мұнда қонақүй туралы қысқаша мәтін болады: қайда орналасқаны, ерекшелігі және кімге лайық екені.", // ЗАГЛУШКА
  en: "A short story about the hotel goes here: where it is, what makes it special and who it suits.", // ЗАГЛУШКА
};

export const CONTACTS = {
  // Номер для звонка: в формате, который увидит гость
  phoneDisplay: "+7 (700) 000-00-00", // ЗАГЛУШКА
  // Тот же номер только цифрами, с 7 в начале: для ссылок tel: и WhatsApp
  phoneDigits: "77000000000", // ЗАГЛУШКА
  // WhatsApp для брони (часто тот же номер). Пусто = кнопка WhatsApp не показывается
  whatsappDigits: "77000000000", // ЗАГЛУШКА
  email: "", // ЗАГЛУШКА: например info@hotel.kz. Пусто = не показываем
  instagram: "", // ЗАГЛУШКА: например https://instagram.com/hotel. Пусто = не показываем
  address: {
    ru: "Алматинская область, адрес уточняется", // ЗАГЛУШКА
    kk: "Алматы облысы, мекенжайы нақтыланады", // ЗАГЛУШКА
    en: "Almaty Region, address to be confirmed", // ЗАГЛУШКА
  } satisfies Localized,
  // Ссылка на место в 2ГИС (Поделиться → Скопировать ссылку). Пусто = не показываем
  map2gis: "", // ЗАГЛУШКА
  checkIn: "14:00", // ЗАГЛУШКА
  checkOut: "12:00", // ЗАГЛУШКА
};

// Кто отвечает за данные гостей (оператор персональных данных) — для страницы
// «Конфиденциальность». Это юрлицо компании, а не разработчик сайта.
export const OPERATOR = {
  name: "ТОО «Название компании»", // ЗАГЛУШКА
  bin: "000000000000", // ЗАГЛУШКА: БИН компании
};

export type Room = {
  id: string;
  name: Localized;
  description: Localized;
  guests: number; // сколько человек помещается
  area?: number; // площадь, м²
  pricePerNight: number; // тенге за ночь
  photo?: string; // путь к фото в папке public, например "/rooms/standard.jpg"
};

export const ROOMS: Room[] = [
  {
    id: "standard",
    name: { ru: "Стандарт", kk: "Стандарт", en: "Standard" },
    description: {
      ru: "Двуспальная кровать, душ, Wi‑Fi.", // ЗАГЛУШКА
      kk: "Екі кісілік төсек, душ, Wi‑Fi.", // ЗАГЛУШКА
      en: "Double bed, shower, Wi‑Fi.", // ЗАГЛУШКА
    },
    guests: 2,
    area: 18,
    pricePerNight: 20000, // ЗАГЛУШКА
  },
  {
    id: "family",
    name: { ru: "Семейный", kk: "Отбасылық", en: "Family" },
    description: {
      ru: "Две комнаты, до четырёх гостей, чайник и холодильник.", // ЗАГЛУШКА
      kk: "Екі бөлме, төрт қонаққа дейін, шәйнек пен тоңазытқыш.", // ЗАГЛУШКА
      en: "Two rooms for up to four guests, kettle and fridge.", // ЗАГЛУШКА
    },
    guests: 4,
    area: 30,
    pricePerNight: 35000, // ЗАГЛУШКА
  },
  {
    id: "lux",
    name: { ru: "Люкс", kk: "Люкс", en: "Suite" },
    description: {
      ru: "Большая кровать, зона отдыха, вид на горы.", // ЗАГЛУШКА
      kk: "Үлкен төсек, демалыс аймағы, тауға көрініс.", // ЗАГЛУШКА
      en: "King-size bed, lounge area, mountain view.", // ЗАГЛУШКА
    },
    guests: 2,
    area: 35,
    pricePerNight: 50000, // ЗАГЛУШКА
  },
];

export const AMENITIES: { icon: string; text: Localized }[] = [
  { icon: "📶", text: { ru: "Бесплатный Wi‑Fi", kk: "Тегін Wi‑Fi", en: "Free Wi‑Fi" } },
  { icon: "🅿️", text: { ru: "Парковка", kk: "Тұрақ", en: "Parking" } },
  { icon: "🍽️", text: { ru: "Кафе на территории", kk: "Аумақта кафе бар", en: "On-site cafe" } },
  { icon: "🕒", text: { ru: "Ресепшен 24/7", kk: "Ресепшн 24/7", en: "24/7 reception" } },
]; // ЗАГЛУШКА: список удобств уточнить у компании

export function formatPrice(value: number): string {
  // 20000 -> "20 000 ₸" (неразрывные пробелы, чтобы цена не переносилась)
  return `${new Intl.NumberFormat("ru-RU").format(value)} ₸`;
}
