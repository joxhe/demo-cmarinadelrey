// La página existe en español (/) y en inglés (/en). Los textos van juntos, en el
// mismo sitio donde se usan: t("Reservar", "Book now").

export type Idioma = "es" | "en";

export type Traductor = <T>(es: T, en: T) => T;

/** `const t = traductor(idioma)` y después `t("Hola", "Hi")`. Sirve para textos y para JSX. */
export const traductor =
  (idioma: Idioma): Traductor =>
  (es, en) =>
    idioma === "es" ? es : en;

/** "/cabanas" → "/cabanas" o "/en/cabanas". */
export function rutaEn(idioma: Idioma, ruta: string): string {
  if (idioma === "es") return ruta;
  return ruta === "/" ? "/en" : `/en${ruta}`;
}

/** La dirección de una página sin el idioma: "/en/cabanas" → "/cabanas". */
export const sinIdioma = (ruta: string) => ruta.replace(/^\/en(?=\/|$)/, "") || "/";

/** "Cabaña 3" → "Cabin 3". Los demás nombres se dejan como están. */
export const nombreCabana = (nombre: string, idioma: Idioma) =>
  idioma === "en" ? nombre.replace(/^Cabaña(?= \d+$)/, "Cabin") : nombre;

const CLAVE = "idioma-marina-del-rey";

/**
 * El idioma que escogió la persona. Sirve para que quien reserva en inglés vuelva
 * de Wompi a la página en inglés: la API siempre regresa a /pago. Si el navegador
 * no deja guardar nada, no pasa nada.
 */
export function recordarIdioma(idioma: Idioma) {
  try {
    window.localStorage.setItem(CLAVE, idioma);
  } catch {}
}

export function idiomaRecordado(): Idioma | null {
  try {
    const guardado = window.localStorage.getItem(CLAVE);
    return guardado === "es" || guardado === "en" ? guardado : null;
  } catch {
    return null;
  }
}
