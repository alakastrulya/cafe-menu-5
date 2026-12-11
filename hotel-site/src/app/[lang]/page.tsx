import { notFound } from "next/navigation";
import { AMENITIES, CONTACTS, HOTEL_ABOUT, HOTEL_NAME, HOTEL_TAGLINE, ROOMS, formatPrice } from "@/data/hotel";
import { isLocale, tr } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import BookingForm from "@/components/BookingForm";

// Главная страница — одна длинная страница с разделами (якоря #rooms, #booking и т.д.).
// Это серверный компонент: он собирается заранее и отдаётся как готовый HTML.
// Интерактивна только форма брони (BookingForm, "use client").
export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getDictionary(lang);
  const section = "mx-auto max-w-6xl scroll-mt-20 px-4 py-12 sm:px-6 lg:px-8";

  return (
    <>
      <Header lang={lang} />
      <main>
        {/* Первый экран */}
        <section className="mx-auto max-w-6xl px-4 pb-8 pt-12 sm:px-6 sm:pt-20 lg:px-8">
          <h1 className="text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">{tr(HOTEL_NAME, lang)}</h1>
          <p className="mt-3 max-w-2xl text-lg text-muted sm:text-xl">{tr(HOTEL_TAGLINE, lang)}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#booking" className="rounded-full bg-accent px-6 py-3 font-semibold text-white hover:bg-accent-dark">
              {t.hero.book}
            </a>
            <a href="#rooms" className="rounded-full bg-paper px-6 py-3 font-semibold ring-1 ring-line hover:bg-line">
              {t.hero.seeRooms}
            </a>
          </div>
        </section>

        <section className={section}>
          <h2 className="text-2xl font-bold sm:text-3xl">{t.about}</h2>
          <p className="mt-3 max-w-3xl text-lg leading-relaxed">{tr(HOTEL_ABOUT, lang)}</p>
        </section>

        <section id="rooms" className={section}>
          <h2 className="text-2xl font-bold sm:text-3xl">{t.rooms.title}</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {ROOMS.map((room) => (
              <article key={room.id} className="flex flex-col overflow-hidden rounded-3xl bg-paper ring-1 ring-line">
                {room.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={room.photo} alt={tr(room.name, lang)} className="aspect-[4/3] w-full object-cover" />
                ) : (
                  <div className="flex aspect-[4/3] items-center justify-center bg-line text-sm text-muted">
                    {t.rooms.noPhoto}
                  </div>
                )}
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="text-xl font-bold">{tr(room.name, lang)}</h3>
                  <p className="mt-1 text-sm text-muted">
                    {t.rooms.guests(room.guests)}
                    {room.area ? ` · ${t.rooms.area(room.area)}` : ""}
                  </p>
                  <p className="mt-3 flex-1">{tr(room.description, lang)}</p>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <p>
                      <span className="text-xl font-bold">{formatPrice(room.pricePerNight)}</span>{" "}
                      <span className="text-sm text-muted">{t.rooms.perNight}</span>
                    </p>
                    <a
                      href={`#book-${room.id}`}
                      className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-cream hover:opacity-90"
                    >
                      {t.rooms.choose}
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="amenities" className={section}>
          <h2 className="text-2xl font-bold sm:text-3xl">{t.amenities}</h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {AMENITIES.map((a) => (
              <li key={a.icon} className="flex items-center gap-3 rounded-2xl bg-paper px-4 py-3 ring-1 ring-line">
                <span className="text-2xl" aria-hidden>
                  {a.icon}
                </span>
                <span className="font-medium">{tr(a.text, lang)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section id="booking" className={section}>
          <BookingForm />
        </section>

        <section id="contacts" className={section}>
          <h2 className="text-2xl font-bold sm:text-3xl">{t.contacts.title}</h2>
          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-paper p-5 ring-1 ring-line">
              <dt className="text-sm text-muted">{t.contacts.phone}</dt>
              <dd className="mt-1 text-lg font-semibold">
                <a href={`tel:+${CONTACTS.phoneDigits}`}>{CONTACTS.phoneDisplay}</a>
              </dd>
              {CONTACTS.email && (
                <dd className="mt-1">
                  <a href={`mailto:${CONTACTS.email}`} className="underline">
                    {CONTACTS.email}
                  </a>
                </dd>
              )}
              {CONTACTS.instagram && (
                <dd className="mt-1">
                  <a href={CONTACTS.instagram} target="_blank" rel="noopener noreferrer" className="underline">
                    Instagram
                  </a>
                </dd>
              )}
            </div>
            <div className="rounded-2xl bg-paper p-5 ring-1 ring-line">
              <dt className="text-sm text-muted">{t.contacts.address}</dt>
              <dd className="mt-1 text-lg font-semibold">{tr(CONTACTS.address, lang)}</dd>
              <dd className="mt-1 text-sm text-muted">{t.contacts.checkInOut(CONTACTS.checkIn, CONTACTS.checkOut)}</dd>
              {CONTACTS.map2gis && (
                <dd className="mt-2">
                  <a href={CONTACTS.map2gis} target="_blank" rel="noopener noreferrer" className="underline">
                    {t.contacts.map}
                  </a>
                </dd>
              )}
            </div>
          </dl>
        </section>
      </main>
      <Footer lang={lang} />
    </>
  );
}
