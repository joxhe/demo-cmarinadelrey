// Las fechas viajan como texto AAAA-MM-DD. Así no hay líos de zona horaria:
// una noche es un día del calendario, no un instante.

const ZONA_HORARIA = 'America/Bogota'

/** El día que era en Colombia en ese instante. */
export function fechaEnColombia(instante: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_HORARIA }).format(instante)
}

/** Fecha de hoy en Colombia. */
export const hoyEnColombia = () => fechaEnColombia(new Date())

/** "viernes 15 de enero de 2027" */
export const fechaEnTexto = (fecha: string) =>
  new Intl.DateTimeFormat('es-CO', { dateStyle: 'full', timeZone: 'UTC' })
    .format(new Date(`${fecha}T00:00:00Z`))
    .replace(',', '')

/** La hora en Colombia, de 0 a 23. */
export const horaEnColombia = (instante: Date) =>
  Number(
    new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      hourCycle: 'h23',
      timeZone: ZONA_HORARIA,
    }).format(instante),
  )

/** "3:45 p. m.", en hora de Colombia. */
export const horaEnTexto = (instante: Date) =>
  new Intl.DateTimeFormat('es-CO', { timeStyle: 'short', timeZone: ZONA_HORARIA }).format(instante)

export function sumarAnos(fecha: string, anos: number): string {
  const d = new Date(`${fecha}T00:00:00Z`)
  d.setUTCFullYear(d.getUTCFullYear() + anos)
  return d.toISOString().slice(0, 10)
}

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

/** Días calendario de una fecha a otra. Negativo si `hasta` es antes. */
export const diasEntre = (desde: string, hasta: string) =>
  Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000)

/** 0 = domingo … 6 = sábado */
const diaDeLaSemana = (fecha: string) => new Date(`${fecha}T00:00:00Z`).getUTCDay()

/** Suma días hábiles en Colombia: de lunes a viernes, sin festivos. */
export function sumarDiasHabiles(fecha: string, dias: number): string {
  let actual = fecha
  for (let faltan = dias; faltan > 0; ) {
    actual = sumarDias(actual, 1)
    const dia = diaDeLaSemana(actual)
    if (dia !== 0 && dia !== 6 && !festivosDeColombia(Number(actual.slice(0, 4))).has(actual)) faltan--
  }
  return actual
}

/** Festivos de Colombia en un año (Ley 51 de 1983). */
export function festivosDeColombia(anio: number): Set<string> {
  // Se corren al lunes siguiente, si no caen lunes.
  const alLunes = (fecha: string) => sumarDias(fecha, (8 - diaDeLaSemana(fecha)) % 7)
  const pascua = domingoDePascua(anio)
  return new Set([
    ...['01-01', '05-01', '07-20', '08-07', '12-08', '12-25'].map((d) => `${anio}-${d}`),
    ...['01-06', '03-19', '06-29', '08-15', '10-12', '11-01', '11-11'].map((d) => alLunes(`${anio}-${d}`)),
    // Jueves y Viernes Santo, Ascensión, Corpus Christi y Sagrado Corazón.
    ...[-3, -2, 43, 64, 71].map((dias) => sumarDias(pascua, dias)),
  ])
}

/** Algoritmo de Meeus para el calendario gregoriano. */
function domingoDePascua(anio: number): string {
  const a = anio % 19
  const b = Math.floor(anio / 100)
  const c = anio % 100
  const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7
  const f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114
  const mes = String(Math.floor(f / 31)).padStart(2, '0')
  const dia = String((f % 31) + 1).padStart(2, '0')
  return `${anio}-${mes}-${dia}`
}

/** Las noches de una estadía: desde la llegada hasta la víspera de la salida. */
export function nochesEntre(llegada: string, salida: string): string[] {
  const noches: string[] = []
  for (let noche = llegada; noche < salida; noche = sumarDias(noche, 1)) noches.push(noche)
  return noches
}
