import Link from "next/link";
import { HOTEL_NAME } from "@/data/hotel";
import { href, tr, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import LangSwitcher from "./LangSwitcher";

// Шапка: название гостиницы, якоря на разделы главной и переключатель языка.
export default function Header({ lang }: { lang: Locale }) {
  const t = getDictionary(lang);
  const home = href(lang);
  const links = [
    { id: "rooms", label: t.nav.rooms },
    { id: "amenities", label: t.nav.amenities },
    { id: "booking", label: t.nav.booking },
    { id: "contacts", label: t.nav.contacts },
  ];
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-cream/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link href={home} className="truncate text-lg font-bold sm:text-xl">
          {tr(HOTEL_NAME, lang)}
        </Link>
        <nav className="hidden gap-5 text-sm font-medium md:flex">
          {links.map((l) => (
            <a key={l.id} href={`${home}#${l.id}`} className="text-muted hover:text-ink">
              {l.label}
            </a>
          ))}
        </nav>
        <LangSwitcher />
      </div>
    </header>
  );
}
