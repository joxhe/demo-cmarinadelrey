// Los datos de las cabañas que salen en la página, en un solo sitio.
//
// Lo que está en null lo tiene que confirmar el dueño. Mientras la página es demo
// sale marcado como "por confirmar"; en la página final, lo que siga en null no
// se muestra. Para llenarlo se escribe en los dos idiomas:
//   horaEntrada: { es: "Desde las 3:00 p. m.", en: "From 3:00 pm" },

import type { Idioma } from "./idiomas";

/**
 * La página es demo hasta que se diga lo contrario con NEXT_PUBLIC_DEMO=no. En la
 * demo sale la franja de arriba, los datos para probar pagos y lo que falta por
 * confirmar, y Google no la muestra.
 */
export const ES_DEMO = process.env.NEXT_PUBLIC_DEMO !== "no";

/** Dónde está publicada. Para los enlaces que leen Google y WhatsApp. */
export const URL_SITIO =
  process.env.NEXT_PUBLIC_URL_SITIO ||
  (ES_DEMO ? "https://cmarinadelrey-web.joxhe.workers.dev" : "https://cmarinadelrey.com");

/** Sin el token de Chatwoot no hay chat en la página: queda WhatsApp. */
export const HAY_CHAT = Boolean(process.env.NEXT_PUBLIC_CHATWOOT_TOKEN);

export const NOMBRE = "Cabañas Marina del Rey";
export const DIRECCION = "Calle 10 # 4-1692, sector La Marta";
export const HUESPEDES_MAX = 6;
/** Debe coincidir con NOCHES_MAXIMAS de la API. */
export const NOCHES_MAX = 30;
/** Debe coincidir con MINUTOS_APARTADO de la API. */
export const MINUTOS_APARTADO = 15;
/** Debe coincidir con PORCENTAJE_ANTICIPO de la API. */
export const PORCENTAJE_ANTICIPO = 30;

const WHATSAPP = "573003043916";
export const WHATSAPP_VISIBLE = "+57 300 304 3916";
export const INSTAGRAM = "https://www.instagram.com/cmarinadelrey";
export const TIKTOK = "https://www.tiktok.com/@cmarinadelrey";
/** Los anuncios, para leer las reseñas completas. El de Airbnb es el de la cabaña 3. */
export const BOOKING = "https://www.booking.com/hotel/co/condominio-cabanas-marina-del-rey.es.html";
export const AIRBNB = "https://www.airbnb.com.co/rooms/656699015837652108";
export const MAPA =
  "https://www.google.com/maps/search/?api=1&query=Caba%C3%B1as%20Marina%20del%20Rey%20Cove%C3%B1as";

/** Abre WhatsApp con el mensaje ya escrito. */
export const enlaceWhatsApp = (mensaje: string) =>
  `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(mensaje)}`;

export type Texto = Record<Idioma, string>;
/** Un dato que da el dueño. Null si todavía no lo confirma. */
export type Dato = Texto | null;

export const POR_CONFIRMAR: Record<
  | "horaEntrada"
  | "horaSalida"
  | "mascotas"
  | "cambioDeFechas"
  | "piscina"
  | "carrosPorCabana"
  | "camasCuarto1"
  | "camasCuarto2"
  | "cocina"
  | "ropaDeCama"
  | "aseo"
  | "transporte"
  | "rnt"
  | "responsableDeDatos",
  Dato
> = {
  horaEntrada: null,
  horaSalida: null,
  mascotas: null,
  cambioDeFechas: null,
  piscina: null, // Sale en las fotos y en las reseñas. Falta el horario y las reglas de uso.
  carrosPorCabana: null,
  camasCuarto1: null,
  camasCuarto2: null,
  cocina: null, // En las fotos se ven barra, nevera y estufa.
  ropaDeCama: null,
  aseo: null,
  transporte: null, // Cuál recomienda para llegar desde el aeropuerto.
  rnt: null, // El número. Obligatorio en la página final.
  responsableDeDatos: null, // Responsable, correo de contacto y vigencia (Ley 1581).
};

/** Contactos de Coveñas. `verificado` es la fecha en que alguien llamó a confirmar. */
export const DIRECTORIO: { para: Texto; contacto: string | null; telefono?: string; verificado: Dato }[] = [
  { para: { es: "Taxi al aeropuerto", en: "Airport taxi" }, contacto: null, verificado: null },
  { para: { es: "Mototaxi", en: "Mototaxi" }, contacto: null, verificado: null },
  { para: { es: "Restaurantes", en: "Restaurants" }, contacto: null, verificado: null },
  { para: { es: "Conjunto vallenato", en: "Vallenato band" }, contacto: null, verificado: null },
  {
    para: { es: "Policía", en: "Police" },
    contacto: "123",
    telefono: "123",
    verificado: { es: "Línea nacional", en: "National line" },
  },
];
