"use client";

import { useEffect, useState } from "react";
import { hoyEnColombia } from "./fechas";
import { obtenerSupabase, supabaseConfigurado } from "./supabase";

export type TipoTemporada = "baja" | "festivo" | "alta";

export type Tarifas = {
  /** Precio por noche y por cabaña, en COP. Hasta `huespedes_base` personas se cobra `precio_base`. */
  tarifas: Record<TipoTemporada, { precio_base: number; precio_max: number; huespedes_base: number }>;
  /** Las que no han terminado, de la más cercana a la más lejana. `hasta` es la última noche. */
  temporadas: { tipo: TipoTemporada; desde: string; hasta: string }[];
};

async function leer(): Promise<Tarifas> {
  const supabase = obtenerSupabase();
  const [tarifas, temporadas] = await Promise.all([
    supabase.from("tarifas").select("tipo, precio_base, precio_max, huespedes_base"),
    supabase
      .from("temporadas")
      .select("tipo, desde, hasta")
      .gte("hasta", hoyEnColombia())
      .order("desde")
      .limit(40),
  ]);
  if (tarifas.error || temporadas.error) throw tarifas.error ?? temporadas.error;
  const porTipo = Object.fromEntries(tarifas.data.map((t) => [t.tipo, t])) as Tarifas["tarifas"];
  if (!porTipo.baja || !porTipo.festivo || !porTipo.alta) throw new Error("Faltan tarifas");
  return { tarifas: porTipo, temporadas: temporadas.data as Tarifas["temporadas"] };
}

// Se leen una sola vez, aunque las usen varias partes de la página.
let lectura: Promise<Tarifas> | null = null;

/** Los precios que cobra el sistema, para que la página nunca diga otra cosa. */
export function useTarifas(): { datos: Tarifas | null; fallo: boolean } {
  const [datos, setDatos] = useState<Tarifas | null>(null);
  const [fallo, setFallo] = useState(!supabaseConfigurado);

  useEffect(() => {
    if (!supabaseConfigurado) return;
    let activo = true;
    lectura ??= leer();
    lectura
      .then((d) => activo && setDatos(d))
      .catch((error: unknown) => {
        console.error("No se pudieron leer las tarifas", error);
        lectura = null;
        if (activo) setFallo(true);
      });
    return () => {
      activo = false;
    };
  }, []);

  return { datos, fallo };
}
