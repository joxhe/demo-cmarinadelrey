"use client";

import { useState } from "react";
import { mostrarFecha, mostrarFechaHora, pesos } from "@/lib/formato";
import { DOCUMENTOS, MOTIVOS, PARENTESCOS, esExtranjero } from "@/lib/registro";
import { enlaceWhatsApp, primerNombre, type RegistroDeHuespedes, type Reserva } from "./api";
import Cancelar from "./Cancelar";
import { Boton, BotonEnlace, Vacio } from "./piezas";

const CANALES: Record<string, string> = {
  directa: "Directa",
  airbnb: "Airbnb",
  booking: "Booking",
  expedia: "Expedia",
  otro: "Otro canal",
  bloqueo: "Bloqueo",
};

export default function Reservas({ reservas, alCambiar }: { reservas: Reserva[]; alCambiar: () => void }) {
  const [porCancelar, setPorCancelar] = useState<Reserva | null>(null);

  if (reservas.length === 0) return <Vacio>No hay reservas próximas.</Vacio>;
  return (
    <>
      <ul className="lista-tarjeta">
        {reservas.map((r) => (
          <li
            key={r.codigo ?? `${r.cabana}-${r.llegada}`}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4"
          >
            <div className="min-w-0">
              <p className="font-semibold">
                {r.cabana} · {mostrarFecha(r.llegada)} a {mostrarFecha(r.salida)}
              </p>
              <p className="mt-0.5 chico">
                {[
                  CANALES[r.canal] ?? r.canal,
                  r.huesped,
                  r.canal !== "bloqueo" && `${r.huespedes} ${r.huespedes === 1 ? "huésped" : "huéspedes"}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                {r.codigo && <span className="whitespace-nowrap"> · {r.codigo}</span>}
              </p>
              {r.cancelable && r.anticipo !== null && r.total !== null && (
                <p className="mt-0.5 chico">
                  Anticipo {pesos.format(r.anticipo)}, faltan {pesos.format(r.total - r.anticipo)}
                </p>
              )}
            </div>
            {r.estado === "apartada" ? (
              <span className="insignia insignia-espera">
                Esperando el pago
              </span>
            ) : (
              r.cancelable && (
                <Boton estilo="secundario" onClick={() => setPorCancelar(r)}>
                  Cancelar…
                </Boton>
              )
            )}
            {r.registro && <Registro reserva={r} registro={r.registro} />}
          </li>
        ))}
      </ul>
      <p className="mt-3 chico">
        Las reservas de Airbnb, Booking y Expedia se cancelan en cada plataforma.
      </p>
      {porCancelar && (
        <Cancelar
          reserva={porCancelar}
          alCerrar={() => setPorCancelar(null)}
          alCancelar={() => {
            setPorCancelar(null);
            alCambiar();
          }}
        />
      )}
    </>
  );
}

/** Si el huésped ya llenó los datos para la TRA, y cuáles son. */
function Registro({ reserva, registro }: { reserva: Reserva; registro: RegistroDeHuespedes }) {
  const [abierto, setAbierto] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const { huespedes } = registro;

  if (!registro.registradoEn) {
    const enlace = `${window.location.origin}/registro?r=${registro.enlace}`;
    const whatsApp = enlaceWhatsApp(
      reserva.telefono,
      `Hola, ${primerNombre(reserva.huesped)}. Para tu reserva ${reserva.codigo} en Cabañas Marina del Rey, registra aquí a todos los que vienen (lo pide la ley en todo alojamiento): ${enlace}`,
    );
    return (
      <div className="w-full rounded-md bg-manta p-4 text-[#4a3305]">
        <p>Falta el registro de huéspedes para la TRA. Mándale el enlace:</p>
        <div className="mt-2 flex flex-wrap gap-2">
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

  return (
    <div className="w-full rounded-md bg-cal p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>
          {registro.reportadoEn ? (
            <>
              <span className="font-medium text-palma">Reportada a la TRA</span> el{" "}
              {mostrarFechaHora(registro.reportadoEn)}
              {registro.simulado && (
                <span className="insignia insignia-espera ml-1">
                  Reporte simulado
                </span>
              )}
            </>
          ) : (
            <>
              <span className="font-medium text-palma">Registro listo</span>: {huespedes.length} de{" "}
              {reserva.huespedes} {reserva.huespedes === 1 ? "huésped" : "huéspedes"}. Se reporta a la TRA la
              noche de la llegada.
            </>
          )}
        </p>
        <button
          type="button"
          onClick={() => setAbierto(!abierto)}
          aria-expanded={abierto}
          className="btn-texto"
        >
          {abierto ? "Ocultar huéspedes" : "Ver huéspedes"}
        </button>
      </div>
      {huespedes.some((h) => esExtranjero(h.tipoDocumento)) && (
        <p className="mt-1 text-[#6b4700]">
          Hay extranjeros: repórtalos también en el SIRE de Migración Colombia.
        </p>
      )}
      {abierto && (
        <ul className="mt-2 divide-y-[1.5px] divide-linea">
          {huespedes.map((h, i) => (
            <li key={`${h.tipoDocumento}${h.documento}`} className="py-2">
              <p className="font-semibold">
                {h.nombres} {h.apellidos}
                {i === 0 && <span className="font-normal text-tinta2"> · principal</span>}
              </p>
              <p>
                {[
                  `${DOCUMENTOS[h.tipoDocumento]} ${h.documento}`,
                  h.fechaNacimiento && `nació el ${h.fechaNacimiento.split("-").reverse().join("/")}`,
                  esExtranjero(h.tipoDocumento) && h.nacionalidad,
                  h.parentesco && PARENTESCOS[h.parentesco],
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p>
                Vive en {h.ciudadResidencia} y viene de {h.ciudadProcedencia}
              </p>
            </li>
          ))}
          {registro.motivo && <li className="py-2">Motivo del viaje: {MOTIVOS[registro.motivo]}</li>}
        </ul>
      )}
    </div>
  );
}
