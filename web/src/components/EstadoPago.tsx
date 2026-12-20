"use client";

import Link from "next/link";
import { use, useEffect, useState, type ReactNode } from "react";
import { browser } from "react-dom";
import { mostrarFecha, mostrarHora, pesos } from "@/lib/formato";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
/** Mientras el banco no responde, se vuelve a preguntar cada 3 segundos, hasta por 1 minuto. */
const ESPERA_MS = 3000;
const CONSULTAS_MAX = 20;

type Reserva = {
  codigo: string;
  estado: "apartada" | "confirmada" | "cancelada" | "vencida";
  cabana: string | null;
  llegada: string;
  salida: string;
  huespedes: number;
  total: number;
  anticipo: number;
  saldo: number;
  apartadaHasta: string | null;
};

type Respuesta = {
  estadoPago: "PENDING" | "APPROVED" | "DECLINED" | "VOIDED" | "ERROR";
  reserva: Reserva;
  /** Enlace para intentar otra vez, si el pago no pasó y todavía hay tiempo. */
  urlPago: string | null;
  /** Pago aprobado que el anfitrión tiene que revisar a mano. */
  requiereRevision: boolean;
};

/**
 * Wompi devuelve al huésped a /pago?id=<transacción>. Esta página le pregunta a
 * la API cómo quedó el pago; la API se lo pregunta a Wompi y confirma la reserva.
 */
export default function EstadoPago() {
  // El id del pago está en la dirección de la página, que solo existe en el navegador.
  use(browser("Lee el pago de la dirección de la página."));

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
          setError(typeof datos.error === "string" ? datos.error : "No pudimos revisar tu pago.");
          return;
        }
        setRespuesta(datos as Respuesta);
        if (datos.estadoPago === "PENDING") {
          if (vez < CONSULTAS_MAX) temporizador = setTimeout(() => void consultar(vez + 1), ESPERA_MS);
          else setBancoSinResponder(true);
        }
      } catch {
        if (!cancelado) setError("No se pudo conectar con el sistema de reservas.");
      }
    };
    void consultar(1);

    return () => {
      cancelado = true;
      clearTimeout(temporizador);
    };
  }, [idPago]);

  if (!API_URL) {
    return (
      <Aviso tono="error" titulo="Falta configuración">
        Falta configurar <code>NEXT_PUBLIC_API_URL</code> en <code>web/.env.local</code>.
      </Aviso>
    );
  }
  if (!idPago) {
    return (
      <Aviso tono="error" titulo="No encontramos el pago">
        <VolverACotizar />
      </Aviso>
    );
  }
  if (error) {
    return (
      <Aviso tono="error" titulo="No pudimos revisar tu pago">
        <p>{error}</p>
        <p className="mt-2">Si ya pagaste, no pagues otra vez: escríbenos por WhatsApp.</p>
      </Aviso>
    );
  }
  if (!respuesta) return <Aviso tono="neutro" titulo="Revisando tu pago…" />;

  const { estadoPago, reserva, urlPago, requiereRevision } = respuesta;

  if (reserva.estado === "confirmada") {
    return (
      <Aviso tono="exito" titulo="¡Tu reserva quedó confirmada!">
        <p>
          Tu código de reserva es <strong className="font-semibold">{reserva.codigo}</strong>. Antes de
          tu llegada te escribimos por WhatsApp para el registro de los huéspedes.
        </p>
        <Detalle reserva={reserva} anticipoPagado />
      </Aviso>
    );
  }

  if (requiereRevision) {
    return (
      <Aviso tono="atencion" titulo="Recibimos tu pago">
        <p>
          Tenemos que revisar tu reserva a mano y te escribimos pronto por WhatsApp. Tu código es{" "}
          <strong className="font-semibold">{reserva.codigo}</strong>.
        </p>
        <Detalle reserva={reserva} anticipoPagado />
      </Aviso>
    );
  }

  if (reserva.estado === "cancelada") {
    return (
      <Aviso tono="neutro" titulo="Esta reserva fue cancelada">
        <p>
          Si te corresponde una devolución del anticipo, te la hacemos en máximo 15 días calendario.
          Cualquier duda, escríbenos por WhatsApp con tu código{" "}
          <strong className="font-semibold">{reserva.codigo}</strong>.
        </p>
      </Aviso>
    );
  }

  // Aprobado pero todavía sin confirmar: pasa solo por un instante.
  if (estadoPago === "PENDING" || estadoPago === "APPROVED") {
    return (
      <Aviso tono="neutro" titulo="Esperando la confirmación del banco…">
        {bancoSinResponder && (
          <p>
            El banco todavía no responde.{" "}
            {reserva.apartadaHasta && (
              <>Tu cabaña sigue apartada hasta las {mostrarHora(reserva.apartadaHasta)} y </>
            )}
            {reserva.apartadaHasta ? "puedes" : "Puedes"} recargar esta página en unos minutos para
            ver cómo quedó el pago.
          </p>
        )}
        <Detalle reserva={reserva} />
      </Aviso>
    );
  }

  // Rechazado, anulado o con error.
  return (
    <Aviso tono="error" titulo="El pago no se aprobó">
      {urlPago && reserva.apartadaHasta ? (
        <>
          {/* La hora en español termina en punto ("3:32 p. m."), así que no va al final de la frase. */}
          <p>
            Tu cabaña sigue apartada hasta las {mostrarHora(reserva.apartadaHasta)} y puedes intentar
            otra vez, con el mismo medio de pago o con otro.
          </p>
          <a
            href={urlPago}
            className="mt-4 inline-block rounded-full bg-teal-700 px-5 py-2.5 font-semibold text-white hover:bg-teal-800"
          >
            Intentar de nuevo
          </a>
        </>
      ) : (
        <>
          <p>Ya no queda tiempo para pagar este apartado.</p>
          <VolverACotizar />
        </>
      )}
      <Detalle reserva={reserva} />
    </Aviso>
  );
}

