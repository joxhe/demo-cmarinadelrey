"use client";

import { useId, useState, type ComponentProps, type FormEvent, type RefObject } from "react";
import { Aviso } from "@/components/base/Aviso";
import { useIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { mensajeDeError, SIN_CONEXION } from "@/lib/errores";
import { recordarIdioma } from "@/lib/idiomas";
import { ES_DEMO, MINUTOS_APARTADO } from "@/lib/negocio";
import { ordenarPolitica } from "@/lib/politica";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

type Props = {
  visible: boolean;
  /** Recibe el foco cuando se llega a este paso. */
  titulo: RefObject<HTMLHeadingElement | null>;
  llegada: string;
  salida: string;
  huespedes: number;
  cabanaId: number;
  anticipo: number;
  politicaCancelacion: string[];
  /** Se mandaron los datos: se está apartando la cabaña. */
  alApartar: () => void;
  alFallar: () => void;
  /** Quedó apartada: ya sale para Wompi. */
  alIrAPagar: (url: string) => void;
  /** Otra reserva ganó esas noches. */
  alOcuparse: (mensaje: string) => void;
};

/**
 * Datos del huésped para apartar la cabaña. Si todo sale bien, la API aparta la
 * cabaña y el navegador se va al checkout de Wompi a pagar el anticipo.
 */
export default function FormularioReserva({
  visible,
  titulo,
  llegada,
  salida,
  huespedes,
  cabanaId,
  anticipo,
  politicaCancelacion,
  alApartar,
  alFallar,
  alIrAPagar,
  alOcuparse,
}: Props) {
  const { idioma, t, f } = useIdioma();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const politica = ordenarPolitica(politicaCancelacion, idioma);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const campos = new FormData(evento.currentTarget);
    setEnviando(true);
    setError(null);
    alApartar();
    try {
      const respuesta = await fetch(`${API_URL}/reservas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          llegada,
          salida,
          huespedes,
          cabanaId,
          nombre: campos.get("nombre"),
          telefono: campos.get("telefono"),
          correo: campos.get("correo"),
          aceptaDatos: campos.get("aceptaDatos") === "si",
          aceptaPolitica: campos.get("aceptaPolitica") === "si",
        }),
      });
      const datos = await respuesta.json();
      setEnviando(false);
      if (respuesta.ok) {
        // Wompi siempre regresa a /pago: así se sabe en qué idioma venía.
        recordarIdioma(idioma);
        alIrAPagar(datos.urlPago);
        window.location.assign(datos.urlPago);
        return;
      }
      const mensaje = mensajeDeError(
        datos,
        idioma,
        t("Revisa los datos e intenta de nuevo.", "Check your details and try again."),
      );
      if (respuesta.status === 409) {
        alOcuparse(mensaje);
        return;
      }
      setError(mensaje);
    } catch {
      setEnviando(false);
      setError(SIN_CONEXION[idioma]);
    }
    alFallar();
  }

  return (
    <form onSubmit={enviar} className={visible ? "flex flex-col gap-7" : "hidden"}>
      <div className="flex flex-col gap-1.5">
        <h2 ref={visible ? titulo : undefined} tabIndex={-1} className="scroll-mt-32">
          {t("¿A nombre de quién?", "Who is the booking for?")}
        </h2>
        <p>
          {t(
            "A este celular y correo te llega la confirmación.",
            "We send the confirmation to this phone and email.",
          )}
        </p>
      </div>
      <div className="campos">
        <Campo
          className="campo-ancho"
          etiqueta={t("Nombre completo", "Full name")}
          name="nombre"
          autoComplete="name"
          required
          minLength={2}
          maxLength={120}
        />
        <Campo
          etiqueta={t("Celular (WhatsApp)", "Phone (WhatsApp)")}
          name="telefono"
          type="tel"
          autoComplete="tel"
          placeholder={t("300 123 4567", "+1 555 123 4567")}
          ayuda={t("Si no es de Colombia, empieza con + y el código del país.", "Start with + and your country code.")}
          required
        />
        <Campo
          etiqueta={t("Correo", "Email")}
          name="correo"
          type="email"
          autoComplete="email"
          placeholder={t("nombre@correo.com", "name@email.com")}
          required
        />
      </div>

      <div className="politica">
        <h3>{t("Si tienes que cancelar", "If you have to cancel")}</h3>
        {politica.reglas.length > 0 && (
          <dl>
            {politica.reglas.map((r) => (
              <div key={r.cuando}>
                <dt>{r.cuando}</dt>
                <dd>{r.que}</dd>
              </div>
            ))}
          </dl>
        )}
        {politica.notas.map((n) => (
          <p key={n.texto} className="chico" lang={n.idioma}>
            {n.texto}
          </p>
        ))}
      </div>

      <div className="flex flex-col gap-2.5">
        <label className="casilla">
          <input type="checkbox" name="aceptaPolitica" value="si" required />
          <span>
            {t(
              "Leí y acepto la política de cancelación.",
              "I have read and accept the cancellation policy.",
            )}
          </span>
        </label>
        <label className="casilla">
          <input type="checkbox" name="aceptaDatos" value="si" required />
          <span>
            {t(
              "Autorizo a Cabañas Marina del Rey a usar mis datos para gestionar mi reserva, según la Ley 1581 de 2012.",
              "I authorize Cabañas Marina del Rey to use my data to manage my booking, under Colombian Law 1581 of 2012.",
            )}
          </span>
        </label>
      </div>

      {error && (
        <Aviso tono="mal" titulo={t("No pudimos apartar la cabaña", "We could not hold the cabin")}>
          <p>{error}</p>
        </Aviso>
      )}

      <div className="flex flex-col items-start gap-2.5">
        <button type="submit" disabled={enviando} className="btn btn-sol btn-grande btn-ancho-celular">
          {t(`Apartar y pagar ${f.dinero(anticipo)}`, `Hold and pay ${f.dinero(anticipo)}`)}
        </button>
        <p className="chico">
          {t(
            `La cabaña queda apartada ${MINUTOS_APARTADO} minutos mientras pagas en Wompi con tarjeta, Nequi o PSE.`,
            `We hold the cabin for ${MINUTOS_APARTADO} minutes while you pay on Wompi by card, Nequi or PSE.`,
          )}
        </p>
      </div>

      {ES_DEMO && (
        <div className="politica gap-1 text-[15px]">
          <p>
            <b>{t("Pagos de prueba", "Test payments")}</b>
          </p>
          <p>
            {t(
              "Aprobado: tarjeta 4242 4242 4242 4242 (cualquier fecha futura y CVC) o Nequi 3991111111.",
              "Approved: card 4242 4242 4242 4242 (any future date and CVC) or Nequi 3991111111.",
            )}
          </p>
          <p>
            {t(
              "Rechazado: tarjeta 4111 1111 1111 1111 o Nequi 3992222222.",
              "Declined: card 4111 1111 1111 1111 or Nequi 3992222222.",
            )}
          </p>
        </div>
      )}
    </form>
  );
}

export function Campo({
  etiqueta,
  ayuda,
  className = "",
  ...props
}: { etiqueta: string; ayuda?: string } & ComponentProps<"input">) {
  const id = useId();
  return (
    <label className={`campo ${className}`}>
      <span>{etiqueta}</span>
      <input {...props} aria-describedby={ayuda ? id : undefined} />
      {ayuda && (
        <span id={id} className="ayuda">
          {ayuda}
        </span>
      )}
    </label>
  );
}
