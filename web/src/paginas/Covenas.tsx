import Foto from "@/components/base/Foto";
import { EnGoogleMaps, MapaAereo } from "@/components/base/Mapa";
import { DatoDelDueno, Falta, seMuestra } from "@/components/base/PorConfirmar";
import { PaginaDelSitio } from "@/components/sitio/Paginas";
import { traductor, type Idioma } from "@/lib/idiomas";
import { DIRECCION, DIRECTORIO, ES_DEMO, POR_CONFIRMAR } from "@/lib/negocio";

export default function Covenas({ idioma }: { idioma: Idioma }) {
  const t = traductor(idioma);

  const aeropuertos = [
    { ciudad: "Tolú", nombre: "Golfo de Morrosquillo (TLU)", km: 16 },
    { ciudad: "Corozal", nombre: "Las Brujas (CZU)", km: 42 },
    { ciudad: "Montería", nombre: "Los Garzones (MTR)", km: 76 },
  ];
  const planes = [
    [
      t("Ciénaga de La Caimanera", "La Caimanera lagoon"),
      t(
        "Paseo en bote entre los manglares para ver aves y otros animales.",
        "A boat ride through the mangroves to spot birds and other wildlife.",
      ),
    ],
    [
      t("Islas de San Bernardo", "San Bernardo islands"),
      t(
        "Excursión de un día en lancha a Múcura o Tintipán. El agua es más clara que en la costa.",
        "A day trip by boat to Múcura or Tintipán. The water is clearer than on the coast.",
      ),
    ],
    [
      "Tolú",
      t(
        "El pueblo vecino, con su malecón, a pocos kilómetros.",
        "The neighboring town and its seafront, a few kilometers away.",
      ),
    ],
    [
      "San Antero",
      t(
        "Playa Blanca y el volcán de lodo, hacia el lado de Córdoba.",
        "Playa Blanca beach and the mud volcano, over the Córdoba border.",
      ),
    ],
  ];
  // En la página final solo salen los contactos que ya se verificaron.
  const directorio = DIRECTORIO.filter((c) => ES_DEMO || (c.contacto && c.verificado));

  return (
    <PaginaDelSitio>
      <section className="ancho flex flex-col gap-3.5 pt-[clamp(28px,4vw,56px)] pb-8">
        <h1>{t("Coveñas, para llegar y no perderse nada", "Coveñas: how to get here and what to do")}</h1>
        <p className="guia">
          {t(
            "Playa tranquila en el golfo de Morrosquillo, en Sucre. Aquí va lo que nos preguntan antes de viajar.",
            "A calm beach town on the Gulf of Morrosquillo, in Sucre. Here is what guests ask before the trip.",
          )}
        </p>
      </section>
      <section className="ancho">
        <MapaAereo idioma={idioma} />
      </section>

      <section className="seccion">
        <div className="ancho dos items-start">
          <div className="flex flex-col gap-6">
            <h2>{t("Cómo llegar", "Getting here")}</h2>
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col" className="w-[64%]">
                    {t("En avión, al aeropuerto de", "By plane, fly to")}
                  </th>
                  <th scope="col" className="der">
                    {t("Distancia a Coveñas", "Distance to Coveñas")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {aeropuertos.map((a) => (
                  <tr key={a.ciudad}>
                    <th scope="row">
                      {a.ciudad}
                      <span className="chico block font-normal">{a.nombre}</span>
                    </th>
                    <td className="der">{t(`unos ${a.km} km`, `about ${a.km} km`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              {t(
                "Desde cualquiera de los tres sigues en taxi o transporte contratado.",
                "From any of them, continue by taxi or private transfer.",
              )}{" "}
              <DatoDelDueno
                dato={POR_CONFIRMAR.transporte}
                idioma={idioma}
                falta={t("cuál recomienda el dueño", "which one the owner recommends")}
              />
            </p>
          </div>
          <div className="flex flex-col gap-6">
            <h2>{t("Por tierra", "By road")}</h2>
            <p>
              {t(
                "En carro desde Sincelejo pasas por Toluviejo y Tolú hasta Coveñas. En bus, busca uno que llegue a Coveñas o a Tolú y de ahí toma un mototaxi.",
                "Driving from Sincelejo, pass through Toluviejo and Tolú to Coveñas. By bus, look for one to Coveñas or Tolú, then take a mototaxi.",
              )}
            </p>
            <p>
              {t(
                `Dile al conductor: ${DIRECCION}. Busca el muro blanco con la corona.`,
                `Tell your driver: ${DIRECCION}. Look for the white wall with the crown.`,
              )}
            </p>
            <Foto
              nombre="fachada"
              enfoque="76% 70%"
              className="aspect-video w-full object-cover"
              alt={t(
                "El muro blanco de la entrada con el letrero Marina del Rey",
                "The white entrance wall with the Marina del Rey sign",
              )}
            />
            <p>
              <EnGoogleMaps idioma={idioma} />
            </p>
          </div>
        </div>
      </section>

      <section className="seccion bg-arena">
        <div className="ancho flex flex-col gap-8">
          <h2>{t("Qué hacer cerca", "What to do nearby")}</h2>
          <ul className="planes">
            {planes.map(([nombre, texto]) => (
              <li key={nombre}>
                <h3>{nombre}</h3>
                <p className="mt-1">{texto}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="seccion">
        <div className="ancho flex flex-col gap-6">
          <div className="flex flex-col gap-2.5">
            <h2>{t("Directorio", "Local directory")}</h2>
            <p className="guia">
              {t(
                "Contactos que usan nuestros huéspedes. Cada uno dice cuándo se verificó.",
                "Contacts our guests use. Each one shows when we last checked it.",
              )}
            </p>
          </div>
          <table className="tabla">
            <thead>
              <tr>
                <th scope="col" className="w-1/3">
                  {t("Para qué", "For")}
                </th>
                <th scope="col">{t("Contacto", "Contact")}</th>
                <th scope="col" className="der">
                  {t("Verificado", "Checked")}
                </th>
              </tr>
            </thead>
            <tbody>
              {directorio.map((c) => (
                <tr key={c.para.es}>
                  <th scope="row">{c.para[idioma]}</th>
                  <td>
                    {c.telefono ? (
                      <a href={`tel:${c.telefono}`} className="enlace">
                        {c.contacto}
                      </a>
                    ) : (
                      (c.contacto ?? <Falta>{t("por verificar", "to be checked")}</Falta>)
                    )}
                  </td>
                  <td className="der">
                    {seMuestra(c.verificado) && (
                      <DatoDelDueno dato={c.verificado} idioma={idioma} falta={t("fecha", "date")} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </PaginaDelSitio>
  );
}
