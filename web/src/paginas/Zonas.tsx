import Link from "next/link";
import type { ReactNode } from "react";
import Foto from "@/components/base/Foto";
import { DatoDelDueno, seMuestra } from "@/components/base/PorConfirmar";
import { PaginaDelSitio } from "@/components/sitio/Paginas";
import { rutaEn, traductor, type Idioma } from "@/lib/idiomas";
import { POR_CONFIRMAR } from "@/lib/negocio";

export default function Zonas({ idioma }: { idioma: Idioma }) {
  const t = traductor(idioma);

  return (
    <PaginaDelSitio>
      <section className="ancho flex flex-col gap-3.5 pt-[clamp(28px,4vw,56px)] pb-8">
        <h1>{t("Todo lo que compartes está frente al mar", "Everything you share faces the sea")}</h1>
        <p className="guia">
          {t(
            "Playa, piscina, terraza y un parqueadero que alguien cuida toda la noche.",
            "Beach, pool, terrace and a car park that is watched all night.",
          )}
        </p>
      </section>
      <Foto
        nombre="terraza-mar"
        urgente
        sizes="(width >= 760px) 100vw, 140vw"
        enfoque="30% 40%"
        className="h-[clamp(280px,44vw,600px)] w-full object-cover"
        alt={t(
          "Terraza y piscina frente al mar, con ixoras rojas en primer plano",
          "Terrace and pool facing the sea, with red ixora flowers up front",
        )}
      />
      <section className="seccion">
        <div className="ancho flex flex-col gap-[clamp(48px,7vw,88px)]">
          <div className="entrada">
            <Foto
              nombre="asoleadoras"
              className="entrada-foto"
              alt={t("Asoleadoras de madera bajo las palmeras", "Wooden loungers under the palm trees")}
            />
            <Zona titulo={t("La playa", "The beach")}>
              {t(
                "Abres la reja y ya estás en la arena. El mar Caribe queda al frente de la terraza.",
                "Open the gate and you are on the sand. The Caribbean is right in front of the terrace.",
              )}
            </Zona>
          </div>
          <div className="entrada entrada-inversa">
            <Zona
              titulo={t("La piscina", "The pool")}
              detalle={
                seMuestra(POR_CONFIRMAR.piscina) && (
                  <DatoDelDueno
                    dato={POR_CONFIRMAR.piscina}
                    idioma={idioma}
                    falta={t("horario y reglas de uso", "opening hours and rules")}
                  />
                )
              }
            >
              {t(
                "Está en la terraza, al lado de la playa, con asoleadoras y palmeras alrededor.",
                "It is on the terrace next to the beach, with loungers and palm trees around it.",
              )}
            </Zona>
            <Foto
              nombre="portada"
              enfoque="30% 70%"
              className="entrada-foto"
              alt={t(
                "Piscina con asoleadoras y palmeras, y el mar a la izquierda",
                "Pool with loungers and palm trees, and the sea on the left",
              )}
            />
          </div>
          <div className="entrada">
            <Foto
              nombre="fachada"
              enfoque="76% 50%"
              className="entrada-foto"
              alt={t(
                "Entrada de Marina del Rey, con el letrero y el muro blanco",
                "Entrance to Marina del Rey, with its sign and white wall",
              )}
            />
            <Zona
              titulo={t("El parqueadero", "The car park")}
              detalle={
                seMuestra(POR_CONFIRMAR.carrosPorCabana) && (
                  <DatoDelDueno
                    dato={POR_CONFIRMAR.carrosPorCabana}
                    idioma={idioma}
                    falta={t("cuántos carros por cabaña", "how many cars per cabin")}
                  />
                )
              }
            >
              {t(
                "Es privado, está adentro y tiene vigilancia las 24 horas.",
                "Private, inside the property and guarded 24 hours a day.",
              )}
            </Zona>
          </div>
          <div>
            <Link className="btn btn-sol btn-grande btn-ancho-celular" href={rutaEn(idioma, "/reservar")}>
              {t("Reservar", "Book now")}
            </Link>
          </div>
        </div>
      </section>
    </PaginaDelSitio>
  );
}

function Zona({ titulo, detalle, children }: { titulo: string; detalle?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3.5">
      <h2>{titulo}</h2>
      <p className="guia">{children}</p>
      {detalle && <p>{detalle}</p>}
    </div>
  );
}
