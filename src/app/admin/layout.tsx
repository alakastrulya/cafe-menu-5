import type { Viewport } from "next";
import "../globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#faf6f0",
};

// Отдельный макет для панели персонала (она на русском и без переключателя языка)
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <html lang="ru" className="h-full antialiased">
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
