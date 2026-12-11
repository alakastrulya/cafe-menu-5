import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "../globals.css";
import { HOTEL_NAME } from "@/data/hotel";
import { LOCALES, isLocale, tr } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { LangProvider } from "@/i18n/client";

// Заранее собираем сайт на всех трёх языках: /kk, /ru, /en.
// Страницы получаются статическими: сервер не хранит и не обрабатывает данные гостей.
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = getDictionary(lang);
  return {
    title: t.meta.title(tr(HOTEL_NAME, lang)),
    description: t.meta.description,
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#faf6f0",
};

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();

  return (
    <html lang={lang} className="h-full antialiased" data-scroll-behavior="smooth">
      <body className="min-h-full font-sans">
        <LangProvider lang={lang}>{children}</LangProvider>
      </body>
    </html>
  );
}
