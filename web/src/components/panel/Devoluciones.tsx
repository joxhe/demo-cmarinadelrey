"use client";

import { useState, type FormEvent } from "react";
import { mostrarFecha, mostrarFechaHora, pesos } from "@/lib/formato";
import {
  enlaceWhatsApp,
  llamar,
  mensajeDe,
  porRevisar,
  type Devolucion,
  type Reserva,
  type Resumen,
} from "./api";
import Cancelar from "./Cancelar";
import Historial from "./Historial";
import { Boton, BotonEnlace, Campo, MensajeError, Vacio } from "./piezas";

const MOTIVOS: Record<Devolucion["motivo"], string> = {
  politica: "Canceló el huésped, según la política",
  retracto: "Canceló el huésped, por derecho de retracto",
  cancela_anfitrion: "Cancelaron ustedes",
  pago_sin_cabana: "Pagó tarde y la cabaña ya estaba ocupada",
  pago_repetido: "Pagó dos veces",
};

export default function Devoluciones({ resumen, alCambiar }: { resumen: Resumen; alCambiar: () => void }) {
  const [porDefinir, setPorDefinir] = useState<Reserva | null>(null);
  const alertas = resumen.devoluciones.filter(porRevisar);
  const de = (estado: Devolucion["estado"]) =>
    resumen.devoluciones.filter((d) => d.estado === estado && !porRevisar(d));
  const pendientes = de("pendiente");
  const enviadas = de("enviada");
  const hechas = de("hecha").sort((a, b) => Date.parse(b.hechaEn ?? "") - Date.parse(a.hechaEn ?? ""));

  return (
    <div className="space-y-8">
      {resumen.sinDefinir.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">Canceladas en Smoobu</h2>
          {resumen.sinDefinir.map((r) => (
            <div
              key={r.codigo}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950"
            >
              <p>
                <strong className="font-semibold">{r.huesped}</strong> ({r.codigo}) ya pagó. Falta decir
                quién canceló, para saber cuánto se le devuelve.
              </p>
              <Boton onClick={() => setPorDefinir(r)}>Definir la devolución</Boton>
            </div>
          ))}
        </section>
      )}

      {alertas.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">Por revisar</h2>
          {alertas.map((d) => (
            <Alerta key={d.id} d={d} alCambiar={alCambiar} />
          ))}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Por devolver</h2>
        {pendientes.length === 0 ? (
          <Vacio>No hay devoluciones por aprobar.</Vacio>
        ) : (
          pendientes.map((d) => (
            // Si el huésped cambia la cuenta, la tarjeta empieza de cero.
            <Pendiente key={`${d.id}-${d.destinoEn}`} d={d} resumen={resumen} alCambiar={alCambiar} />
          ))
        )}
      </section>

      {enviadas.length > 0 && (
        <section className="space-y-3" aria-live="polite">
          <h2 className="text-lg font-semibold text-slate-900">En camino</h2>
          {enviadas.map((d) => (
            <div key={d.id} className="rounded-2xl border border-sky-200 bg-sky-50 p-5 text-sm text-sky-950">
              <p className="font-semibold">
                {pesos.format(d.valor)} para {d.huesped} ({d.codigo}) {d.simulada && <GiroSimulado />}
              </p>
              <p className="mt-1">
                {d.aprobadaPor} aprobó el giro.{" "}
                {d.simulada
                  ? "Simulando la respuesta del banco…"
                  : `Esperando que ${d.destino?.nombreBanco ?? "el banco"} lo confirme…`}
              </p>
              <Historial d={d} />
            </div>
          ))}
        </section>
      )}

      {hechas.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">Hechas</h2>
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-5 shadow-sm">
            {hechas.map((d) => (
              <Hecha key={d.id} d={d} />
            ))}
          </ul>
        </section>
      )}

      {porDefinir && (
        <Cancelar
          reserva={porDefinir}
          alCerrar={() => setPorDefinir(null)}
          alCancelar={() => {
            setPorDefinir(null);
            alCambiar();
          }}
        />
      )}
    </div>
  );
}

