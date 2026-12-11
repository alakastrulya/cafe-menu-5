import type { NextConfig } from "next";

// Те же настройки, что у сайта кафе (cafe-menu-5), чтобы проект собирался одинаково.
const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Корневой макет только в /[lang], поэтому общая страница 404 лежит отдельно
    globalNotFound: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
