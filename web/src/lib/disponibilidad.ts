"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { inicioDeMes, nochesDe, sumarDias } from "./fechas";
import { obtenerSupabase, supabaseConfigurado } from "./supabase";

const DURACION_DESTELLO_MS = 2500;
/** Supabase devuelve máximo 1.000 filas: con 6 cabañas alcanza para 5 meses (930). */
const MESES_POR_CONSULTA = 5;

type Cabana = { id: number; nombre: string };
type FilaDisponibilidad = { cabana_id: number; noche: string; libre: boolean };
type Conexion = "conectando" | "en-vivo" | "sin-conexion";

export type Disponibilidad = {
  cabanas: Cabana[];
  /** Los ids de las cabañas libres esa noche. */
  libres: (noche: string) => number[];
  /** Las noches que acaban de cambiar, para que se note en el calendario. */
  destellos: Set<string>;
  /** Hasta qué día se conoce la disponibilidad, sin incluirlo. Null si todavía no ha cargado. */
  conocidaHasta: string | null;
  conexion: Conexion;
  fallo: boolean;
  reintentar: () => void;
};

const clave = (cabanaId: number, noche: string) => `${cabanaId}|${noche}`;

/**
 * Qué cabañas están ocupadas cada noche, desde `desde` y hasta `hasta` (sin
 * incluirla). Se actualiza sola cuando entra o se cancela una reserva por
 * cualquier canal.
 */
export function useDisponibilidad(desde: string, hasta: string): Disponibilidad {
  const [cabanas, setCabanas] = useState<Cabana[]>([]);
  const [ocupadas, setOcupadas] = useState<Set<string>>(() => new Set());
  const [destellos, setDestellos] = useState<Set<string>>(() => new Set());
  const [conocidaHasta, setConocidaHasta] = useState<string | null>(null);
  const [conexion, setConexion] = useState<Conexion>("conectando");
  const [fallo, setFallo] = useState(false);
  // Cada vez que cambia se vuelve a leer todo.
  const [vuelta, setVuelta] = useState(0);
  const reintentar = useCallback(() => setVuelta((v) => v + 1), []);
  // Cuenta los cambios en vivo, para no taparlos con una lectura que venía de antes.
  const cambios = useRef(0);

  // Los cambios en vivo. Cada vez que el canal queda suscrito, también después de
  // una reconexión, se lee todo otra vez para recuperar lo que pasó sin conexión.
  useEffect(() => {
    if (!supabaseConfigurado) return;
    const supabase = obtenerSupabase();
    const temporizadores: number[] = [];
    let activo = true;

    function destellar(noche: string) {
      setDestellos((antes) => new Set(antes).add(noche));
      temporizadores.push(
        window.setTimeout(() => {
          setDestellos((antes) => {
            const siguiente = new Set(antes);
            siguiente.delete(noche);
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
          cambios.current += 1;
          setOcupadas((antes) => {
            const siguiente = new Set(antes);
            if (ocupada) siguiente.add(k);
            else siguiente.delete(k);
            return siguiente;
          });
          destellar(fila.noche);
        },
      )
      .subscribe((estado) => {
        if (!activo) return;
        if (estado === "SUBSCRIBED") {
          setConexion("en-vivo");
          reintentar();
        } else {
          setConexion("sin-conexion");
        }
      });

    return () => {
      activo = false;
      temporizadores.forEach((t) => window.clearTimeout(t));
      void supabase.removeChannel(canal);
    };
  }, [reintentar]);

  // La lectura completa. No espera al canal: sin conexión en vivo también se ve.
  useEffect(() => {
    if (!supabaseConfigurado) return;
    let activo = true;
    const supabase = obtenerSupabase();

    const tramos: [string, string][] = [];
    for (let inicio = desde; inicio < hasta; ) {
      const siguiente = inicioDeMes(inicio, MESES_POR_CONSULTA);
      const fin = siguiente < hasta ? siguiente : hasta;
      tramos.push([inicio, fin]);
      inicio = fin;
    }

    async function leer() {
      const antes = cambios.current;
      const [resCabanas, ...resTramos] = await Promise.all([
        supabase.from("cabanas").select("id, nombre").order("id"),
        ...tramos.map(([inicio, fin]) =>
          supabase
            .from("disponibilidad")
            .select("cabana_id, noche")
            .eq("libre", false)
            .gte("noche", inicio)
            .lt("noche", fin),
        ),
      ]);
      if (!activo) return;
      if (resCabanas.error || resTramos.some((r) => r.error)) {
        setFallo(true);
        return;
      }
      // Entró un cambio en vivo mientras se leía: se lee otra vez para no perderlo.
      if (cambios.current !== antes) {
        reintentar();
        return;
      }
      setFallo(false);
      setCabanas(resCabanas.data as Cabana[]);
      setOcupadas(
        new Set(
          resTramos.flatMap((r) =>
            (r.data as Pick<FilaDisponibilidad, "cabana_id" | "noche">[]).map((f) => clave(f.cabana_id, f.noche)),
          ),
        ),
      );
      setConocidaHasta(hasta);
    }
    leer().catch(() => activo && setFallo(true));

    return () => {
      activo = false;
    };
  }, [desde, hasta, vuelta, reintentar]);

  const libres = useCallback(
    (noche: string) => cabanas.filter((c) => !ocupadas.has(clave(c.id, noche))).map((c) => c.id),
    [cabanas, ocupadas],
  );

  return useMemo(
    () => ({ cabanas, libres, destellos, conocidaHasta, conexion, fallo, reintentar }),
    [cabanas, libres, destellos, conocidaHasta, conexion, fallo, reintentar],
  );
}

/** ¿Hay al menos una cabaña libre todas esas noches? */
export function hayCabanaLibre(d: Disponibilidad, llegada: string, salida: string): boolean {
  let siguen = d.cabanas.map((c) => c.id);
  for (const noche of nochesDe(llegada, salida)) {
    const libres = d.libres(noche);
    siguen = siguen.filter((id) => libres.includes(id));
    if (siguen.length === 0) return false;
  }
  return siguen.length > 0;
}

/**
 * Las fechas libres más cercanas a las que pidió, con las mismas noches. Null si no
 * hay ninguna en los días que ya se conocen.
 */
export function fechasCercanas(
  d: Disponibilidad,
  hoy: string,
  llegada: string,
  noches: number,
): { llegada: string; salida: string } | null {
  if (!d.conocidaHasta) return null;
  for (let distancia = 1; distancia <= 60; distancia++) {
    for (const dias of [distancia, -distancia]) {
      const inicio = sumarDias(llegada, dias);
      const fin = sumarDias(inicio, noches);
      if (inicio < hoy || fin > d.conocidaHasta) continue;
      if (hayCabanaLibre(d, inicio, fin)) return { llegada: inicio, salida: fin };
    }
  }
  return null;
}
