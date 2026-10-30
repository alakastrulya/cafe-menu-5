import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, LOCALE_COOKIE, isLocale, type Locale } from "@/i18n/config";

// Ссылки без языка (например, из QR-кода: /?table=5) перенаправляем на нужный язык:
// 1) язык, который гость уже выбирал на этом телефоне (cookie);
// 2) язык телефона (заголовок Accept-Language);
// 3) язык по умолчанию из src/i18n/config.ts.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const first = pathname.split("/")[1];

  if (isLocale(first)) {
    // Запоминаем выбранный язык, чтобы следующий QR-код открылся на нём же
    const response = NextResponse.next();
    if (request.cookies.get(LOCALE_COOKIE)?.value !== first) {
      response.cookies.set(LOCALE_COOKIE, first, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    }
    return response;
  }

  const url = request.nextUrl.clone();
  url.pathname = `/${pickLocale(request)}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url); // ?table=5 сохраняется
}

function pickLocale(request: NextRequest): Locale {
  const saved = request.cookies.get(LOCALE_COOKIE)?.value;
  if (isLocale(saved)) return saved;

  // "kk-KZ,kk;q=0.9,ru;q=0.8,en;q=0.7" -> первый подходящий по приоритету
  const header = request.headers.get("accept-language") ?? "";
  const preferred = header
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { lang: tag.split("-")[0].toLowerCase(), q: q ? Number(q) : 1 };
    })
    .filter((p) => p.lang && !Number.isNaN(p.q))
    .sort((a, b) => b.q - a.q);

  return preferred.map((p) => p.lang).find((l): l is Locale => (LOCALES as readonly string[]).includes(l)) ?? DEFAULT_LOCALE;
}

export const config = {
  // Не трогаем API, панель персонала, служебные файлы Next.js и файлы с расширением (картинки, иконки)
  matcher: ["/((?!api|admin|_next|.*\\..*).*)"],
};
