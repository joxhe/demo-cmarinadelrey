import { EnGoogleMaps, MapaAereo } from "@/components/base/Mapa";
import { BotonChat, BotonWhatsApp } from "@/components/sitio/Chat";
import { PaginaDelSitio } from "@/components/sitio/Paginas";
import { traductor, type Idioma } from "@/lib/idiomas";
import { DIRECCION, HAY_CHAT, INSTAGRAM, TIKTOK, WHATSAPP_VISIBLE } from "@/lib/negocio";

export default function Contacto({ idioma }: { idioma: Idioma }) {
  const t = traductor(idioma);
  return (
    <PaginaDelSitio>
      <section className="ancho flex flex-col gap-[clamp(32px,5vw,56px)] pt-[clamp(28px,4vw,56px)] pb-[clamp(56px,7vw,96px)]">
        <div className="flex flex-col gap-3.5">
          <h1>{t("Escríbenos, te contestamos ya", "Write to us, you get an answer now")}</h1>
          <p className="guia">
            {t(
              "El asistente responde a toda hora: da precios, reserva, manda el enlace de pago y cancela. De 8:00\u00a0a.\u00a0m. a 9:00\u00a0p.\u00a0m. también hay una persona del equipo.",
              "The assistant answers around the clock: it gives prices, books, sends payment links and cancels. From 8:00 am to 9:00 pm there is also a person from our team.",
            )}
          </p>
        </div>
        <ul className="vias">
          {HAY_CHAT && (
            <li className="flex flex-col items-start gap-3">
              <h2 className="text-[28px]">Chat</h2>
              <p>{t("Aquí mismo, sin salir de la página.", "Right here, without leaving the page.")}</p>
              <BotonChat className="btn btn-sol" />
            </li>
          )}
          <li className="flex flex-col items-start gap-3">
            <h2 className="text-[28px]">WhatsApp</h2>
            <p className="num">{WHATSAPP_VISIBLE}</p>
            <BotonWhatsApp className={HAY_CHAT ? "btn btn-linea" : "btn btn-sol"} />
          </li>
          <li className="flex flex-col items-start gap-3">
            <h2 className="text-[28px]">{t("Redes", "Social")}</h2>
            <p>@cmarinadelrey</p>
            <div className="flex flex-wrap gap-3">
              <a className="btn btn-linea" href={INSTAGRAM} target="_blank" rel="noreferrer">
                Instagram
              </a>
              <a className="btn btn-linea" href={TIKTOK} target="_blank" rel="noreferrer">
                TikTok
              </a>
            </div>
          </li>
        </ul>
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-3">
            <h2>{DIRECCION}</h2>
            <EnGoogleMaps idioma={idioma} className="btn-texto" />
          </div>
          <MapaAereo idioma={idioma} />
        </div>
      </section>
    </PaginaDelSitio>
  );
}
