import Link from "next/link";
import { HOTEL_NAME, OPERATOR } from "@/data/hotel";
import { href, tr, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";

export default function Footer({ lang }: { lang: Locale }) {
  const t = getDictionary(lang);
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted sm:px-6 lg:px-8">
        <p>
          © {tr(HOTEL_NAME, lang)} · {OPERATOR.name}
        </p>
        <Link href={href(lang, "/privacy")} className="underline hover:text-ink">
          {t.footer.privacy}
        </Link>
      </div>
    </footer>
  );
}
