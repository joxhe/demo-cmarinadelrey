// Cuánto se devuelve del anticipo cuando se cancela una reserva directa.
// No toca la base de datos. Airbnb, Booking y Expedia manejan sus propias políticas.

import { z } from 'zod'
import { diasEntre, sumarDias, sumarDiasHabiles } from './fechas.ts'

export const politica = z.object({
  /** Con `diasAntes` días o más de anticipación se devuelve ese porcentaje. Con menos que la última, nada. */
  reglas: z.array(z.object({ diasAntes: z.number().int(), porcentaje: z.number().int() })),
  /** Si se devuelve todo, se descuenta lo que cobró la pasarela por el pago. */
  descuentaComision: z.boolean(),
})
export type Politica = z.infer<typeof politica>

/**
 * Política vigente (PROVISIONAL, por confirmar con el anfitrión). Para cambiarla
 * basta con editar esto: el texto de la página y los cálculos salen de aquí, y
 * cada reserva conserva la que aceptó el huésped.
 */
export const POLITICA: Politica = {
  reglas: [
    { diasAntes: 4, porcentaje: 100 },
    { diasAntes: 2, porcentaje: 50 },
  ],
  descuentaComision: true,
}

/** Días calendario para devolver la plata (Ley 2439 de 2024). Se usa en todas las devoluciones. */
export const DIAS_PARA_DEVOLVER = 15

/**
 * Derecho de retracto (artículo 47 de la Ley 1480 de 2011): en compras a
 * distancia, si el servicio no empieza antes de 5 días, el cliente puede
 * arrepentirse en los 5 días hábiles siguientes y se le devuelve todo, sin
 * descuentos. Por confirmar con un abogado cómo se aplica al alojamiento.
 */
const RETRACTO = { diasHabiles: 5, diasMinimosHastaLlegada: 5 }

/** Lo que cobra Wompi por pago: 2,65 % + $700, más IVA. Por confirmar con la cuenta del anfitrión. */
export const comisionPasarela = (pagado: number) => Math.round((pagado * 0.0265 + 700) * 1.19)

export type QuienCancela = 'huesped' | 'anfitrion'
export type MotivoDevolucion =
  | 'politica'
  | 'retracto'
  | 'cancela_anfitrion'
  | 'pago_sin_cabana'
  | 'pago_repetido'

export type Devolucion = {
  motivo: MotivoDevolucion
  porcentaje: number
  /** Lo que se descuenta por la pasarela. */
  comision: number
  /** Lo que recibe el huésped. */
  valor: number
  /** Último día para devolver. */
  limite: string
}

/** Las fechas son días de Colombia, AAAA-MM-DD. */
export function calcularDevolucion(d: {
  anticipo: number
  pagadaEl: string
  llegada: string
  hoy: string
  por: QuienCancela
  politica: Politica
}): Devolucion {
  const limite = sumarDias(d.hoy, DIAS_PARA_DEVOLVER)
  const completa = { porcentaje: 100, comision: 0, valor: d.anticipo, limite }

  if (d.por === 'anfitrion') return { motivo: 'cancela_anfitrion', ...completa }

  const puedeRetractarse =
    d.hoy < d.llegada &&
    diasEntre(d.pagadaEl, d.llegada) >= RETRACTO.diasMinimosHastaLlegada &&
    d.hoy <= sumarDiasHabiles(d.pagadaEl, RETRACTO.diasHabiles)
  if (puedeRetractarse) return { motivo: 'retracto', ...completa }

  const diasAntes = diasEntre(d.hoy, d.llegada)
  const porcentaje = deMayorAMenor(d.politica).find((r) => diasAntes >= r.diasAntes)?.porcentaje ?? 0
  // Si el anfitrión se queda con parte del anticipo, la comisión ya sale de ahí.
  const comision =
    d.politica.descuentaComision && porcentaje === 100 ? comisionPasarela(d.anticipo) : 0
  const valor = Math.max(0, Math.round((d.anticipo * porcentaje) / 100) - comision)
  return { motivo: 'politica', porcentaje, comision, valor, limite }
}

const deMayorAMenor = (p: Politica) => [...p.reglas].sort((a, b) => b.diasAntes - a.diasAntes)

export const pesos = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
})

/** La política en frases, para la página y el bot. Sin anticipo, no dice cuánto es la comisión. */
export function textoPolitica(p: Politica, anticipo?: number): string[] {
  const reglas = deMayorAMenor(p)
  const frases = reglas.map(({ diasAntes, porcentaje }, i) => {
    const anterior = reglas[i - 1]
    const cuando = anterior
      ? entreDias(anterior.diasAntes - 1, diasAntes)
      : `con ${diasAntes} días o más de anticipación`
    return `Si cancelas ${cuando}, ${cuantoSeDevuelve(p, porcentaje, anticipo)}.`
  })

  const minimo = reglas.at(-1)?.diasAntes ?? 0
  const tarde =
    minimo === 2
      ? 'el día antes o el mismo día'
      : minimo === 1
        ? 'el mismo día'
        : `con menos de ${minimo} días de anticipación`
  return [
    ...frases,
    `Si cancelas ${tarde}, o si no llegas, no hay devolución.`,
    `Si tu llegada es ${RETRACTO.diasMinimosHastaLlegada} días o más después de reservar, tienes derecho a retractarte en los ${RETRACTO.diasHabiles} días hábiles siguientes a la reserva, antes de tu llegada. En ese caso te devolvemos todo, sin descuentos.`,
    'Si nosotros cancelamos, te devolvemos todo.',
    `Las devoluciones se hacen en máximo ${DIAS_PARA_DEVOLVER} días calendario.`,
  ]
}

function cuantoSeDevuelve(p: Politica, porcentaje: number, anticipo?: number): string {
  if (porcentaje < 100) return `te devolvemos el ${porcentaje} % del anticipo`
  if (!p.descuentaComision) return 'te devolvemos todo el anticipo'
  const comision = anticipo === undefined ? '' : ` (${pesos.format(comisionPasarela(anticipo))})`
  return `te devolvemos el anticipo, menos la comisión de la pasarela de pagos${comision}`
}

/** entreDias(3, 2) → "3 o 2 días antes de tu llegada" */
function entreDias(mayor: number, menor: number): string {
  if (mayor === menor) return `${menor} ${menor === 1 ? 'día' : 'días'} antes de tu llegada`
  return mayor - menor === 1
    ? `${mayor} o ${menor} días antes de tu llegada`
    : `entre ${mayor} y ${menor} días antes de tu llegada`
}
