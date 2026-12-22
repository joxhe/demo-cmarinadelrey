"use client";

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
import { Cabeza } from "@/components/base/Aviso";
import { BotonChat, BotonWhatsApp } from "@/components/sitio/Chat";
import { useIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { mensajeDeError, SIN_CONEXION } from "@/lib/errores";
import { nombreCabana } from "@/lib/idiomas";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
/** Mientras el banco no responde, se vuelve a preguntar cada 3 segundos, hasta por 1 minuto. */
const ESPERA_MS = 3000;
const CONSULTAS_MAX = 20;

type Respuesta = {
  estadoPago: "PENDING" | "APPROVED" | "DECLINED" | "VOIDED" | "ERROR";
  reserva: ReservaPublica;
  /** Enlace para intentar otra vez, si el pago no pasó y todavía hay tiempo. */
  urlPago: string | null;
  /** Pago aprobado que el anfitrión tiene que revisar a mano. */
  requiereRevision: boolean;
  /** Enlace del registro de huéspedes, si la reserva quedó confirmada. */
  registro: string | null;
};

/**
 * Wompi devuelve al huésped a /pago?id=<transacción>. Esta página le pregunta a
 * la API cómo quedó el pago; la API se lo pregunta a Wompi y confirma la reserva.
 */
export default function EstadoPago() {
  // El id del pago está en la dirección de la página, que solo existe en el navegador.
  use(browser("Lee el pago de la dirección de la página."));

  const { idioma, t, f } = useIdioma();
  const [idPago] = useState(() => new URLSearchParams(window.location.search).get("id"));
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bancoSinResponder, setBancoSinResponder] = useState(false);

  useEffect(() => {
    if (!idPago || !API_URL) return;
    const url = `${API_URL}/pagos/${encodeURIComponent(idPago)}`;
    let cancelado = false;
    let temporizador: ReturnType<typeof setTimeout> | undefined;

    const consultar = async (vez: number) => {
      try {
        const r = await fetch(url);
        const datos = await r.json();
        if (cancelado) return;
        if (!r.ok) {
          setError(mensajeDeError(datos, idioma, ""));
          return;
        }
        setRespuesta(datos as Respuesta);
        if (datos.estadoPago === "PENDING") {
          if (vez < CONSULTAS_MAX) temporizador = setTimeout(() => void consultar(vez + 1), ESPERA_MS);
          else setBancoSinResponder(true);
        }
      } catch {
        if (!cancelado) setError(SIN_CONEXION[idioma]);
      }
    };
    void consultar(1);

    return () => {
      cancelado = true;
      clearTimeout(temporizador);
    };
  }, [idPago, idioma]);

  if (!API_URL) return <FaltaConfiguracion />;
  if (!idPago) {
    return (
      <>
        <Cabeza sello="mal" titulo={t("No encontramos el pago", "We could not find the payment")}>
          <p>
            {t(
              "A esta página se llega después de pagar en Wompi. Si ya pagaste, no pagues otra vez: escríbenos y lo revisamos.",
              "You get to this page after paying on Wompi. If you already paid, please do not pay again: message us and we will check.",
            )}
          </p>
        </Cabeza>
        <div className="acciones">
          <VolverAReservar />
          <BotonWhatsApp />
        </div>
      </>
    );
  }
  if (error !== null) {
    return (
      <>
        <Cabeza sello="mal" titulo={t("No pudimos revisar tu pago", "We could not check your payment")}>
          <p>{error}</p>
          <p>
            {t(
              "Si ya pagaste, no pagues otra vez: escríbenos y lo revisamos.",
              "If you already paid, please do not pay again: message us and we will check.",
            )}
          </p>
        </Cabeza>
        <div className="acciones">
          <button type="button" className="btn btn-sol" onClick={() => window.location.reload()}>
            {t("Revisar otra vez", "Check again")}
          </button>
          <BotonWhatsApp />
        </div>
      </>
    );
  }
  if (!respuesta) {
    return <Cabeza sello="girando" titulo={t("Revisando tu pago", "Checking your payment")} />;
  }

  const { estadoPago, reserva, urlPago, requiereRevision, registro } = respuesta;
  const cabana = reserva.cabana && nombreCabana(reserva.cabana, idioma);
  const ayuda = t(
    `Hola, necesito ayuda con el pago de mi reserva ${reserva.codigo}.`,
    `Hi, I need help with the payment for my booking ${reserva.codigo}.`,
  );

  if (reserva.estado === "confirmada") {
    return (
      <>
        <Cabeza
          sello="ok"
          titulo={
            cabana
              ? t(`Listo. La ${cabana} es tuya`, `All set. ${cabana} is yours`)
              : t("Tu reserva quedó confirmada", "Your booking is confirmed")
          }
        >
          <p>
            {t("Recibimos tu anticipo. Guarda tu código:", "We got your deposit. Keep your code:")}{" "}
            <b className="whitespace-nowrap">{reserva.codigo}</b>.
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

  if (requiereRevision) {
    return (
      <>
        <Cabeza sello="espera" titulo={t("Estamos revisando tu pago", "We are checking your payment")}>
          <p>
            {t(
              "Una persona del equipo lo revisa entre las 8:00\u00a0a.\u00a0m. y las 9:00\u00a0p.\u00a0m. y te escribe por WhatsApp. No pagues otra vez.",
              "Someone from our team checks it between 8:00 am and 9:00 pm and messages you on WhatsApp. Please do not pay again.",
            )}
          </p>
        </Cabeza>
        <Detalle reserva={reserva} anticipoPagado />
        <div className="acciones">
          <BotonChat mensaje={ayuda} />
        </div>
      </>
    );
  }

  if (reserva.estado === "cancelada") {
    return (
      <>
        <Cabeza sello="neutro" titulo={t("Esta reserva está cancelada", "This booking is cancelled")}>
          <p>
            {t(
              "Si te corresponde una devolución del anticipo, te la hacemos en máximo 15 días calendario.",
              "If you are due a refund of your deposit, it takes up to 15 calendar days.",
            )}
          </p>
        </Cabeza>
        <div className="acciones">
          <VolverAReservar />
          <BotonChat
            mensaje={t(
              `Hola, tengo una duda sobre mi reserva cancelada ${reserva.codigo}.`,
              `Hi, I have a question about my cancelled booking ${reserva.codigo}.`,
            )}
          />
        </div>
      </>
    );
  }

  // Aprobado pero todavía sin confirmar: pasa solo por un instante.
  if (estadoPago === "PENDING" || estadoPago === "APPROVED") {
    return (
      <>
        <Cabeza
          sello={bancoSinResponder ? "espera" : "girando"}
          titulo={
            bancoSinResponder
              ? t("El banco todavía no responde", "The bank has not answered yet")
              : t("Esperando la respuesta del banco", "Waiting for the bank")
          }
        >
          {bancoSinResponder ? (
            <p>
              {/* La hora en español termina en punto ("3:32 p. m."), así que no va al final de la frase. */}
              {reserva.apartadaHasta &&
                t(
                  `Tu cabaña sigue apartada hasta las ${f.hora(reserva.apartadaHasta)} y no tienes que pagar otra vez. `,
                  `We are still holding your cabin until ${f.hora(reserva.apartadaHasta)} and you do not have to pay again. `,
                )}
              {t(
                "Recarga esta página en unos minutos para ver cómo quedó el pago.",
                "Reload this page in a few minutes to see the result.",
              )}
            </p>
          ) : (
            <p>
              {t(
                "Con PSE o Nequi puede tardar unos minutos. Esta página se actualiza sola. No pagues otra vez.",
                "PSE and Nequi can take a few minutes. This page updates itself. Please do not pay again.",
              )}
            </p>
          )}
        </Cabeza>
        {bancoSinResponder && (
          <div className="acciones">
            <button type="button" className="btn btn-sol" onClick={() => window.location.reload()}>
              {t("Revisar otra vez", "Check again")}
            </button>
            <BotonChat mensaje={ayuda} />
          </div>
        )}
        <Detalle reserva={reserva} />
      </>
    );
  }

  // Rechazado, anulado o con error.
  const quedaTiempo = urlPago !== null && reserva.apartadaHasta !== null;
  const sinCobro = estadoPago === "DECLINED" && t("No te cobramos nada. ", "You have not been charged. ");
  return (
    <>
      <Cabeza sello="mal" titulo={t("El pago no se aprobó", "The payment was not approved")}>
        <p>
          {sinCobro}
          {quedaTiempo
            ? t(
                `Hasta las ${f.hora(reserva.apartadaHasta!)} tu cabaña sigue apartada y puedes intentar otra vez, con el mismo medio de pago o con otro.`,
                `Until ${f.hora(reserva.apartadaHasta!)} we are still holding your cabin and you can try again, with the same payment method or another one.`,
              )
            : t(
                "Ya no queda tiempo para pagar este apartado. Mira si la cabaña sigue libre.",
                "There is no time left to pay for this hold. Check if the cabin is still free.",
              )}
        </p>
      </Cabeza>
      <div className="acciones">
        {quedaTiempo ? (
          <a href={urlPago} className="btn btn-sol">
            {t("Intentar otra vez", "Try again")}
          </a>
        ) : (
          <VolverAReservar>{t("Ver si sigue libre", "Check if it is still free")}</VolverAReservar>
        )}
        <BotonChat mensaje={ayuda}>{t("Pedir ayuda por el chat", "Get help on the chat")}</BotonChat>
      </div>
      <Detalle reserva={reserva} />
    </>
  );
}
