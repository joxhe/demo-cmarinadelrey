import { Suspense } from "react";
import ChatDeLaPagina from "@/components/ChatDeLaPagina";
import Cotizador from "@/components/Cotizador";
import { traductor, type Idioma } from "@/lib/idiomas";

export default function Reservar({ idioma }: { idioma: Idioma }) {
  const t = traductor(idioma);
  return (
    <>
      <main id="contenido" className="reservar flex flex-1 flex-col">
        <div className="ancho flex flex-col gap-[clamp(24px,3vw,36px)] pt-[clamp(28px,4vw,56px)] pb-[clamp(56px,7vw,96px)]">
          <h1>{t("Reserva tu cabaña", "Book your cabin")}</h1>
          <Suspense
            fallback={
              <div role="status" className="flex flex-col gap-6">
                <p className="flex items-center gap-3">
                  <span className="gira" aria-hidden />
                  {t("Buscando qué hay libre…", "Checking what is free…")}
                </p>
                <span className="hueso h-14" />
                <span className="hueso h-96" />
              </div>
            }
          >
            <Cotizador />
          </Suspense>
        </div>
      </main>
      <ChatDeLaPagina />
    </>
  );
}
