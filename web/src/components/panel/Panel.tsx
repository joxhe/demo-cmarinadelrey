"use client";

import type { Session } from "@supabase/supabase-js";
import { useEffect, useState, type FormEvent } from "react";
import { obtenerSupabasePanel, supabaseConfigurado } from "@/lib/supabase";
import { descargar, ErrorApi, llamar, mensajeDe, porRevisar, type Resumen } from "./api";
import Devoluciones from "./Devoluciones";
import Movimientos from "./Movimientos";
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
    return <MensajeError>Faltan variables en web/.env.local. Mira web/.env.example.</MensajeError>;
  }
  if (sesion === undefined) return <p className="text-sm text-slate-500">Cargando…</p>;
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
      className="mx-auto mt-8 max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <h1 className="text-xl font-semibold text-slate-900">Panel del anfitrión</h1>
      <Campo etiqueta="Correo" name="correo" type="email" autoComplete="username" required />
      <Campo etiqueta="Contraseña" name="clave" type="password" autoComplete="current-password" required />
      {error && <MensajeError>{error}</MensajeError>}
      <Boton type="submit" disabled={entrando}>
        {entrando ? "Entrando…" : "Entrar"}
      </Boton>
    </form>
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
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Panel del anfitrión</h1>
          {resumen && (
            <p className="mt-1 text-sm text-slate-600">
              {resumen.usuario.nombre} · {resumen.usuario.rol === "dueno" ? "Dueño" : "Delegado"}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {resumen?.usuario.rol === "dueno" && <DescargarExcel hoy={resumen.hoy} alFallar={setError} />}
          <Boton estilo="secundario" onClick={() => void obtenerSupabasePanel().auth.signOut({ scope: "local" })}>
            Salir
          </Boton>
        </div>
      </header>

      {error && (
        <div className="mt-6">
          <MensajeError>{error}</MensajeError>
        </div>
      )}
      {!resumen && !error && <p className="mt-6 text-sm text-slate-500">Cargando…</p>}

      {resumen && (
        <>
          {resumen.problemas.length > 0 && (
            <details className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <summary className="cursor-pointer font-semibold">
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

          <nav className="mt-6 flex gap-1 border-b border-slate-200" aria-label="Secciones del panel">
            {PESTANAS.map((p) => (
              <button
                key={p}
                type="button"
                aria-current={p === pestana ? "page" : undefined}
                onClick={() => setPestana(p)}
                className="-mb-px border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 aria-[current=page]:border-teal-700 aria-[current=page]:text-teal-800"
              >
                {p}
                {p === "Devoluciones" && pendientes > 0 && (
                  <span className="ml-2 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-semibold text-amber-950">
                    {pendientes}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div className="mt-6">
            {pestana === "Devoluciones" && <Devoluciones resumen={resumen} alCambiar={recargar} />}
            {pestana === "Reservas" && <Reservas reservas={resumen.reservas} alCambiar={recargar} />}
            {pestana === "Plata" && <Movimientos movimientos={resumen.movimientos} saldo={resumen.saldo} />}
          </div>
        </>
      )}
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
      {bajando ? "Preparando…" : "Descargar Excel"}
    </Boton>
  );
}
