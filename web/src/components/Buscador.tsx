"use client";

import Form from "next/form";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import CalendarioEnVivo from "@/components/CalendarioEnVivo";
import { Aviso } from "@/components/base/Aviso";
import ContadorHuespedes from "@/components/base/ContadorHuespedes";
import Icono from "@/components/base/Icono";
import { useIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { useDisponibilidad } from "@/lib/disponibilidad";
import { cuantasNoches, hoyEnColombia, inicioDeMes } from "@/lib/fechas";
import { NOCHES_MAX } from "@/lib/negocio";

const nada = () => () => {};

/**
 * El buscador de la portada. Es un formulario común: manda las fechas
 * a /reservar en la dirección, y allá salen ya puestas. Las fechas se
 * escogen en el mismo calendario en vivo de /reservar, en una ventana.
 */
export default function Buscador() {
  const { t, f, ruta } = useIdioma();
  // Hoy solo se sabe en el navegador: la página se construyó otro día.
  const hoy = useSyncExternalStore(nada, hoyEnColombia, () => undefined);
  const [llegada, setLlegada] = useState<string | null>(null);
  const [salida, setSalida] = useState<string | null>(null);
  const [huespedes, setHuespedes] = useState(2);
  const [abierto, setAbierto] = useState(false);

  const campo = (rotulo: string, dia: string | null) => (
    <div className="campo">
      <span aria-hidden>{rotulo}</span>
      <button
        type="button"
        className="campo-fecha"
        aria-haspopup="dialog"
        aria-label={`${rotulo}: ${dia ? f.diaLargo(dia) : t("sin escoger", "not set")}`}
        onClick={() => setAbierto(true)}
      >
        {dia ? f.dia(dia) : <span className="vacio">{t("Escoge el día", "Pick a date")}</span>}
        <Icono nombre="calendario" grosor={1.8} />
      </button>
    </div>
  );

  return (
    <>
      <Form action={ruta("/reservar")} className="busca" aria-label={t("Buscar fechas", "Find dates")}>
        {campo(t("Llegada", "Check-in"), llegada)}
        {campo(t("Salida", "Check-out"), salida)}
        <div className="campo">
          <span id="cuantos">{t("Huéspedes", "Guests")}</span>
          <ContadorHuespedes cantidad={huespedes} alCambiar={setHuespedes} ancho describe="cuantos" />
          <input type="hidden" name="huespedes" value={huespedes} />
        </div>
        <button type="submit" className="btn btn-sol">
          {t("Ver disponibilidad", "Check availability")}
        </button>
        <p className="busca-nota">
          {t(
            "El calendario está en vivo: lo que ves libre, está libre. Apartas con el 30\u00a0% y pagas el resto al llegar.",
            "The calendar is live: if it shows as free, it is free. Pay 30% to book and the rest when you arrive.",
          )}
        </p>
        {llegada && <input type="hidden" name="llegada" value={llegada} />}
        {salida && <input type="hidden" name="salida" value={salida} />}
      </Form>
      {/* Fuera del formulario: los días del calendario son botones y no deben enviarlo. */}
      {abierto && hoy && (
        <VentanaDeFechas
          hoy={hoy}
          llegada={llegada}
          salida={salida}
          alEscoger={(nuevaLlegada, nuevaSalida) => {
            setLlegada(nuevaLlegada);
            setSalida(nuevaSalida);
          }}
          alCerrar={() => setAbierto(false)}
        />
      )}
    </>
  );
}

/** El calendario en vivo en una ventana. Solo mientras está abierta se consulta qué hay libre. */
function VentanaDeFechas({
  hoy,
  llegada,
  salida,
  alEscoger,
  alCerrar,
}: {
  hoy: string;
  llegada: string | null;
  salida: string | null;
  alEscoger: (llegada: string | null, salida: string | null) => void;
  alCerrar: () => void;
}) {
  const { t, f } = useIdioma();
  const ventana = useRef<HTMLDialogElement>(null);
  const [mes, setMes] = useState(() => inicioDeMes(llegada ?? hoy));
  const [demasiadas, setDemasiadas] = useState(false);
  const disponibilidad = useDisponibilidad(hoy, inicioDeMes(mes, 4));
  const cerrar = () => ventana.current?.close();

  useEffect(() => {
    const v = ventana.current;
    if (v && !v.open) v.showModal();
  }, []);

  // Lo mismo que en /reservar: el primer toque es la llegada y el segundo la salida.
  function escoger(dia: string) {
    setDemasiadas(false);
    if (!llegada || salida || dia <= llegada) alEscoger(dia, null);
    else if (cuantasNoches(llegada, dia) > NOCHES_MAX) setDemasiadas(true);
    else alEscoger(llegada, dia);
  }

  const siguiente = !llegada ? "llegada" : !salida ? "salida" : null;

  return (
    <dialog
      ref={ventana}
      className="ventana-fechas"
      aria-labelledby="titulo-fechas"
      onClose={alCerrar}
      // Un clic en lo oscuro de afuera cierra la ventana.
      onClick={(e) => e.target === e.currentTarget && cerrar()}
    >
      <div className="ventana-fechas-dentro">
        <div className="ventana-fechas-cabeza">
          <h2 id="titulo-fechas">{t("¿Cuándo vienes?", "When are you coming?")}</h2>
          <button type="button" className="ventana-cerrar" aria-label={t("Cerrar", "Close")} onClick={cerrar}>
            <Icono nombre="equis" grosor={2.2} />
          </button>
        </div>
        <div className="ventana-fechas-resumen" aria-live="polite">
          <p className={siguiente === "llegada" ? "activa" : undefined}>
            <span>{t("Llegada", "Check-in")}</span>
            <b>{llegada ? f.dia(llegada) : t("Escoge el día", "Pick a date")}</b>
          </p>
          <p className={siguiente === "salida" ? "activa" : undefined}>
            <span>{t("Salida", "Check-out")}</span>
            <b>{salida ? f.dia(salida) : siguiente === "salida" ? t("Escoge el día", "Pick a date") : "—"}</b>
          </p>
          {llegada && salida && <p className="ventana-noches">{f.noches(cuantasNoches(llegada, salida))}</p>}
        </div>
        <div className="ventana-fechas-cuerpo">
          {demasiadas && (
            <Aviso tono="mal" titulo={t(`Son más de ${NOCHES_MAX} noches`, `That is more than ${NOCHES_MAX} nights`)}>
              <p>
                {t(
                  `Desde la página se reservan máximo ${NOCHES_MAX} noches. Escoge una salida más cercana o, para quedarte más, escríbenos.`,
                  `You can book up to ${NOCHES_MAX} nights here. Pick an earlier check-out or, to stay longer, message us.`,
                )}
              </p>
            </Aviso>
          )}
          {disponibilidad.conocidaHasta === null && (
            <p className="chico flex items-center gap-3" role="status">
              {disponibilidad.fallo ? (
                t(
                  "No pudimos ver qué hay libre. Igual puedes escoger: lo revisamos al cotizar.",
                  "We could not check what is free. You can still pick dates: we check when we quote.",
                )
              ) : (
                <>
                  <span className="gira" aria-hidden />
                  {t("Revisando qué hay libre…", "Checking what is free…")}
                </>
              )}
            </p>
          )}
          <CalendarioEnVivo
            hoy={hoy}
            llegada={llegada}
            salida={salida}
            mes={mes}
            alCambiarMes={setMes}
            alEscoger={escoger}
            disponibilidad={disponibilidad}
          />
        </div>
        <div className="ventana-fechas-pie">
          <button
            type="button"
            className="btn-texto"
            disabled={!llegada}
            onClick={() => {
              setDemasiadas(false);
              alEscoger(null, null);
            }}
          >
            {t("Borrar fechas", "Clear dates")}
          </button>
          <button type="button" className="btn btn-sol" onClick={cerrar}>
            {t("Listo", "Done")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
