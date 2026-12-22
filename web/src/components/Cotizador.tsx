"use client";

import { useSearchParams } from "next/navigation";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { browser } from "react-dom";
import CalendarioEnVivo from "@/components/CalendarioEnVivo";
import FormularioReserva from "@/components/FormularioReserva";
import { Aviso } from "@/components/base/Aviso";
import ContadorHuespedes from "@/components/base/ContadorHuespedes";
import Foto from "@/components/base/Foto";
import { BotonChat, BotonWhatsApp } from "@/components/sitio/Chat";
import { useIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { fechasCercanas, useDisponibilidad } from "@/lib/disponibilidad";
import { mensajeDeError, SIN_CONEXION } from "@/lib/errores";
import { cuantasNoches, esFecha, hoyEnColombia, inicioDeMes, nochesDe } from "@/lib/fechas";
import { nombreCabana } from "@/lib/idiomas";
import { HUESPEDES_MAX, NOCHES_MAX, PORCENTAJE_ANTICIPO } from "@/lib/negocio";
import { supabaseConfigurado } from "@/lib/supabase";
import type { TipoTemporada } from "@/lib/tarifas";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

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

// Los pasos van en la dirección (?paso=cabana) para que el botón Atrás del celular
// regrese un paso y no se salga de la reserva.
const PASOS = ["fechas", "cabana", "datos", "pago"] as const;
type Paso = (typeof PASOS)[number];

type Pedido = { llegada: string | null; salida: string | null; huespedes: number };

/** Lo que viene en la dirección: las fechas del buscador de la portada y el paso. */
function leerDireccion(p: { get: (nombre: string) => string | null }, hoy: string): Pedido & { paso: Paso } {
  const llegada = p.get("llegada");
  const salida = p.get("salida");
  const huespedes = Number(p.get("huespedes"));
  const paso = p.get("paso");
  const hayLlegada = esFecha(llegada) && llegada >= hoy;
  const haySalida = hayLlegada && esFecha(salida) && salida > llegada && cuantasNoches(llegada, salida) <= NOCHES_MAX;
  return {
    llegada: hayLlegada ? llegada : null,
    salida: haySalida ? salida : null,
    huespedes: Number.isInteger(huespedes) && huespedes >= 1 && huespedes <= HUESPEDES_MAX ? huespedes : 2,
    paso: haySalida && (paso === "cabana" || paso === "datos") ? paso : "fechas",
  };
}

function direccionDe({ llegada, salida, huespedes }: Pedido, paso: Paso): string {
  const p = new URLSearchParams();
  if (llegada) p.set("llegada", llegada);
  if (salida) p.set("salida", salida);
  p.set("huespedes", String(huespedes));
  if (paso !== "fechas") p.set("paso", paso);
  return `${window.location.pathname}?${p}`;
}

/** Junta las noches que cuestan lo mismo: "3 × $ 780.000 (temporada alta)". */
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

/** La reserva en cuatro pasos: fechas y personas, cabaña y precio, datos y políticas, y pago. */
export default function Cotizador() {
  // Depende de la fecha de hoy y de la dirección de la página, así que solo se pinta en el navegador.
  use(browser("La reserva depende de la fecha de hoy y de la dirección de la página."));

  const { idioma, t, f } = useIdioma();
  const [hoy] = useState(hoyEnColombia);
  // Con useSearchParams y no con window.location: al llegar desde el buscador de la
  // portada, el navegador todavía tiene la dirección anterior cuando esto se pinta.
  const parametros = useSearchParams();
  const [inicial] = useState(() => leerDireccion(parametros, hoy));
  const [pedido, setPedido] = useState<Pedido>(inicial);
  const [paso, setPaso] = useState<Paso>(inicial.paso);
  const [mes, setMes] = useState(() => inicioDeMes(inicial.llegada ?? hoy));
  const [cabanaId, setCabanaId] = useState<number | undefined>();
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null);
  const [cargando, setCargando] = useState(inicial.salida !== null);
  const [error, setError] = useState<string | null>(null);
  const [demasiadasNoches, setDemasiadasNoches] = useState(false);
  /** Lo que dijo la API si la cabaña se ocupó mientras el huésped llenaba sus datos. */
  const [seOcupo, setSeOcupo] = useState<string | null>(null);
  const [urlPago, setUrlPago] = useState<string | null>(null);
  // Si el usuario cambia las fechas rápido, solo cuenta la última respuesta.
  const ultimaSolicitud = useRef(0);
  const titulo = useRef<HTMLHeadingElement>(null);

  // Dos meses a la vista y dos más, para poder buscar las fechas libres más cercanas.
  const disponibilidad = useDisponibilidad(hoy, inicioDeMes(mes, 4));

  const pedirCotizacion = useCallback(
    async ({ llegada, salida, huespedes }: Pedido) => {
      const solicitud = ++ultimaSolicitud.current;
      if (!llegada || !salida) {
        setCotizacion(null);
        setError(null);
        setCargando(false);
        return;
      }
      setCargando(true);
      setError(null);
      try {
        const respuesta = await fetch(`${API_URL}/cotizar`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ llegada, salida, huespedes }),
        });
        const datos = await respuesta.json();
        if (solicitud !== ultimaSolicitud.current) return;
        if (!respuesta.ok) {
          setCotizacion(null);
          setError(
            mensajeDeError(
              datos,
              idioma,
              idioma === "es" ? "Revisa las fechas y los huéspedes." : "Check the dates and guests.",
            ),
          );
          return;
        }
        setCotizacion(datos as Cotizacion);
      } catch {
        if (solicitud !== ultimaSolicitud.current) return;
        setCotizacion(null);
        setError(SIN_CONEXION[idioma]);
      } finally {
        if (solicitud === ultimaSolicitud.current) setCargando(false);
      }
    },
    [idioma],
  );

  // Si llegó con las fechas puestas (del buscador o de un enlace), se cotiza de una vez.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pide el precio a la API al abrir la página.
    if (inicial.salida && API_URL) void pedirCotizacion(inicial);
  }, [inicial, pedirCotizacion]);

  // El botón Atrás del navegador regresa un paso, con las fechas que estén escogidas.
  useEffect(() => {
    const alVolver = () => {
      const { paso: anterior } = leerDireccion(new URLSearchParams(window.location.search), hoy);
      setPaso(anterior);
      window.history.replaceState(null, "", direccionDe(pedido, anterior));
    };
    window.addEventListener("popstate", alVolver);
    return () => window.removeEventListener("popstate", alVolver);
  }, [hoy, pedido]);

  // Si el huésped vuelve desde Wompi con el botón Atrás, el navegador puede
  // restaurar la página tal cual quedó: en "Apartando…". Sus datos siguen escritos.
  useEffect(() => {
    const alVolver = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setUrlPago(null);
      setPaso((p) => (p === "pago" ? "datos" : p));
    };
    window.addEventListener("pageshow", alVolver);
    return () => window.removeEventListener("pageshow", alVolver);
  }, []);

  function cambiarPedido(nuevo: Pedido) {
    setPedido(nuevo);
    setDemasiadasNoches(false);
    setSeOcupo(null);
    window.history.replaceState(null, "", direccionDe(nuevo, "fechas"));
    void pedirCotizacion(nuevo);
  }

  function escogerDia(dia: string) {
    const { llegada, salida, huespedes } = pedido;
    if (!llegada || salida || dia <= llegada) {
      cambiarPedido({ llegada: dia, salida: null, huespedes });
    } else if (cuantasNoches(llegada, dia) > NOCHES_MAX) {
      setDemasiadasNoches(true);
    } else {
      cambiarPedido({ llegada, salida: dia, huespedes });
    }
  }

  function irA(nuevo: Paso) {
    setPaso(nuevo);
    // El pago no queda en la dirección: de ahí se sale a Wompi.
    if (nuevo !== "pago") window.history.pushState(null, "", direccionDe(pedido, nuevo));
    requestAnimationFrame(() => {
      titulo.current?.focus({ preventScroll: true });
      titulo.current?.scrollIntoView({ block: "start" });
    });
  }

  if (!API_URL || !supabaseConfigurado) {
    return (
      <Aviso tono="mal" titulo="Falta configuración">
        <p>
          Faltan variables en <code>web/.env.local</code>. Mira <code>web/.env.example</code> y reinicia{" "}
          <code>npm run dev</code>.
        </p>
      </Aviso>
    );
  }

  const { llegada, salida, huespedes } = pedido;
  const hayRango = llegada !== null && salida !== null;
  const libres = cotizacion?.cabanasLibres ?? [];
  const sinCabanas = hayRango && cotizacion !== null && !cargando && libres.length === 0;
  const listo = cotizacion !== null && libres.length > 0;
  // Sin una cotización con cabañas libres no hay a dónde seguir.
  const visible: Paso = listo || (cargando && paso !== "fechas") ? paso : "fechas";
  const numero = PASOS.indexOf(visible);
  // Si la cabaña escogida ya no está libre (cambiaron las fechas), se toma la primera.
  const escogida = libres.find((c) => c.id === cabanaId) ?? libres[0];
  const cercanas = sinCabanas ? fechasCercanas(disponibilidad, hoy, llegada, cuantasNoches(llegada, salida)) : null;

  const nombresDeLosPasos = [
    t("Fechas y personas", "Dates and guests"),
    t("Cabaña y precio", "Cabin and price"),
    t("Datos y políticas", "Details and policies"),
    t("Pago", "Payment"),
  ];

  return (
    <>
      <ol className="pasos" aria-label={t("Pasos de la reserva", "Booking steps")}>
        {PASOS.map((p, i) => (
          <li key={p}>
            <button
              type="button"
              className={i < numero ? "hecho" : undefined}
              aria-current={i === numero ? "step" : undefined}
              disabled={i >= numero || visible === "pago"}
              onClick={() => irA(p)}
            >
              <b className="num">{i + 1}</b>
              {nombresDeLosPasos[i]}
            </button>
          </li>
        ))}
      </ol>

      <div className="reserva">
        <div className="reserva-cuerpo">
          {visible === "fechas" && (
            <>
              <div className="flex flex-col gap-1.5">
                <h2 ref={titulo} tabIndex={-1} className="scroll-mt-32">
                  {t("¿Cuándo vienes?", "When are you coming?")}
                </h2>
                <p className="chico">
                  {disponibilidad.conexion === "sin-conexion"
                    ? t(
                        "El calendario perdió la conexión en vivo. Al escoger las fechas revisamos otra vez qué hay libre.",
                        "The calendar lost its live connection. We check again what is free when you pick your dates.",
                      )
                    : t(
                        "El calendario se actualiza solo cuando entra una reserva.",
                        "The calendar updates itself whenever a booking comes in.",
                      )}
                </p>
              </div>
              {disponibilidad.fallo ? (
                <Aviso tono="mal" titulo={t("No pudimos cargar el calendario", "We could not load the calendar")}>
                  <p>
                    {t(
                      "Revisa tu conexión e intenta otra vez. Si sigue fallando, te cotizamos por el chat.",
                      "Check your connection and try again. If it keeps failing, we can quote you on the chat.",
                    )}
                  </p>
                  <div className="acciones mt-3">
                    <button type="button" className="btn btn-sol" onClick={disponibilidad.reintentar}>
                      {t("Intentar otra vez", "Try again")}
                    </button>
                    <BotonChat />
                  </div>
                </Aviso>
              ) : disponibilidad.conocidaHasta === null ? (
                <CalendarioCargando texto={t("Buscando qué hay libre…", "Checking what is free…")} />
              ) : (
                <CalendarioEnVivo
                  hoy={hoy}
                  llegada={llegada}
                  salida={salida}
                  mes={mes}
                  alCambiarMes={setMes}
                  alEscoger={escogerDia}
                  disponibilidad={disponibilidad}
                />
              )}
              <div className="flex items-center justify-between gap-5 border-y-[1.5px] border-linea py-4.5">
                <div>
                  <b id="huespedes">{t("Huéspedes", "Guests")}</b>
                  <p className="chico">
                    {t(
                      `Máximo ${HUESPEDES_MAX} por cabaña, contando niños`,
                      `Up to ${HUESPEDES_MAX} per cabin, children included`,
                    )}
                  </p>
                </div>
                <ContadorHuespedes
                  cantidad={huespedes}
                  alCambiar={(n) => cambiarPedido({ ...pedido, huespedes: n })}
                  describe="huespedes"
                />
              </div>
              {demasiadasNoches && (
                <Aviso
                  tono="mal"
                  titulo={t(`Son más de ${NOCHES_MAX} noches`, `That is more than ${NOCHES_MAX} nights`)}
                >
                  <p>
                    {t(
                      `Desde la página se reservan máximo ${NOCHES_MAX} noches. Escoge una salida más cercana o, para quedarte más, escríbenos.`,
                      `You can book up to ${NOCHES_MAX} nights here. Pick an earlier check-out or, to stay longer, message us.`,
                    )}
                  </p>
                </Aviso>
              )}
              {error && (
                <Aviso tono="mal" titulo={t("No pudimos calcular el precio", "We could not work out the price")}>
                  <p>{error}</p>
                  <div className="acciones mt-3">
                    <button type="button" className="btn btn-linea" onClick={() => void pedirCotizacion(pedido)}>
                      {t("Intentar otra vez", "Try again")}
                    </button>
                  </div>
                </Aviso>
              )}
              {sinCabanas && (
                <Aviso
                  tono="espera"
                  icono="casa"
                  titulo={t("No queda una cabaña libre todas esas noches", "No cabin is free for all of those nights")}
                >
                  {cercanas ? (
                    <>
                      <p>
                        {t("Las fechas libres más cercanas son estas:", "The closest free dates are these:")}{" "}
                        {f.estadiaEnFrase(cercanas.llegada, cercanas.salida)}.
                      </p>
                      <div className="acciones mt-3">
                        <button
                          type="button"
                          className="btn btn-linea"
                          onClick={() => {
                            setMes(inicioDeMes(cercanas.llegada));
                            cambiarPedido({ ...cercanas, huespedes });
                          }}
                        >
                          {t("Usar esas fechas", "Use those dates")}
                        </button>
                      </div>
                    </>
                  ) : (
                    <p>{t("Prueba con otras noches.", "Try other nights.")}</p>
                  )}
                </Aviso>
              )}
            </>
          )}

          {visible === "cabana" && (
            <>
              <div className="flex flex-col gap-1.5">
                <h2 ref={titulo} tabIndex={-1} className="scroll-mt-32">
                  {cotizacion === null
                    ? t("Buscando cabañas libres…", "Looking for free cabins…")
                    : libres.length === 1
                      ? t("Queda 1 cabaña libre", "1 cabin is free")
                      : t(`Hay ${libres.length} cabañas libres`, `${libres.length} cabins are free`)}
                </h2>
                <p>
                  {t(
                    "Todas son iguales: dos cuartos, dos baños y terraza. Escoge la que quieras.",
                    "They are all the same: two bedrooms, two bathrooms and a terrace. Pick any.",
                  )}
                </p>
              </div>
              {seOcupo && (
                <Aviso tono="espera" icono="casa" titulo={seOcupo}>
                  <p>
                    {t(
                      "No se te cobró nada. Tus datos siguen escritos en el paso siguiente.",
                      "You were not charged. Your details are still there in the next step.",
                    )}
                  </p>
                </Aviso>
              )}
              <EscogerCabana
                cotizacion={cotizacion}
                todas={disponibilidad.cabanas}
                ocupadasEn={(id, noche) => !disponibilidad.libres(noche).includes(id)}
                escogida={escogida?.id}
                alEscoger={setCabanaId}
              />
            </>
          )}

          {/* El formulario no se quita al cambiar de paso, para no borrar lo que ya escribió. */}
          {cotizacion && escogida && (
            <FormularioReserva
              visible={visible === "datos"}
              titulo={titulo}
              llegada={cotizacion.llegada}
              salida={cotizacion.salida}
              huespedes={cotizacion.huespedes}
              cabanaId={escogida.id}
              anticipo={cotizacion.anticipo}
              politicaCancelacion={cotizacion.politicaCancelacion}
              alApartar={() => irA("pago")}
              alFallar={() => setPaso("datos")}
              alIrAPagar={setUrlPago}
              alOcuparse={(mensaje) => {
                setSeOcupo(mensaje);
                irA("cabana");
                disponibilidad.reintentar();
                void pedirCotizacion(pedido);
              }}
            />
          )}

          {visible === "pago" && escogida && (
            <div role="status" className="flex flex-col items-start gap-4.5">
              <span className="gira text-mar" style={{ width: 48, height: 48 }} aria-hidden />
              <h2 ref={titulo} tabIndex={-1} className="scroll-mt-32">
                {t(
                  `Apartando la ${escogida.nombre}`,
                  `Holding ${nombreCabana(escogida.nombre, "en")}`,
                )}
              </h2>
              <p className="guia">
                {t(
                  "En un momento te llevamos a Wompi para pagar el anticipo. No cierres esta página.",
                  "We are about to take you to Wompi to pay the deposit. Please keep this page open.",
                )}
              </p>
              {urlPago && (
                <a href={urlPago} className="enlace">
                  {t("Si no abre solo, sigue a Wompi", "If it does not open, continue to Wompi")}
                </a>
              )}
            </div>
          )}
        </div>

        <div className="reserva-recibo">
          <Recibo
            pedido={pedido}
            cotizacion={listo ? cotizacion : null}
            cabana={visible === "fechas" ? null : (escogida?.nombre ?? null)}
            cargando={cargando}
            sinCabanas={sinCabanas}
          />
        </div>

        {listo && (visible === "fechas" || visible === "cabana") && (
          <div className="reserva-accion">
            {/* En el celular el recibo queda más abajo: aquí se ve cuánto es sin tener que bajar. */}
            <p className="num mb-2 text-[15px] leading-tight min-[900px]:hidden">
              {t("Hoy pagas", "Pay today")} <b>{f.dinero(cotizacion.anticipo)}</b> {t("de", "of")}{" "}
              {f.dinero(cotizacion.total)}
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              <button
                type="button"
                className="btn btn-sol btn-grande btn-ancho-celular"
                disabled={cargando}
                onClick={() => irA(visible === "fechas" ? "cabana" : "datos")}
              >
                {visible === "fechas"
                  ? t("Escoger cabaña", "Choose a cabin")
                  : t("Dejar mis datos", "Add my details")}
              </button>
              {visible === "cabana" && (
                <button type="button" className="btn-texto max-sm:hidden" onClick={() => irA("fechas")}>
                  {t("Cambiar fechas", "Change dates")}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <p className="chico">
        {t("¿Prefieres que te ayudemos a reservar?", "Would you rather have us book it for you?")}{" "}
        <BotonWhatsApp
          className="enlace"
          mensaje={
            hayRango
              ? t(
                  `Hola, quiero reservar una cabaña ${f.estadiaEnFrase(llegada, salida)}, para ${f.huespedes(huespedes)}.`,
                  `Hi, I would like to book a cabin from ${f.estadia(llegada, salida)}, for ${f.huespedes(huespedes)}.`,
                )
              : t("Hola, quiero reservar una cabaña.", "Hi, I would like to book a cabin.")
          }
        />
      </p>
    </>
  );
}

function EscogerCabana({
  cotizacion,
  todas,
  ocupadasEn,
  escogida,
  alEscoger,
}: {
  cotizacion: Cotizacion | null;
  /** Todas las del calendario, para mostrar también las ocupadas. */
  todas: { id: number; nombre: string }[];
  ocupadasEn: (id: number, noche: string) => boolean;
  escogida: number | undefined;
  alEscoger: (id: number) => void;
}) {
  const { idioma, t, f } = useIdioma();
  if (!cotizacion) return <span className="hueso h-48" />;

  const { cabanasLibres, llegada, salida, noches } = cotizacion;
  // La lista de libres es la de la API. El calendario solo agrega las ocupadas y por qué.
  const lista = todas.length > 0 ? todas : cabanasLibres;
  const cuando = (id: number) => {
    const dias = nochesDe(llegada, salida).filter((n) => ocupadasEn(id, n));
    if (dias.length === 0) return t("Ocupada en esas fechas", "Taken on those dates");
    if (dias.length === noches.length && dias.length > 1) return t("Ocupada todas esas noches", "Taken all of those nights");
    return dias.length === 1
      ? t(`Ocupada la noche del ${f.diaYMes(dias[0])}`, `Taken on the night of ${f.diaYMes(dias[0])}`)
      : t(`Ocupada ${dias.length} de esas noches`, `Taken ${dias.length} of those nights`);
  };

  return (
    <div role="radiogroup" aria-label={t("Cabaña", "Cabin")} className="cabanas">
      {lista.map((c) => {
        const libre = cabanasLibres.some((l) => l.id === c.id);
        return (
          <label key={c.id} className="cabana">
            <input
              type="radio"
              name="cabana"
              value={c.id}
              checked={c.id === escogida}
              disabled={!libre}
              onChange={() => alEscoger(c.id)}
            />
            <span className="cabana-n num" aria-hidden>
              {/\d+/.exec(c.nombre)?.[0] ?? ""}
            </span>
            <span>
              <b>{nombreCabana(c.nombre, idioma)}</b>
              <span className="chico block">
                {libre
                  ? noches.length === 1
                    ? t("Libre esa noche", "Free that night")
                    : t(`Libre las ${noches.length} noches`, `Free all ${noches.length} nights`)
                  : cuando(c.id)}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** El precio, siempre a la vista: total, lo que se paga hoy y lo que queda para la llegada. */
function Recibo({
  pedido,
  cotizacion,
  cabana,
  cargando,
  sinCabanas,
}: {
  pedido: Pedido;
  cotizacion: Cotizacion | null;
  cabana: string | null;
  cargando: boolean;
  sinCabanas: boolean;
}) {
  const { idioma, t, f } = useIdioma();
  const { llegada } = pedido;
  const temporadas: Record<TipoTemporada, string> = {
    baja: t("temporada baja", "low season"),
    festivo: t("puente festivo", "holiday weekend"),
    alta: t("temporada alta", "high season"),
  };

  return (
    <section
      className={`recibo transition-opacity ${cargando ? "opacity-60" : ""}`}
      aria-label={t("Tu estadía", "Your stay")}
      aria-busy={cargando}
      aria-live="polite"
    >
      {/* Solo se ve en pantalla ancha (ver .recibo-foto). */}
      <Foto nombre="fachada" enfoque="78% 50%" sizes="380px" className="recibo-foto" alt="" />
      <div className="manta" />
      <div className="recibo-dentro">
        {cotizacion ? (
          <>
            <div>
              <p className="recibo-titulo">{f.estadia(cotizacion.llegada, cotizacion.salida)}</p>
              <p className="chico">
                {cabana && `${nombreCabana(cabana, idioma)}, `}
                {f.noches(cotizacion.noches.length)}, {f.huespedes(cotizacion.huespedes)}
              </p>
            </div>
            {agruparNoches(cotizacion.noches).map((g) => (
              <p key={`${g.temporada}-${g.precio}`} className="fila">
                <span>
                  {g.cantidad} × {f.dinero(g.precio)}{" "}
                  <span className="chico whitespace-nowrap">({temporadas[g.temporada]})</span>
                </span>
                <span>{f.dinero(g.cantidad * g.precio)}</span>
              </p>
            ))}
            {agruparNoches(cotizacion.noches).length > 1 && (
              <p className="fila">
                <span>Total</span>
                <span>{f.dinero(cotizacion.total)}</span>
              </p>
            )}
            <p className="fila fila-total">
              <span>
                {t(
                  `Pagas hoy (${Math.round(cotizacion.porcentajeAnticipo * 100)}\u00a0%)`,
                  `You pay today (${Math.round(cotizacion.porcentajeAnticipo * 100)}%)`,
                )}
              </span>
              <span>{f.dinero(cotizacion.anticipo)}</span>
            </p>
            <p className="fila">
              <span>{t("Pagas al llegar", "You pay on arrival")}</span>
              <span>{f.dinero(cotizacion.saldo)}</span>
            </p>
            <p className="chico">
              {t(
                "Precio por cabaña, no por persona. En pesos colombianos.",
                "Price per cabin, not per person. In Colombian pesos (COP).",
              )}
            </p>
          </>
        ) : (
          <>
            <p className="recibo-titulo">{t("Tu estadía", "Your stay")}</p>
            <p>
              {cargando
                ? t("Calculando el precio…", "Working out the price…")
                : sinCabanas
                  ? t("Escoge otras fechas para ver el precio.", "Pick other dates to see the price.")
                  : llegada
                    ? t(
                        `Llegas el ${f.dia(llegada)}. Ahora toca el día de salida.`,
                        `You arrive ${f.dia(llegada)}. Now tap your check-out day.`,
                      )
                    : t("Toca el día de llegada en el calendario.", "Tap your check-in day on the calendar.")}
            </p>
            {!llegada && (
              <p className="chico">
                {t(
                  `Aquí sale el precio. Para apartar pagas el ${PORCENTAJE_ANTICIPO}\u00a0% y el resto al llegar.`,
                  `The price shows up here. You pay ${PORCENTAJE_ANTICIPO}% to book and the rest when you arrive.`,
                )}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function CalendarioCargando({ texto }: { texto: string }) {
  return (
    <div role="status">
      <p className="mb-5 flex items-center gap-3">
        <span className="gira" aria-hidden />
        {texto}
      </p>
      <div className="cal" aria-hidden>
        <span className="hueso h-72" />
        <span className="hueso h-72 max-md:hidden" />
      </div>
    </div>
  );
}
