// Las fechas son días del calendario, como texto AAAA-MM-DD. Comparadas como
// texto quedan en orden. La noche del 8 es la que va del 8 al 9.

/** Fecha de hoy en Colombia, como AAAA-MM-DD. */
export const hoyEnColombia = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** El primer día del mes que está `meses` después: ("2026-12-21", 1) → "2027-01-01". */
export function inicioDeMes(fecha: string, meses = 0): string {
  const [ano, mes] = fecha.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1 + meses, 1)).toISOString().slice(0, 10);
}

/** Noches entre dos fechas: ("2027-01-08", "2027-01-11") → 3. */
export const cuantasNoches = (llegada: string, salida: string) =>
  Math.round((Date.parse(salida) - Date.parse(llegada)) / 86_400_000);

/** Las noches de una estadía. La salida no se duerme. */
export const nochesDe = (llegada: string, salida: string) =>
  Array.from({ length: Math.max(0, cuantasNoches(llegada, salida)) }, (_, i) => sumarDias(llegada, i));

/** ¿Es un día que existe, escrito AAAA-MM-DD? */
export const esFecha = (texto: string | null): texto is string =>
  texto !== null &&
  /^\d{4}-\d{2}-\d{2}$/.test(texto) &&
  !Number.isNaN(Date.parse(texto)) &&
  sumarDias(texto, 0) === texto;

/** El calendario (react-day-picker) trabaja con fechas del navegador, en hora local. */
export function aTexto(d: Date): string {
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mes}-${dia}`;
}

export function aLocal(fecha: string): Date {
  const [ano, mes, dia] = fecha.split("-").map(Number);
  return new Date(ano, mes - 1, dia);
}
