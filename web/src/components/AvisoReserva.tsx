import Link from "next/link";
import type { ReactNode } from "react";
import { mostrarFecha, pesos } from "@/lib/formato";

/** Lo que la API deja ver de una reserva (sin datos de contacto). */
export type ReservaPublica = {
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

const TONOS = {
  exito: "border-emerald-200 bg-emerald-50 text-emerald-950",
  atencion: "border-amber-200 bg-amber-50 text-amber-950",
  error: "border-red-200 bg-red-50 text-red-950",
  neutro: "border-slate-200 bg-white text-slate-900",
};

export function Aviso({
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

export function Detalle({
  reserva,
  anticipoPagado = false,
}: {
  reserva: ReservaPublica;
  anticipoPagado?: boolean;
}) {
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

export function VolverACotizar() {
  return (
    <Link
      href="/"
      className="mt-4 inline-block rounded-full bg-teal-700 px-5 py-2.5 font-semibold text-white hover:bg-teal-800"
    >
      Volver a cotizar
    </Link>
  );
}

/** Para las reservas pagadas: el registro de huéspedes que pide la TRA. */
export function IrAlRegistro({ enlace }: { enlace: string }) {
  return (
    <div className="mt-5 rounded-xl bg-white/70 p-4 text-slate-700">
      <p className="font-medium text-slate-900">Siguiente paso: registra a los huéspedes</p>
      <p className="mt-1">
        La ley pide registrar a todos los que se alojan. Hazlo ahora y no tienes que hacerlo al llegar.
      </p>
      <Link
        href={`/registro?r=${encodeURIComponent(enlace)}`}
        className="mt-3 inline-block rounded-full bg-teal-700 px-5 py-2.5 font-semibold text-white hover:bg-teal-800"
      >
        Registrar a los huéspedes
      </Link>
    </div>
  );
}
