import Link from "next/link";
import Buscador from "@/components/Buscador";
import Foto from "@/components/base/Foto";
import Icono, { type NombreIcono } from "@/components/base/Icono";
import { EnGoogleMaps, MapaAereo } from "@/components/base/Mapa";
import { DatoDelDueno, seMuestra } from "@/components/base/PorConfirmar";
import Preguntas from "@/components/base/Preguntas";
import { BotonChat, BotonWhatsApp } from "@/components/sitio/Chat";
import { PaginaDelSitio } from "@/components/sitio/Paginas";
import { rutaEn, traductor, type Idioma } from "@/lib/idiomas";
import { AIRBNB, BOOKING, DIRECCION, HAY_CHAT, MINUTOS_APARTADO, POR_CONFIRMAR } from "@/lib/negocio";

export default function Inicio({ idioma }: { idioma: Idioma }) {
  const t = traductor(idioma);
  const ruta = (r: string) => rutaEn(idioma, r);

  const razones: [NombreIcono, string, string][] = [
    ["olas", t("Frente al mar", "Right on the beach"), t("En la playa de La Marta, en Coveñas.", "On La Marta beach in Coveñas.")],
    [
      "personas",
      t("Hasta 6 personas", "Sleeps up to 6"),
      t("El precio es por cabaña, no por persona.", "You pay per cabin, not per person."),
    ],
    [
      "tarjeta",
      t("Apartas con el 30\u00a0%", "Book with 30% down"),
      t("Con tarjeta, Nequi o PSE, por Wompi.", "By card, Nequi or PSE through Wompi."),
    ],
    [
      "chat",
      t("Te atendemos por WhatsApp", "We answer on WhatsApp"),
      t("El asistente responde a toda hora.", "The assistant answers around the clock."),
    ],
  ];

  // Copiadas tal cual de Booking y Airbnb (de la de Andy, las dos primeras frases).
  // En inglés van traducidas, y se dice.
  const resenas = [
    {
      nombre: "Isaura",
      lugar: "Colombia",
      fecha: t("diciembre de 2026", "December 2026"),
      fuente: "Booking",
      texto: t(
        "Muy cómodo el alojamiento y todo muy limpio. Con piscina siempre limpia y playa privada hermosa. El conserje Rafaél muy amable, siempre atento y dispuesto a servir. Para los tours te recogen al frente del alojamiento, lo cual es genial.",
        "Very comfortable and everything very clean. The pool is always clean and the private beach is beautiful. Rafaél, the concierge, is very kind, always attentive and ready to help. For tours they pick you up right out front, which is great.",
      ),
    },
    {
      nombre: "Andy",
      lugar: "Medellín, Colombia",
      fecha: t("julio de 2026", "July 2026"),
      fuente: "Airbnb",
      texto: t(
        "Tuve una excelente experiencia durante mi estadía. El lugar estaba muy limpio, cómodo y exactamente como se muestra en las fotos.",
        "I had an excellent stay. The place was very clean, comfortable and exactly as shown in the photos.",
      ),
    },
    {
      nombre: "Juan",
      lugar: "Colombia",
      fecha: t("diciembre de 2026", "December 2026"),
      fuente: "Booking",
      texto: t(
        "No se puede decir que una sola cosa de esta experiencia fue la buena, todo, el lugar, la atención de Rafa, la cercanía a las cosas, la paz y tranquilidad de la playa, todo fue excelente",
        "You can't single out one good thing about this stay: everything was. The place, Rafa's service, being close to everything, the peace and quiet of the beach. All of it was excellent.",
      ),
    },
  ];

  const pasos: [string, string][] = [
    [
      t("Escoge las fechas", "Pick your dates"),
      t(
        "El calendario muestra qué hay libre en este momento y cuánto cuesta.",
        "The calendar shows what is free right now and what it costs.",
      ),
    ],
    [
      t("Deja tus datos", "Leave your details"),
      t(
        `Nombre, celular y correo. La cabaña queda apartada ${MINUTOS_APARTADO} minutos.`,
        `Name, phone and email. We hold the cabin for ${MINUTOS_APARTADO} minutes.`,
      ),
    ],
    [
      t("Paga el 30\u00a0%", "Pay 30%"),
      t(
        "Con tarjeta, Nequi o PSE, por Wompi. El resto lo pagas al llegar.",
        "By card, Nequi or PSE through Wompi. You pay the rest when you arrive.",
      ),
    ],
    [
      t("Registra a tu grupo", "Register your group"),
      t(
        "Con la confirmación te llega el enlace para registrar a los huéspedes. Así no haces fila al llegar.",
        "Your confirmation comes with a link to register your group, so there is no line at check-in.",
      ),
    ],
  ];

  return (
    <PaginaDelSitio>
      <section className="portada">
        <Foto
          nombre="portada"
          urgente
          sizes="100vw"
          className="portada-foto"
          alt={t(
            "La terraza de Cabañas Marina del Rey, con asoleadoras de madera, palmeras y el mar Caribe al fondo",
            "The terrace at Cabañas Marina del Rey, with wooden loungers, palm trees and the Caribbean behind",
          )}
        />
        <div className="ancho portada-texto">
          <p className="antetitulo">Coveñas · Sucre · {t("sector La Marta", "La Marta beach")}</p>
          <h1>{t("Cabañas frente al mar para descansar en familia", "Beachfront cabins for a family getaway")}</h1>
          <p>
            {t(
              "Seis cabañas frente al mar en Coveñas, cada una para hasta 6 personas. Apartas con el 30\u00a0% y pagas el resto al llegar.",
              "Six beachfront cabins in Coveñas, Colombia, each for up to 6 people. Pay 30% to book and the rest when you arrive.",
            )}
          </p>
        </div>
      </section>

      <div className="ancho">
        <Buscador />
        <ul className="razones">
          {razones.map(([icono, titulo, texto]) => (
            <li key={icono}>
              <Icono nombre={icono} grosor={1.8} tamano={28} />
              <div>
                <b>{titulo}</b>
                <span>{texto}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <section className="seccion">
        <div className="ancho dos items-center">
          <div className="flex flex-col items-start gap-6">
            <div>
              <p className="antetitulo">{t("Las cabañas", "The cabins")}</p>
              <h2>
                {t(
                  "Dos cuartos, dos baños y una terraza para sentarse a no hacer nada",
                  "Two bedrooms, two bathrooms and a terrace made for doing nothing",
                )}
              </h2>
            </div>
            <ul className="lista-si">
              <li>
                <Icono nombre="cama" grosor={2} />
                {t("Cada cuarto tiene su propio baño", "Each bedroom has its own bathroom")}
              </li>
              <li>
                <Icono nombre="aire" grosor={2} />
                {t("Aire acondicionado y TV en los dos", "Air conditioning and TV in both")}
              </li>
              <li>
                <Icono nombre="personas" grosor={2} />
                {t(
                  "Caben hasta 6 personas. El precio es por cabaña, no por persona",
                  "Sleeps up to 6. You pay per cabin, not per person",
                )}
              </li>
            </ul>
            <div className="acciones">
              <Link className="btn btn-tinta" href={ruta("/cabanas")}>
                {t("Ver las cabañas", "See the cabins")}
              </Link>
              <Link className="btn-texto" href={ruta("/reservar")}>
                {t("Ver fechas libres", "See free dates")}
              </Link>
            </div>
          </div>
          <div className="mosaico">
            <Foto
              nombre="terraza"
              sizes="(width >= 760px) 50vw, 100vw"
              alt={t(
                "Terraza de la cabaña 1 con mecedoras, muebles de madera y lámpara tejida",
                "Terrace of cabin 1 with rocking chairs, wooden furniture and a woven lamp",
              )}
            />
            <Foto
              nombre="cuarto-zigzag"
              enfoque="40% 75%"
              sizes="(width >= 760px) 25vw, 50vw"
              alt={t(
                "Cuarto con cama doble, cabecero de madera y una manta con dibujo en zigzag",
                "Bedroom with a double bed, wooden headboard and a zigzag throw",
              )}
            />
            <Foto
              nombre="cocina"
              sizes="(width >= 760px) 25vw, 50vw"
              alt={t(
                "Cocina con barra, butacas de madera, nevera y estufa",
                "Kitchen with a counter, wooden stools, fridge and stove",
              )}
            />
          </div>
        </div>
      </section>

      <section className="seccion bg-arena">
        <div className="ancho flex flex-col gap-9">
          <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-3">
            <div className="max-w-[640px]">
              <p className="antetitulo">{t("Zonas comunes", "Shared areas")}</p>
              <h2>
                {t("Sales de la cabaña y ya estás en la playa", "Step out of the cabin and onto the beach")}
              </h2>
            </div>
            <Link href={ruta("/zonas-comunes")} className="enlace">
              {t("Ver las zonas comunes", "See the shared areas")}
            </Link>
          </div>
          <div className="tarjetas">
            <article>
              <Foto
                nombre="asoleadoras"
                sizes="(width >= 760px) 33vw, 100vw"
                alt={t("Asoleadoras de madera bajo las palmeras", "Wooden loungers under the palm trees")}
              />
              <div>
                <h3>{t("Playa frente al Caribe", "Caribbean beachfront")}</h3>
                <p className="chico mt-1.5">
                  {t(
                    "Asoleadoras, palmeras y el mar al otro lado de la reja.",
                    "Loungers, palm trees and the sea right past the gate.",
                  )}
                </p>
              </div>
            </article>
            <article>
              <Foto
                nombre="terraza-mar"
                enfoque="45% 40%"
                sizes="(width >= 760px) 33vw, 100vw"
                alt={t(
                  "Piscina en la terraza, con el mar al fondo y ixoras rojas en primer plano",
                  "Pool on the terrace, with the sea behind and red ixora flowers up front",
                )}
              />
              <div>
                <h3>{t("Piscina junto al mar", "Pool by the sea")}</h3>
                <p className="chico mt-1.5">
                  {t(
                    "En la terraza, al lado de la playa y con vista al Caribe.",
                    "On the terrace, next to the beach, looking out over the Caribbean.",
                  )}
                </p>
              </div>
            </article>
            <article>
              <Foto
                nombre="fachada"
                enfoque="78% 50%"
                sizes="(width >= 760px) 33vw, 100vw"
                alt={t(
                  "Fachada blanca de Marina del Rey con su letrero y el cielo azul",
                  "White front wall of Marina del Rey with its sign and a blue sky",
                )}
              />
              <div>
                <h3>{t("Parqueadero vigilado", "Guarded parking")}</h3>
                <p className="chico mt-1.5">
                  {t("Privado y con vigilancia las 24 horas.", "Private, with security 24 hours a day.")}
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="seccion">
        <div className="ancho flex flex-col gap-10">
          <div className="text-center">
            <p className="antetitulo">{t("Así reservas", "How booking works")}</p>
            <h2 className="mx-auto max-w-[22ch]">
              {t("Cuatro pasos y sin llamar a nadie", "Four steps, no phone call needed")}
            </h2>
          </div>
          <ol className="pasos-4">
            {pasos.map(([titulo, texto], i) => (
              <li key={titulo}>
                <span className="n num" aria-hidden>
                  {i + 1}
                </span>
                <h3>{titulo}</h3>
                <p className="chico mt-1.5">{texto}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="seccion oscuro llegar">
        <div className="ancho dos items-center">
          <MapaAereo idioma={idioma} />
          <div className="flex flex-col items-start gap-6">
            <div>
              <p className="antetitulo">{t("Cómo llegar", "Getting here")}</p>
              <h2>{t("Aquí nos encuentras", "Where to find us")}</h2>
            </div>
            <ul className="datos-llegar">
              <li>
                <Icono nombre="pin" grosor={1.8} />
                <span>{DIRECCION}, Coveñas, Sucre.</span>
              </li>
              <li>
                <Icono nombre="avion" grosor={1.6} />
                <span>
                  {t(
                    "Aeropuertos cercanos: Tolú (16 km), Corozal (42 km) y Montería (76 km).",
                    "Nearest airports: Tolú (16 km), Corozal (42 km) and Montería (76 km).",
                  )}
                </span>
              </li>
            </ul>
            <div className="acciones">
              <EnGoogleMaps idioma={idioma} className="btn btn-blanco" />
              <Link href={ruta("/covenas")} className="enlace">
                {t("Cómo llegar y qué hacer en Coveñas", "Getting here and things to do")}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="seccion">
        <div className="ancho flex flex-col gap-8">
          <div className="text-center">
            <p className="antetitulo">{t("Reseñas", "Reviews")}</p>
            <h2>{t("Lo que dicen quienes ya vinieron", "What our guests say")}</h2>
          </div>
          <div className="resenas">
            {resenas.map((r) => (
              <figure key={r.nombre}>
                <blockquote>
                  <p>{r.texto}</p>
                  {idioma === "en" && <p className="chico mt-2">Translated from Spanish.</p>}
                </blockquote>
                <figcaption>
                  <span className="inicial" aria-hidden>
                    {r.nombre.charAt(0)}
                  </span>
                  <span>
                    <b>{r.nombre}</b>
                    <span className="chico block">
                      {r.lugar} · {r.fecha}
                    </span>
                  </span>
                  <span className="fuente">{r.fuente}</span>
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="flex flex-wrap justify-center gap-x-8 gap-y-2">
            <a href={BOOKING} target="_blank" rel="noreferrer" className="enlace">
              {t("Más reseñas en Booking", "More reviews on Booking")}
            </a>
            <a href={AIRBNB} target="_blank" rel="noreferrer" className="enlace">
              {t("Más reseñas en Airbnb", "More reviews on Airbnb")}
            </a>
          </p>
        </div>
      </section>

      <section className="seccion bg-arena">
        <div className="ancho preguntas-tarjetas flex max-w-[860px] flex-col gap-7">
          <h2 className="text-center">{t("Lo que más nos preguntan", "What people ask us most")}</h2>
          <Preguntas
            lista={[
              {
                abierta: true,
                pregunta: t("¿Y si tengo que cancelar?", "What if I have to cancel?"),
                respuesta: t(
                  "Con 4 días o más de anticipación te devolvemos el anticipo, menos la comisión de la pasarela. Con 3 o 2 días, la mitad. Después no hay devolución.",
                  "Four or more days ahead, we refund your deposit minus the payment fee. Three or two days ahead, half of it. After that there is no refund.",
                ),
              },
              {
                pregunta: t("¿Cuánto pago hoy y cuánto al llegar?", "How much do I pay now and on arrival?"),
                respuesta: t(
                  "Hoy pagas el 30\u00a0% en línea. El 70\u00a0% restante lo pagas al llegar.",
                  "You pay 30% online today and the remaining 70% when you arrive.",
                ),
              },
              seMuestra(POR_CONFIRMAR.horaEntrada) && {
                pregunta: t("¿A qué hora se entra y se sale?", "What are the check-in and check-out times?"),
                respuesta: <HorasDeEntradaYSalida idioma={idioma} />,
              },
              seMuestra(POR_CONFIRMAR.mascotas) && {
                pregunta: t("¿Puedo llevar a mi mascota?", "Can I bring my pet?"),
                respuesta: <DatoDelDueno dato={POR_CONFIRMAR.mascotas} idioma={idioma} />,
              },
            ]}
          />
          <p className="text-center">
            <Link href={ruta("/preguntas")} className="enlace">
              {t("Ver todas las preguntas y políticas", "See all questions and policies")}
            </Link>
          </p>
        </div>
      </section>

      <section className="cierre">
        <Foto nombre="la-marta" enfoque="80% 60%" sizes="100vw" alt="" />
        <div className="ancho">
          <h2>{t("El mar te está esperando", "The sea is waiting for you")}</h2>
          <p>
            {t(
              "Mira qué fechas quedan libres y aparta tu cabaña. Si prefieres, escríbenos: el asistente da precios y reserva a toda hora, y el equipo atiende de 8:00\u00a0a.\u00a0m. a 9:00\u00a0p.\u00a0m.",
              "See which dates are free and hold your cabin. Or message us: the assistant gives prices and books around the clock, and our team is here 8:00 am to 9:00 pm.",
            )}
          </p>
          <div className="acciones">
            <Link href={ruta("/reservar")} className="btn btn-sol btn-grande">
              {t("Reservar ahora", "Book now")}
            </Link>
            <BotonWhatsApp className="btn btn-borde-blanco btn-grande" />
            {HAY_CHAT && <BotonChat className="btn btn-borde-blanco btn-grande" />}
          </div>
        </div>
      </section>
    </PaginaDelSitio>
  );
}

export function HorasDeEntradaYSalida({ idioma }: { idioma: Idioma }) {
  const t = traductor(idioma);
  return (
    <>
      {t("Entrada", "Check-in")}:{" "}
      <DatoDelDueno dato={POR_CONFIRMAR.horaEntrada} idioma={idioma} falta={t("hora", "time")} />.{" "}
      {t("Salida", "Check-out")}:{" "}
      <DatoDelDueno dato={POR_CONFIRMAR.horaSalida} idioma={idioma} falta={t("hora", "time")} />.
    </>
  );
}
