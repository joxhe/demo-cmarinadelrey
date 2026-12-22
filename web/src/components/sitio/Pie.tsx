import Link from "next/link";
import { DatoDelDueno, Falta, seMuestra } from "@/components/base/PorConfirmar";
import { rutaEn, traductor, type Idioma } from "@/lib/idiomas";
import { DIRECCION, INSTAGRAM, POR_CONFIRMAR, TIKTOK } from "@/lib/negocio";

export default function Pie({ idioma }: { idioma: Idioma }) {
  const t = traductor(idioma);
  const lista = (enlaces: [string, string][]) => (
    <ul>
      {enlaces.map(([a, texto]) => (
        <li key={a}>
          <Link href={rutaEn(idioma, a)}>{texto}</Link>
        </li>
      ))}
    </ul>
  );

  return (
    <footer className="pie">
      <div className="ancho">
        <div className="pie-dentro">
          <div className="flex flex-col items-start gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/marca/logo-blanco.svg"
              width={1182}
              height={606}
              alt="Cabañas Marina del Rey"
              loading="lazy"
              className="h-auto w-[210px]"
            />
            <p>
              {DIRECCION}
              <br />
              Coveñas, Sucre, Colombia
            </p>
            <p>
              {t("Te atendemos de 8:00\u00a0a.\u00a0m. a 9:00\u00a0p.\u00a0m.", "Our team is here 8:00 am to 9:00 pm.")}
              <br />
              {t("El asistente del chat responde a toda hora.", "The chat assistant answers around the clock.")}
            </p>
          </div>
          <div>
            <h2>{t("Conoce", "Explore")}</h2>
            {lista([
              ["/cabanas", t("Las cabañas", "The cabins")],
              ["/zonas-comunes", t("Zonas comunes", "Shared areas")],
              ["/covenas", t("Guía de Coveñas", "Coveñas guide")],
              ["/contacto", t("Contacto", "Contact")],
            ])}
          </div>
          <div>
            <h2>{t("Tu reserva", "Your booking")}</h2>
            {lista([
              ["/reservar", t("Reservar", "Book now")],
              ["/mi-reserva", t("Mi reserva", "My booking")],
              ["/preguntas", t("Preguntas y políticas", "Questions and policies")],
              ["/legales#datos", t("Tratamiento de datos", "Privacy")],
              ["/legales#terminos", t("Términos y condiciones", "Terms and conditions")],
            ])}
          </div>
          <div>
            <h2>{t("Síguenos", "Follow us")}</h2>
            <ul>
              <li>
                <a href={INSTAGRAM} target="_blank" rel="noreferrer">
                  Instagram @cmarinadelrey
                </a>
              </li>
              <li>
                <a href={TIKTOK} target="_blank" rel="noreferrer">
                  TikTok @cmarinadelrey
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="pie-legal">
          {seMuestra(POR_CONFIRMAR.rnt) && (
            <p>
              {t("Registro Nacional de Turismo", "National Tourism Registry")}{" "}
              <DatoDelDueno dato={POR_CONFIRMAR.rnt} idioma={idioma} falta={t("RNT por confirmar", "RNT to be confirmed")} />
            </p>
          )}
          <p>
            {t(
              "Rechazamos la explotación sexual de niñas, niños y adolescentes, que en Colombia es delito. Ley 679 de 2001.",
              "We reject the sexual exploitation of children and adolescents, a crime in Colombia. Law 679 of 2001.",
            )}{" "}
            <Falta>{t("texto por revisar con el abogado", "wording to be reviewed by a lawyer")}</Falta>
          </p>
        </div>
      </div>
    </footer>
  );
}
