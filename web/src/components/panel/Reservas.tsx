"use client";

import { useState } from "react";
import { mostrarFecha, pesos } from "@/lib/formato";
import type { Reserva } from "./api";
import Cancelar from "./Cancelar";
import { Boton, Vacio } from "./piezas";

const CANALES: Record<string, string> = {
  directa: "Directa",
  airbnb: "Airbnb",
  booking: "Booking",
  expedia: "Expedia",
  otro: "Otro canal",
  bloqueo: "Bloqueo",
};

export default function Reservas({ reservas, alCambiar }: { reservas: Reserva[]; alCambiar: () => void }) {
  const [porCancelar, setPorCancelar] = useState<Reserva | null>(null);

  if (reservas.length === 0) return <Vacio>No hay reservas próximas.</Vacio>;
  return (
    <>
      <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-5 shadow-sm">
        {reservas.map((r) => (
          <li
            key={r.codigo ?? `${r.cabana}-${r.llegada}`}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4"
          >
            <div className="min-w-0">
              <p className="font-medium text-slate-900">
                {r.cabana} · {mostrarFecha(r.llegada)} a {mostrarFecha(r.salida)}
              </p>
              <p className="mt-0.5 text-sm text-slate-600">
                {[
                  CANALES[r.canal] ?? r.canal,
                  r.huesped,
                  r.canal !== "bloqueo" && `${r.huespedes} ${r.huespedes === 1 ? "huésped" : "huéspedes"}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                {r.codigo && <span className="whitespace-nowrap"> · {r.codigo}</span>}
              </p>
              {r.cancelable && r.anticipo !== null && r.total !== null && (
                <p className="mt-0.5 text-sm text-slate-500">
                  Anticipo {pesos.format(r.anticipo)}, faltan {pesos.format(r.total - r.anticipo)}
                </p>
              )}
            </div>
            {r.estado === "apartada" ? (
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                Esperando el pago
              </span>
            ) : (
              r.cancelable && (
                <Boton estilo="secundario" onClick={() => setPorCancelar(r)}>
                  Cancelar…
                </Boton>
              )
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-slate-500">
        Las reservas de Airbnb, Booking y Expedia se cancelan en cada plataforma.
      </p>
      {porCancelar && (
        <Cancelar
          reserva={porCancelar}
          alCerrar={() => setPorCancelar(null)}
          alCancelar={() => {
            setPorCancelar(null);
            alCambiar();
          }}
        />
      )}
    </>
  );
}
