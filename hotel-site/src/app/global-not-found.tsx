import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = { title: "404" };

export default function GlobalNotFound() {
  return (
    <html lang="kk" className="h-full antialiased">
      <body className="flex min-h-dvh items-center justify-center px-4 font-sans">
        <div className="w-full max-w-sm rounded-2xl bg-paper p-6 text-center">
          <p className="text-4xl">🛏️</p>
          <p className="mt-2 font-semibold">Бет табылмады · Страница не найдена · Page not found</p>
          <Link href="/" className="mt-4 inline-block rounded-full bg-accent px-5 py-2 font-semibold text-white">
            Басты бет · Главная · Home
          </Link>
        </div>
      </body>
    </html>
  );
}
