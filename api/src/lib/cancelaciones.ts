// Cancelar reservas directas pagadas y anotar lo que hay que devolver.
// Lo usa el panel del anfitrión. El bot no cancela: le pasa el chat a una persona.

import {
  calcularDevolucion,
  DIAS_PARA_DEVOLVER,
  POLITICA,
  politica,
  type Devolucion,
  type QuienCancela,
} from './devoluciones.ts'
import { fechaEnColombia, hoyEnColombia, sumarDias } from './fechas.ts'
import { cancelarReserva, smoobuConfigurado } from './smoobu.ts'
import type { ClienteSupabase } from './supabase.ts'

export type ReservaPorCancelar = {
  id: string
  codigo: string
  llegada: string
  salida: string
  anticipo: number
  pagada_en: string | null
  politica: unknown
  wompi_transaccion: string | null
  cancelada_por: QuienCancela | null
  smoobu_id: number | null
}

type Revision = { reserva: ReservaPorCancelar; devolucion: Devolucion } | { error: string }

/** Cuánto se devolvería si se cancela ahora. No cambia nada. */
export async function revisarCancelacion(
  supabase: ClienteSupabase,
  codigo: string,
  por: QuienCancela,
): Promise<Revision> {
  const { data, error } = await supabase
    .from('reservas')
    .select(
      'id, codigo, llegada, salida, anticipo, pagada_en, politica, wompi_transaccion, cancelada_por, smoobu_id',
    )
    .eq('codigo', codigo)
    .maybeSingle()
  if (error) throw new Error(`No se pudo leer la reserva ${codigo}: ${error.message}`)
  const reserva = data as unknown as ReservaPorCancelar | null

  if (!reserva) return { error: `No existe la reserva ${codigo}.` }
  if (!reserva.wompi_transaccion || !reserva.pagada_en) {
    return { error: `La reserva ${codigo} no está pagada. Si sigue apartada, se libera sola.` }
  }
  if (reserva.cancelada_por) return { error: `La reserva ${codigo} ya estaba cancelada.` }

  // Las reservas de antes de que existiera la política usan la vigente.
  const aceptada = politica.safeParse(reserva.politica)
  return {
    reserva,
    devolucion: calcularDevolucion({
      anticipo: reserva.anticipo,
      pagadaEl: fechaEnColombia(new Date(reserva.pagada_en)),
      llegada: reserva.llegada,
      hoy: hoyEnColombia(),
      por,
      politica: aceptada.success ? aceptada.data : POLITICA,
    }),
  }
}

/**
 * Cancela la reserva, libera las noches aquí y en Smoobu, y deja anotada la
 * devolución. `usuario` es quien la canceló en el panel, para el historial.
 */
export async function cancelarReservaPagada(
  env: Env,
  supabase: ClienteSupabase,
  codigo: string,
  por: QuienCancela,
  usuario: string,
): Promise<Revision> {
  const revision = await revisarCancelacion(supabase, codigo, por)
  if ('error' in revision) return revision
  const { reserva, devolucion } = revision

  const { data: cancelada, error } = await supabase.rpc('cancelar_reserva_pagada', {
    p_reserva: reserva.id,
    p_por: por,
    p_porcentaje: devolucion.porcentaje,
    p_comision: devolucion.comision,
    p_valor: devolucion.valor,
    p_motivo: devolucion.motivo,
    p_limite: devolucion.limite,
    p_usuario: usuario,
  })
  if (error) throw new Error(`No se pudo cancelar ${codigo}: ${error.message}`)
  if (!cancelada) return { error: `La reserva ${codigo} ya estaba cancelada.` }

  // Si Smoobu no contesta, la revisión de cada 15 minutos la cancela allá.
  if (reserva.smoobu_id && smoobuConfigurado(env)) {
    try {
      await cancelarReserva(env, reserva.smoobu_id)
    } catch (fallo) {
      console.error(`No se pudo cancelar ${codigo} en Smoobu. Se intentará más tarde.`, fallo)
    }
  }
  return revision
}

/** Anota un pago que hay que devolver completo. Si ese pago ya estaba anotado, no hace nada. */
export async function anotarDevolucionCompleta(
  supabase: ClienteSupabase,
  d: {
    reservaId: string
    transaccion: string
    pagado: number
    motivo: 'pago_sin_cabana' | 'pago_repetido'
  },
): Promise<void> {
  const { error } = await supabase.from('devoluciones').upsert(
    {
      reserva_id: d.reservaId,
      wompi_transaccion: d.transaccion,
      pagado: d.pagado,
      porcentaje: 100,
      comision: 0,
      valor: d.pagado,
      motivo: d.motivo,
      limite: sumarDias(hoyEnColombia(), DIAS_PARA_DEVOLVER),
    },
    { onConflict: 'wompi_transaccion', ignoreDuplicates: true },
  )
  if (error) throw new Error(`No se pudo anotar la devolución del pago ${d.transaccion}: ${error.message}`)
}
