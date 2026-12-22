"use client";

import { Falta } from "@/components/base/PorConfirmar";
import { useIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { HUESPEDES_MAX } from "@/lib/negocio";
import { useTarifas, type Tarifas, type TipoTemporada } from "@/lib/tarifas";

/** Cuánto cuesta la noche en cada temporada, con los precios que cobra el sistema. */
export function TablaDeTarifas() {
  const { t, f } = useIdioma();
  const { datos, fallo } = useTarifas();
  if (fallo) return <SinPrecios />;

  const temporadas: { tipo: TipoTemporada; nombre: string }[] = [
    { tipo: "baja", nombre: t("Baja", "Low") },
    { tipo: "festivo", nombre: t("Puentes festivos", "Holiday weekends") },
    { tipo: "alta", nombre: t("Alta", "High") },
  ];
  const base = datos?.tarifas.baja.huespedes_base ?? 4;

  return (
    <>
      <table className="tabla" aria-busy={!datos}>
        <thead>
          <tr>
            <th scope="col" className="w-2/5">
              {t("Temporada", "Season (prices in COP)")}
            </th>
            <th scope="col" className="der">
              {t(`Hasta ${base} personas`, `Up to ${base} people`)}
            </th>
            <th scope="col" className="der">
              {base + 2 === HUESPEDES_MAX
                ? t(`${base + 1} o ${HUESPEDES_MAX} personas`, `${base + 1} or ${HUESPEDES_MAX} people`)
                : t(`${base + 1} a ${HUESPEDES_MAX} personas`, `${base + 1} to ${HUESPEDES_MAX} people`)}
            </th>
          </tr>
        </thead>
        <tbody>
          {temporadas.map(({ tipo, nombre }) => (
            <tr key={tipo}>
              <th scope="row">
                {nombre}
                <span className="chico block font-normal">
                  {tipo === "baja"
                    ? t("El resto del año", "The rest of the year")
                    : datos &&
                      proximas(datos, tipo).map((s) => (
                        <span key={s.desde} className="block whitespace-nowrap">
                          {f.rango(s.desde, s.hasta)}
                        </span>
                      ))}
                </span>
              </th>
              {(["precio_base", "precio_max"] as const).map((campo) => (
                <td key={campo} className="der">
                  {datos ? (
                    <span className="precio">{f.cifra(datos.tarifas[tipo][campo])}</span>
                  ) : (
                    <span className="hueso ml-auto h-6 w-24" />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="chico">
        {t(
          "Por cabaña y por noche, en pesos colombianos. El precio exacto de tus fechas sale al escogerlas.",
          "Per cabin per night, in Colombian pesos (COP). You see the exact price once you pick your dates.",
        )}{" "}
        <Falta>{t("tarifas y fechas por confirmar", "prices and dates to be confirmed")}</Falta>
      </p>
    </>
  );
}

/** Las tres temporadas de ese tipo que siguen. */
const proximas = (datos: Tarifas, tipo: TipoTemporada) =>
  datos.temporadas.filter((s) => s.tipo === tipo).slice(0, 3);

function SinPrecios() {
  const { t } = useIdioma();
  return (
    <p className="aviso block" role="status">
      {t(
        "Ahora mismo no pudimos cargar los precios. Escoge tus fechas en Reservar o pregúntanos por WhatsApp.",
        "We could not load the prices right now. Pick your dates on the booking page or ask us on WhatsApp.",
      )}
    </p>
  );
}
