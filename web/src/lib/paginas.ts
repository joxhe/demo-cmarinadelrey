import type { Metadata } from "next";
import { rutaEn, type Idioma } from "./idiomas";
import { ES_DEMO, NOMBRE, URL_SITIO, type Texto } from "./negocio";

// El título y la descripción de cada página, para Google y para cuando alguien
// comparte el enlace. De aquí también sale el mapa del sitio (app/sitemap.ts).

type Pagina = { ruta: string; titulo: Texto; descripcion: Texto };

export const PAGINAS = {
  inicio: {
    ruta: "/",
    titulo: {
      es: "Cabañas frente al mar en Coveñas | Marina del Rey",
      en: "Beachfront cabins in Coveñas, Colombia | Marina del Rey",
    },
    descripcion: {
      es: "Seis cabañas para hasta 6 personas, con aire y dos baños. Reserva directo: apartas con el 30 % y pagas el resto al llegar.",
      en: "Six cabins for up to 6 people, with air conditioning and two bathrooms. Book direct: pay 30% now and the rest when you arrive.",
    },
  },
  cabanas: {
    ruta: "/cabanas",
    titulo: {
      es: "Cabañas para 6 personas en Coveñas: fotos y precios",
      en: "Cabins for 6 in Coveñas: photos and prices",
    },
    descripcion: {
      es: "Dos cuartos con baño, aire y TV, y una terraza. Mira cuánto cuesta la noche según la temporada.",
      en: "Two bedrooms with their own bathroom, air conditioning and TV, plus a terrace. See what a night costs in each season.",
    },
  },
  reservar: {
    ruta: "/reservar",
    titulo: {
      es: "Reserva tu cabaña en Coveñas | Marina del Rey",
      en: "Book your cabin in Coveñas | Marina del Rey",
    },
    descripcion: {
      es: "Mira qué cabañas están libres hoy y cuánto cuestan. Pagas con tarjeta, Nequi o PSE.",
      en: "See which cabins are free today and what they cost. Pay by card, Nequi or PSE.",
    },
  },
  zonas: {
    ruta: "/zonas-comunes",
    titulo: {
      es: "Playa, piscina y parqueadero vigilado en Coveñas",
      en: "Beach, pool and guarded parking in Coveñas",
    },
    descripcion: {
      es: "Playa al frente, piscina junto al mar y parqueadero privado con vigilancia las 24 horas.",
      en: "The beach out front, a pool by the sea and private parking guarded 24 hours a day.",
    },
  },
  covenas: {
    ruta: "/covenas",
    titulo: {
      es: "Cómo llegar a Coveñas y qué hacer | Marina del Rey",
      en: "Getting to Coveñas and what to do | Marina del Rey",
    },
    descripcion: {
      es: "Aeropuertos cercanos, buses y planes: La Caimanera, San Bernardo, Tolú y San Antero.",
      en: "Nearby airports, buses and things to do: La Caimanera, San Bernardo, Tolú and San Antero.",
    },
  },
  preguntas: {
    ruta: "/preguntas",
    titulo: {
      es: "Preguntas y política de cancelación | Marina del Rey",
      en: "Questions and cancellation policy | Marina del Rey",
    },
    descripcion: {
      es: "Cuánto se paga para apartar, cómo cancelar, el registro de huéspedes y las reglas de la casa.",
      en: "How much you pay to book, how to cancel, guest registration and house rules.",
    },
  },
  contacto: {
    ruta: "/contacto",
    titulo: {
      es: "Contacto y ubicación | Cabañas Marina del Rey",
      en: "Contact and location | Cabañas Marina del Rey",
    },
    descripcion: {
      es: "Escríbenos por el chat o WhatsApp. Calle 10 # 4-1692, sector La Marta, Coveñas.",
      en: "Message us on the chat or WhatsApp. Calle 10 # 4-1692, La Marta, Coveñas.",
    },
  },
  legales: {
    ruta: "/legales",
    titulo: {
      es: "Tratamiento de datos y términos | Marina del Rey",
      en: "Privacy and booking terms | Marina del Rey",
    },
    descripcion: {
      es: "Qué datos pedimos, para qué los usamos y las condiciones de la reserva.",
      en: "What data we ask for, how we use it and the terms of your booking.",
    },
  },
} satisfies Record<string, Pagina>;

export type ClavePagina = keyof typeof PAGINAS;

/** Lo que va en `export const metadata` de cada página pública. */
export function metadatos(clave: ClavePagina, idioma: Idioma): Metadata {
  const { ruta, titulo, descripcion } = PAGINAS[clave];
  const propia = rutaEn(idioma, ruta);
  return {
    metadataBase: new URL(URL_SITIO),
    title: titulo[idioma],
    description: descripcion[idioma],
    alternates: {
      canonical: propia,
      languages: { es: ruta, en: rutaEn("en", ruta), "x-default": ruta },
    },
    openGraph: {
      type: "website",
      siteName: NOMBRE,
      title: titulo[idioma],
      description: descripcion[idioma],
      url: propia,
      locale: idioma === "es" ? "es_CO" : "en_US",
      images: [{ url: "/compartir.jpg", width: 1200, height: 630, alt: NOMBRE }],
    },
    twitter: { card: "summary_large_image" },
    // La demo no sale en Google. La página final sí.
    robots: ES_DEMO ? { index: false, follow: false } : undefined,
  };
}

/** Para las páginas de un solo huésped (pago, registro, devolución…): nunca salen en Google. */
export const metadatosPrivados = (titulo: string): Metadata => ({
  metadataBase: new URL(URL_SITIO),
  title: `${titulo} · ${NOMBRE}`,
  robots: { index: false, follow: false },
  // El enlace es de un solo huésped: que no viaje a otras páginas.
  referrer: "no-referrer",
});
