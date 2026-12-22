"use client";

import Script from "next/script";
import { useIdioma } from "@/components/sitio/IdiomaDeLaPagina";

const SERVIDOR = "https://app.chatwoot.com";
const TOKEN = process.env.NEXT_PUBLIC_CHATWOOT_TOKEN;

// Lo que define el script de Chatwoot.
declare global {
  interface Window {
    chatwootSettings?: Record<string, string>;
    chatwootSDK?: { run: (opciones: { websiteToken: string; baseUrl: string }) => void };
    $chatwoot?: { toggle: (estado?: "open" | "close") => void };
  }
}

/**
 * El botón de chat, abajo a la derecha. Carga de último para no demorar la página.
 *
 * No va en /pagar, /registro ni /devolucion: Chatwoot recibe la dirección de la
 * página donde está el huésped, y en esas la dirección es el enlace privado de su
 * reserva. Ahí la ayuda es por WhatsApp.
 */
export default function ChatDeLaPagina() {
  const { idioma } = useIdioma();
  if (!TOKEN) return null;
  return (
    <Script
      src={`${SERVIDOR}/packs/js/sdk.js`}
      strategy="lazyOnload"
      onReady={() => {
        window.chatwootSettings = { position: "right", type: "standard", locale: idioma };
        window.chatwootSDK?.run({ websiteToken: TOKEN, baseUrl: SERVIDOR });
      }}
    />
  );
}
