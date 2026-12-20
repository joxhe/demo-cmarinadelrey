"use client";

import { useEffect, useState, type ComponentProps, type FormEvent } from "react";
import { pesos } from "@/lib/formato";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
/** Debe coincidir con MINUTOS_APARTADO de la API. */
const MINUTOS_APARTADO = 15;

type Props = {
  llegada: string;
  salida: string;
  huespedes: number;
  anticipo: number;
  cabanasLibres: { id: number; nombre: string }[];
  politicaCancelacion: string[];
  /** Mientras se recalcula la cotización no se puede enviar. */
  deshabilitado: boolean;
  alOcuparse: () => void;
};

/**
 * Datos del huésped para apartar la cabaña. Si todo sale bien, la API aparta la
 * cabaña y el navegador se va al checkout de Wompi a pagar el anticipo.
 */
export default function FormularioReserva({
  llegada,
  salida,
  huespedes,
  anticipo,
  cabanasLibres,
  politicaCancelacion,
  deshabilitado,
  alOcuparse,
}: Props) {
  const [cabanaId, setCabanaId] = useState<number | undefined>();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Si la cabaña escogida ya no está en la lista (cambiaron las fechas), se toma la primera.
  const escogida = cabanasLibres.some((c) => c.id === cabanaId) ? cabanaId : cabanasLibres[0]?.id;

  // Si el huésped vuelve desde Wompi con el botón Atrás, el navegador puede
  // restaurar la página tal cual quedó: con el botón en "Apartando…".
  useEffect(() => {
    const alVolver = (e: PageTransitionEvent) => {
      if (e.persisted) setEnviando(false);
    };
    window.addEventListener("pageshow", alVolver);
    return () => window.removeEventListener("pageshow", alVolver);
  }, []);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const campos = new FormData(evento.currentTarget);
    setEnviando(true);
    setError(null);
    try {
      const respuesta = await fetch(`${API_URL}/reservas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          llegada,
          salida,
          huespedes,
          cabanaId: escogida,
          nombre: campos.get("nombre"),
          telefono: campos.get("telefono"),
          correo: campos.get("correo"),
          aceptaDatos: campos.get("aceptaDatos") === "si",
          aceptaPolitica: campos.get("aceptaPolitica") === "si",
        }),
      });
      const datos = await respuesta.json();
      if (respuesta.ok) {
        // Al checkout de Wompi. El botón sigue deshabilitado mientras carga.
        window.location.assign(datos.urlPago);
        return;
      }
      setError(typeof datos.error === "string" ? datos.error : "Revisa los datos e intenta de nuevo.");
      if (respuesta.status === 409) alOcuparse();
    } catch {
      setError("No se pudo conectar con el sistema de reservas.");
    }
    setEnviando(false);
  }

  return (
    <form onSubmit={enviar} className="mt-3 space-y-4">
      {cabanasLibres.length > 1 && (
        <fieldset>
          <legend className="sr-only">Cabaña</legend>
          <div className="flex flex-wrap gap-2">
            {cabanasLibres.map((c) => (
              <label
                key={c.id}
                className="cursor-pointer rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 has-checked:border-teal-700 has-checked:bg-teal-50 has-checked:font-semibold has-checked:text-teal-800 has-focus-visible:ring-2 has-focus-visible:ring-teal-600"
              >
                <input
                  type="radio"
                  name="cabana"
                  value={c.id}
                  checked={escogida === c.id}
                  onChange={() => setCabanaId(c.id)}
                  className="sr-only"
                />
                {c.nombre}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nombre completo" name="nombre" autoComplete="name" required minLength={2} />
        <Campo
          etiqueta="Celular (WhatsApp)"
          name="telefono"
          type="tel"
          autoComplete="tel"
          placeholder="300 123 4567"
          required
        />
        <div className="sm:col-span-2">
          <Campo etiqueta="Correo" name="correo" type="email" autoComplete="email" required />
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
        <h3 className="font-medium text-slate-900">Si tienes que cancelar</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {politicaCancelacion.map((frase) => (
            <li key={frase}>{frase}</li>
          ))}
        </ul>
        <label className="mt-3 flex gap-2 text-slate-700">
          <input type="checkbox" name="aceptaPolitica" value="si" required className="mt-1 accent-teal-700" />
          <span>Leí y acepto la política de cancelación.</span>
        </label>
      </div>

      <label className="flex gap-2 text-sm text-slate-600">
        <input type="checkbox" name="aceptaDatos" value="si" required className="mt-1 accent-teal-700" />
        <span>
          Autorizo a Cabañas Marina del Rey a usar mis datos para gestionar mi reserva, según la Ley
          1581 de 2012.
        </span>
      </label>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <button
        type="submit"
        disabled={enviando || deshabilitado || escogida === undefined}
        className="w-full rounded-full bg-teal-700 px-5 py-3 font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
      >
        {enviando ? "Apartando la cabaña…" : `Apartar y pagar ${pesos.format(anticipo)}`}
      </button>
      <p className="text-center text-xs text-slate-500">
        La cabaña queda apartada {MINUTOS_APARTADO} minutos mientras pagas en Wompi. El saldo se paga
        al llegar.
      </p>

      <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
        <p className="font-semibold">Pagos de prueba</p>
        <p className="mt-1">
          Aprobado: tarjeta 4242 4242 4242 4242 (cualquier fecha futura y CVC) o Nequi 3991111111.
        </p>
        <p>Rechazado: tarjeta 4111 1111 1111 1111 o Nequi 3992222222.</p>
      </div>
    </form>
  );
}

function Campo({ etiqueta, ...props }: { etiqueta: string } & ComponentProps<"input">) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-slate-700">{etiqueta}</span>
      <input
        {...props}
        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/30"
      />
    </label>
  );
}
