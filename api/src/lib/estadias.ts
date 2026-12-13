// Precio y cabañas libres para unas fechas. Lo usan /cotizar, /reservas y,
// más adelante, el bot.

import { cotizar, PORCENTAJE_ANTICIPO, type Tarifa, type Temporada } from './cotizacion.ts'
import { hoyEnColombia, nochesEntre } from './fechas.ts'
import type { ClienteSupabase } from './supabase.ts'

/** Tope de noches por reserva desde la página. Las estadías largas se hablan por WhatsApp. */
export const NOCHES_MAXIMAS = 30

export type ConsultaEstadia = {
  llegada: string
  salida: string
  huespedes: number
  /** Si viene, solo se revisa esa cabaña. */
  cabanaId?: number
}

export type Estadia = ReturnType<typeof cotizar> & {
  llegada: string
  salida: string
  huespedes: number
  porcentajeAnticipo: number
  cabanasLibres: { id: number; nombre: string }[]
}

type Resultado = { estadia: Estadia } | { error: string; status: 400 | 500 }

export async function consultarEstadia(
  supabase: ClienteSupabase,
  { llegada, salida, huespedes, cabanaId }: ConsultaEstadia,
): Promise<Resultado> {
  if (llegada < hoyEnColombia()) {
    return { error: 'La llegada no puede ser en una fecha que ya pasó.', status: 400 }
  }
  const noches = nochesEntre(llegada, salida)
  if (noches.length > NOCHES_MAXIMAS) {
    return { error: `Desde la página se reservan máximo ${NOCHES_MAXIMAS} noches.`, status: 400 }
  }
  const ultimaNoche = noches[noches.length - 1]

  // Primero se vencen los apartados que no se pagaron a tiempo, para que quien
  // cotiza vea libre esa cabaña sin esperar la tarea programada.
  const vencer = await supabase.rpc('vencer_reservas_apartadas')
  if (vencer.error) console.error('No se pudieron vencer los apartados', vencer.error)

  const [resTemporadas, resTarifas, resCabanas, resOcupadas] = await Promise.all([
    // Solo las temporadas que se cruzan con la estadía.
    supabase.from('temporadas').select('tipo, desde, hasta').lte('desde', ultimaNoche).gte('hasta', llegada),
    supabase.from('tarifas').select('tipo, precio_base, precio_max, huespedes_base'),
    supabase.from('cabanas').select('id, nombre, capacidad').eq('activa', true).order('id'),
    supabase
      .from('disponibilidad')
      .select('cabana_id')
      .eq('libre', false)
      .gte('noche', llegada)
      .lt('noche', salida),
  ])
  // Se revisa cada respuesta por separado para que TypeScript sepa que `data` ya no es null.
  if (resTemporadas.error || resTarifas.error || resCabanas.error || resOcupadas.error) {
    console.error(
      'Error al cotizar',
      resTemporadas.error ?? resTarifas.error ?? resCabanas.error ?? resOcupadas.error,
    )
    return { error: 'No se pudo calcular la cotización. Intenta de nuevo.', status: 500 }
  }

  // Una cabaña sirve si ninguna de las noches está ocupada y le caben los huéspedes.
  const ocupadas = new Set(resOcupadas.data.map((f) => f.cabana_id as number))
  const cabanasLibres = resCabanas.data
    .filter((cab) => !ocupadas.has(cab.id) && cab.capacidad >= huespedes)
    .filter((cab) => cabanaId === undefined || cab.id === cabanaId)
    .map((cab) => ({ id: cab.id as number, nombre: cab.nombre as string }))

  const precio = cotizar(
    noches,
    huespedes,
    resTemporadas.data as Temporada[],
    resTarifas.data as Tarifa[],
  )

  return {
    estadia: {
      llegada,
      salida,
      huespedes,
      ...precio,
      porcentajeAnticipo: PORCENTAJE_ANTICIPO,
      cabanasLibres,
    },
  }
}
