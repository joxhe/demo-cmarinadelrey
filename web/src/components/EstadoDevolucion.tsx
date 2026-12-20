"use client";

import { use, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { browser } from "react-dom";
import { Boton, Campo, MensajeError } from "@/components/panel/piezas";
import { mostrarFecha, mostrarFechaHora, pesos } from "@/lib/formato";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
/** Con el giro en camino se vuelve a preguntar: seguido al principio, y después cada minuto. */
const ESPERA_MS = 4000;
const ESPERA_LARGA_MS = 60_000;
const CONSULTAS_SEGUIDAS = 45;
const BILLETERAS = ["1507", "1551"]; // Nequi y Daviplata: la cuenta es el celular.

type Estado = {
  codigo: string | null;
  estado: "pendiente" | "enviada" | "hecha";
  valor: number;
  pagado: number;
  limite: string;
  hechaEn: string | null;
  /** "Nequi •••1111". Null si el huésped todavía no la ha dado. */
  cuenta: string | null;
  problema: string | null;
  /** True si el giro fue de mentira y no movió plata. */
  simulada: boolean;
  /** Lo que ya nos dijo el huésped: si le llegó o no. */
  confirma: "llego" | "no_llego" | null;
  /** Dijo que no le llegó, pero el anfitrión revisó y sí figura entregada. */
  resuelta: boolean;
  bancos: { codigo: string; nombre: string }[];
};

export default function EstadoDevolucion() {
  // El código está en la dirección de la página, que solo existe en el navegador.
  use(browser("Lee el enlace de la dirección de la página."));

  const [enlace] = useState(() => new URLSearchParams(window.location.search).get("e"));
  const [devolucion, setDevolucion] = useState<Estado | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cambiandoCuenta, setCambiandoCuenta] = useState(false);
  const [vuelta, setVuelta] = useState(0);

  useEffect(() => {
    if (!enlace || !API_URL) return;
    let cancelado = false;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const consultar = async (vez: number) => {
      try {
        const r = await fetch(`${API_URL}/devoluciones/${encodeURIComponent(enlace)}`);
        const datos = await r.json();
        if (cancelado) return;
        if (!r.ok) {
          setError(typeof datos.error === "string" ? datos.error : "No pudimos revisar tu devolución.");
          return;
        }
        setDevolucion(datos as Estado);
        setError(null);
        if (datos.estado === "enviada") {
          const espera = vez < CONSULTAS_SEGUIDAS ? ESPERA_MS : ESPERA_LARGA_MS;
          temporizador = setTimeout(() => void consultar(vez + 1), espera);
        }
      } catch {
        if (!cancelado) setError("No se pudo conectar con el sistema de reservas.");
      }
    };
    void consultar(1);
    return () => {
      cancelado = true;
      clearTimeout(temporizador);
    };
  }, [enlace, vuelta]);

  if (!enlace) return <Tarjeta titulo="Este enlace no está completo">Ábrelo otra vez desde el mensaje.</Tarjeta>;
  if (error) return <Tarjeta titulo="No pudimos abrir tu devolución">{error}</Tarjeta>;
  if (!devolucion) return <Tarjeta titulo="Buscando tu devolución…" />;

  const { codigo, estado, valor, limite, hechaEn, cuenta, problema, simulada, confirma, resuelta, bancos } =
    devolucion;
  const monto = pesos.format(valor);

  if (estado === "hecha") {
    return (
      <Tarjeta titulo="Ya te devolvimos la plata">
        {/* La hora termina en punto ("3:32 p. m."), así que no va al final de la frase. */}
        {hechaEn && `El ${mostrarFechaHora(hechaEn)} `}
        {hechaEn ? "te" : "Te"} mandamos {monto}
        {cuenta && ` a tu cuenta ${cuenta}`}. Es la devolución de tu reserva {codigo}.
        {simulada && <EsDePrueba />}
        <Confirmar
          enlace={enlace}
          confirma={confirma}
          resuelta={resuelta}
          alResponder={() => setVuelta((v) => v + 1)}
        />
      </Tarjeta>
    );
  }
  if (estado === "enviada") {
    return (
      <Tarjeta titulo="Tu plata va en camino">
        Mandamos {monto} a tu cuenta {cuenta}. Esta página cambia sola cuando el banco confirme.
        {simulada && <EsDePrueba />}
      </Tarjeta>
    );
  }
  if (cuenta && !cambiandoCuenta) {
    return (
      <Tarjeta titulo="Ya tenemos tu cuenta">
        <p>
          Te vamos a devolver {monto} a {cuenta}, a más tardar el {mostrarFecha(limite)}.
        </p>
        <div className="mt-4">
          <Boton estilo="secundario" onClick={() => setCambiandoCuenta(true)}>
            Cambiar la cuenta
          </Boton>
        </div>
      </Tarjeta>
    );
  }
  return (
    <Tarjeta titulo={`Te vamos a devolver ${monto}`}>
      <p>
        Es la devolución de tu reserva {codigo}. Dinos a qué cuenta la mandamos. La recibes a más tardar
        el {mostrarFecha(limite)}.
      </p>
      {problema && (
        <div className="mt-4">
          <MensajeError>{problema} Escribe otra cuenta.</MensajeError>
        </div>
      )}
      <FormularioCuenta
        enlace={enlace}
        bancos={bancos}
        alGuardar={() => {
          setCambiandoCuenta(false);
          setVuelta((v) => v + 1);
        }}
      />
    </Tarjeta>
  );
}

