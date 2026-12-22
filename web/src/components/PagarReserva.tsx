"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { browser } from "react-dom";
import {
  AntesDeLlegar,
  BotonRegistro,
  Detalle,
  FaltaConfiguracion,
  VolverAReservar,
  type ReservaPublica,
} from "@/components/AvisoReserva";
import { Aviso, Cabeza, HojaCargando } from "@/components/base/Aviso";
import { BotonWhatsApp } from "@/components/sitio/Chat";
import { useIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { mensajeDeError, SIN_CONEXION } from "@/lib/errores";
import { recordarIdioma } from "@/lib/idiomas";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

type Respuesta = {
  reserva: ReservaPublica;
  /** Enlace de Wompi recién hecho. Null si ya no se puede pagar. */
  urlPago: string | null;
  /** Enlace del registro de huéspedes, si la reserva ya está pagada. */
  registro: string | null;
};

/**
 * El bot manda /pagar?r=<enlace corto> en vez del enlace de Wompi, que es
 * larguísimo. Esta página le pide a la API un enlace de Wompi para esa reserva
 * y le muestra al huésped qué va a pagar antes de llevarlo allá.
 */
export default function PagarReserva() {
  // El enlace está en la dirección de la página, que solo existe en el navegador.
  use(browser("Lee el enlace de pago de la dirección de la página."));

  const { idioma, t, f, ruta } = useIdioma();
  const [enlace] = useState(() => new URLSearchParams(window.location.search).get("r"));
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enlace || !API_URL) return;
    let cancelado = false;
    (async () => {
      try {
        const r = await fetch(`${API_URL}/pagar/${encodeURIComponent(enlace)}`);
        const datos = await r.json();
        if (cancelado) return;
        if (!r.ok) {
          setError(mensajeDeError(datos, idioma, ""));
          return;
        }
        setRespuesta(datos as Respuesta);
      } catch {
        if (!cancelado) setError(SIN_CONEXION[idioma]);
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [enlace, idioma]);

  if (!API_URL) return <FaltaConfiguracion />;
  if (error === SIN_CONEXION[idioma]) {
    return (
      <>
        <Cabeza sello="mal" titulo={t("No pudimos abrir tu pago", "We could not open your payment")}>
          <p>{error}</p>
        </Cabeza>
        <div className="acciones">
          <button type="button" className="btn btn-sol" onClick={() => window.location.reload()}>
            {t("Intentar otra vez", "Try again")}
          </button>
          <BotonWhatsApp />
        </div>
      </>
    );
  }
  if (!enlace || error !== null) {
    return (
      <>
        <Cabeza sello="mal" titulo={t("Este enlace de pago no funciona", "This payment link does not work")}>
          <p>
            {error ||
              t(
                "Puede que haya llegado cortado. Ábrelo otra vez desde el chat o busca tu reserva con el código.",
                "It may have been cut off. Open it again from the chat, or look up your booking with its code.",
              )}
          </p>
        </Cabeza>
        <div className="acciones">
          <Link href={ruta("/mi-reserva")} className="btn btn-sol">
            {t("Buscar mi reserva", "Find my booking")}
          </Link>
          <BotonWhatsApp
            mensaje={t(
              "Hola, necesito otra vez el enlace para pagar mi reserva.",
              "Hi, I need a new link to pay for my booking.",
            )}
          >
            {t("Pedir otro enlace", "Ask for a new link")}
          </BotonWhatsApp>
        </div>
      </>
    );
  }
  if (!respuesta) return <HojaCargando texto={t("Buscando tu reserva…", "Finding your booking…")} />;

  const { reserva, urlPago, registro } = respuesta;

  if (reserva.estado === "confirmada") {
    return (
      <>
        <Cabeza sello="ok" titulo={t("Este anticipo ya está pagado", "This deposit is already paid")}>
          <p>
            {t(
              "Tu reserva está confirmada. No tienes que pagar nada más hasta que llegues.",
              "Your booking is confirmed. There is nothing else to pay until you arrive.",
            )}
          </p>
        </Cabeza>
        {registro && (
          <div className="acciones">
            <BotonRegistro enlace={registro} />
          </div>
        )}
        <Detalle reserva={reserva} anticipoPagado />
        <AntesDeLlegar conRegistro={registro !== null} />
      </>
    );
  }

  if (reserva.estado === "cancelada") {
    return (
      <>
        <Cabeza sello="neutro" titulo={t("Esta reserva está cancelada", "This booking is cancelled")}>
          <p>{t("Ya no se puede pagar con este enlace.", "This link can no longer be used to pay.")}</p>
        </Cabeza>
        <div className="acciones">
          <VolverAReservar />
          <BotonWhatsApp
            mensaje={t(
              `Hola, tengo una duda sobre mi reserva cancelada ${reserva.codigo}.`,
              `Hi, I have a question about my cancelled booking ${reserva.codigo}.`,
            )}
          />
        </div>
      </>
    );
  }

  if (urlPago && reserva.apartadaHasta) {
    return (
      <>
        <Cabeza titulo={t("Paga el anticipo para confirmar tu cabaña", "Pay the deposit to confirm your cabin")} />
        <Aviso
          tono="espera"
          titulo={t(
            `Tienes hasta las ${f.hora(reserva.apartadaHasta)}`,
            `You have until ${f.hora(reserva.apartadaHasta)}`,
          )}
        >
          <p>
            {t("Después la cabaña queda libre para otra persona.", "After that, the cabin is released.")}
          </p>
        </Aviso>
        <Detalle reserva={reserva} />
        <div className="flex flex-col gap-3.5">
          <a
            href={urlPago}
            // Wompi siempre regresa a /pago: así se sabe en qué idioma venía.
            onClick={() => recordarIdioma(idioma)}
            className="btn btn-sol btn-grande num w-full"
          >
            {t("Pagar", "Pay")} {f.dinero(reserva.anticipo)}
          </a>
          <p className="chico">
            {t(
              "Pagas en Wompi con tarjeta, Nequi o PSE. Nosotros no vemos los datos de tu tarjeta. Si ya pagaste, no pagues otra vez: la confirmación te llega por el chat.",
              "You pay on Wompi by card, Nequi or PSE. We never see your card details. If you already paid, please do not pay again: the confirmation is on its way on the chat.",
            )}
          </p>
          <p>
            <Link href={ruta("/preguntas#cancelar")} className="enlace">
              {t("Ver la política de cancelación", "See the cancellation policy")}
            </Link>
          </p>
        </div>
      </>
    );
  }

  // Vencida, o apartada pero sin tiempo para pagar.
  return (
    <>
      <Cabeza sello="espera" titulo={t("Se acabó el tiempo para pagar", "Time to pay ran out")}>
        <p>
          {t(
            "La cabaña ya no está apartada. Mira si sigue libre y aparta otra vez.",
            "The cabin is no longer on hold. Check if it is still free and book again.",
          )}
        </p>
      </Cabeza>
      <div className="acciones">
        <VolverAReservar>{t("Ver si sigue libre", "Check if it is still free")}</VolverAReservar>
        <BotonWhatsApp
          mensaje={t(
            `Hola, se me acabó el tiempo para pagar la reserva ${reserva.codigo} y la quiero apartar otra vez.`,
            `Hi, time ran out to pay for booking ${reserva.codigo} and I would like to book again.`,
          )}
        />
      </div>
    </>
  );
}
