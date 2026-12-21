"use client";

import { use, useCallback, useEffect, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { browser } from "react-dom";
import { Aviso } from "@/components/AvisoReserva";
import { mostrarFecha, mostrarFechaHora } from "@/lib/formato";
import {
  CIUDADES,
  DOCUMENTOS,
  MOTIVOS,
  PAISES,
  PARENTESCOS,
  esExtranjero,
  esMenor,
  type HuespedRegistrado,
  type Motivo,
  type Parentesco,
  type TipoDocumento,
} from "@/lib/registro";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const SIN_CONEXION = "No se pudo conectar con el sistema de reservas.";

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
  const mostrar = useCallback((v: Vista) => {
    setVista(v);
    setMotivo(v.registro?.motivo ?? "");
    setPersonas(personasDe(v));
    setAcepta(false);
    setEditando(false);
    setErrorAlGuardar(null);
  }, []);

  useEffect(() => {
    if (!enlace || !API_URL) return;
    let cancelado = false;
    (async () => {
      try {
        const r = await fetch(`${API_URL}/registro/${encodeURIComponent(enlace)}`);
        const datos = await r.json();
        if (cancelado) return;
        if (!r.ok) {
          setError(typeof datos.error === "string" ? datos.error : "No pudimos abrir el registro.");
          return;
        }
        mostrar(datos as Vista);
      } catch {
        if (!cancelado) setError(SIN_CONEXION);
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [enlace, mostrar]);

  if (!API_URL) {
    return (
      <Aviso tono="error" titulo="Falta configuración">
        Falta configurar <code>NEXT_PUBLIC_API_URL</code> en <code>web/.env.local</code>.
      </Aviso>
    );
  }
  if (!enlace || error) {
    return (
      <Aviso tono="error" titulo="No pudimos abrir el registro">
        <p>{error ?? "Este enlace de registro no es válido. Pídelo de nuevo por el chat."}</p>
      </Aviso>
    );
  }
  if (!vista) return <Aviso tono="neutro" titulo="Buscando tu reserva…" />;

  const { reserva, registro } = vista;

  if (vista.estado === "reportado" && registro) {
    return (
      <Aviso tono="exito" titulo="Tu registro ya está reportado">
        <DeLaReserva reserva={reserva} />
        <p className="mt-2">
          Ya lo enviamos a la Tarjeta de Registro Hotelero (TRA) y no se puede cambiar. Si algo quedó
          mal, avísanos al llegar.
        </p>
        <ListaDeHuespedes huespedes={registro.huespedes} />
      </Aviso>
    );
  }
  if (vista.estado !== "abierto") {
    return (
      <Aviso tono="atencion" titulo="Este registro no está disponible">
        <DeLaReserva reserva={reserva} />
        <p className="mt-2">{vista.cerrado}</p>
      </Aviso>
    );
  }

  if (registro && !editando) {
    const n = registro.huespedes.length;
    return (
      <Aviso tono="exito" titulo={`¡Listo! Registraste a ${n} ${n === 1 ? "huésped" : "huéspedes"}`}>
        <DeLaReserva reserva={reserva} />
        <p className="mt-2">
          No tienes que hacer nada más. Si algo quedó mal, lo puedes corregir hasta el{" "}
          {mostrarFechaHora(vista.corregirHasta)}.
        </p>
        <ListaDeHuespedes huespedes={registro.huespedes} motivo={registro.motivo} />
        <button
          type="button"
          onClick={() => setEditando(true)}
          className="mt-4 rounded-full border border-teal-700 px-5 py-2 font-semibold text-teal-800 hover:bg-teal-50"
        >
          Corregir
        </button>
      </Aviso>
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
        setErrorAlGuardar(typeof datos.error === "string" ? datos.error : "No pudimos guardar el registro.");
        return;
      }
      mostrar(datos as Vista);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setErrorAlGuardar(SIN_CONEXION);
    } finally {
      setEnviando(false);
    }
  };

  const hayMenores = personas.some((p, i) => i > 0 && esMenor(p.tipoDocumento));

  return (
    <form onSubmit={enviar} className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Registro de huéspedes</h1>
        <DeLaReserva reserva={reserva} />
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          La ley pide que todo alojamiento registre a cada huésped en la Tarjeta de Registro Hotelero
          (TRA) del Ministerio de Comercio, Industria y Turismo. Llénalo ahora y no tienes que hacerlo al
          llegar. Lo puedes corregir hasta el {mostrarFechaHora(vista.corregirHasta)}.
        </p>
        <div className="mt-4 max-w-sm">
          <Lista
            etiqueta="Principal motivo del viaje"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value as Motivo)}
            required
          >
            <option value="" disabled>
              Escoge uno
            </option>
            {Object.entries(MOTIVOS).map(([clave, texto]) => (
              <option key={clave} value={clave}>
                {texto}
              </option>
            ))}
          </Lista>
        </div>
      </section>

      {personas.map((p, i) => (
        <fieldset
          key={p.clave}
          className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <legend className="sr-only">{i === 0 ? "Huésped principal" : `Acompañante ${i}`}</legend>
          <h2 className="font-semibold text-slate-900" aria-hidden>
            {i === 0 ? "Huésped principal" : `Acompañante ${i}`}
          </h2>
          {i > 0 && (
            <button
              type="button"
              onClick={() => setPersonas((antes) => antes.filter((_, j) => j !== i))}
              className="absolute top-5 right-5 text-sm font-medium text-slate-500 hover:text-red-700"
            >
              Quitar
            </button>
          )}

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Lista
              etiqueta="Tipo de documento"
              value={p.tipoDocumento}
              onChange={(e) => cambiar(i, "tipoDocumento", e.target.value as TipoDocumento)}
              required
            >
              <option value="" disabled>
                Escoge uno
              </option>
              {Object.entries(DOCUMENTOS)
                .filter(([clave]) => i > 0 || clave !== "RC")
                .map(([clave, texto]) => (
                  <option key={clave} value={clave}>
                    {texto}
                  </option>
                ))}
            </Lista>
            <Campo
              etiqueta="Número de documento"
              value={p.documento}
              onChange={(e) => cambiar(i, "documento", e.target.value)}
              inputMode={p.tipoDocumento === "PA" ? "text" : "numeric"}
              autoComplete="off"
              required
              ayuda={p.terminaEn ? `Escríbelo otra vez: termina en ${p.terminaEn}.` : undefined}
            />
            <Campo
              etiqueta="Nombres"
              value={p.nombres}
              onChange={(e) => cambiar(i, "nombres", e.target.value)}
              autoComplete={i === 0 ? "given-name" : "off"}
              required
            />
            <Campo
              etiqueta="Apellidos"
              value={p.apellidos}
              onChange={(e) => cambiar(i, "apellidos", e.target.value)}
              autoComplete={i === 0 ? "family-name" : "off"}
              required
            />
            {p.tipoDocumento !== "" && p.tipoDocumento !== "CC" && (
              <Campo
                etiqueta="Fecha de nacimiento"
                type="date"
                min="1900-01-01"
                value={p.fechaNacimiento}
                onChange={(e) => cambiar(i, "fechaNacimiento", e.target.value)}
                required
                ayuda={p.terminaEn ? "Escríbela otra vez." : undefined}
              />
            )}
            {esExtranjero(p.tipoDocumento) && (
              <Campo
                etiqueta="Nacionalidad"
                list="paises"
                value={p.nacionalidad}
                onChange={(e) => cambiar(i, "nacionalidad", e.target.value)}
                required
              />
            )}
            {i > 0 && esMenor(p.tipoDocumento) && (
              <Lista
                etiqueta="Parentesco con el huésped principal"
                value={p.parentesco}
                onChange={(e) => cambiar(i, "parentesco", e.target.value as Parentesco)}
                required
              >
                <option value="" disabled>
                  Escoge uno
                </option>
                {Object.entries(PARENTESCOS).map(([clave, texto]) => (
                  <option key={clave} value={clave}>
                    {texto}
                  </option>
                ))}
              </Lista>
            )}
          </div>

          {i > 0 && (
            <label className="mt-4 flex gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={p.comoElPrincipal}
                onChange={(e) => cambiar(i, "comoElPrincipal", e.target.checked)}
                className="mt-1 accent-teal-700"
              />
              <span>Vive en la misma ciudad que el huésped principal y viene del mismo lugar.</span>
            </label>
          )}
          {(i === 0 || !p.comoElPrincipal) && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Campo
                etiqueta="Ciudad donde vive"
                list="ciudades"
                value={p.ciudadResidencia}
                onChange={(e) => cambiar(i, "ciudadResidencia", e.target.value)}
                required
              />
              <Campo
                etiqueta="Ciudad de donde viene"
                list="ciudades"
                value={p.ciudadProcedencia}
                onChange={(e) => cambiar(i, "ciudadProcedencia", e.target.value)}
                required
                ayuda="La última en la que estuvo antes de llegar a las cabañas."
              />
            </div>
          )}
        </fieldset>
      ))}

      {personas.length < reserva.huespedes && (
        <button
          type="button"
          onClick={() => setPersonas((antes) => [...antes, nuevaPersona(true)])}
          className="w-full rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-teal-800 hover:border-teal-600"
        >
          + Agregar acompañante
        </button>
      )}

      {hayMenores && (
        <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
          Los menores de edad tienen que venir con su papá o su mamá. Si alguno viene con otra
          persona, traigan la autorización escrita de sus papás.
        </p>
      )}

      <label className="flex gap-2 text-sm text-slate-600">
        <input
          type="checkbox"
          checked={acepta}
          onChange={(e) => setAcepta(e.target.checked)}
          required
          className="mt-1 accent-teal-700"
        />
        <span>
          Autorizo a Cabañas Marina del Rey a usar estos datos para registrarnos en la TRA y atender
          nuestra estadía, según la Ley 1581 de 2012. Si registro a otras personas, ellas (o sus papás,
          si son menores) me autorizaron a darlos.
        </span>
      </label>

      {errorAlGuardar && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{errorAlGuardar}</p>}

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={enviando}
          className="flex-1 rounded-full bg-teal-700 px-5 py-3 font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {enviando ? "Guardando…" : "Guardar el registro"}
        </button>
        {registro && (
          <button
            type="button"
            onClick={() => mostrar(vista)}
            className="rounded-full border border-slate-300 px-5 py-3 font-semibold text-slate-700 hover:bg-slate-50"
          >
            No cambiar nada
          </button>
        )}
      </div>

      <datalist id="ciudades">
        {CIUDADES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="paises">
        {PAISES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </form>
  );
}

function DeLaReserva({ reserva }: { reserva: Vista["reserva"] }) {
  return (
    <p className="mt-1 text-sm text-slate-600">
      Reserva <strong className="font-semibold text-slate-900">{reserva.codigo}</strong>
      {reserva.cabana && <> · {reserva.cabana}</>} · {mostrarFecha(reserva.llegada)} a{" "}
      {mostrarFecha(reserva.salida)}
    </p>
  );
}

function ListaDeHuespedes({ huespedes, motivo }: { huespedes: HuespedRegistrado[]; motivo?: Motivo | null }) {
  return (
    <div className="mt-5 rounded-xl bg-white/70 px-4 text-slate-700">
      <ul className="divide-y divide-black/10">
        {huespedes.map((h, i) => (
          <li key={`${h.tipoDocumento}${h.documento}${i}`} className="py-3">
            <p className="font-medium text-slate-900">
              {h.nombres} {h.apellidos}
              {i === 0 && <span className="font-normal text-slate-500"> · huésped principal</span>}
            </p>
            <p className="text-sm">
              {DOCUMENTOS[h.tipoDocumento]} {h.documento}
              {h.parentesco && <> · {PARENTESCOS[h.parentesco]}</>}
              {esExtranjero(h.tipoDocumento) && <> · {h.nacionalidad}</>}
            </p>
            <p className="text-sm">
              Vive en {h.ciudadResidencia} y viene de {h.ciudadProcedencia}
            </p>
          </li>
        ))}
      </ul>
      {motivo && <p className="border-t border-black/10 py-3 text-sm">Motivo del viaje: {MOTIVOS[motivo]}</p>}
    </div>
  );
}

const ESTILO_CAMPO =
  "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/30";

function Campo({ etiqueta, ayuda, ...props }: { etiqueta: string; ayuda?: string } & ComponentProps<"input">) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-slate-700">{etiqueta}</span>
      <input {...props} className={ESTILO_CAMPO} />
      {ayuda && <span className="mt-1 block text-xs text-slate-500">{ayuda}</span>}
    </label>
  );
}

function Lista({ etiqueta, children, ...props }: { etiqueta: string; children: ReactNode } & ComponentProps<"select">) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-slate-700">{etiqueta}</span>
      <select {...props} className={ESTILO_CAMPO}>
        {children}
      </select>
    </label>
  );
}
