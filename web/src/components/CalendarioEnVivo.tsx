"use client";

import { createContext, use } from "react";
import { DayButton, DayPicker, Week, type DayButtonProps, type WeekProps } from "react-day-picker";
import { enUS, es } from "react-day-picker/locale";
import { useIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import type { Disponibilidad } from "@/lib/disponibilidad";
import { aLocal, aTexto, inicioDeMes } from "@/lib/fechas";

/** Desde cuántas cabañas libres se avisa que quedan pocas. */
const POCAS = 3;

type Props = {
  hoy: string;
  llegada: string | null;
  salida: string | null;
  /** El primer mes que se ve, como AAAA-MM-01. */
  mes: string;
  alCambiarMes: (mes: string) => void;
  alEscoger: (dia: string) => void;
  disponibilidad: Disponibilidad;
};

/**
 * El calendario de las cabañas, dos meses a la vez. Muestra cuántas quedan libres
 * cada noche, se actualiza solo y sirve para escoger la llegada y la salida.
 */
export default function CalendarioEnVivo({
  hoy,
  llegada,
  salida,
  mes,
  alCambiarMes,
  alEscoger,
  disponibilidad,
}: Props) {
  const { idioma, t, f } = useIdioma();
  const { libres, destellos, conocidaHasta } = disponibilidad;
  const total = disponibilidad.cabanas.length || 6;
  // Lo que todavía no ha cargado no se marca como lleno: la API revisa al cotizar.
  const seConoce = (dia: string) => conocidaHasta !== null && dia < conocidaHasta;
  const llena = (dia: string) => seConoce(dia) && libres(dia).length === 0;
  // Una noche llena no sirve para llegar, pero ese día sí se puede salir.
  const sirveParaSalir = (dia: string) =>
    llegada !== null && dia >= llegada && (salida === null || dia <= salida);

  const nota = (dia: string) => {
    if (dia < hoy || !seConoce(dia)) return "";
    const n = libres(dia).length;
    if (n === 0) return t("llena", "full");
    return n <= POCAS ? t(`${n} ${n === 1 ? "libre" : "libres"}`, `${n} left`) : "";
  };

  const voz = (dia: string) => {
    if (dia < hoy || !seConoce(dia)) return f.diaLargo(dia);
    const n = libres(dia).length;
    const cupo =
      n === 0
        ? t("sin cabañas libres", "no cabins free")
        : t(`${n} ${n === 1 ? "cabaña libre" : "cabañas libres"}`, `${n} ${n === 1 ? "cabin" : "cabins"} free`);
    const papel = dia === llegada ? t(", llegada", ", check-in") : dia === salida ? t(", salida", ", check-out") : "";
    return `${f.diaLargo(dia)}, ${cupo}${papel}`;
  };

  const mesActual = inicioDeMes(hoy);
  const anteriores = inicioDeMes(mes, -2);

  return (
    <Notas value={{ hoy, nota }}>
      <DayPicker
        mode="range"
        locale={idioma === "es" ? es : enUS}
        weekStartsOn={1}
        numberOfMonths={2}
        hideNavigation
        month={aLocal(mes)}
        onMonthChange={(m) => alCambiarMes(aTexto(m))}
        startMonth={aLocal(mesActual)}
        selected={{ from: llegada ? aLocal(llegada) : undefined, to: salida ? aLocal(salida) : undefined }}
        // Qué se escoge lo decide `alEscoger`; el calendario solo dice qué día se tocó.
        onSelect={(_, dia) => alEscoger(aTexto(dia))}
        disabled={(d) => {
          const dia = aTexto(d);
          return dia < hoy || (llena(dia) && !sirveParaSalir(dia));
        }}
        modifiers={{
          pasado: (d) => aTexto(d) < hoy,
          cambio: (d) => destellos.has(aTexto(d)),
          llegada: (d) => aTexto(d) === llegada,
          salida: (d) => aTexto(d) === salida,
          rango: (d) => llegada !== null && salida !== null && aTexto(d) > llegada && aTexto(d) < salida,
        }}
        modifiersClassNames={{
          pasado: "pasado",
          cambio: "cambio",
          llegada: "llegada",
          salida: "salida",
          rango: "rango",
        }}
        classNames={{ months: "cal", month_caption: "mes", day_button: "dia" }}
        labels={{ labelDayButton: (d) => voz(aTexto(d)) }}
        formatters={{
          formatCaption: (d) => {
            const nombre = f.mes(aTexto(d));
            return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${d.getFullYear()}`;
          },
        }}
        components={{ DayButton: BotonDelDia, Week: SemanaConFuturo }}
      />
      <p className="-mt-3 flex flex-wrap items-center gap-x-7 gap-y-1">
        {mes > mesActual && (
          <button
            type="button"
            className="btn-texto"
            onClick={() => alCambiarMes(anteriores > mesActual ? anteriores : mesActual)}
          >
            {t("Ver meses anteriores", "Show earlier months")}
          </button>
        )}
        <button type="button" className="btn-texto" onClick={() => alCambiarMes(inicioDeMes(mes, 2))}>
          {t(
            `Ver ${f.mes(inicioDeMes(mes, 2))} y ${f.mes(inicioDeMes(mes, 3))}`,
            `Show ${f.mes(inicioDeMes(mes, 2))} and ${f.mes(inicioDeMes(mes, 3))}`,
          )}
        </button>
        <span className="chico">
          {t(
            `“2 libres” quiere decir que quedan 2 de las ${total} cabañas esa noche.`,
            `“2 left” means 2 of the ${total} cabins are free that night.`,
          )}
        </span>
      </p>
    </Notas>
  );
}

// DayPicker crea los días y las semanas: por aquí les llega lo que no es de él.
const Notas = createContext<{ hoy: string; nota: (dia: string) => string }>({ hoy: "", nota: () => "" });

function BotonDelDia({ children, ...props }: DayButtonProps) {
  const { nota } = use(Notas);
  return (
    <DayButton {...props}>
      {children}
      <small>{nota(aTexto(props.day.date))}</small>
    </DayButton>
  );
}

/** Las semanas que ya pasaron no se pintan: en el celular solo estorban. */
function SemanaConFuturo(props: WeekProps) {
  const { hoy } = use(Notas);
  if (props.week.days.every((d) => aTexto(d.date) < hoy)) return <></>;
  return <Week {...props} />;
}
