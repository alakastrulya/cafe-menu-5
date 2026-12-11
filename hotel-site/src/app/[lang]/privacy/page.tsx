import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OPERATOR } from "@/data/hotel";
import { PRIVACY } from "@/data/privacy";
import { href, isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

export async function generateMetadata({ params }: PageProps<"/[lang]/privacy">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return { title: PRIVACY[lang].title };
}

export default async function PrivacyPage({ params }: PageProps<"/[lang]/privacy">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getDictionary(lang);
  const doc = PRIVACY[lang];
  const fill = (s: string) => s.replace("{operator}", OPERATOR.name).replace("{bin}", OPERATOR.bin);

  return (
    <>
      <Header lang={lang} />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-bold sm:text-4xl">{doc.title}</h1>
        <p className="mt-2 text-sm text-muted">{doc.updated}</p>
        {doc.sections.map((s) => (
          <section key={s.title} className="mt-8">
            <h2 className="text-xl font-bold">{s.title}</h2>
            {s.text.map((p) => (
              <p key={p} className="mt-3 leading-relaxed">
                {fill(p)}
              </p>
            ))}
          </section>
        ))}
        <Link href={href(lang)} className="mt-10 inline-block rounded-full bg-ink px-5 py-2.5 font-semibold text-cream">
          {t.back}
        </Link>
      </main>
      <Footer lang={lang} />
    </>
  );
}
