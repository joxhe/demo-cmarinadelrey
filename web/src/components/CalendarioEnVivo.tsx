"use client";

import { use, useEffect, useState, type ReactNode } from "react";
import { browser } from "react-dom";
import { obtenerSupabase, supabaseConfigurado } from "@/lib/supabase";

const NOCHES_VISIBLES = 28;
const ZONA_HORARIA = "America/Bogota";
const DURACION_DESTELLO_MS = 2500;

type Cabana = { id: number; nombre: string };
type FilaDisponibilidad = { cabana_id: number; noche: string; libre: boolean };
type Conexion = "conectando" | "en-vivo" | "sin-conexion";

/** Fecha de hoy en Colombia, como AAAA-MM-DD. */
function hoyEnColombia(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_HORARIA }).format(new Date());
}

function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const fecha = (noche: string) => new Date(`${noche}T00:00:00Z`);
const formatoDiaSemana = new Intl.DateTimeFormat("es-CO", { weekday: "short", timeZone: "UTC" });
const formatoMes = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" });
const formatoLargo = new Intl.DateTimeFormat("es-CO", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

const clave = (cabanaId: number, noche: string) => `${cabanaId}|${noche}`;

/** "diciembre de 2026" → "Diciembre de 2026" (la clase `capitalize` pondría "De"). */
const conMayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Agrupa las noches por mes para la fila de encabezado. */
function agruparPorMes(noches: string[]) {
  const grupos: { mes: string; noches: number }[] = [];
  for (const noche of noches) {
    const mes = formatoMes.format(fecha(noche));
    const ultimo = grupos.at(-1);
    if (ultimo?.mes === mes) ultimo.noches += 1;
    else grupos.push({ mes, noches: 1 });
  }
  return grupos;
}

export default function CalendarioEnVivo() {
  // El calendario depende de la fecha de hoy y de la conexión en vivo, así que
  // solo se pinta en el navegador. Mientras tanto se ve el `fallback` de la página.
  use(browser("El calendario depende de la fecha de hoy y de la conexión en vivo con Supabase."));

  const [noches] = useState(() => {
    const hoy = hoyEnColombia();
    return Array.from({ length: NOCHES_VISIBLES }, (_, i) => sumarDias(hoy, i));
  });
  const [cabanas, setCabanas] = useState<Cabana[]>([]);
  const [ocupadas, setOcupadas] = useState<Set<string>>(() => new Set());
  const [destellos, setDestellos] = useState<Set<string>>(() => new Set());
  const [conexion, setConexion] = useState<Conexion>("conectando");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseConfigurado) return;

    const supabase = obtenerSupabase();
    const desde = noches[0];
    const hasta = sumarDias(noches[noches.length - 1], 1);
    const temporizadores: number[] = [];
    let activo = true;

    // Se llama cada vez que el canal queda suscrito, también después de una
    // reconexión, para recuperar cambios que hayan pasado sin conexión.
    async function cargar() {
      const [resCabanas, resOcupadas] = await Promise.all([
        supabase.from("cabanas").select("id, nombre").order("id"),
        supabase
          .from("disponibilidad")
          .select("cabana_id, noche, libre")
          .eq("libre", false)
          .gte("noche", desde)
          .lt("noche", hasta),
      ]);
      if (!activo) return;
      if (resCabanas.error || resOcupadas.error) {
        setError("No se pudo leer la disponibilidad. Revisa la conexión con Supabase.");
        return;
      }
      setError(null);
      setCabanas(resCabanas.data as Cabana[]);
      setOcupadas(
        new Set((resOcupadas.data as FilaDisponibilidad[]).map((f) => clave(f.cabana_id, f.noche))),
      );
    }

    function destellar(k: string) {
      setDestellos((antes) => new Set(antes).add(k));
      temporizadores.push(
        window.setTimeout(() => {
          setDestellos((antes) => {
            const siguiente = new Set(antes);
            siguiente.delete(k);
            return siguiente;
          });
        }, DURACION_DESTELLO_MS),
      );
    }

    const canal = supabase
      // Nombre único por montaje, para que React en desarrollo no choque con el canal anterior.
      .channel(`disponibilidad-${Math.random().toString(36).slice(2)}`)
      .on<FilaDisponibilidad>(
        "postgres_changes",
        { event: "*", schema: "public", table: "disponibilidad" },
        (cambio) => {
          const fila = cambio.eventType === "DELETE" ? cambio.old : cambio.new;
          if (fila.cabana_id === undefined || fila.noche === undefined) return;
          const k = clave(fila.cabana_id, fila.noche);
          const ocupada = cambio.eventType !== "DELETE" && fila.libre === false;
          setOcupadas((antes) => {
            const siguiente = new Set(antes);
            if (ocupada) siguiente.add(k);
            else siguiente.delete(k);
            return siguiente;
          });
          destellar(k);
        },
      )
      .subscribe((estado) => {
        if (!activo) return;
        if (estado === "SUBSCRIBED") {
          setConexion("en-vivo");
          void cargar();
        } else {
          setConexion("sin-conexion");
        }
      });

    return () => {
      activo = false;
      temporizadores.forEach((t) => window.clearTimeout(t));
      void supabase.removeChannel(canal);
    };
  }, [noches]);

  if (!supabaseConfigurado) {
    return (
      <Aviso>
        Falta configurar Supabase: llena <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> en{" "}
        <code>web/.env.local</code> y reinicia <code>npm run dev</code>.
      </Aviso>
    );
  }

  const hoy = noches[0];
  const libresHoy = cabanas.filter((c) => !ocupadas.has(clave(c.id, hoy))).length;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Disponibilidad</h2>
          {cabanas.length > 0 && (
            <p className="text-sm text-slate-600">
              Esta noche hay {libresHoy} de {cabanas.length} cabañas libres.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600">
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm bg-emerald-100 ring-1 ring-emerald-300" /> Libre
          </span>
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm bg-slate-800" /> Ocupada
          </span>
          <IndicadorConexion conexion={conexion} />
        </div>
      </div>

      {error && <p className="px-5 pt-4 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto px-3 py-4">
        <table className="border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-white" />
              {agruparPorMes(noches).map((g) => (
                <th
                  key={g.mes}
                  colSpan={g.noches}
                  className="px-1 pb-1 text-left font-semibold text-slate-700"
                >
                  {conMayuscula(g.mes)}
                </th>
              ))}
            </tr>
            <tr>
              <th className="sticky left-0 z-10 bg-white" />
              {noches.map((noche) => (
                <th
                  key={noche}
                  scope="col"
                  className={`w-9 font-normal ${noche === hoy ? "text-teal-700" : "text-slate-500"}`}
                >
                  <div className="capitalize">{formatoDiaSemana.format(fecha(noche)).replace(".", "")}</div>
                  <div className={`text-sm ${noche === hoy ? "font-bold" : "font-medium text-slate-800"}`}>
                    {fecha(noche).getUTCDate()}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cabanas.map((cabana) => (
              <tr key={cabana.id}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 whitespace-nowrap bg-white pr-3 text-left text-sm font-medium text-slate-800"
                >
                  {cabana.nombre}
                </th>
                {noches.map((noche) => {
                  const k = clave(cabana.id, noche);
                  const ocupada = ocupadas.has(k);
                  return (
                    <td key={noche} className="p-0">
                      <div
                        title={`${cabana.nombre}, ${formatoLargo.format(fecha(noche))}: ${ocupada ? "ocupada" : "libre"}`}
                        className={`h-9 w-9 rounded-md transition-all duration-500 ${
                          ocupada ? "bg-slate-800" : "bg-emerald-100 ring-1 ring-inset ring-emerald-200"
                        } ${destellos.has(k) ? "scale-110 ring-4 ring-amber-400" : ""}`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {cabanas.length === 0 && !error && (
          <p className="px-2 py-6 text-sm text-slate-500">Cargando cabañas…</p>
        )}
      </div>
    </section>
  );
}

function IndicadorConexion({ conexion }: { conexion: Conexion }) {
  if (conexion === "en-vivo") {
    return (
      <span className="flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 font-medium text-emerald-800">
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
        </span>
        En vivo
      </span>
    );
  }
  if (conexion === "sin-conexion") {
    return (
      <span className="rounded-full bg-red-50 px-3 py-1 font-medium text-red-700">
        Sin conexión, reintentando…
      </span>
    );
  }
  return <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">Conectando…</span>;
}

function Aviso({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
      {children}
    </div>
  );
}
