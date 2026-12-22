import Link from "next/link";
import { DatoDelDueno, Falta, seMuestra } from "@/components/base/PorConfirmar";
import Preguntas from "@/components/base/Preguntas";
import { PaginaDelSitio } from "@/components/sitio/Paginas";
import { rutaEn, traductor, type Idioma } from "@/lib/idiomas";
import { MINUTOS_APARTADO, NOCHES_MAX, POR_CONFIRMAR } from "@/lib/negocio";
import { HorasDeEntradaYSalida } from "./Inicio";

/**
 * Ojo: el resumen de la política también está escrito aquí. Si cambia POLITICA en
 * la API (api/src/lib/devoluciones.ts), hay que cambiarlo en esta página y en la
 * primera pregunta de Inicio.tsx. Lo que acepta el huésped sale siempre de la API.
 */
export default function PreguntasYPoliticas({ idioma }: { idioma: Idioma }) {
  const t = traductor(idioma);

  return (
    <PaginaDelSitio>
      <section className="ancho pt-[clamp(28px,4vw,56px)] pb-10">
        <h1>{t("Preguntas y políticas", "Questions and policies")}</h1>
      </section>

      <section className="ancho flex flex-col gap-7" id="cancelar">
        <h2>{t("Si tienes que cancelar", "If you have to cancel")}</h2>
        <div className="escala">
          <div className="bg-palma2">
            <b>{t("4 días antes o más", "4 or more days before")}</b>
            <strong>{t("Todo el anticipo", "Your full deposit")}</strong>
            <span>{t("menos la comisión de la pasarela de pagos", "minus the payment gateway fee")}</span>
          </div>
          <div className="bg-manta">
            <b>{t("3 o 2 días antes", "3 or 2 days before")}</b>
            <strong>{t("La mitad", "Half")}</strong>
            <span>{t("del anticipo", "of your deposit")}</span>
          </div>
          <div className="bg-ixora2">
            <b>{t("Un día antes, el mismo día o si no llegas", "The day before, same day or no-show")}</b>
            <strong>{t("Nada", "Nothing")}</strong>
            <span>{t("no hay devolución", "no refund")}</span>
          </div>
        </div>
        <div className="grid gap-x-12 gap-y-5 md:grid-cols-2">
          <p>
            <b>{t("Derecho de retracto.", "Right to withdraw.")}</b>{" "}
            {t(
              "Si tu llegada es 5 días o más después de reservar, puedes arrepentirte en los 5 días hábiles siguientes a la reserva, antes de tu llegada, y te devolvemos todo.",
              "If you arrive 5 or more days after booking, you can change your mind within 5 business days of booking, before you arrive, and we refund everything.",
            )}
          </p>
          <p>
            {t(
              "Si nosotros cancelamos, te devolvemos todo. Las devoluciones se hacen en máximo 15 días calendario.",
              "If we cancel, we refund everything. Refunds take up to 15 calendar days.",
            )}{" "}
            <Falta>{t("política provisional, por confirmar", "provisional policy, to be confirmed")}</Falta>
          </p>
        </div>
      </section>

      <section className="seccion">
        <div className="ancho dos items-start">
          <div className="flex flex-col gap-5">
            <h2>{t("Pagos", "Payments")}</h2>
            <Preguntas
              lista={[
                {
                  abierta: true,
                  pregunta: t("¿Cuánto pago para reservar?", "How much do I pay to book?"),
                  respuesta: t(
                    "El 30\u00a0% del total, en línea. El 70\u00a0% restante lo pagas al llegar.",
                    "30% of the total, online. You pay the remaining 70% when you arrive.",
                  ),
                },
                {
                  pregunta: t("¿Con qué puedo pagar?", "How can I pay?"),
                  respuesta: t(
                    "Con tarjeta, Nequi o PSE, por Wompi. No recibimos ni vemos los datos de tu tarjeta.",
                    "By card, Nequi or PSE through Wompi. We never receive or see your card details.",
                  ),
                },
                {
                  pregunta: t(
                    "¿Cuánto tiempo me guardan la cabaña mientras pago?",
                    "How long do you hold the cabin while I pay?",
                  ),
                  respuesta: t(
                    `${MINUTOS_APARTADO} minutos. Si se acaba el tiempo, la cabaña queda libre y no se te cobra nada.`,
                    `${MINUTOS_APARTADO} minutes. If time runs out, the cabin is released and you are not charged.`,
                  ),
                },
                {
                  pregunta: t("¿Cuántas noches puedo reservar?", "How many nights can I book?"),
                  respuesta: t(
                    `Máximo ${NOCHES_MAX} desde la página. Para quedarte más, escríbenos por el chat.`,
                    `Up to ${NOCHES_MAX} on this site. To stay longer, message us on the chat.`,
                  ),
                },
              ]}
            />
          </div>
          <div className="flex flex-col gap-5">
            <h2>{t("Tu estadía", "Your stay")}</h2>
            <Preguntas
              lista={[
                seMuestra(POR_CONFIRMAR.horaEntrada) && {
                  abierta: true,
                  pregunta: t("¿A qué hora se entra y se sale?", "What are the check-in and check-out times?"),
                  respuesta: <HorasDeEntradaYSalida idioma={idioma} />,
                },
                {
                  pregunta: t("¿Pueden ir menores de edad?", "Are minors allowed?"),
                  respuesta: t(
                    "Sí. Tienen que venir con sus papás o traer su permiso escrito.",
                    "Yes. They must come with their parents or carry their written permission.",
                  ),
                },
                {
                  pregunta: t(
                    "¿Por qué me piden registrar a cada huésped?",
                    "Why do I have to register every guest?",
                  ),
                  respuesta: t(
                    "La ley colombiana exige la Tarjeta de Registro Hotelero (TRA) de cada persona, también de los niños. La llenas en línea antes de llegar y la puedes corregir hasta las 8:00\u00a0p.\u00a0m. del día de llegada.",
                    "Colombian law requires a Hotel Registration Card (TRA) for every person, children included. You fill it in online before arriving and can edit it until 8:00 pm on arrival day.",
                  ),
                },
                seMuestra(POR_CONFIRMAR.mascotas) && {
                  pregunta: t("¿Puedo llevar a mi mascota?", "Can I bring my pet?"),
                  respuesta: <DatoDelDueno dato={POR_CONFIRMAR.mascotas} idioma={idioma} />,
                },
                seMuestra(POR_CONFIRMAR.cambioDeFechas) && {
                  pregunta: t("¿Puedo cambiar las fechas?", "Can I change my dates?"),
                  respuesta: <DatoDelDueno dato={POR_CONFIRMAR.cambioDeFechas} idioma={idioma} />,
                },
              ]}
            />
          </div>
        </div>
      </section>

      <section className="ancho pb-[clamp(56px,7vw,96px)]">
        <div className="invita md:flex-row md:items-center md:justify-between">
          <h2>{t("¿Te quedó otra duda?", "Still have a question?")}</h2>
          <Link className="btn btn-linea" href={rutaEn(idioma, "/contacto")}>
            {t("Escribirnos", "Contact us")}
          </Link>
        </div>
      </section>
    </PaginaDelSitio>
  );
}
