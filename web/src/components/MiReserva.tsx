"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BotonRegistro, Detalle, VolverAReservar, type ReservaPublica } from "@/components/AvisoReserva";
import { Aviso, Cabeza } from "@/components/base/Aviso";
import { EnGoogleMaps } from "@/components/base/Mapa";
import Preguntas from "@/components/base/Preguntas";
import { Campo } from "@/components/FormularioReserva";
import { BotonChat, BotonWhatsApp } from "@/components/sitio/Chat";
import { useIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { mensajeDeError } from "@/lib/errores";
import { cuantasNoches, hoyEnColombia } from "@/lib/fechas";
import { DIRECCION, HAY_CHAT } from "@/lib/negocio";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

/** Lo que responde la API en POST /mi-reserva. */
type Hallada = {
  reserva: ReservaPublica;
  /** Lo que va en /pagar?r=, si todavía hay tiempo de pagar. */
  pagar: string | null;
  /** Lo que va en /registro?r=, si la reserva está confirmada. */
  registro: string | null;
  /** Cuánto se devolvería si cancela hoy. Null si no se puede cancelar por aquí. */
  siCancelaHoy: { valor: number; comision: number } | null;
  /** Cómo va la devolución, si se canceló y había algo que devolver. */
  devolucion: { estado: "pendiente" | "enviada" | "hecha"; valor: number; limite: string } | null;
};

/** El huésped encuentra su reserva con el código y el celular o correo con que reservó. */
export default function MiReserva() {
  const { idioma, t } = useIdioma();
  const [codigo, setCodigo] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // La API no contestó: puede que no tenga internet o que la búsqueda no esté publicada.
  const [sinBuscador, setSinBuscador] = useState(false);
  const [hallada, setHallada] = useState<Hallada | null>(null);

  async function buscar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const contacto = new FormData(evento.currentTarget).get("contacto");
    setBuscando(true);
    setError(null);
    setSinBuscador(false);
    try {
      const r = await fetch(`${API_URL}/mi-reserva`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo, contacto }),
      });
      const datos = await r.json();
      if (r.ok) {
        setHallada(datos as Hallada);
        window.scrollTo({ top: 0 });
      } else {
        setError(
          mensajeDeError(
            datos,
            idioma,
            t("No encontramos una reserva con esos datos.", "No booking matches those details."),
          ),
        );
      }
    } catch {
      setSinBuscador(true);
    }
    setBuscando(false);
  }

  if (hallada) {
    return (
      <LaReserva
        hallada={hallada}
        alBuscarOtra={() => {
          setHallada(null);
          setCodigo("");
        }}
      />
    );
  }

  const porWhatsApp = t(
    `Hola, quiero ver mi reserva${codigo ? ` ${codigo.trim().toUpperCase()}` : ""}.`,
    `Hi, I would like to check my booking${codigo ? ` ${codigo.trim().toUpperCase()}` : ""}.`,
  );

  return (
    <>
      <Cabeza titulo={t("Busca tu reserva", "Find your booking")}>
        <p>
          {t(
            "Aquí puedes pagar, registrar a los huéspedes o ver cuánto se te devuelve si cancelas.",
            "Pay, register your guests or see how much you would get back if you cancel.",
          )}
        </p>
      </Cabeza>
      {error && (
        <Aviso tono="mal" icono="lupa" titulo={error}>
          <p>
            {t(
              "Mira el código en el mensaje de confirmación y usa el mismo celular o correo con el que reservaste. Si reservaste por Airbnb, Booking o Expedia, búscala allá.",
              "Check the code in your confirmation message and use the same phone or email you booked with. If you booked on Airbnb, Booking or Expedia, look for it there.",
            )}
          </p>
        </Aviso>
      )}
      {sinBuscador && (
        <Aviso
          tono="espera"
          icono="lupa"
          titulo={t("Ahora mismo no la podemos buscar aquí", "We can't look it up here right now")}
        >
          <p>{t("Escríbenos y te la buscamos.", "Message us and we will find it for you.")}</p>
          <div className="acciones mt-3">
            <BotonWhatsApp mensaje={porWhatsApp} />
          </div>
        </Aviso>
      )}
      <form onSubmit={buscar} className="flex flex-col gap-5">
        <div className="campos">
          <Campo
            etiqueta={t("Código de la reserva", "Booking code")}
            name="codigo"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="MDR-7K3P9Q"
            ayuda={t("Está en el mensaje de confirmación", "It is in your confirmation message")}
            required
          />
          <Campo
            etiqueta={t("Celular o correo", "Phone or email")}
            name="contacto"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            ayuda={t("El mismo con el que reservaste", "The one you booked with")}
            required
          />
        </div>
        <button type="submit" className="btn btn-sol btn-grande btn-ancho-celular self-start" disabled={buscando}>
          {buscando ? t("Buscando…", "Searching…") : t("Ver mi reserva", "See my booking")}
        </button>
      </form>
      <p>
        {t("¿No tienes el código?", "Don't have the code?")}{" "}
        <BotonWhatsApp
          className="enlace"
          mensaje={t(
            "Hola, no tengo a la mano el código de mi reserva. ¿Me ayudan a encontrarla?",
            "Hi, I do not have my booking code. Can you help me find my booking?",
          )}
        >
          {t("Pídelo por WhatsApp", "Ask for it on WhatsApp")}
        </BotonWhatsApp>
      </p>
    </>
  );
}

