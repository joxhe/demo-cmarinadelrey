// Lo que el sistema le escribe al huésped en el chat sin que él pregunte.

import { mandarMensaje } from '../lib/chatwoot.ts'
import { fechaEnTexto } from '../lib/fechas.ts'
import type { Reserva } from '../lib/reservas.ts'
import type { ClienteSupabase } from '../lib/supabase.ts'

/**
 * Avisa en el chat que entró el pago, si la reserva salió de ahí. No lanza
 * errores: la reserva ya quedó confirmada, aunque el aviso no salga.
 */
export async function avisarPago(env: Env, supabase: ClienteSupabase, r: Reserva): Promise<void> {
  if (!r.conversacion_id || !env.CHATWOOT_BOT_TOKEN) return
  const texto = `¡Recibimos tu pago! Tu reserva ${r.codigo} quedó confirmada: ${r.cabanas?.nombre}, del ${fechaEnTexto(r.llegada)} al ${fechaEnTexto(r.salida)}. ¡Te esperamos!`
  try {
    await mandarMensaje(env, r.conversacion_id, texto)
    // Para que el bot sepa que ya se le avisó. Un solo aviso por reserva.
    const { error } = await supabase.from('conversaciones_mensajes').upsert(
      {
        id: `pago-${r.codigo}`,
        conversacion_id: r.conversacion_id,
        de: 'sistema',
        texto: `Entró el pago de ${r.codigo}. Al huésped se le escribió: "${texto}"`,
      },
      { onConflict: 'id', ignoreDuplicates: true },
    )
    if (error) throw new Error(error.message)
  } catch (error) {
    console.error(`No se pudo avisar en el chat el pago de ${r.codigo}`, error)
  }
}
