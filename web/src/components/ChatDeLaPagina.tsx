"use client";

import Script from "next/script";

const SERVIDOR = "https://app.chatwoot.com";
const TOKEN = process.env.NEXT_PUBLIC_CHATWOOT_TOKEN;

// Lo que define el script de Chatwoot.
declare global {
  interface Window {
    chatwootSettings?: Record<string, string>;
    chatwootSDK?: { run: (opciones: { websiteToken: string; baseUrl: string }) => void };
  }
}

/** El botón de chat, abajo a la derecha. Carga de último para no demorar la página. */
export default function ChatDeLaPagina() {
  if (!TOKEN) return null;
  return (
    <Script
      src={`${SERVIDOR}/packs/js/sdk.js`}
      strategy="lazyOnload"
      onReady={() => {
        window.chatwootSettings = { position: "right", type: "standard", locale: "es" };
        window.chatwootSDK?.run({ websiteToken: TOKEN, baseUrl: SERVIDOR });
      }}
    />
  );
}
