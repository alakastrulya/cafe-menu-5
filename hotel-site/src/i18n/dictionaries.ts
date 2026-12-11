import type { Locale } from "./config";

// Тексты интерфейса на трёх языках (по образцу сайта кафе).
// Казахский перевод черновой: попросите носителя языка проверить его перед сдачей.

const ru = {
  meta: {
    title: (hotel: string) => hotel,
    description: "Номера, цены и бронирование",
  },
  language: "Язык",
  nav: { rooms: "Номера", amenities: "Удобства", booking: "Бронь", contacts: "Контакты" },
  hero: { book: "Забронировать", seeRooms: "Смотреть номера" },
  about: "О гостинице",
  rooms: {
    title: "Номера",
    perNight: "за ночь",
    guests: (n: number) => `до ${n} ${n === 1 ? "гостя" : "гостей"}`,
    area: (m: number) => `${m} м²`,
    choose: "Выбрать",
    noPhoto: "Фото скоро появится",
  },
  amenities: "Удобства",
  booking: {
    title: "Заявка на бронь",
    lead: "Выберите номер и даты — мы откроем WhatsApp с готовым сообщением. Администратор ответит и подтвердит бронь.",
    room: "Номер",
    checkIn: "Заезд",
    checkOut: "Выезд",
    guests: "Гостей",
    nights: (n: number) => `${n} ${plural(n, "ночь", "ночи", "ночей")}`,
    estimate: "Примерная стоимость",
    estimateNote: "Точную сумму подтвердит администратор.",
    sendWhatsapp: "Отправить в WhatsApp",
    call: "Позвонить",
    datesError: "Дата выезда должна быть позже даты заезда.",
    privacy:
      "Сайт не сохраняет то, что вы выбрали: сообщение уходит из вашего телефона прямо в WhatsApp гостиницы.",
    privacyLink: "Подробнее о данных",
    message: (p: { hotel: string; room: string; checkIn: string; checkOut: string; guests: number }) =>
      `Здравствуйте! Хочу забронировать номер в «${p.hotel}».\nНомер: ${p.room}\nЗаезд: ${p.checkIn}\nВыезд: ${p.checkOut}\nГостей: ${p.guests}`,
  },
  contacts: {
    title: "Контакты",
    phone: "Телефон",
    address: "Адрес",
    map: "Открыть в 2ГИС",
    checkInOut: (i: string, o: string) => `Заезд с ${i}, выезд до ${o}`,
  },
  footer: { privacy: "Конфиденциальность" },
  back: "На главную",
};

export type Dictionary = typeof ru;

const kk: Dictionary = {
  meta: {
    title: (hotel: string) => hotel,
    description: "Бөлмелер, бағалар және брондау",
  },
  language: "Тіл",
  nav: { rooms: "Бөлмелер", amenities: "Ыңғайлылықтар", booking: "Брондау", contacts: "Байланыс" },
  hero: { book: "Брондау", seeRooms: "Бөлмелерді көру" },
  about: "Қонақүй туралы",
  rooms: {
    title: "Бөлмелер",
    perNight: "бір түн",
    guests: (n: number) => `${n} қонаққа дейін`,
    area: (m: number) => `${m} м²`,
    choose: "Таңдау",
    noPhoto: "Фото жақында қосылады",
  },
  amenities: "Ыңғайлылықтар",
  booking: {
    title: "Брондауға өтінім",
    lead: "Бөлме мен күндерді таңдаңыз — WhatsApp дайын хабарламамен ашылады. Әкімші жауап беріп, брондауды растайды.",
    room: "Бөлме",
    checkIn: "Келу",
    checkOut: "Кету",
    guests: "Қонақ саны",
    nights: (n: number) => `${n} түн`,
    estimate: "Шамамен бағасы",
    estimateNote: "Нақты соманы әкімші растайды.",
    sendWhatsapp: "WhatsApp-қа жіберу",
    call: "Қоңырау шалу",
    datesError: "Кету күні келу күнінен кейін болуы керек.",
    privacy: "Сайт таңдағаныңызды сақтамайды: хабарлама телефоныңыздан тікелей қонақүйдің WhatsApp-ына жіберіледі.",
    privacyLink: "Деректер туралы толығырақ",
    message: (p) =>
      `Сәлеметсіз бе! «${p.hotel}» қонақүйінде бөлме брондағым келеді.\nБөлме: ${p.room}\nКелу: ${p.checkIn}\nКету: ${p.checkOut}\nҚонақ саны: ${p.guests}`,
  },
  contacts: {
    title: "Байланыс",
    phone: "Телефон",
    address: "Мекенжай",
    map: "2ГИС-те ашу",
    checkInOut: (i: string, o: string) => `Келу ${i}-ден бастап, кету ${o}-ге дейін`,
  },
  footer: { privacy: "Құпиялылық" },
  back: "Басты бетке",
};

const en: Dictionary = {
  meta: {
    title: (hotel: string) => hotel,
    description: "Rooms, prices and booking",
  },
  language: "Language",
  nav: { rooms: "Rooms", amenities: "Amenities", booking: "Booking", contacts: "Contacts" },
  hero: { book: "Book a room", seeRooms: "See rooms" },
  about: "About the hotel",
  rooms: {
    title: "Rooms",
    perNight: "per night",
    guests: (n: number) => `up to ${n} ${n === 1 ? "guest" : "guests"}`,
    area: (m: number) => `${m} m²`,
    choose: "Choose",
    noPhoto: "Photo coming soon",
  },
  amenities: "Amenities",
  booking: {
    title: "Booking request",
    lead: "Pick a room and dates, and we'll open WhatsApp with a ready message. The front desk will reply and confirm.",
    room: "Room",
    checkIn: "Check-in",
    checkOut: "Check-out",
    guests: "Guests",
    nights: (n: number) => `${n} ${n === 1 ? "night" : "nights"}`,
    estimate: "Estimated price",
    estimateNote: "The front desk will confirm the exact amount.",
    sendWhatsapp: "Send via WhatsApp",
    call: "Call",
    datesError: "Check-out must be after check-in.",
    privacy: "The site doesn't store your choices: the message goes from your phone straight to the hotel's WhatsApp.",
    privacyLink: "More about your data",
    message: (p) =>
      `Hello! I'd like to book a room at ${p.hotel}.\nRoom: ${p.room}\nCheck-in: ${p.checkIn}\nCheck-out: ${p.checkOut}\nGuests: ${p.guests}`,
  },
  contacts: {
    title: "Contacts",
    phone: "Phone",
    address: "Address",
    map: "Open in 2GIS",
    checkInOut: (i: string, o: string) => `Check-in from ${i}, check-out by ${o}`,
  },
  footer: { privacy: "Privacy" },
  back: "Home",
};

export const dictionaries: Record<Locale, Dictionary> = { ru, kk, en };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
