import Link from "next/link";
import type { ReactNode } from "react";
import { Aviso } from "@/components/base/Aviso";
import { DatoDelDueno, seMuestra } from "@/components/base/PorConfirmar";
import { PaginaDelSitio } from "@/components/sitio/Paginas";
import { rutaEn, traductor, type Idioma } from "@/lib/idiomas";
import { ES_DEMO, POR_CONFIRMAR } from "@/lib/negocio";

/** BORRADOR: el texto legal lo escribe y lo aprueba el abogado del dueño. */
export default function Legales({ idioma }: { idioma: Idioma }) {
  const t = traductor(idioma);
  return (
    <PaginaDelSitio>
      <section className="ancho flex flex-col gap-10 pt-[clamp(28px,4vw,56px)] pb-[clamp(56px,7vw,96px)]">
        <div className="flex flex-col gap-4.5">
          <h1>{t("Tus datos y las condiciones de la reserva", "Your data and the booking terms")}</h1>
          {ES_DEMO && (
            <Aviso tono="espera" icono="informacion" titulo={t("Borrador", "Draft")}>
              <p>
                {t(
                  "Estructura y resumen en lenguaje sencillo. El texto legal lo escribe y aprueba el abogado del dueño.",
                  "Structure and plain-language summary. The owner's lawyer writes and approves the legal text.",
                )}
              </p>
            </Aviso>
          )}
        </div>
        <div className="dos items-start">
          <div className="flex flex-col gap-6.5" id="datos">
            <h2>{t("Tratamiento de datos personales", "Privacy policy")}</h2>
            <Parte titulo={t("Qué datos pedimos", "What we ask for")}>
              {t(
                "Nombre, celular y correo para reservar. Para el registro hotelero, además, el documento y los datos de cada huésped. Si hay una devolución, la cuenta a donde va.",
                "Name, phone and email to book. For the hotel registration, also the ID and details of each guest. For a refund, the account it goes to.",
              )}
            </Parte>
            <Parte titulo={t("Para qué los usamos", "What we use them for")}>
              {t(
                "Solo para gestionar tu reserva y cumplir con la ley. No los usamos para promociones.",
                "Only to manage your booking and comply with the law. We do not use them for marketing.",
              )}
            </Parte>
            <Parte titulo={t("Quién más los ve", "Who else sees them")}>
              {t(
                "Los chats pasan por Chatwoot y Cloudflare. El pago lo procesa Wompi. El registro se reporta a las autoridades de turismo.",
                "Chats go through Chatwoot and Cloudflare. Wompi processes the payment. Guest registration is reported to the tourism authorities.",
              )}
            </Parte>
            <Parte titulo={t("Tus derechos", "Your rights")}>
              {t(
                "Puedes pedir que te mostremos, corrijamos o borremos tus datos, según la Ley 1581 de 2012.",
                "You can ask us to show, correct or delete your data, under Colombian Law 1581 of 2012.",
              )}
            </Parte>
            {seMuestra(POR_CONFIRMAR.responsableDeDatos) && (
              <p>
                <DatoDelDueno
                  dato={POR_CONFIRMAR.responsableDeDatos}
                  idioma={idioma}
                  falta={t(
                    "responsable, correo de contacto y vigencia",
                    "data controller, contact email and effective date",
                  )}
                />
              </p>
            )}
          </div>
          <div className="flex flex-col gap-6.5" id="terminos">
            <h2>{t("Términos de la reserva", "Booking terms")}</h2>
            <Parte titulo={t("Precio y anticipo", "Price and deposit")}>
              {t(
                "El precio es por cabaña y por noche. La reserva queda firme cuando se aprueba el pago del 30\u00a0%. El saldo se paga al llegar.",
                "The price is per cabin per night. Your booking is confirmed once the 30% payment is approved. The balance is due on arrival.",
              )}
            </Parte>
            <Parte titulo={t("Cancelación y retracto", "Cancellation and withdrawal")}>
              {t(
                "Aplica la política que ves y aceptas antes de pagar.",
                "The policy shown to you and accepted before paying applies.",
              )}
            </Parte>
            <Parte titulo={t("Cupo y registro", "Capacity and registration")}>
              {t(
                "Máximo 6 personas por cabaña. Todos los huéspedes se registran antes de las 8:00\u00a0p.\u00a0m. del día de llegada.",
                "Up to 6 people per cabin. All guests must be registered by 8:00 pm on arrival day.",
              )}
            </Parte>
            <Parte titulo={t("Protección de niñas, niños y adolescentes", "Protection of children")}>
              {t(
                "Rechazamos la explotación sexual de menores de edad. Ley 679 de 2001.",
                "We reject the sexual exploitation of minors. Law 679 of 2001.",
              )}
            </Parte>
            <p>
              <Link href={rutaEn(idioma, "/preguntas#cancelar")} className="enlace">
                {t("Ver la política de cancelación", "See the cancellation policy")}
              </Link>
            </p>
          </div>
        </div>
      </section>
    </PaginaDelSitio>
  );
}

function Parte({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3>{titulo}</h3>
      <p>{children}</p>
    </section>
  );
}