/** Manda un cambio de la devolución a la API y vuelve a cargar el panel. Si falla, llama a `alFallar`. */
function useCambio(id: string, alCambiar: () => void, alFallar: () => void) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function mandar(ruta: string, cuerpo: object) {
    setEnviando(true);
    setError(null);
    try {
      await llamar(`/devoluciones/${id}/${ruta}`, cuerpo);
    } catch (fallo) {
      setError(mensajeDe(fallo));
      alFallar();
    }
    setEnviando(false);
    alCambiar();
  }
  return { enviando, error, mandar };
}

function Pendiente({ d, resumen, alCambiar }: { d: Devolucion; resumen: Resumen; alCambiar: () => void }) {
  const [paso, setPaso] = useState<"ver" | "confirmar" | "por_fuera">("ver");
  const { enviando, error, mandar } = useCambio(d.id, alCambiar, () => setPaso("ver"));
  const cuenta = d.destino;

  function guardarComprobante(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const comprobante = new FormData(evento.currentTarget).get("comprobante");
    void mandar("comprobante", { comprobante });
  }

  const problema = error ?? d.ultimoError;
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div>
          <p className="text-2xl font-semibold text-slate-900 tabular-nums">{pesos.format(d.valor)}</p>
          <p className="mt-1 text-sm text-slate-700">
            {d.huesped} · {d.codigo}
          </p>
          <p className="text-sm text-slate-500">
            {MOTIVOS[d.motivo]}. Pagó {pesos.format(d.pagado)}.
          </p>
        </div>
        <Plazo limite={d.limite} hoy={resumen.hoy} />
      </div>

      {problema && (
        <div className="mt-4">
          <MensajeError>{problema}</MensajeError>
        </div>
      )}

      {cuenta ? (
        <div className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
          <p className="font-medium text-slate-900">
            {cuenta.nombreBanco} {cuenta.cuenta}
          </p>
          <p>
            {cuenta.titular}, {cuenta.tipoDocumento} {cuenta.documento}
          </p>
          {d.huesped && !esLaMismaPersona(cuenta.titular, d.huesped) && (
            <p className="mt-2 font-medium text-amber-800">
              El titular no es quien reservó. Confírmalo con el huésped antes de aprobar.
            </p>
          )}
        </div>
      ) : (
        <PedirCuenta d={d} />
      )}

      {!d.puedoAprobar ? (
        <p className="mt-4 text-sm text-slate-600">
          Pasa de tu tope de {pesos.format(resumen.usuario.tope ?? 0)}. La tiene que aprobar el dueño.
        </p>
      ) : paso === "confirmar" && cuenta ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <p className="mr-2 text-sm text-slate-900">
            ¿Mandar {pesos.format(d.valor)} a {cuenta.nombreBanco} {cuenta.cuenta}?
            {resumen.girosSimulados && " Es un giro simulado: no se mueve plata."}
          </p>
          <Boton disabled={enviando} onClick={() => void mandar("aprobar", { destinoEn: d.destinoEn })}>
            {enviando ? "Mandando…" : "Sí, mandar"}
          </Boton>
          <Boton estilo="secundario" disabled={enviando} onClick={() => setPaso("ver")}>
            Volver
          </Boton>
        </div>
      ) : paso === "por_fuera" ? (
        <form onSubmit={guardarComprobante} className="mt-4 flex flex-wrap items-end gap-2">
          <Campo etiqueta="Número del comprobante" name="comprobante" required minLength={4} maxLength={80} />
          <Boton type="submit" disabled={enviando}>
            {enviando ? "Guardando…" : "Marcar como hecha"}
          </Boton>
          <Boton estilo="secundario" disabled={enviando} onClick={() => setPaso("ver")}>
            Volver
          </Boton>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {cuenta && resumen.girosDisponibles && (
            <Boton onClick={() => setPaso("confirmar")}>Aprobar devolución</Boton>
          )}
          <Boton estilo="secundario" onClick={() => setPaso("por_fuera")}>
            Ya la hice por mi banco
          </Boton>
        </div>
      )}
      <Historial d={d} />
    </article>
  );
}

