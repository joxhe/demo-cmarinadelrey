// Las fechas viajan como texto AAAA-MM-DD. Así no hay líos de zona horaria:
// una noche es un día del calendario, no un instante.

const ZONA_HORARIA = 'America/Bogota'

/** Fecha de hoy en Colombia. */
export function hoyEnColombia(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_HORARIA }).format(new Date())
}

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

/** Las noches de una estadía: desde la llegada hasta la víspera de la salida. */
export function nochesEntre(llegada: string, salida: string): string[] {
  const noches: string[] = []
  for (let noche = llegada; noche < salida; noche = sumarDias(noche, 1)) noches.push(noche)
  return noches
}
