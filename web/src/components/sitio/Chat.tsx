"use client";

import { useIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { enlaceWhatsApp, HAY_CHAT } from "@/lib/negocio";

/** Abre WhatsApp con el mensaje ya escrito. */
export function BotonWhatsApp({
  mensaje,
  className = "btn btn-linea",
  children,
}: {
  mensaje?: string;
  className?: string;
  children?: string;
}) {
  const { t } = useIdioma();
  return (
    <a
      href={enlaceWhatsApp(
        mensaje ??
          t(
            "Hola, quiero información de las Cabañas Marina del Rey.",
            "Hi, I would like some information about Cabañas Marina del Rey.",
          ),
      )}
      target="_blank"
      rel="noreferrer"
      className={className}
    >
      {children ?? t("Escribir por WhatsApp", "Message on WhatsApp")}
    </a>
  );
}

/**
 * Abre el chat de la página. Si Chatwoot todavía no ha cargado, o esta página no
 * lo tiene, lleva a WhatsApp.
 */
export function BotonChat({
  mensaje,
  className = "btn btn-linea",
  children,
}: {
  mensaje?: string;
  className?: string;
  children?: string;
}) {
  const { t } = useIdioma();
  if (!HAY_CHAT) return <BotonWhatsApp mensaje={mensaje} className={className} />;
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        if (window.$chatwoot) window.$chatwoot.toggle("open");
        else {
          const texto = mensaje ?? t("Hola, necesito ayuda con una reserva.", "Hi, I need help with a booking.");
          window.open(enlaceWhatsApp(texto), "_blank", "noreferrer");
        }
      }}
    >
      {children ?? t("Abrir el chat", "Open the chat")}
    </button>
  );
}