function LaReserva({ hallada, alBuscarOtra }: { hallada: Hallada; alBuscarOtra: () => void }) {
  const { t, f, ruta } = useIdioma();
  const { reserva, pagar, registro, siCancelaHoy, devolucion } = hallada;
  const { codigo } = reserva;
  const faltan = cuantasNoches(hoyEnColombia(), reserva.llegada);

  const estados = {
    confirmada: {
      insignia: "insignia-ok",
      titulo: t("Tu reserva está confirmada", "Your booking is confirmed"),
      texto:
        faltan > 1
          ? t(`Faltan ${faltan} días para tu llegada.`, `You arrive in ${faltan} days.`)
          : faltan === 1
            ? t("Llegas mañana.", "You arrive tomorrow.")
            : faltan === 0
              ? t("Llegas hoy.", "You arrive today.")
              : t("Gracias por quedarte con nosotros.", "Thank you for staying with us."),
      nombre: t("Confirmada", "Confirmed"),
    },
    apartada: {
      insignia: "insignia-espera",
      titulo: t("Falta el anticipo para confirmarla", "Pay the deposit to confirm it"),
      texto:
        pagar && reserva.apartadaHasta
          ? t(
              `Hasta las ${f.hora(reserva.apartadaHasta)} la cabaña sigue apartada para ti.`,
              `We are holding the cabin for you until ${f.hora(reserva.apartadaHasta)}.`,
            )
          : t("Ya no queda tiempo para pagar este apartado.", "There is no time left to pay for this hold."),
      nombre: t("Por pagar", "Payment pending"),
    },
    vencida: {
      insignia: "",
      titulo: t("Esta reserva se venció", "This booking expired"),
      texto: t(
        "No se pagó a tiempo y la cabaña quedó libre. Mira si sigue disponible.",
        "It was not paid in time and the cabin was released. Check if it is still available.",
      ),
      nombre: t("Vencida", "Expired"),
    },
    cancelada: {
      insignia: "",
      titulo: t("Esta reserva está cancelada", "This booking is cancelled"),
      texto: devolucion
        ? {
            pendiente: t(
              `Te vamos a devolver ${f.dinero(devolucion.valor)}, a más tardar el ${f.diaYMes(devolucion.limite)}. Si no nos has dicho a qué cuenta, ábrelo desde el enlace que te mandamos por WhatsApp.`,
              `We will refund ${f.dinero(devolucion.valor)} by ${f.diaYMes(devolucion.limite)} at the latest. If you have not told us the account yet, use the link we sent you on WhatsApp.`,
            ),
            enviada: t(
              `Tu devolución de ${f.dinero(devolucion.valor)} va en camino.`,
              `Your refund of ${f.dinero(devolucion.valor)} is on its way.`,
            ),
            hecha: t(
              `Ya te devolvimos ${f.dinero(devolucion.valor)}.`,
              `We already refunded ${f.dinero(devolucion.valor)}.`,
            ),
          }[devolucion.estado]
        : t("No tiene ninguna devolución pendiente.", "There is no refund pending."),
      nombre: t("Cancelada", "Cancelled"),
    },
  }[reserva.estado];

  const activa = reserva.estado === "confirmada" || reserva.estado === "apartada";

  return (
    <>
      <div className="cabeza" role="status">
        <span className={`insignia ${estados.insignia}`}>{estados.nombre}</span>
        <h1>{estados.titulo}</h1>
        <p>{estados.texto}</p>
      </div>
      <Detalle reserva={reserva} anticipoPagado={reserva.estado === "confirmada"} />
      <div className="acciones">
        {pagar && (
          // Con <a> y no con <Link>, por lo mismo que BotonRegistro.
          <a href={`${ruta("/pagar")}?r=${encodeURIComponent(pagar)}`} className="btn btn-sol">
            {t("Pagar el anticipo", "Pay the deposit")}
          </a>
        )}
        {registro && <BotonRegistro enlace={registro} />}
        {!activa && <VolverAReservar />}
        <BotonWhatsApp
          mensaje={t(`Hola, tengo una duda sobre mi reserva ${codigo}.`, `Hi, I have a question about my booking ${codigo}.`)}
        >
          {t("Hablar con alguien", "Talk to someone")}
        </BotonWhatsApp>
      </div>
      {activa && (
        <Preguntas
          lista={[
            {
              pregunta: t("Cómo llegar", "Getting here"),
              respuesta: (
                <p>
                  {DIRECCION}, Coveñas. <EnlaceMapa />{" "}
                  <Link href={ruta("/covenas")} className="enlace">
                    {t("Ver la guía de Coveñas", "See the Coveñas guide")}
                  </Link>
                </p>
              ),
            },
            siCancelaHoy !== null && {
              pregunta: t("Cancelar la reserva", "Cancel the booking"),
              respuesta: (
                <div className="flex flex-col items-start gap-3.5">
                  <p>
                    {siCancelaHoy.valor > 0 ? (
                      <>
                        {t("Si cancelas hoy te devolvemos", "If you cancel today we refund")}{" "}
                        <b className="num whitespace-nowrap">{f.dinero(siCancelaHoy.valor)}</b>
                        {siCancelaHoy.comision > 0 &&
                          t(
                            ": el anticipo menos la comisión de la pasarela de pagos",
                            ": your deposit minus the payment fee",
                          )}
                        .
                      </>
                    ) : (
                      t(
                        "Si cancelas hoy no hay devolución, según la política que aceptaste.",
                        "If you cancel today there is no refund, under the policy you accepted.",
                      )
                    )}{" "}
                    {t(
                      "Para cancelar, escríbenos: una persona del equipo lo hace contigo.",
                      "To cancel, message us: someone from our team will do it with you.",
                    )}
                  </p>
                  <div className="acciones">
                    <BotonWhatsApp
                      mensaje={t(
                        `Hola, quiero cancelar mi reserva ${codigo}.`,
                        `Hi, I would like to cancel my booking ${codigo}.`,
                      )}
                    >
                      {t("Cancelar por WhatsApp", "Cancel on WhatsApp")}
                    </BotonWhatsApp>
                    {HAY_CHAT && <BotonChat />}
                  </div>
                </div>
              ),
            },
          ]}
        />
      )}
      <button type="button" className="btn-texto self-start" onClick={alBuscarOtra}>
        {t("Buscar otra reserva", "Find another booking")}
      </button>
    </>
  );
}

function EnlaceMapa() {
  const { idioma } = useIdioma();
  return <EnGoogleMaps idioma={idioma} />;
}
