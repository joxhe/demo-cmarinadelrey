"use client";

import { use, useEffect, useState } from "react";
import { browser } from "react-dom";
import {
  Aviso,
  Detalle,
  IrAlRegistro,
  VolverACotizar,
  type ReservaPublica,
} from "@/components/AvisoReserva";
import { mostrarHora, pesos } from "@/lib/formato";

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
          setError(typeof datos.error === "string" ? datos.error : "No pudimos abrir tu pago.");
          return;
        }
        setRespuesta(datos as Respuesta);
      } catch {
        if (!cancelado) setError("No se pudo conectar con el sistema de reservas.");
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [enlace]);

  if (!API_URL) {
    return (
      <Aviso tono="error" titulo="Falta configuración">
        Falta configurar <code>NEXT_PUBLIC_API_URL</code> en <code>web/.env.local</code>.
      </Aviso>
    );
  }
  if (!enlace || error) {
    return (
      <Aviso tono="error" titulo="No pudimos abrir tu pago">
        <p>{error ?? "Este enlace de pago no es válido. Pide uno nuevo por el chat."}</p>
      </Aviso>
    );
  }
  if (!respuesta) return <Aviso tono="neutro" titulo="Buscando tu reserva…" />;

  const { reserva, urlPago, registro } = respuesta;

  if (reserva.estado === "confirmada") {
    return (
      <Aviso tono="exito" titulo="Esta reserva ya está pagada">
        <p>
          No tienes que pagar nada más por ahora. Tu código es{" "}
          <strong className="font-semibold">{reserva.codigo}</strong>.
        </p>
        {registro && <IrAlRegistro enlace={registro} />}
        <Detalle reserva={reserva} anticipoPagado />
      </Aviso>
    );
  }

  if (reserva.estado === "cancelada") {
    return (
      <Aviso tono="neutro" titulo="Esta reserva fue cancelada">
        <p>
          Cualquier duda, escríbenos por el chat con tu código{" "}
          <strong className="font-semibold">{reserva.codigo}</strong>.
        </p>
      </Aviso>
    );
  }

  if (urlPago && reserva.apartadaHasta) {
    return (
      <Aviso tono="neutro" titulo="Paga el anticipo de tu reserva">
        {/* La hora en español termina en punto ("3:32 p. m."), así que no va al final de la frase. */}
        <p>
          Tu cabaña está apartada hasta las {mostrarHora(reserva.apartadaHasta)} y para confirmarla
          pagas el anticipo en Wompi, con tarjeta, Nequi o PSE.
        </p>
        <a
          href={urlPago}
          className="mt-4 inline-block rounded-full bg-teal-700 px-5 py-2.5 font-semibold text-white hover:bg-teal-800"
        >
          Pagar {pesos.format(reserva.anticipo)}
        </a>
        <p className="mt-3 text-slate-600">
          Si ya pagaste, no pagues otra vez: la confirmación te llega por el chat.
        </p>
        <Detalle reserva={reserva} />
      </Aviso>
    );
  }

  // Vencida, o apartada pero sin tiempo para pagar.
  return (
    <Aviso tono="atencion" titulo="Se acabó el tiempo para pagar">
      <p>
        La cabaña ya no está apartada. Escríbenos por el chat y, si sigue libre, te la apartamos otra
        vez.
      </p>
      <VolverACotizar />
    </Aviso>
  );
}
