import localFont from "next/font/local";
import type { ReactNode } from "react";
import { traductor, type Idioma } from "@/lib/idiomas";
import { ES_DEMO, HAY_CHAT } from "@/lib/negocio";
import Encabezado from "./Encabezado";
import { IdiomaDeLaPagina } from "./IdiomaDeLaPagina";
import Pie from "./Pie";

// Las letras van con la página (src/fuentes), sin pedirle nada a Google.
const playfair = localFont({
  src: "../../fuentes/playfair-display-variable.woff2",
  weight: "400 900",
  variable: "--font-playfair",
});
const karla = localFont({
  src: "../../fuentes/karla-variable.woff2",
  weight: "200 800",
  variable: "--font-karla",
});

/** El <html> de la página, igual en los dos idiomas. El panel lo usa sin encabezado ni pie. */
export default function Documento({
  idioma,
  conMarco = true,
  children,
}: {
  idioma: Idioma;
  conMarco?: boolean;
  children: ReactNode;
}) {
  const t = traductor(idioma);
  return (
    // suppressHydrationWarning: extensiones como Dark Reader le agregan atributos
    // a <html> antes de que cargue React. Solo afecta los atributos de esta etiqueta.
    <html
      suppressHydrationWarning
      lang={idioma}
      className={`${playfair.variable} ${karla.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans" data-con-chat={HAY_CHAT || undefined}>
        <IdiomaDeLaPagina idioma={idioma}>
          {conMarco && (
            <a
              href="#contenido"
              className="absolute left-4 top-0 z-50 -translate-y-full bg-tinta px-4 py-3 font-semibold text-white focus:translate-y-0"
            >
              {t("Saltar al contenido", "Skip to content")}
            </a>
          )}
          {ES_DEMO && (
            <aside
              aria-label="Demo"
              className="bg-tinta px-4 py-2 text-center text-[15px] leading-snug text-white"
            >
              {t(
                "Demo: las cabañas, las reservas y los pagos son de prueba.",
                "Demo: the cabins, bookings and payments are not real.",
              )}
            </aside>
          )}
          {conMarco && <Encabezado />}
          {children}
          {conMarco && <Pie idioma={idioma} />}
        </IdiomaDeLaPagina>
      </body>
    </html>
  );
}
