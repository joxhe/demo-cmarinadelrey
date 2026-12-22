import Link from "next/link";
import type { ReactNode } from "react";
import Foto from "@/components/base/Foto";
import Icono, { type NombreIcono } from "@/components/base/Icono";
import { DatoDelDueno, Falta, seMuestra } from "@/components/base/PorConfirmar";
import { PaginaDelSitio } from "@/components/sitio/Paginas";
import { TablaDeTarifas } from "@/components/Tarifas";
import { rutaEn, traductor, type Idioma } from "@/lib/idiomas";
import { POR_CONFIRMAR, type Dato } from "@/lib/negocio";

export default function Cabanas({ idioma }: { idioma: Idioma }) {
  const t = traductor(idioma);
  const reservar = rutaEn(idioma, "/reservar");

  /** Lo que trae la cabaña y todavía no confirma el dueño. */
  const pendiente = (dato: Dato, texto: string) =>
    seMuestra(dato) && (
      <Trae>{dato ? dato[idioma] : <>{texto} <Falta>{t("por confirmar", "to be confirmed")}</Falta></>}</Trae>
    );

  return (
    <PaginaDelSitio>
      <section className="ancho flex flex-wrap items-end justify-between gap-x-12 gap-y-5 pt-[clamp(28px,4vw,56px)]">
        <div className="flex flex-[1_1_420px] flex-col gap-3.5">
          <h1>{t("Seis cabañas iguales, a pasos del mar", "Six matching cabins, steps from the sea")}</h1>
          <p className="guia">
            {t(
              "Dos cuartos, cada uno con su baño, para grupos de hasta 6 personas.",
              "Two bedrooms, each with its own bathroom, for groups of up to 6.",
            )}
          </p>
        </div>
        <Link className="btn btn-sol btn-ancho-celular" href={reservar}>
          {t("Ver fechas y precios", "See dates and prices")}
        </Link>
      </section>

      <section className="ancho pt-8">
        <div className="galeria">
          <Foto
            nombre="terraza"
            urgente
            sizes="(width >= 760px) 58vw, 100vw"
            alt={t("Terraza de la cabaña 1 con mecedoras y lámpara tejida", "Terrace of cabin 1 with rocking chairs and a woven lamp")}
          />
          <Foto
            nombre="cuarto-zigzag"
            enfoque="40% 80%"
            alt={t("Cuarto con cama doble y manta en zigzag", "Bedroom with a double bed and a zigzag throw")}
          />
          <Foto
            nombre="cocina"
            alt={t("Cocina con barra, nevera y estufa", "Kitchen with a counter, fridge and stove")}
          />
          <Foto
            nombre="sala"
            alt={t("Sala con mecedoras y vista a un cuarto", "Living area with rocking chairs and a view into a bedroom")}
          />
          <Foto
            nombre="cuarto-rojo"
            enfoque="60% 90%"
            alt={t("Cuarto con manta roja y toallas", "Bedroom with a red throw and towels")}
          />
        </div>
      </section>

      <section className="seccion">
        <div className="ancho dos items-start">
          <div className="flex flex-col gap-6">
            <h2>{t("Qué hay adentro", "What is inside")}</h2>
            <ul className="lista-si">
              <Trae>{t("2 cuartos con aire acondicionado y TV", "2 bedrooms with air conditioning and TV")}</Trae>
              <Trae>{t("2 baños, uno en cada cuarto", "2 bathrooms, one per bedroom")}</Trae>
              <Trae>{t("Terraza con muebles y mecedoras", "Terrace with furniture and rocking chairs")}</Trae>
              {pendiente(POR_CONFIRMAR.cocina, t("Cocina con barra, nevera y estufa", "Kitchen with a counter, fridge and stove"))}
              {pendiente(POR_CONFIRMAR.ropaDeCama, t("Toallas y ropa de cama", "Towels and bed linen"))}
              {pendiente(POR_CONFIRMAR.aseo, t("Aseo durante la estadía", "Housekeeping during your stay"))}
            </ul>
          </div>
          {seMuestra(POR_CONFIRMAR.camasCuarto1) && (
            <div className="flex flex-col gap-6">
              <h2>{t("Cómo se reparten 6 personas", "How 6 people fit")}</h2>
              <div
                className="plano"
                role="img"
                aria-label={t(
                  "Esquema de la cabaña: terraza al frente, sala en el centro y dos cuartos, cada uno con su baño",
                  "Cabin layout: terrace at the front, living area in the middle and two bedrooms, each with its bathroom",
                )}
              >
                {/* Cuántas camas, solo cuando el dueño lo confirme: mientras tanto, el dibujo. */}
                <Espacio nombre={t("Cuarto 1", "Bedroom 1")} ancho={3} icono="cama">
                  {POR_CONFIRMAR.camasCuarto1?.[idioma]}
                </Espacio>
                <Espacio nombre={t("Cuarto 2", "Bedroom 2")} ancho={3} icono="cama">
                  {POR_CONFIRMAR.camasCuarto2?.[idioma]}
                </Espacio>
                <Espacio nombre={t("Baño", "Bathroom")} ancho={2} />
                <Espacio nombre={t("Sala y cocina", "Living and kitchen")} ancho={2} />
                <Espacio nombre={t("Baño", "Bathroom")} ancho={2} />
                <Espacio nombre={t("Terraza", "Terrace")} ancho={6} fondo="var(--color-arena)" />
              </div>
              <p className="chico">
                {t(
                  "Esquema para orientarse, no es un plano a escala.",
                  "A simple guide, not a scale floor plan.",
                )}{" "}
                <Falta>{t("distribución por confirmar", "layout to be confirmed")}</Falta>
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="seccion bg-arena" id="precios">
        <div className="ancho flex flex-col gap-7">
          <div className="flex flex-col gap-2.5">
            <h2>{t("Cuánto cuesta la noche", "What a night costs")}</h2>
            <p className="guia">
              {t(
                "El precio es por cabaña. Cambia con la temporada y si son más de 4 personas.",
                "You pay per cabin. The price depends on the season and on whether you are more than 4.",
              )}
            </p>
          </div>
          <TablaDeTarifas />
        </div>
      </section>

      <section className="seccion">
        <div className="ancho dos items-start">
          <div className="flex flex-col gap-5">
            <h2>{t("Reglas de la casa", "House rules")}</h2>
            <dl className="reglas">
              {seMuestra(POR_CONFIRMAR.horaEntrada) && (
                <Regla nombre={t("Entrada", "Check-in")}>
                  <DatoDelDueno dato={POR_CONFIRMAR.horaEntrada} idioma={idioma} falta={t("hora", "time")} />
                </Regla>
              )}
              {seMuestra(POR_CONFIRMAR.horaSalida) && (
                <Regla nombre={t("Salida", "Check-out")}>
                  <DatoDelDueno dato={POR_CONFIRMAR.horaSalida} idioma={idioma} falta={t("hora", "time")} />
                </Regla>
              )}
              <Regla nombre={t("Cupo", "Capacity")}>
                {t(
                  "Máximo 6 personas por cabaña, contando niños",
                  "Up to 6 people per cabin, children included",
                )}
              </Regla>
              <Regla nombre={t("Menores de edad", "Minors")}>
                {t("Con sus papás o con su permiso escrito", "With their parents or with written permission")}
              </Regla>
              {seMuestra(POR_CONFIRMAR.mascotas) && (
                <Regla nombre={t("Mascotas", "Pets")}>
                  <DatoDelDueno dato={POR_CONFIRMAR.mascotas} idioma={idioma} />
                </Regla>
              )}
            </dl>
          </div>
          <div className="invita">
            <h2>{t("¿Ya tienes fechas?", "Have your dates?")}</h2>
            <p>
              {t(
                "Mira qué cabañas están libres y el precio exacto antes de dejar tus datos.",
                "See which cabins are free and the exact price before you leave any details.",
              )}
            </p>
            <Link className="btn btn-sol" href={reservar}>
              {t("Reservar", "Book now")}
            </Link>
          </div>
        </div>
      </section>
    </PaginaDelSitio>
  );
}

function Trae({ children }: { children: ReactNode }) {
  return (
    <li>
      <Icono nombre="chulo" grosor={2} />
      <span>{children}</span>
    </li>
  );
}

function Regla({ nombre, children }: { nombre: string; children: ReactNode }) {
  return (
    <div>
      <dt>{nombre}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Espacio({
  nombre,
  ancho,
  fondo,
  icono,
  children,
}: {
  nombre: string;
  ancho: number;
  fondo?: string;
  icono?: NombreIcono;
  children?: ReactNode;
}) {
  return (
    <div style={{ gridColumn: `span ${ancho}`, background: fondo }}>
      {icono && <Icono nombre={icono} grosor={1.8} tamano={32} />}
      <b>{nombre}</b>
      {children && <span>{children}</span>}
    </div>
  );
}