/** Mientras el huésped no haya dicho a qué cuenta, se le manda el enlace. */
function PedirCuenta({ d }: { d: Devolucion }) {
  const [copiado, setCopiado] = useState(false);
  const enlace = `${window.location.origin}/devolucion?e=${d.enlace}`;
  const whatsApp = enlaceWhatsApp(
    d.telefono,
    d.ultimoError
      ? `Hola, ${primerNombre(d.huesped)}. No pudimos entregarte los ${pesos.format(d.valor)} de tu reserva ${d.codigo} en la cuenta que nos diste. Dinos aquí a qué cuenta los mandamos: ${enlace}`
      : `Hola, ${primerNombre(d.huesped)}. Te vamos a devolver ${pesos.format(d.valor)} de tu reserva ${d.codigo}. Dinos aquí a qué cuenta: ${enlace}`,
  );

  return (
    <div className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-950">
      <p>Falta que el huésped diga a qué cuenta se le devuelve. Mándale el enlace:</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {whatsApp && <BotonEnlace href={whatsApp}>Mandar por WhatsApp</BotonEnlace>}
        <Boton
          estilo="secundario"
          onClick={() => void navigator.clipboard.writeText(enlace).then(() => setCopiado(true))}
        >
          {copiado ? "Copiado" : "Copiar enlace"}
        </Boton>
      </div>
    </div>
  );
}

/** Marca los giros de mentira, para que nadie crea que el banco los confirmó. */
function GiroSimulado() {
  return (
    <span className="ml-1 inline-block whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 align-middle text-xs font-semibold text-amber-900">
      Giro simulado
    </span>
  );
}

/** El huésped dice que no le llegó, o el banco no ha respondido en 24 horas. */
function Alerta({ d, alCambiar }: { d: Devolucion; alCambiar: () => void }) {
  const [paso, setPaso] = useState<"ver" | "volver_a_mandar" | "resolver">("ver");
  const { enviando, error, mandar } = useCambio(d.id, alCambiar, () => setPaso("ver"));
  const noLlego = d.confirma === "no_llego";

  function resolver(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const nota = new FormData(evento.currentTarget).get("nota");
    void mandar("resolver", { confirmaEn: d.confirmaEn, nota });
  }
  const whatsApp = enlaceWhatsApp(
    d.telefono,
    `Hola, ${primerNombre(d.huesped)}. Estamos revisando la devolución de ${pesos.format(d.valor)} de tu reserva ${d.codigo}. Te escribimos apenas tengamos respuesta del banco.`,
  );
  return (
    <article className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-950">
      <p className="font-semibold">
        {noLlego ? "El huésped dice que no le ha llegado" : "Lleva más de 24 horas en camino"}{" "}
        {d.simulada && <GiroSimulado />}
      </p>
      <p className="mt-1">
        {pesos.format(d.valor)} para {d.huesped} ({d.codigo})
        {d.destino && `, a ${d.destino.nombreBanco} ${d.destino.cuenta}`}.
      </p>
      <p className="mt-1">
        {noLlego && d.hechaEn
          ? `El ${mostrarFechaHora(d.hechaEn)} quedó hecha, y el ${mostrarFechaHora(d.confirmaEn ?? d.hechaEn)} avisó el huésped. `
          : d.aprobadaEn && `${d.aprobadaPor} la aprobó el ${mostrarFechaHora(d.aprobadaEn)} y el banco no ha respondido. `}
        {d.simulada
          ? "Como es un giro simulado, no hay nada que buscar en el banco."
          : `Búscala en ${d.referencia ? "Wompi" : "tu banco"} con el número ${d.referencia ?? d.comprobante}.`}
        {noLlego &&
          " Si el banco regresó la plata, vuelve a mandarla. Si sí le llegó, márcala como resuelta."}
      </p>
      {error && (
        <div className="mt-3">
          <MensajeError>{error}</MensajeError>
        </div>
      )}

      {paso === "volver_a_mandar" ? (
        <div className="mt-4 space-y-3">
          <p>
            <strong className="font-semibold">
              ¿Ya viste los {pesos.format(d.valor)} de vuelta en tu cuenta?
            </strong>{" "}
            Si no han vuelto, el huésped podría recibir la plata dos veces. Al seguir, el huésped tiene que
            dar la cuenta otra vez y tú apruebas el giro nuevo.
          </p>
          <div className="flex flex-wrap gap-2">
            <Boton disabled={enviando} onClick={() => void mandar("reabrir", { confirmaEn: d.confirmaEn })}>
              {enviando ? "Guardando…" : "Sí, la plata volvió"}
            </Boton>
            <Boton estilo="secundario" disabled={enviando} onClick={() => setPaso("ver")}>
              Cancelar
            </Boton>
          </div>
        </div>
      ) : paso === "resolver" ? (
        <form onSubmit={resolver} className="mt-4 space-y-3">
          <Campo
            etiqueta="¿Cómo supiste que sí le llegó?"
            name="nota"
            placeholder="Me mandó el pantallazo de Nequi"
            required
            minLength={4}
            maxLength={200}
          />
          <div className="flex flex-wrap gap-2">
            <Boton type="submit" disabled={enviando}>
              {enviando ? "Guardando…" : "Marcar como resuelta"}
            </Boton>
            <Boton estilo="secundario" disabled={enviando} onClick={() => setPaso("ver")}>
              Cancelar
            </Boton>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {noLlego && d.puedoAprobar && (
            <>
              <Boton onClick={() => setPaso("volver_a_mandar")}>Volver a mandarla</Boton>
              <Boton estilo="secundario" onClick={() => setPaso("resolver")}>
                Ya quedó resuelta
              </Boton>
            </>
          )}
          {whatsApp && <BotonEnlace href={whatsApp}>Escribirle al huésped</BotonEnlace>}
        </div>
      )}
      {noLlego && !d.puedoAprobar && <p className="mt-3">Pasa de tu tope. La tiene que cerrar el dueño.</p>}
      <Historial d={d} />
    </article>
  );
}

