import type { Idioma } from "./idiomas";

/** 1500000 → "$ 1.500.000" */
export const pesos = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

const formatoFecha = new Intl.DateTimeFormat("es-CO", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** "2027-01-10" → "dom, 10 ene". La fecha es un día del calendario, sin hora. */
export const mostrarFecha = (texto: string) => formatoFecha.format(new Date(`${texto}T00:00:00Z`));

const formatoHora = new Intl.DateTimeFormat("es-CO", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Bogota",
});

/** Instante → "3:45 p. m." en hora de Colombia. */
export const mostrarHora = (instante: string) => formatoHora.format(new Date(instante));

const formatoFechaHora = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Bogota",
});

/** Instante → "19 de dic, 3:45 p. m." en hora de Colombia. El "p. m." no se parte en dos líneas. */
export const mostrarFechaHora = (instante: string) =>
  formatoFechaHora.format(new Date(instante)).replace(/\s(?=[ap]\.)|(?<=[ap]\.)\s(?=m\.)/g, "\u00a0");

// ---------------------------------------------------------------------------
// Lo mismo, en el idioma de la página. El panel y lo que no se traduce usan lo de arriba.
// ---------------------------------------------------------------------------

/** 1500000 → "COP 1,500,000". Con "$" un extranjero creería que son dólares. */
const pesosEnIngles = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "COP",
  currencyDisplay: "code",
  maximumFractionDigits: 0,
});

const enEspanol = (opciones: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-CO", opciones);
const enIngles = (opciones: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", opciones);
const aFecha = (dia: string) => new Date(`${dia}T00:00:00Z`);

const mismoMes = (a: string, b: string) => a.slice(0, 7) === b.slice(0, 7);

const DIA_CORTO = { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" } as const;
const DIA_LARGO = { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" } as const;
const DIA_Y_MES = { day: "numeric", month: "long", timeZone: "UTC" } as const;
const DIA_Y_MES_CORTO = { day: "numeric", month: "short", timeZone: "UTC" } as const;
const MES = { month: "long", timeZone: "UTC" } as const;
const HORA = { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" } as const;
const FECHA_Y_HORA = { day: "numeric", month: "long", ...HORA } as const;

/** "p. m." no se parte en dos líneas, y tampoco se separa de la hora. */
const juntar = (texto: string) =>
  texto.replace(/\s(?=[ap]\.)|(?<=[ap]\.)\s(?=m\.)|\s(?=[AP]M)/g, "\u00a0");

const es = {
  dinero: (valor: number) => pesos.format(valor),
  /** Para las tablas que ya dicen la moneda en el título: "$ 600.000", "600,000". */
  cifra: (valor: number) => pesos.format(valor),
  /** "vie 8 ene" */
  dia: (d: string) => enEspanol(DIA_CORTO).format(aFecha(d)).replace(/[,.]/g, "").replace(" de ", " "),
  /** "viernes, 8 de enero" */
  diaLargo: (d: string) => enEspanol(DIA_LARGO).format(aFecha(d)),
  /** "8 de enero" */
  diaYMes: (d: string) => enEspanol(DIA_Y_MES).format(aFecha(d)),
  /** "1 dic a 31 ene", o "7 a 9 may" si es el mismo mes. */
  rango: (desde: string, hasta: string) => {
    const [inicio, fin] = [desde, hasta].map((d) =>
      enEspanol(DIA_Y_MES_CORTO).format(aFecha(d)).replace(/\./g, "").replace(" de ", " "),
    );
    return `${mismoMes(desde, hasta) ? inicio.split(" ")[0] : inicio} a ${fin}`;
  },
  mes: (d: string) => enEspanol(MES).format(aFecha(d)),
  hora: (instante: string) => juntar(enEspanol(HORA).format(new Date(instante))),
  /** "8 de enero, 8:00 p. m." */
  fechaYHora: (instante: string) => juntar(enEspanol(FECHA_Y_HORA).format(new Date(instante))),
  /** "Del vie 8 ene al lun 11 ene" */
  estadia: (llegada: string, salida: string): string => `Del ${es.dia(llegada)} al ${es.dia(salida)}`,
  /** Lo mismo, en la mitad de una frase: "del vie 8 ene al lun 11 ene" */
  estadiaEnFrase: (llegada: string, salida: string): string => es.estadia(llegada, salida).toLowerCase(),
  noches: (n: number) => `${n} ${n === 1 ? "noche" : "noches"}`,
  huespedes: (n: number) => `${n} ${n === 1 ? "huésped" : "huéspedes"}`,
};

const en: typeof es = {
  dinero: (valor) => pesosEnIngles.format(valor),
  cifra: (valor) => valor.toLocaleString("en-US"),
  dia: (d) => enIngles(DIA_CORTO).format(aFecha(d)),
  diaLargo: (d) => enIngles(DIA_LARGO).format(aFecha(d)),
  diaYMes: (d) => enIngles(DIA_Y_MES).format(aFecha(d)),
  rango: (desde, hasta) => {
    const [inicio, fin] = [desde, hasta].map((d) => enIngles(DIA_Y_MES_CORTO).format(aFecha(d)));
    return `${inicio} to ${mismoMes(desde, hasta) ? fin.split(" ")[1] : fin}`;
  },
  mes: (d) => enIngles(MES).format(aFecha(d)),
  hora: (instante) => juntar(enIngles(HORA).format(new Date(instante))),
  fechaYHora: (instante) => juntar(enIngles(FECHA_Y_HORA).format(new Date(instante))),
  estadia: (llegada, salida) => `${en.dia(llegada)} to ${en.dia(salida)}`,
  estadiaEnFrase: (llegada, salida) => en.estadia(llegada, salida),
  noches: (n) => `${n} ${n === 1 ? "night" : "nights"}`,
  huespedes: (n) => `${n} ${n === 1 ? "guest" : "guests"}`,
};

/** `const f = formatos(idioma)` y después `f.dinero(702000)`, `f.dia("2027-01-08")`… */
export const formatos = (idioma: Idioma) => (idioma === "es" ? es : en);
