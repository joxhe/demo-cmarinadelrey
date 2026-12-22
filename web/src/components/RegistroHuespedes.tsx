"use client";

import { use, useEffect, useEffectEvent, useState, type FormEvent } from "react";
import { browser } from "react-dom";
import { FaltaConfiguracion } from "@/components/AvisoReserva";
import { Aviso, Cabeza, HojaCargando } from "@/components/base/Aviso";
import Icono from "@/components/base/Icono";
import { Lista } from "@/components/EstadoDevolucion";
import { Campo } from "@/components/FormularioReserva";
import { BotonWhatsApp } from "@/components/sitio/Chat";
import { useIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { deLaApi, mensajeDeError, SIN_CONEXION } from "@/lib/errores";
import { nombreCabana } from "@/lib/idiomas";
import {
  CIUDADES,
  PAISES,
  esExtranjero,
  esMenor,
  listasDelRegistro,
  type HuespedRegistrado,
  type Motivo,
  type Parentesco,
  type TipoDocumento,
} from "@/lib/registro";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

/** Lo que responde la API en /registro/<enlace>. */
type Vista = {
  reserva: { codigo: string; cabana: string | null; llegada: string; salida: string; huespedes: number };
  /** abierto: se puede llenar o corregir. reportado: ya salió a la TRA. cerrado: cancelada, sin pagar o ya pasó. */
  estado: "abierto" | "reportado" | "cerrado";
  cerrado: string | null;
  /** Hasta cuándo se puede corregir: la noche del día de llegada. */
  corregirHasta: string;
  registro: { motivo: Motivo | null; registradoEn: string; huespedes: HuespedRegistrado[] } | null;
};

/** Un huésped mientras se llena el formulario. */
type Persona = {
  clave: number;
  tipoDocumento: TipoDocumento | "";
  documento: string;
  /** Los últimos números del documento ya guardado, para que sepa cuál volver a escribir. */
  terminaEn: string | null;
  nombres: string;
  apellidos: string;
  nacionalidad: string;
  fechaNacimiento: string;
  parentesco: Parentesco | "";
  /** Acompañantes: vive y viene de la misma ciudad que el huésped principal. */
  comoElPrincipal: boolean;
  ciudadResidencia: string;
  ciudadProcedencia: string;
};

let ultimaClave = 0;
const nuevaClave = () => ++ultimaClave;

const nuevaPersona = (acompanante: boolean): Persona => ({
  clave: nuevaClave(),
  tipoDocumento: "",
  documento: "",
  terminaEn: null,
  nombres: "",
  apellidos: "",
  nacionalidad: "",
  fechaNacimiento: "",
  parentesco: "",
  comoElPrincipal: acompanante,
  ciudadResidencia: "",
  ciudadProcedencia: "",
});

/** Las personas del formulario: las ya registradas, para corregir, o una por cada huésped de la reserva. */
function personasDe(v: Vista): Persona[] {
  const guardadas = v.registro?.huespedes ?? [];
  if (guardadas.length === 0) {
    return Array.from({ length: v.reserva.huespedes }, (_, i) => nuevaPersona(i > 0));
  }
  const [principal] = guardadas;
  return guardadas.map((h, i) => ({
    ...nuevaPersona(i > 0),
    tipoDocumento: h.tipoDocumento,
    // El documento y la fecha de nacimiento no vuelven completos: se escriben otra vez.
    terminaEn: h.documento.replace(/•/g, ""),
    nombres: h.nombres,
    apellidos: h.apellidos,
    nacionalidad: esExtranjero(h.tipoDocumento) ? h.nacionalidad : "",
    parentesco: h.parentesco ?? "",
    comoElPrincipal:
      i > 0 &&
      h.ciudadResidencia === principal.ciudadResidencia &&
      h.ciudadProcedencia === principal.ciudadProcedencia,
    ciudadResidencia: h.ciudadResidencia,
    ciudadProcedencia: h.ciudadProcedencia,
  }));
}

/** Lo que se manda a la API: solo los datos que aplican a cada documento. */
function paraLaApi(p: Persona, i: number, principal: Persona) {
  const ciudades = i > 0 && p.comoElPrincipal ? principal : p;
  return {
    tipoDocumento: p.tipoDocumento,
    documento: p.documento,
    nombres: p.nombres,
    apellidos: p.apellidos,
    nacionalidad: esExtranjero(p.tipoDocumento) ? p.nacionalidad : undefined,
    fechaNacimiento: p.tipoDocumento !== "CC" ? p.fechaNacimiento : undefined,
    parentesco: i > 0 && esMenor(p.tipoDocumento) ? p.parentesco : undefined,
    ciudadResidencia: ciudades.ciudadResidencia,
    ciudadProcedencia: ciudades.ciudadProcedencia,
  };
}

/**
 * El huésped llega con /registro?r=<enlace> y llena los datos de todos los que
 * vienen, como los pide la Tarjeta de Registro Hotelero (TRA). Los puede
 * corregir hasta la noche del día de llegada, cuando se reportan.
 */
export default function RegistroHuespedes() {
  // El enlace está en la dirección de la página, que solo existe en el navegador.
  use(browser("Lee el enlace del registro de la dirección de la página."));

  const { idioma, t, f } = useIdioma();
  const { documentos, motivos, parentescos } = listasDelRegistro(idioma);
  const [enlace] = useState(() => new URLSearchParams(window.location.search).get("r"));
  const [vista, setVista] = useState<Vista | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [motivo, setMotivo] = useState<Motivo | "">("");
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [acepta, setAcepta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorAlGuardar, setErrorAlGuardar] = useState<string | null>(null);

  /** Lo que dijo la API: el registro guardado y el formulario listo para corregirlo. */
  const mostrar = (v: Vista) => {
    setVista(v);
    setMotivo(v.registro?.motivo ?? "");
    setPersonas(personasDe(v));
    setAcepta(false);
    setEditando(false);
    setErrorAlGuardar(null);
  };
  const alAbrir = useEffectEvent(mostrar);

  useEffect(() => {
    if (!enlace || !API_URL) return;
    let cancelado = false;
    (async () => {
      try {
        const r = await fetch(`${API_URL}/registro/${encodeURIComponent(enlace)}`);
        const datos = await r.json();
        if (cancelado) return;
        if (!r.ok) {
          setError(
            mensajeDeError(
              datos,
              idioma,
              idioma === "es" ? "No pudimos abrir el registro." : "We could not open the registration.",
            ),
          );
          return;
        }
        alAbrir(datos as Vista);
      } catch {
        if (!cancelado) setError(SIN_CONEXION[idioma]);
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [enlace, idioma]);

  if (!API_URL) return <FaltaConfiguracion />;
  if (!enlace || error) {
    return (
      <>
        <Cabeza sello="mal" titulo={t("No pudimos abrir el registro", "We could not open the registration")}>
          <p>
            {error ??
              t(
                "Este enlace de registro no está completo. Ábrelo otra vez desde el mensaje.",
                "This registration link is not complete. Open it again from the message.",
              )}
          </p>
        </Cabeza>
        <div className="acciones">
          {error === SIN_CONEXION[idioma] && (
            <button type="button" className="btn btn-sol" onClick={() => window.location.reload()}>
              {t("Intentar otra vez", "Try again")}
            </button>
          )}
          <BotonWhatsApp
            mensaje={t(
              "Hola, necesito otra vez el enlace para registrar a los huéspedes.",
              "Hi, I need a new link to register my guests.",
            )}
          >
            {t("Pedir otro enlace", "Ask for a new link")}
          </BotonWhatsApp>
        </div>
      </>
    );
  }
  if (!vista) return <HojaCargando texto={t("Buscando tu reserva…", "Finding your booking…")} />;

  const { reserva, registro } = vista;
  const deLaReserva = (
    <>
      {reserva.cabana && `${nombreCabana(reserva.cabana, idioma)}, `}
      {f.estadiaEnFrase(reserva.llegada, reserva.salida)}.{" "}
      {t("Reserva", "Booking")} <b className="whitespace-nowrap">{reserva.codigo}</b>.
    </>
  );

  if (vista.estado === "reportado" && registro) {
    return (
      <>
        <Cabeza sello="ok" titulo={t("El registro ya se reportó", "The registration has been reported")}>
          <p>
            {t(
              "Ya lo enviamos a la Tarjeta de Registro Hotelero (TRA) y no se puede cambiar. Si algo quedó mal, avísanos al llegar.",
              "We already sent it to the tourism authorities (TRA) and it can no longer be changed. If something is wrong, tell us when you arrive.",
            )}
          </p>
          <p className="chico">{deLaReserva}</p>
        </Cabeza>
        <ListaDeHuespedes huespedes={registro.huespedes} />
      </>
    );
  }
  if (vista.estado !== "abierto") {
    return (
      <>
        <Cabeza sello="neutro" titulo={t("Este registro no está disponible", "This registration is not available")}>
          <p>
            {vista.cerrado &&
              deLaApi(vista.cerrado, idioma, "There are no guests to register for this booking right now.")}
          </p>
          <p className="chico">{deLaReserva}</p>
        </Cabeza>
        <div className="acciones">
          <BotonWhatsApp
            mensaje={t(
              `Hola, tengo una duda sobre el registro de huéspedes de mi reserva ${reserva.codigo}.`,
              `Hi, I have a question about the guest registration for my booking ${reserva.codigo}.`,
            )}
          />
        </div>
      </>
    );
  }

  if (registro && !editando) {
    return (
      <>
        <Cabeza sello="ok" titulo={t("Registro guardado", "Registration saved")}>
          <p>
            {/* La hora en español termina en punto ("8:00 p. m."), así que no va al final de la frase. */}
            {t(
              `Hasta el ${f.fechaYHora(vista.corregirHasta)} lo puedes corregir. A esa hora se reporta.`,
              `You can edit it until ${f.fechaYHora(vista.corregirHasta)}. We report it at that time.`,
            )}
          </p>
          <p className="chico">{deLaReserva}</p>
        </Cabeza>
        <ListaDeHuespedes huespedes={registro.huespedes} motivo={registro.motivo} />
        <div className="acciones">
          <button type="button" className="btn btn-linea" onClick={() => setEditando(true)}>
            {t("Corregir", "Edit")}
          </button>
        </div>
      </>
    );
  }

  const cambiar = <K extends keyof Persona>(i: number, campo: K, valor: Persona[K]) =>
    setPersonas((antes) => antes.map((p, j) => (j === i ? { ...p, [campo]: valor } : p)));

  const enviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setEnviando(true);
    setErrorAlGuardar(null);
    try {
      const r = await fetch(`${API_URL}/registro/${encodeURIComponent(enlace)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          motivo,
          huespedes: personas.map((p, i) => paraLaApi(p, i, personas[0])),
          aceptaDatos: acepta,
        }),
      });
      const datos = await r.json();
      if (!r.ok) {
        setErrorAlGuardar(
          mensajeDeError(
            datos,
            idioma,
            t("No pudimos guardar el registro.", "We could not save the registration."),
          ),
        );
        return;
      }
      mostrar(datos as Vista);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setErrorAlGuardar(SIN_CONEXION[idioma]);
    } finally {
      setEnviando(false);
    }
  };

  const hayMenores = personas.some((p, i) => i > 0 && esMenor(p.tipoDocumento));

  const quien = (i: number) =>
    i === 0 ? t("Huésped principal", "Main guest") : t(`Acompañante ${i}`, `Companion ${i}`);
  const escoge = (
    <option value="" disabled>
      {t("Escoge uno", "Choose one")}
    </option>
  );
  const opciones = (lista: Record<string, string>) =>
    Object.entries(lista).map(([clave, texto]) => (
      <option key={clave} value={clave}>
        {texto}
      </option>
    ));

  return (
    <>
      <Cabeza titulo={t("Registra a quienes se quedan", "Register everyone who is staying")}>
        <p>
          {t(
            "La ley pide que todo alojamiento registre a cada huésped en la Tarjeta de Registro Hotelero (TRA). Llénalo ahora y no tienes que hacerlo al llegar.",
            "Colombian law asks every lodging to register each guest (TRA). Fill it in now and you will not have to do it when you arrive.",
          )}
        </p>
        <p className="chico">{deLaReserva}</p>
      </Cabeza>

      {registro && (
        <Aviso
          tono="espera"
          icono="lapiz"
          titulo={t("Estás corrigiendo el registro", "You are editing the registration")}
        >
          <p>
            {t(
              `Los cambios quedan cuando toques Guardar. Hasta el ${f.fechaYHora(vista.corregirHasta)} hay tiempo.`,
              `Changes are kept when you tap Save. You have until ${f.fechaYHora(vista.corregirHasta)}.`,
            )}
          </p>
        </Aviso>
      )}

      <form onSubmit={enviar} className="flex flex-col gap-8">
        <Lista
          etiqueta={t("Principal motivo del viaje", "Main reason for the trip")}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value as Motivo)}
          required
        >
          {escoge}
          {opciones(motivos)}
        </Lista>

        {personas.map((p, i) => (
          <fieldset key={p.clave} className="persona">
            <legend className="sr-only">{quien(i)}</legend>
            <div className="flex min-h-11 items-center justify-between gap-4">
              <h2 aria-hidden>{quien(i)}</h2>
              {i > 0 && (
                <button
                  type="button"
                  onClick={() => setPersonas((antes) => antes.filter((_, j) => j !== i))}
                  className="btn-texto"
                  aria-label={t(`Quitar al acompañante ${i}`, `Remove companion ${i}`)}
                >
                  {t("Quitar", "Remove")}
                </button>
              )}
            </div>

            <div className="campos">
              <Lista
                etiqueta={t("Tipo de documento", "ID type")}
                value={p.tipoDocumento}
                onChange={(e) => cambiar(i, "tipoDocumento", e.target.value as TipoDocumento)}
                required
              >
                {escoge}
                {Object.entries(documentos)
                  .filter(([clave]) => i > 0 || clave !== "RC")
                  .map(([clave, texto]) => (
                    <option key={clave} value={clave}>
                      {texto}
                    </option>
                  ))}
              </Lista>
              <Campo
                etiqueta={t("Número de documento", "ID number")}
                value={p.documento}
                onChange={(e) => cambiar(i, "documento", e.target.value)}
                inputMode={p.tipoDocumento === "PA" ? "text" : "numeric"}
                autoComplete="off"
                required
                ayuda={
                  p.terminaEn
                    ? t(`Escríbelo otra vez: termina en ${p.terminaEn}.`, `Enter it again: it ends in ${p.terminaEn}.`)
                    : undefined
                }
              />
              <Campo
                etiqueta={t("Nombres", "First names")}
                value={p.nombres}
                onChange={(e) => cambiar(i, "nombres", e.target.value)}
                autoComplete={i === 0 ? "given-name" : "off"}
                required
              />
              <Campo
                etiqueta={t("Apellidos", "Last names")}
                value={p.apellidos}
                onChange={(e) => cambiar(i, "apellidos", e.target.value)}
                autoComplete={i === 0 ? "family-name" : "off"}
                required
              />
              {p.tipoDocumento !== "" && p.tipoDocumento !== "CC" && (
                <Campo
                  etiqueta={t("Fecha de nacimiento", "Date of birth")}
                  type="date"
                  min="1900-01-01"
                  value={p.fechaNacimiento}
                  onChange={(e) => cambiar(i, "fechaNacimiento", e.target.value)}
                  required
                  ayuda={p.terminaEn ? t("Escríbela otra vez.", "Enter it again.") : undefined}
                />
              )}
              {esExtranjero(p.tipoDocumento) && (
                <Campo
                  etiqueta={t("Nacionalidad", "Nationality")}
                  list="paises"
                  value={p.nacionalidad}
                  onChange={(e) => cambiar(i, "nacionalidad", e.target.value)}
                  required
                />
              )}
              {i > 0 && esMenor(p.tipoDocumento) && (
                <Lista
                  etiqueta={t("Parentesco con el huésped principal", "Relationship to the main guest")}
                  value={p.parentesco}
                  onChange={(e) => cambiar(i, "parentesco", e.target.value as Parentesco)}
                  required
                >
                  {escoge}
                  {opciones(parentescos)}
                </Lista>
              )}
            </div>

            {i > 0 && (
              <label className="casilla">
                <input
                  type="checkbox"
                  checked={p.comoElPrincipal}
                  onChange={(e) => cambiar(i, "comoElPrincipal", e.target.checked)}
                />
                <span>
                  {t(
                    "Vive en la misma ciudad que el huésped principal y viene del mismo lugar.",
                    "Lives in the same city as the main guest and is coming from the same place.",
                  )}
                </span>
              </label>
            )}
            {(i === 0 || !p.comoElPrincipal) && (
              <div className="campos">
                <Campo
                  etiqueta={t("Ciudad donde vive", "City of residence")}
                  list="ciudades"
                  value={p.ciudadResidencia}
                  onChange={(e) => cambiar(i, "ciudadResidencia", e.target.value)}
                  required
                />
                <Campo
                  etiqueta={t("Ciudad de donde viene", "City you are coming from")}
                  list="ciudades"
                  value={p.ciudadProcedencia}
                  onChange={(e) => cambiar(i, "ciudadProcedencia", e.target.value)}
                  required
                  ayuda={t(
                    "La última en la que estuvo antes de llegar a las cabañas.",
                    "The last one visited before getting to the cabins.",
                  )}
                />
              </div>
            )}
          </fieldset>
        ))}

        {personas.length < reserva.huespedes && (
          <button
            type="button"
            onClick={() => setPersonas((antes) => [...antes, nuevaPersona(true)])}
            className="btn btn-linea w-full"
          >
            <Icono nombre="mas" grosor={2.6} tamano={20} />
            {t("Agregar acompañante", "Add a companion")}
          </button>
        )}

        {hayMenores && (
          <Aviso tono="espera" icono="informacion">
            <p>
              {t(
                "Los menores de edad tienen que venir con su papá o su mamá. Si alguno viene con otra persona, traigan la autorización escrita de sus papás.",
                "Minors have to come with their mother or father. If any of them comes with someone else, bring written permission from their parents.",
              )}
            </p>
          </Aviso>
        )}

        <label className="casilla">
          <input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} required />
          <span>
            {t(
              "Autorizo a Cabañas Marina del Rey a usar estos datos para registrarnos en la TRA y atender nuestra estadía, según la Ley 1581 de 2012. Si registro a otras personas, ellas (o sus papás, si son menores) me autorizaron a darlos.",
              "I authorize Cabañas Marina del Rey to use this data to register us (TRA) and look after our stay, under Colombian Law 1581 of 2012. If I register other people, they (or their parents, for minors) have allowed me to share their data.",
            )}
          </span>
        </label>

        {errorAlGuardar && (
          <Aviso tono="mal" titulo={t("No se guardó", "Not saved")}>
            <p>{errorAlGuardar}</p>
          </Aviso>
        )}

        <div className="acciones">
          <button type="submit" disabled={enviando} className="btn btn-sol btn-grande">
            {enviando ? t("Guardando…", "Saving…") : t("Guardar el registro", "Save the registration")}
          </button>
          {registro && (
            <button type="button" onClick={() => mostrar(vista)} className="btn btn-linea">
              {t("No cambiar nada", "Keep it as it was")}
            </button>
          )}
        </div>

        <datalist id="ciudades">
          {CIUDADES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <datalist id="paises">
          {PAISES.map((p) => (
            <option key={p.es} value={p.es}>
              {idioma === "en" ? p.en : undefined}
            </option>
          ))}
        </datalist>
      </form>
    </>
  );
}

function ListaDeHuespedes({ huespedes, motivo }: { huespedes: HuespedRegistrado[]; motivo?: Motivo | null }) {
  const { idioma, t } = useIdioma();
  const { documentos, motivos, parentescos } = listasDelRegistro(idioma);
  return (
    <section className="border-t-[3px] border-tinta" aria-label={t("Huéspedes registrados", "Registered guests")}>
      <ul>
        {huespedes.map((h, i) => (
          <li key={`${h.tipoDocumento}${h.documento}${i}`} className="border-b-[1.5px] border-linea py-4">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <b>
                {h.nombres} {h.apellidos}
              </b>
              {i === 0 && <span className="insignia">{t("Huésped principal", "Main guest")}</span>}
            </p>
            <p className="num">
              {documentos[h.tipoDocumento]} {h.documento}
              {h.parentesco && `, ${parentescos[h.parentesco].toLowerCase()}`}
              {esExtranjero(h.tipoDocumento) && `, ${h.nacionalidad}`}
            </p>
            <p className="chico">
              {t(
                `Vive en ${h.ciudadResidencia} y viene de ${h.ciudadProcedencia}`,
                `Lives in ${h.ciudadResidencia}, coming from ${h.ciudadProcedencia}`,
              )}
            </p>
          </li>
        ))}
      </ul>
      {motivo && (
        <p className="pt-4">
          {t("Motivo del viaje:", "Reason for the trip:")} {motivos[motivo].toLowerCase()}
        </p>
      )}
    </section>
  );
}