function Hecha({ d }: { d: Devolucion }) {
  const aviso = enlaceWhatsApp(
    d.telefono,
    `Hola, ${primerNombre(d.huesped)}. Ya te devolvimos ${pesos.format(d.valor)} de tu reserva ${d.codigo}. Comprobante: ${d.comprobante}. Confírmanos aquí si te llegó: ${window.location.origin}/devolucion?e=${d.enlace}`,
  );
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-4 text-sm">
      <div className="min-w-0">
        <p className="font-medium text-slate-900">
          {pesos.format(d.valor)} para {d.huesped} ({d.codigo}) {d.simulada && <GiroSimulado />}
        </p>
        <p className="text-slate-500">
          {d.hechaEn && `${mostrarFechaHora(d.hechaEn)} · `}Aprobó {d.aprobadaPor} · Comprobante{" "}
          {d.comprobante}
        </p>
        <p className={d.confirma === "llego" ? "font-medium text-emerald-700" : "text-slate-500"}>
          {d.confirma === "llego"
            ? "El huésped confirmó que le llegó"
            : d.resueltaEn
              ? `El huésped dijo que no le llegó. ${d.resueltaPor} la dio por resuelta: ${d.resueltaNota}`
              : "El huésped no ha confirmado"}
        </p>
        <Historial d={d} />
      </div>
      {aviso && d.confirma !== "llego" && <BotonEnlace href={aviso}>Avisarle al huésped</BotonEnlace>}
    </li>
  );
}

/** Cuánto falta para el último día. En rojo si quedan 3 días o menos. */
function Plazo({ limite, hoy }: { limite: string; hoy: string }) {
  const dias = Math.round((Date.parse(limite) - Date.parse(hoy)) / 86_400_000);
  const texto =
    dias < 0
      ? `Venció el ${mostrarFecha(limite)}`
      : dias === 0
        ? "Vence hoy"
        : `${dias === 1 ? "Queda 1 día" : `Quedan ${dias} días`} (${mostrarFecha(limite)})`;
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-semibold ${dias <= 3 ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-700"}`}
    >
      {texto}
    </span>
  );
}

const primerNombre = (nombre: string | null) => nombre?.trim().split(/\s+/)[0] ?? "";

const palabras = (nombre: string) =>
  nombre
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

/** "Ana Pérez" y "ANA MARIA PEREZ DIAZ" cuentan como la misma persona. */
function esLaMismaPersona(a: string, b: string): boolean {
  const [corto = [], largo = []] = [palabras(a), palabras(b)].sort((x, y) => x.length - y.length);
  return corto.every((p) => largo.includes(p));
}
