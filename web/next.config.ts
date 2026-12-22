import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // La página se exporta como archivos estáticos en la carpeta `out` y Cloudflare
  // la sirve tal cual. Lo que necesita servidor (cotizar, reservar, el bot) vive
  // en la API de Hono, en la carpeta `api`.
  output: "export",

  // Sin servidor no hay optimizador de imágenes de Next.js.
  images: { unoptimized: true },

  // Hay tres <html> distintos (español, inglés y el panel), así que la página 404
  // va aparte, en src/app/global-not-found.tsx.
  experimental: { globalNotFound: true },

  // En local la página se abre en http://lvh.me:3000 (un dominio que apunta a
  // 127.0.0.1) porque Wompi bloquea las direcciones de regreso a localhost.
  allowedDevOrigins: ["lvh.me"],

  // `cacheComponents` y `partialPrefetching` venían activados en la plantilla,
  // pero la exportación estática no los admite (ver static-exports.md en la
  // documentación de Next.js), así que se quitaron.

  turbopack: {
    // La raíz es esta carpeta. Sin esto, Next.js se confunde con un
    // package-lock.json suelto que hay en Documentos.
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