const TONOS = {
  exito: "border-emerald-200 bg-emerald-50 text-emerald-950",
  atencion: "border-amber-200 bg-amber-50 text-amber-950",
  error: "border-red-200 bg-red-50 text-red-950",
  neutro: "border-slate-200 bg-white text-slate-900",
};

function Aviso({
  tono,
  titulo,
  children,
}: {
  tono: keyof typeof TONOS;
  titulo: string;
  children?: ReactNode;
}) {
  return (
    <section className={`rounded-2xl border p-6 shadow-sm ${TONOS[tono]}`} aria-live="polite">
      <h1 className="text-xl font-semibold">{titulo}</h1>
      {children && <div className="mt-3 text-sm leading-relaxed">{children}</div>}
    </section>
  );
}

function Detalle({ reserva, anticipoPagado = false }: { reserva: Reserva; anticipoPagado?: boolean }) {
  const filas: [string, string][] = [
    ["Código", reserva.codigo],
    ["Cabaña", reserva.cabana ?? "—"],
    ["Llegada", mostrarFecha(reserva.llegada)],
    ["Salida", mostrarFecha(reserva.salida)],
    ["Huéspedes", String(reserva.huespedes)],
    ["Total", pesos.format(reserva.total)],
    [anticipoPagado ? "Anticipo pagado" : "Anticipo", pesos.format(reserva.anticipo)],
    ["Saldo al llegar", pesos.format(reserva.saldo)],
  ];
  return (
    <dl className="mt-5 divide-y divide-black/10 rounded-xl bg-white/70 px-4 text-slate-700">
      {filas.map(([nombre, valor]) => (
        <div key={nombre} className="flex justify-between gap-4 py-2">
          <dt>{nombre}</dt>
          <dd className="font-medium text-slate-900">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

function VolverACotizar() {
  return (
    <Link
      href="/"
      className="mt-4 inline-block rounded-full bg-teal-700 px-5 py-2.5 font-semibold text-white hover:bg-teal-800"
    >
      Volver a cotizar
    </Link>
  );
}
