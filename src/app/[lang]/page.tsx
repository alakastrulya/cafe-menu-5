import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CAFE_NAME } from "@/data/menu";
import { isLocale, tr } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getMenu } from "@/lib/menu";
import MenuView from "@/components/MenuView";
import TableSync from "@/components/TableSync";
import MyOrdersLink from "@/components/MyOrdersLink";
import LangSwitcher from "@/components/LangSwitcher";

export default async function MenuPage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getDictionary(lang);
  const menu = await getMenu();

  return (
    <>
      <header className="px-4 pb-2 pt-5 sm:px-6 sm:pt-8 lg:px-8 lg:pt-10">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold sm:text-3xl lg:text-4xl">{tr(CAFE_NAME, lang)}</h1>
            <p className="mt-1 text-sm text-muted sm:text-base">{t.menu.tagline}</p>
          </div>
          {/* Справа: язык, под ним — стол и «Мои заказы» */}
          <div className="flex shrink-0 flex-col items-end gap-2">
            <LangSwitcher />
            <div className="flex flex-col items-end gap-1.5 empty:hidden sm:flex-row sm:items-center">
              <Suspense fallback={null}>
                <TableSync />
              </Suspense>
              <MyOrdersLink />
            </div>
          </div>
        </div>
      </header>
      <MenuView menu={menu} />
    </>
  );
}
