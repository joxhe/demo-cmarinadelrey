"use client";

import { useRef, useState } from "react";
import { mostrarFecha, pesos } from "@/lib/formato";
import { llamar, mensajeDe, type Calculo, type Reserva } from "./api";
import { Boton, MensajeError } from "./piezas";

type Quien = "huesped" | "anfitrion";

const MOTIVOS: Record<string, string> = {
  politica: "según la política que aceptó al reservar",
  retracto: "por su derecho de retracto",
  cancela_anfitrion: "porque cancelan ustedes",
};

/** Ventana para cancelar una reserva pagada. Muestra cuánto se devuelve antes de confirmar. */
export default function Cancelar({
  reserva,
  alCerrar,
  alCancelar,
}: {
  reserva: Reserva;
  alCerrar: () => void;
  alCancelar: () => void;
}) {
  const [quien, setQuien] = useState<Quien | null>(null);
  const [calculo, setCalculo] = useState<Calculo | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Si cambia de opción rápido, solo cuenta la última respuesta.
  const ultima = useRef(0);

  async function escoger(nuevo: Quien) {
    const esta = ++ultima.current;
    setQuien(nuevo);
    setCalculo(null);
    setError(null);
    try {
      const r = await llamar<Calculo>(`/reservas/${reserva.codigo}/cancelacion?por=${nuevo}`);
      if (esta === ultima.current) setCalculo(r);
    } catch (fallo) {
      if (esta === ultima.current) setError(mensajeDe(fallo));
    }
  }

  async function cancelar() {
    if (!quien || !calculo) return;
    setCancelando(true);
    setError(null);
    try {
      await llamar(`/reservas/${reserva.codigo}/cancelar`, { por: quien, valor: calculo.valor });
      alCancelar();
    } catch (fallo) {
      setError(mensajeDe(fallo));
      setCalculo(null);
      setQuien(null);
      setCancelando(false);
    }
  }

  return (
    <dialog
      ref={(ventana) => {
        if (ventana && !ventana.open) ventana.showModal();
      }}
      onClose={alCerrar}
      aria-labelledby="titulo-cancelar"
      className="m-auto w-full max-w-md rounded-2xl bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-900/50"
    >
      <h2 id="titulo-cancelar" className="text-lg font-semibold">
        Cancelar {reserva.codigo}
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        {reserva.huesped} · {reserva.cabana} · {mostrarFecha(reserva.llegada)} a{" "}
        {mostrarFecha(reserva.salida)}
      </p>

      <fieldset className="mt-5" disabled={cancelando}>
        <legend className="text-sm font-medium">¿Quién cancela?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(
            [
              ["huesped", "El huésped"],
              ["anfitrion", "Nosotros"],
            ] as const
          ).map(([valor, texto]) => (
            <label
              key={valor}
              className="cursor-pointer rounded-full border border-slate-300 px-4 py-2 text-sm has-checked:border-teal-700 has-checked:bg-teal-50 has-checked:font-semibold has-checked:text-teal-800 has-focus-visible:ring-2 has-focus-visible:ring-teal-600"
            >
              <input
                type="radio"
                name="quien"
                className="sr-only"
                checked={quien === valor}
                onChange={() => void escoger(valor)}
              />
              {texto}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-5 min-h-20" aria-live="polite">
        {quien && !calculo && !error && <p className="text-sm text-slate-500">Calculando…</p>}
        {calculo &&
          (calculo.valor > 0 ? (
            <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
              <p className="text-2xl font-semibold text-slate-900 tabular-nums">
                {pesos.format(calculo.valor)}
              </p>
              <p className="mt-1">
                Se le devuelve el {calculo.porcentaje} % del anticipo, {MOTIVOS[calculo.motivo]}.
                {calculo.comision > 0 && ` Ya se descontó la comisión de ${pesos.format(calculo.comision)}.`}
              </p>
            </div>
          ) : (
            <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
              No hay devolución, {MOTIVOS[calculo.motivo]}.
            </p>
          ))}
        {error && <MensajeError>{error}</MensajeError>}
      </div>

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Boton estilo="secundario" onClick={alCerrar} disabled={cancelando}>
          Volver
        </Boton>
        <Boton estilo="peligro" onClick={() => void cancelar()} disabled={!calculo || cancelando}>
          {cancelando ? "Cancelando…" : "Cancelar la reserva"}
        </Boton>
      </div>
    </dialog>
  );
}
