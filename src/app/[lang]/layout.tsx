import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "../globals.css";
import { CAFE_NAME } from "@/data/menu";
import { LOCALES, isLocale, tr } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { LangProvider } from "@/i18n/client";

// Заранее собираем сайт на всех трёх языках: /kk, /ru, /en
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = getDictionary(lang);
  return {
    title: t.meta.title(tr(CAFE_NAME, lang)),
    description: t.meta.description,
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // чтобы корректно учитывать вырез и нижнюю полоску iPhone
  themeColor: "#faf6f0",
};

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();

  return (
    <html lang={lang} className="h-full antialiased" data-scroll-behavior="smooth">
      <body className="min-h-full font-sans">
        <LangProvider lang={lang}>
          <div className="mx-auto min-h-full w-full max-w-6xl">{children}</div>
        </LangProvider>
      </body>
    </html>
  );
}
