// Cálculo del precio de una estadía. No toca la base de datos: recibe las
// temporadas y tarifas ya leídas, para poder probarlo y reutilizarlo en el bot.

export type TipoTemporada = 'baja' | 'festivo' | 'alta'

export type Temporada = { tipo: TipoTemporada; desde: string; hasta: string }

export type Tarifa = {
  tipo: TipoTemporada
  precio_base: number
  precio_max: number
  huespedes_base: number
}

/** Lo que el huésped paga en línea para apartar; el resto, al llegar. */
export const PORCENTAJE_ANTICIPO = 0.3

/** Si una noche cae en dos temporadas, se cobra la más cara. */
const PRIORIDAD: Record<TipoTemporada, number> = { baja: 0, festivo: 1, alta: 2 }

export function cotizar(
  noches: string[],
  huespedes: number,
  temporadas: Temporada[],
  tarifas: Tarifa[],
) {
  const tarifaPorTipo = new Map(tarifas.map((t) => [t.tipo, t]))

  const detalle = noches.map((noche) => {
    let tipo: TipoTemporada = 'baja'
    for (const t of temporadas) {
      // `desde` y `hasta` son noches incluidas.
      if (noche >= t.desde && noche <= t.hasta && PRIORIDAD[t.tipo] > PRIORIDAD[tipo]) tipo = t.tipo
    }
    const tarifa = tarifaPorTipo.get(tipo)
    if (!tarifa) throw new Error(`Falta la tarifa de la temporada ${tipo}`)
    // De 1 a `huespedes_base` se cobra la base; de ahí en adelante, la máxima.
    const precio = huespedes <= tarifa.huespedes_base ? tarifa.precio_base : tarifa.precio_max
    return { noche, temporada: tipo, precio }
  })

  const total = detalle.reduce((suma, d) => suma + d.precio, 0)
  const anticipo = Math.round(total * PORCENTAJE_ANTICIPO)
  return { noches: detalle, total, anticipo, saldo: total - anticipo }
}
