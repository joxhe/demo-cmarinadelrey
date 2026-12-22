"use client";

import type { Session } from "@supabase/supabase-js";
import { useEffect, useState, type FormEvent } from "react";
import { obtenerSupabasePanel, supabaseConfigurado } from "@/lib/supabase";
import { descargar, ErrorApi, llamar, mensajeDe, porRevisar, type Resumen } from "./api";
import Devoluciones from "./Devoluciones";
import Movimientos from "./Movimientos";
import Icono from "@/components/base/Icono";
import { mostrarFecha } from "@/lib/formato";
import { Boton, Campo, MensajeError } from "./piezas";
import Reservas from "./Reservas";

/** Los primeros minutos de un giro se pregunta seguido, para ver cuándo llega. */
const ESPERA_CON_GIRO_MS = 4000;
const GIRO_RECIENTE_MS = 3 * 60_000;
const ESPERA_NORMAL_MS = 60_000;

export default function Panel() {
  // undefined: todavía no se sabe si hay una sesión guardada.
  const [sesion, setSesion] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    if (!supabaseConfigurado) return;
    const { data } = obtenerSupabasePanel().auth.onAuthStateChange((_evento, nueva) => setSesion(nueva));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!supabaseConfigurado || !process.env.NEXT_PUBLIC_API_URL) {
    return (
      <div className="ancho py-10">
        <MensajeError>Faltan variables en web/.env.local. Mira web/.env.example.</MensajeError>
      </div>
    );
  }
  if (sesion === undefined) return <p className="ancho py-10 text-tinta2">Cargando…</p>;
  if (!sesion) return <Entrada />;
  // La clave hace que, si entra otra persona, no quede nada de la anterior.
  return <Contenido key={sesion.user.id} />;
}

