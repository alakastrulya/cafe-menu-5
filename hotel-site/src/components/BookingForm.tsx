"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CONTACTS, HOTEL_NAME, ROOMS, formatPrice } from "@/data/hotel";
import { INTL_LOCALE, href, tr, type Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";

// Заявка на бронь БЕЗ сервера и базы данных.
//
// Как это работает:
// 1) Гость выбирает номер, даты и число гостей — всё это живёт только в памяти браузера (useState).
// 2) Кнопка «Отправить в WhatsApp» — это обычная ссылка https://wa.me/<номер>?text=<текст>.
//    Браузер сам открывает WhatsApp с готовым сообщением, и гость отправляет его гостинице.
// 3) Наш сайт ничего никуда не отправляет (нет fetch, нет API), поэтому ему негде хранить
//    персональные данные — и не нужен сервер в Казахстане по ст. 12 Закона РК «О персональных данных».
//
// Если компании понадобится онлайн-бронь с базой, этот компонент станет формой,
// которая отправляет заявку на свой API, а API пишет её в базу на сервере в РК (см. README).
export default function BookingForm() {
  const { lang, t } = useI18n();
  const [roomId, setRoomId] = useState(ROOMS[0]?.id ?? "");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState(1);
  // «Сегодня» считаем в браузере гостя (его часовой пояс), а не при сборке сайта.
  // На сервере (при сборке) даты нет — пустая строка, ограничение min просто не ставится.
  const today = useSyncExternalStore(noSubscribe, () => toInputDate(new Date()), () => "");

  const room = ROOMS.find((r) => r.id === roomId) ?? ROOMS[0];

  // Кнопка «Выбрать» у номера ведёт на #book-<id>: подставляем этот номер в форму
  useEffect(() => {
    const pick = () => {
      const id = window.location.hash.replace("#book-", "");
      if (ROOMS.some((r) => r.id === id)) {
        setRoomId(id);
        document.getElementById("booking")?.scrollIntoView({ behavior: "smooth" });
      }
    };
    pick();
    window.addEventListener("hashchange", pick);
    return () => window.removeEventListener("hashchange", pick);
  }, []);

  // Если гостей больше, чем помещается в выбранный номер, уменьшаем
  const maxGuests = room?.guests ?? 1;
  const guestsSafe = Math.min(guests, maxGuests);

  const nights = useMemo(() => nightsBetween(checkIn, checkOut), [checkIn, checkOut]);
  const datesInvalid = !!checkIn && !!checkOut && nights <= 0;
  const ready = !!room && !!checkIn && !!checkOut && nights > 0;

  const message = room
    ? t.booking.message({
        hotel: tr(HOTEL_NAME, lang),
        room: tr(room.name, lang),
        checkIn: formatDate(checkIn, lang),
        checkOut: formatDate(checkOut, lang),
        guests: guestsSafe,
      })
    : "";
  const whatsappUrl = CONTACTS.whatsappDigits
    ? `https://wa.me/${CONTACTS.whatsappDigits}?text=${encodeURIComponent(message)}`
    : "";

  const field = "mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2.5 text-base text-ink";

  return (
    <div className="rounded-3xl bg-paper p-5 ring-1 ring-line sm:p-8">
      <h2 className="text-2xl font-bold sm:text-3xl">{t.booking.title}</h2>
      <p className="mt-2 text-muted">{t.booking.lead}</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="text-sm font-semibold">{t.booking.room}</span>
          <select className={field} value={roomId} onChange={(e) => setRoomId(e.target.value)}>
            {ROOMS.map((r) => (
              <option key={r.id} value={r.id}>
                {tr(r.name, lang)} · {formatPrice(r.pricePerNight)} {t.rooms.perNight}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-semibold">{t.booking.checkIn}</span>
          <input
            type="date"
            className={field}
            min={today || undefined}
            value={checkIn}
            onChange={(e) => setCheckIn(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">{t.booking.checkOut}</span>
          <input
            type="date"
            className={field}
            min={checkIn || today || undefined}
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">{t.booking.guests}</span>
          <select className={field} value={guestsSafe} onChange={(e) => setGuests(Number(e.target.value))}>
            {Array.from({ length: maxGuests }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col justify-end">
          {ready && room && (
            <p>
              <span className="text-sm text-muted">
                {t.booking.estimate} ({t.booking.nights(nights)}):
              </span>{" "}
              <span className="text-lg font-bold">{formatPrice(room.pricePerNight * nights)}</span>
            </p>
          )}
        </div>
      </div>

      {datesInvalid && <p className="mt-3 text-sm font-semibold text-accent">{t.booking.datesError}</p>}
      {ready && <p className="mt-2 text-xs text-muted">{t.booking.estimateNote}</p>}

      <div className="mt-6 flex flex-wrap gap-3">
        {whatsappUrl && (
          <a
            href={ready ? whatsappUrl : undefined}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={!ready}
            className={`rounded-full px-6 py-3 font-semibold text-white ${
              ready ? "bg-accent hover:bg-accent-dark" : "pointer-events-none bg-muted/60"
            }`}
          >
            {t.booking.sendWhatsapp}
          </a>
        )}
        <a
          href={`tel:+${CONTACTS.phoneDigits}`}
          className="rounded-full bg-cream px-6 py-3 font-semibold text-ink ring-1 ring-line hover:bg-line"
        >
          {t.booking.call} {CONTACTS.phoneDisplay}
        </a>
      </div>

      <p className="mt-5 text-xs text-muted">
        {t.booking.privacy}{" "}
        <Link href={href(lang, "/privacy")} className="underline">
          {t.booking.privacyLink}
        </Link>
      </p>
    </div>
  );
}

function noSubscribe() {
  return () => {};
}

// "2026-12-14" — формат, который понимает <input type="date">
function toInputDate(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function nightsBetween(from: string, to: string) {
  if (!from || !to) return 0;
  // Считаем в UTC, чтобы переход на летнее время не давал «полтора дня»
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

function formatDate(value: string, lang: Locale) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(INTL_LOCALE[lang], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${value}T00:00:00Z`),
  );
}
