"use client";

import { use, useRef, useState, type CSSProperties } from "react";
import { browser } from "react-dom";
import { DayPicker, type DateRange } from "react-day-picker";
import { es } from "react-day-picker/locale";
import "react-day-picker/style.css";
import FormularioReserva from "@/components/FormularioReserva";
import { mostrarFecha, pesos } from "@/lib/formato";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const HUESPEDES_MAX = 6;

type TipoTemporada = "baja" | "festivo" | "alta";

type Cotizacion = {
  llegada: string;
  salida: string;
  huespedes: number;
  noches: { noche: string; temporada: TipoTemporada; precio: number }[];
  total: number;
  anticipo: number;
  saldo: number;
  porcentajeAnticipo: number;
  cabanasLibres: { id: number; nombre: string }[];
  /** La política de cancelación en frases, con los valores de esta cotización. */
  politicaCancelacion: string[];
};

const NOMBRE_TEMPORADA: Record<TipoTemporada, string> = {
  baja: "temporada baja",
  festivo: "puente festivo",
  alta: "temporada alta",
};

/** Fecha del calendario (hora local) → AAAA-MM-DD. */
function aTexto(d: Date): string {
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mes}-${dia}`;
}

/** Junta las noches que cuestan lo mismo: "3 noches · temporada alta · $1.000.000". */
function agruparNoches(noches: Cotizacion["noches"]) {
  const grupos = new Map<string, { temporada: TipoTemporada; precio: number; cantidad: number }>();
  for (const n of noches) {
    const k = `${n.temporada}|${n.precio}`;
    const grupo = grupos.get(k);
    if (grupo) grupo.cantidad += 1;
    else grupos.set(k, { temporada: n.temporada, precio: n.precio, cantidad: 1 });
  }
  return [...grupos.values()];
}

export default function Cotizador() {
  // Depende de la fecha de hoy (días pasados bloqueados), así que solo se pinta en el navegador.
  use(browser("El cotizador depende de la fecha de hoy."));

  const [hoy] = useState(() => new Date());
  const [rango, setRango] = useState<DateRange | undefined>();
  const [huespedes, setHuespedes] = useState(2);
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Si el usuario cambia las fechas rápido, solo cuenta la última respuesta.
  const ultimaSolicitud = useRef(0);

  async function pedirCotizacion(nuevoRango: DateRange | undefined, nuevosHuespedes: number) {
    const llegada = nuevoRango?.from ? aTexto(nuevoRango.from) : null;
    const salida = nuevoRango?.to ? aTexto(nuevoRango.to) : null;
    if (!llegada || !salida || salida <= llegada) {
      setCotizacion(null);
      setError(null);
      return;
    }

    const solicitud = ++ultimaSolicitud.current;
    setCargando(true);
    setError(null);
    try {
      const respuesta = await fetch(`${API_URL}/cotizar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ llegada, salida, huespedes: nuevosHuespedes }),
      });
      const datos = await respuesta.json();
      if (solicitud !== ultimaSolicitud.current) return;
      if (!respuesta.ok) {
        setCotizacion(null);
        setError(typeof datos.error === "string" ? datos.error : "Revisa las fechas y los huéspedes.");
        return;
      }
      setCotizacion(datos as Cotizacion);
    } catch {
      if (solicitud !== ultimaSolicitud.current) return;
      setCotizacion(null);
      setError("No se pudo conectar con el sistema de reservas. ¿Está corriendo la API?");
    } finally {
      if (solicitud === ultimaSolicitud.current) setCargando(false);
    }
  }

  function cambiarRango(nuevo: DateRange | undefined) {
    setRango(nuevo);
    void pedirCotizacion(nuevo, huespedes);
  }

  function cambiarHuespedes(cantidad: number) {
    const nueva = Math.min(HUESPEDES_MAX, Math.max(1, cantidad));
    setHuespedes(nueva);
    void pedirCotizacion(rango, nueva);
  }

  if (!API_URL) {
    return (
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
        Falta configurar <code>NEXT_PUBLIC_API_URL</code> en <code>web/.env.local</code>.
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 px-5 py-4">
        <h2 className="text-lg font-semibold text-slate-900">Cotiza tu estadía</h2>
        <p className="text-sm text-slate-600">
          Escoge la llegada y la salida. El precio sale según la temporada y el número de huéspedes.
        </p>
      </div>

      <div className="grid gap-6 p-5 lg:grid-cols-[auto_1fr]">
        <div>
          <DayPicker
            mode="range"
            locale={es}
            numberOfMonths={2}
            selected={rango}
            onSelect={cambiarRango}
            disabled={{ before: hoy }}
            startMonth={hoy}
            style={
              {
                "--rdp-accent-color": "#0f766e",
                "--rdp-accent-background-color": "#ccfbf1",
              } as CSSProperties
            }
          />

          <div className="mt-4 flex items-center gap-4">
            <span className="text-sm font-medium text-slate-700">Huéspedes</span>
            <div className="flex items-center rounded-full border border-slate-300">
              <button
                type="button"
                onClick={() => cambiarHuespedes(huespedes - 1)}
                disabled={huespedes <= 1}
                className="h-9 w-9 rounded-full text-lg text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                aria-label="Un huésped menos"
              >
                −
              </button>
              <span className="w-8 text-center font-semibold text-slate-900" aria-live="polite">
                {huespedes}
              </span>
              <button
                type="button"
                onClick={() => cambiarHuespedes(huespedes + 1)}
                disabled={huespedes >= HUESPEDES_MAX}
                className="h-9 w-9 rounded-full text-lg text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                aria-label="Un huésped más"
              >
                +
              </button>
            </div>
          </div>
        </div>

        <Resultado
          cotizacion={cotizacion}
          cargando={cargando}
          error={error}
          // Si la cabaña se ocupó mientras el huésped llenaba el formulario, se vuelve a cotizar.
          alOcuparse={() => void pedirCotizacion(rango, huespedes)}
        />
      </div>
    </section>
  );
}