function Entrada() {
  const [entrando, setEntrando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function entrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const campos = new FormData(evento.currentTarget);
    setEntrando(true);
    setError(null);
    const { error } = await obtenerSupabasePanel().auth.signInWithPassword({
      email: String(campos.get("correo")),
      password: String(campos.get("clave")),
    });
    // Si entra bien, onAuthStateChange cambia la pantalla.
    if (error) {
      setError(
        error.code === "invalid_credentials"
          ? "El correo o la contraseña no coinciden."
          : "No se pudo entrar. Intenta de nuevo.",
      );
      setEntrando(false);
    }
  }

  return (
    <form
      onSubmit={entrar}
      className="mx-auto flex w-full max-w-md flex-col items-stretch gap-5 px-5 py-14"
    >
      <Logo className="mb-3 self-start" />
      <h1 className="text-[34px]">Panel del anfitrión</h1>
      <Campo etiqueta="Correo" name="correo" type="email" autoComplete="username" required />
      <Campo etiqueta="Contraseña" name="clave" type="password" autoComplete="current-password" required />
      {error && <MensajeError>{error}</MensajeError>}
      <button type="submit" disabled={entrando} className="btn btn-sol">
        {entrando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}

function Logo({ className = "" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/marca/logo-h-tinta.svg"
      width={1126}
      height={160}
      alt="Cabañas Marina del Rey"
      className={`h-auto w-[190px] ${className}`}
    />
  );
}

const PESTANAS = ["Devoluciones", "Reservas", "Plata"] as const;
type Pestana = (typeof PESTANAS)[number];

function Contenido() {
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pestana, setPestana] = useState<Pestana>("Devoluciones");
  // Cada vez que cambia se vuelve a pedir todo.
  const [vuelta, setVuelta] = useState(0);
  const recargar = () => setVuelta((v) => v + 1);

  useEffect(() => {
    let cancelado = false;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const cargar = async () => {
      let espera = ESPERA_NORMAL_MS;
      try {
        const nuevo = await llamar<Resumen>("/resumen");
        if (cancelado) return;
        setResumen(nuevo);
        setError(null);
        const desde = Date.now() - GIRO_RECIENTE_MS;
        const hayReciente = nuevo.devoluciones.some(
          (d) => d.estado === "enviada" && Date.parse(d.aprobadaEn ?? "") > desde,
        );
        if (hayReciente) espera = ESPERA_CON_GIRO_MS;
      } catch (fallo) {
        if (cancelado) return;
        setError(mensajeDe(fallo));
        // Sin permiso no hay nada que volver a intentar.
        if (fallo instanceof ErrorApi && (fallo.estado === 401 || fallo.estado === 403)) return;
      }
      temporizador = setTimeout(() => void cargar(), espera);
    };
    void cargar();
    return () => {
      cancelado = true;
      clearTimeout(temporizador);
    };
  }, [vuelta]);

  const pendientes = resumen
    ? resumen.sinDefinir.length +
      resumen.devoluciones.filter((d) => d.estado === "pendiente" || porRevisar(d)).length
    : 0;

  return (
    <>
      <header className="border-b-[1.5px] border-linea">
        <div className="ancho flex min-h-[76px] flex-wrap items-center gap-x-7 gap-y-2 py-2.5">
          <Logo />
          <p className="font-semibold">Panel del anfitrión</p>
          <div className="ml-auto flex flex-wrap items-center gap-x-6 gap-y-1">
            {resumen && (
              <p className="chico">
                {resumen.usuario.nombre}, {resumen.usuario.rol === "dueno" ? "dueño" : "delegado"}
              </p>
            )}
            <button
              type="button"
              className="btn-texto"
              onClick={() => void obtenerSupabasePanel().auth.signOut({ scope: "local" })}
            >
              Salir
            </button>
          </div>
        </div>
      </header>

      <div className="ancho flex flex-col gap-7 pt-9 pb-18">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <div>
            <h1 className="text-[clamp(32px,4vw,40px)]">{pestana}</h1>
            {resumen && <p className="chico mt-1">Hoy, {mostrarFecha(resumen.hoy)}</p>}
          </div>
          {resumen?.usuario.rol === "dueno" && <DescargarExcel hoy={resumen.hoy} alFallar={setError} />}
        </div>

        {error && <MensajeError>{error}</MensajeError>}
        {!resumen && !error && <p className="text-tinta2">Cargando…</p>}

        {resumen && (
          <>
            {resumen.problemas.length > 0 && (
              <details className="rounded-md bg-manta px-5 py-4 text-[#4a3305]">
                <summary className="font-semibold">
                  {resumen.problemas.length === 1
                    ? "1 aviso de los últimos 7 días"
                    : `${resumen.problemas.length} avisos de los últimos 7 días`}
                </summary>
                <ul className="mt-3 list-disc space-y-2 pl-5">
                  {resumen.problemas.map((p) => (
                    <li key={p.id}>{p.error}</li>
                  ))}
                </ul>
              </details>
            )}

            <nav className="pestanas" aria-label="Secciones del panel">
              {PESTANAS.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-current={p === pestana ? "page" : undefined}
                  onClick={() => setPestana(p)}
                >
                  {p}
                  {p === "Devoluciones" && pendientes > 0 && (
                    <>
                      {" "}
                      ({pendientes}
                      <span className="max-sm:sr-only"> por hacer</span>)
                    </>
                  )}
                </button>
              ))}
            </nav>

            <div>
              {pestana === "Devoluciones" && <Devoluciones resumen={resumen} alCambiar={recargar} />}
              {pestana === "Reservas" && <Reservas reservas={resumen.reservas} alCambiar={recargar} />}
              {pestana === "Plata" && <Movimientos movimientos={resumen.movimientos} saldo={resumen.saldo} />}
            </div>
          </>
        )}
      </div>
    </>
  );
}

/** Los contactos y las reservas en un Excel. La API solo se lo da al dueño. */
function DescargarExcel({ hoy, alFallar }: { hoy: string; alFallar: (error: string) => void }) {
  const [bajando, setBajando] = useState(false);

  async function bajar() {
    setBajando(true);
    try {
      await descargar("/excel", `marina-del-rey-${hoy}.xlsx`);
    } catch (fallo) {
      alFallar(mensajeDe(fallo));
    } finally {
      setBajando(false);
    }
  }

  return (
    <Boton
      estilo="secundario"
      onClick={() => void bajar()}
      disabled={bajando}
      title="Los contactos y las reservas, en un archivo de Excel"
    >
      <Icono nombre="bajar" tamano={20} />
      {bajando ? "Preparando…" : "Descargar Excel"}
    </Boton>
  );
}