function EsDePrueba() {
  return (
    <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs font-medium text-amber-900">
      Es un giro simulado: no se movió plata.
    </p>
  );
}

/** Le pregunta al huésped si le llegó. Si dice que no, al anfitrión le sale una alerta. */
function Confirmar({
  enlace,
  confirma,
  resuelta,
  alResponder,
}: {
  enlace: string;
  confirma: Estado["confirma"];
  resuelta: boolean;
  alResponder: () => void;
}) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function responder(llego: boolean) {
    setEnviando(true);
    setError(null);
    try {
      const r = await fetch(`${API_URL}/devoluciones/${encodeURIComponent(enlace)}/confirmar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ llego }),
      });
      const datos = await r.json();
      if (r.ok) alResponder();
      else setError(typeof datos.error === "string" ? datos.error : "No se pudo guardar. Intenta de nuevo.");
    } catch {
      setError("No se pudo conectar con el sistema de reservas.");
    }
    setEnviando(false);
  }

  return (
    <div className="mt-5 border-t border-slate-200 pt-4">
      {confirma === "llego" ? (
        <p className="font-medium text-emerald-700">Nos confirmaste que te llegó. ¡Gracias!</p>
      ) : (
        <>
          <p className="font-medium text-slate-900">
            {confirma === null
              ? "¿Te llegó la plata?"
              : resuelta
                ? "Las cabañas revisaron y la plata figura como entregada. Si todavía no la ves, escríbeles por WhatsApp."
                : "Ya le avisamos a las cabañas que no te ha llegado. Te van a escribir. Si te llega antes, cuéntanos."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Boton disabled={enviando} onClick={() => void responder(true)}>
              {confirma === "no_llego" ? "Ya me llegó" : "Sí me llegó"}
            </Boton>
            {confirma === null && (
              <Boton estilo="secundario" disabled={enviando} onClick={() => void responder(false)}>
                No me ha llegado
              </Boton>
            )}
          </div>
        </>
      )}
      {error && (
        <div className="mt-3">
          <MensajeError>{error}</MensajeError>
        </div>
      )}
    </div>
  );
}

function FormularioCuenta({
  enlace,
  bancos,
  alGuardar,
}: {
  enlace: string;
  bancos: Estado["bancos"];
  alGuardar: () => void;
}) {
  const [banco, setBanco] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const esBilletera = BILLETERAS.includes(banco);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const campos = Object.fromEntries(new FormData(evento.currentTarget));
    setEnviando(true);
    setError(null);
    try {
      const r = await fetch(`${API_URL}/devoluciones/${encodeURIComponent(enlace)}/cuenta`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Nequi y Daviplata son cuentas de ahorros, así que no se pregunta.
        body: JSON.stringify({ tipoCuenta: "AHORROS", ...campos }),
      });
      const datos = await r.json();
      if (r.ok) return alGuardar();
      setError(typeof datos.error === "string" ? datos.error : "Revisa los datos e intenta de nuevo.");
    } catch {
      setError("No se pudo conectar con el sistema de reservas.");
    }
    setEnviando(false);
  }

  return (
    <form onSubmit={enviar} className="mt-5 space-y-4">
      <Campo etiqueta="Nombre completo del titular" name="titular" autoComplete="name" required minLength={5} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Lista etiqueta="Documento" name="tipoDocumento">
          <option value="CC">Cédula de ciudadanía</option>
          <option value="CE">Cédula de extranjería</option>
          <option value="NIT">NIT</option>
        </Lista>
        <Campo etiqueta="Número de documento" name="documento" inputMode="numeric" required />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Lista etiqueta="Banco" name="banco" required value={banco} onChange={(e) => setBanco(e.target.value)}>
          <option value="" disabled>
            Escoge uno
          </option>
          {bancos.map((b) => (
            <option key={b.codigo} value={b.codigo}>
              {b.nombre}
            </option>
          ))}
        </Lista>
        {!esBilletera && (
          <Lista etiqueta="Tipo de cuenta" name="tipoCuenta">
            <option value="AHORROS">Ahorros</option>
            <option value="CORRIENTE">Corriente</option>
          </Lista>
        )}
      </div>
      <Campo
        etiqueta={esBilletera ? "Celular de la cuenta" : "Número de cuenta"}
        name="cuenta"
        inputMode="numeric"
        autoComplete="off"
        required
      />
      <Campo etiqueta="Correo" name="correo" type="email" autoComplete="email" required />

      {error && <MensajeError>{error}</MensajeError>}
      <Boton type="submit" disabled={enviando}>
        {enviando ? "Guardando…" : "Guardar la cuenta"}
      </Boton>
      <p className="text-xs text-slate-500">
        Usamos estos datos solo para devolverte la plata. Si no tienes cuenta en Colombia, escríbenos por
        WhatsApp.
      </p>

      <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
        <p className="font-semibold">Devoluciones de prueba</p>
        <p className="mt-1">
          Nequi 3991111111: la plata llega. Nequi 3992222222: el banco la rechaza. Nequi 3993333333: no hay
          saldo. No escribas datos reales.
        </p>
      </div>
    </form>
  );
}

function Lista({ etiqueta, ...props }: { etiqueta: string } & React.ComponentProps<"select">) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-slate-700">{etiqueta}</span>
      <select
        {...props}
        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/30"
      />
    </label>
  );
}

function Tarjeta({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <section
      className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm"
      aria-live="polite"
    >
      <h1 className="text-xl font-semibold">{titulo}</h1>
      {children && <div className="mt-3 text-sm leading-relaxed text-slate-700">{children}</div>}
    </section>
  );
}