function Resultado({
  cotizacion,
  cargando,
  error,
  alOcuparse,
}: {
  cotizacion: Cotizacion | null;
  cargando: boolean;
  error: string | null;
  alOcuparse: () => void;
}) {
  if (error) {
    return <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>;
  }
  if (!cotizacion) {
    return (
      <div className="flex items-center rounded-xl bg-slate-50 p-6 text-sm text-slate-500">
        {cargando ? "Calculando…" : "Escoge las fechas en el calendario para ver el precio."}
      </div>
    );
  }

  const cantidadNoches = cotizacion.noches.length;
  const hayCabanas = cotizacion.cabanasLibres.length > 0;

  return (
    <div className={`rounded-xl bg-slate-50 p-5 transition-opacity ${cargando ? "opacity-50" : ""}`}>
      <p className="text-sm text-slate-600">
        {mostrarFecha(cotizacion.llegada)} → {mostrarFecha(cotizacion.salida)} ·{" "}
        {cantidadNoches} {cantidadNoches === 1 ? "noche" : "noches"} · {cotizacion.huespedes}{" "}
        {cotizacion.huespedes === 1 ? "huésped" : "huéspedes"}
      </p>

      <ul className="mt-4 space-y-1 text-sm text-slate-700">
        {agruparNoches(cotizacion.noches).map((g) => (
          <li key={`${g.temporada}-${g.precio}`} className="flex justify-between gap-4">
            <span>
              {g.cantidad} {g.cantidad === 1 ? "noche" : "noches"} en {NOMBRE_TEMPORADA[g.temporada]} ×{" "}
              {pesos.format(g.precio)}
            </span>
            <span>{pesos.format(g.precio * g.cantidad)}</span>
          </li>
        ))}
      </ul>

      <dl className="mt-4 space-y-1 border-t border-slate-200 pt-4 text-sm">
        <div className="flex justify-between text-base font-semibold text-slate-900">
          <dt>Total</dt>
          <dd>{pesos.format(cotizacion.total)}</dd>
        </div>
        <div className="flex justify-between text-teal-800">
          <dt>Anticipo para apartar ({Math.round(cotizacion.porcentajeAnticipo * 100)} %)</dt>
          <dd className="font-semibold">{pesos.format(cotizacion.anticipo)}</dd>
        </div>
        <div className="flex justify-between text-slate-600">
          <dt>Saldo al llegar</dt>
          <dd>{pesos.format(cotizacion.saldo)}</dd>
        </div>
      </dl>

      <div className="mt-5 border-t border-slate-200 pt-4">
        {hayCabanas ? (
          <>
            <p className="text-sm text-slate-700">
              {cotizacion.cabanasLibres.length === 1 ? (
                <>
                  Queda 1 cabaña libre para esas fechas:{" "}
                  <span className="font-medium">{cotizacion.cabanasLibres[0]?.nombre}</span>.
                </>
              ) : (
                `Hay ${cotizacion.cabanasLibres.length} cabañas libres para esas fechas. Escoge una:`
              )}
            </p>
            <FormularioReserva
              llegada={cotizacion.llegada}
              salida={cotizacion.salida}
              huespedes={cotizacion.huespedes}
              anticipo={cotizacion.anticipo}
              cabanasLibres={cotizacion.cabanasLibres}
              politicaCancelacion={cotizacion.politicaCancelacion}
              deshabilitado={cargando}
              alOcuparse={alOcuparse}
            />
          </>
        ) : (
          <p className="text-sm font-medium text-red-700">
            No hay cabañas libres para esas fechas. Prueba con otras noches.
          </p>
        )}
      </div>
    </div>
  );
}
