"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { EnGoogleMaps } from "@/components/base/Mapa";
import { useIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { cuantasNoches } from "@/lib/fechas";
import { nombreCabana } from "@/lib/idiomas";
import { DIRECCION, PORCENTAJE_ANTICIPO } from "@/lib/negocio";

/** Lo que la API deja ver de una reserva (sin datos de contacto). */
export type ReservaPublica = {
  codigo: string;
  estado: "apartada" | "confirmada" | "cancelada" | "vencida";
  cabana: string | null;
  llegada: string;
  salida: string;
  huespedes: number;
  total: number;
  anticipo: number;
  saldo: number;
  apartadaHasta: string | null;
};

/** La reserva como un recibo: fechas, cabaña, código y plata. */
export function Detalle({
  reserva,
  anticipoPagado = false,
}: {
  reserva: ReservaPublica;
  anticipoPagado?: boolean;
}) {
  const { idioma, t, f } = useIdioma();
  // El porcentaje es el de esta reserva, aunque después cambie el de las nuevas.
  const porcentaje = Math.round((reserva.anticipo / reserva.total) * 100) || PORCENTAJE_ANTICIPO;
  return (
    <section className="recibo" aria-label={t("Tu reserva", "Your booking")}>
      <div className="manta" />
      <div className="recibo-dentro">
        <div>
          <p className="recibo-titulo">{f.estadia(reserva.llegada, reserva.salida)}</p>
          <p className="chico">
            {reserva.cabana && `${nombreCabana(reserva.cabana, idioma)}, `}
            {f.noches(cuantasNoches(reserva.llegada, reserva.salida))}, {f.huespedes(reserva.huespedes)}.{" "}
            {t("Código", "Code")} <b className="whitespace-nowrap">{reserva.codigo}</b>
          </p>
        </div>
        <p className="fila">
          <span>Total</span>
          <span>{f.dinero(reserva.total)}</span>
        </p>
        <p className="fila fila-total">
          <span>
            {anticipoPagado
              ? t(`Ya pagaste (${porcentaje}\u00a0%)`, `You paid (${porcentaje}%)`)
              : t(`Anticipo (${porcentaje}\u00a0%)`, `Deposit (${porcentaje}%)`)}
          </span>
          <span>{f.dinero(reserva.anticipo)}</span>
        </p>
        <p className="fila">
          <span>{t("Pagas al llegar", "You pay on arrival")}</span>
          <span>{f.dinero(reserva.saldo)}</span>
        </p>
      </div>
    </section>
  );
}

export function VolverAReservar({ children }: { children?: ReactNode }) {
  const { t, ruta } = useIdioma();
  return (
    <Link href={ruta("/reservar")} className="btn btn-sol">
      {children ?? t("Reservar otras fechas", "Book other dates")}
    </Link>
  );
}

/** El botón del registro de huéspedes que pide la TRA, para las reservas pagadas. */
export function BotonRegistro({ enlace }: { enlace: string }) {
  const { t, ruta } = useIdioma();
  return (
    // Va con <a>, y no con <Link>, para que la página cargue de cero y el chat no
    // quede prendido en la del registro (ver ChatDeLaPagina).
    <a href={`${ruta("/registro")}?r=${encodeURIComponent(enlace)}`} className="btn btn-sol">
      {t("Registrar a los huéspedes", "Register the guests")}
    </a>
  );
}

/** Qué sigue cuando la reserva ya está pagada. */
export function AntesDeLlegar({ conRegistro }: { conRegistro: boolean }) {
  const { idioma, t } = useIdioma();
  return (
    <section className="flex flex-col gap-2">
      <h2>{t("Antes de llegar", "Before you arrive")}</h2>
      {conRegistro && (
        <p>
          {t(
            "La ley pide registrar a cada persona que se queda, también a los niños. Toma unos minutos y lo puedes corregir hasta las 8:00\u00a0p.\u00a0m. del día que llegas.",
            "Colombian law requires registering everyone who stays, children included. It takes a few minutes, and you can edit it until 8:00 pm on the day you arrive.",
          )}
        </p>
      )}
      <p>
        {t("Llegas a la", "The address is")} {DIRECCION}, Coveñas. <EnGoogleMaps idioma={idioma} />
      </p>
    </section>
  );
}

/** Falta NEXT_PUBLIC_API_URL: solo le pasa a quien está programando. */
export function FaltaConfiguracion() {
  return (
    <p className="aviso aviso-mal block" role="alert">
      Falta configurar <code>NEXT_PUBLIC_API_URL</code> en <code>web/.env.local</code>.
    </p>
  );
}
