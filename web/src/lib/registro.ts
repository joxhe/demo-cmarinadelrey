// Las listas del registro de huéspedes para la TRA. Las claves son las mismas
// que acepta la API (api/src/lib/registro.ts): si cambian allá, cambiarlas aquí.

export const DOCUMENTOS = {
  CC: "Cédula de ciudadanía",
  TI: "Tarjeta de identidad",
  CE: "Cédula de extranjería",
  PA: "Pasaporte",
  RC: "Registro civil",
} as const;
export type TipoDocumento = keyof typeof DOCUMENTOS;

export const MOTIVOS = {
  vacaciones: "Vacaciones o descanso",
  negocios: "Negocios o trabajo",
  eventos: "Un evento (boda, congreso, concierto…)",
  salud: "Salud",
  otro: "Otro motivo",
} as const;
export type Motivo = keyof typeof MOTIVOS;

export const PARENTESCOS = {
  hijo: "Hijo o hija",
  nieto: "Nieto o nieta",
  sobrino: "Sobrino o sobrina",
  hermano: "Hermano o hermana",
  otro_familiar: "Otro familiar",
  ninguno: "No es familiar",
} as const;
export type Parentesco = keyof typeof PARENTESCOS;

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

export const PAISES = [
  "Alemania",
  "Argentina",
  "Brasil",
  "Canadá",
  "Chile",
  "Colombia",
  "Costa Rica",
  "Ecuador",
  "España",
  "Estados Unidos",
  "Francia",
  "Italia",
  "México",
  "Países Bajos",
  "Panamá",
  "Perú",
  "Reino Unido",
  "República Dominicana",
  "Suiza",
  "Venezuela",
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
