// Las listas del registro de huéspedes para la TRA. Las claves son las mismas
// que acepta la API (api/src/lib/registro.ts): si cambian allá, cambiarlas aquí.
// Las que terminan en _EN son las mismas, para la página en inglés.

import type { Idioma } from "./idiomas";

export const DOCUMENTOS = {
  CC: "Cédula de ciudadanía",
  TI: "Tarjeta de identidad",
  CE: "Cédula de extranjería",
  PA: "Pasaporte",
  RC: "Registro civil",
} as const;
export type TipoDocumento = keyof typeof DOCUMENTOS;
const DOCUMENTOS_EN: Record<TipoDocumento, string> = {
  CC: "Colombian ID (C.C.)",
  TI: "Colombian minor's ID (T.I.)",
  CE: "Foreign resident ID (C.E.)",
  PA: "Passport",
  RC: "Colombian birth certificate (R.C.)",
};

export const MOTIVOS = {
  vacaciones: "Vacaciones o descanso",
  negocios: "Negocios o trabajo",
  eventos: "Un evento (boda, congreso, concierto…)",
  salud: "Salud",
  otro: "Otro motivo",
} as const;
export type Motivo = keyof typeof MOTIVOS;
const MOTIVOS_EN: Record<Motivo, string> = {
  vacaciones: "Vacation or leisure",
  negocios: "Business or work",
  eventos: "An event (wedding, conference, concert…)",
  salud: "Health",
  otro: "Other",
};

export const PARENTESCOS = {
  hijo: "Hijo o hija",
  nieto: "Nieto o nieta",
  sobrino: "Sobrino o sobrina",
  hermano: "Hermano o hermana",
  otro_familiar: "Otro familiar",
  ninguno: "No es familiar",
} as const;
export type Parentesco = keyof typeof PARENTESCOS;
const PARENTESCOS_EN: Record<Parentesco, string> = {
  hijo: "Son or daughter",
  nieto: "Grandchild",
  sobrino: "Nephew or niece",
  hermano: "Brother or sister",
  otro_familiar: "Other relative",
  ninguno: "Not related",
};

/** Los nombres de documentos, motivos y parentescos en el idioma de la página. */
export const listasDelRegistro = (idioma: Idioma) =>
  idioma === "es"
    ? { documentos: DOCUMENTOS, motivos: MOTIVOS, parentescos: PARENTESCOS }
    : { documentos: DOCUMENTOS_EN, motivos: MOTIVOS_EN, parentescos: PARENTESCOS_EN };

/** Con estos documentos se pregunta la nacionalidad. Con los demás es Colombia. */
export const esExtranjero = (t: TipoDocumento | "") => t === "CE" || t === "PA";
/** Tarjeta de identidad o registro civil: menores de edad. */
export const esMenor = (t: TipoDocumento | "") => t === "TI" || t === "RC";

/** Para sugerir mientras se escribe. Se puede escribir cualquier otra. */
export const CIUDADES = [
  "Armenia",
  "Barranquilla",
  "Bogotá",
  "Bucaramanga",
  "Cali",
  "Cartagena",
  "Cereté",
  "Coveñas",
  "Cúcuta",
  "Ibagué",
  "Lorica",
  "Magangué",
  "Manizales",
  "Medellín",
  "Montería",
  "Neiva",
  "Pasto",
  "Pereira",
  "Popayán",
  "Riohacha",
  "Sahagún",
  "San Marcos",
  "Santa Marta",
  "Sincelejo",
  "Soledad",
  "Tolú",
  "Tunja",
  "Valledupar",
  "Villavicencio",
];

/** Los países, en español como los guarda el registro, y en inglés para buscarlos. */
export const PAISES: { es: string; en: string }[] = [
  { es: "Alemania", en: "Germany" },
  { es: "Argentina", en: "Argentina" },
  { es: "Brasil", en: "Brazil" },
  { es: "Canadá", en: "Canada" },
  { es: "Chile", en: "Chile" },
  { es: "Colombia", en: "Colombia" },
  { es: "Costa Rica", en: "Costa Rica" },
  { es: "Ecuador", en: "Ecuador" },
  { es: "España", en: "Spain" },
  { es: "Estados Unidos", en: "United States" },
  { es: "Francia", en: "France" },
  { es: "Italia", en: "Italy" },
  { es: "México", en: "Mexico" },
  { es: "Países Bajos", en: "Netherlands" },
  { es: "Panamá", en: "Panama" },
  { es: "Perú", en: "Peru" },
  { es: "Reino Unido", en: "United Kingdom" },
  { es: "República Dominicana", en: "Dominican Republic" },
  { es: "Suiza", en: "Switzerland" },
  { es: "Venezuela", en: "Venezuela" },
];

/** Un huésped como lo guarda la API. En el enlace, el documento llega con solo los últimos números. */
export type HuespedRegistrado = {
  tipoDocumento: TipoDocumento;
  documento: string;
  nombres: string;
  apellidos: string;
  nacionalidad: string;
  /** Solo en el panel. */
  fechaNacimiento?: string | null;
  parentesco: Parentesco | null;
  ciudadResidencia: string;
  ciudadProcedencia: string;
};
