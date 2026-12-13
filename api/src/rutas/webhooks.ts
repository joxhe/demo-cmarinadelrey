import { Hono } from 'hono'
import type { MiddlewareHandler } from 'hono'
import { aplicarPago } from '../lib/reservas.ts'
import { supabaseServidor } from '../lib/supabase.ts'
import { evento, eventoAutentico, transaccion } from '../lib/wompi.ts'

export const webhooks = new Hono<{ Bindings: Env }>()

// Smoobu y Chatwoot llaman a una URL que lleva ?token=<WEBHOOK_TOKEN>.
// Si el token no coincide, o no está configurado, se rechaza.
const exigirToken: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  const esperado = c.env.WEBHOOK_TOKEN
  if (!esperado || c.req.query('token') !== esperado) {
    return c.json({ error: 'no autorizado' }, 401)
  }
  await next()
}

// Cuando estén listas, estas rutas deben responder 200 rápido: si fallan,
// los servicios reintentan el aviso.

webhooks.post('/smoobu', exigirToken, (c) => {
  // Pendiente: guardar el aviso en `eventos` y, según el tipo
  // (newReservation, updateReservation, cancelReservation, deleteReservation),
  // actualizar `reservas` y `disponibilidad`. Así se mueve el calendario de la página.
  return c.json({ error: 'pendiente' }, 501)
})

// Wompi no usa el token: cada aviso trae una firma que se verifica con
// WOMPI_EVENTS_SECRET. Wompi solo da por recibido un 200; con cualquier otra
// respuesta reintenta (a los 30 minutos, a las 3 horas y a las 24 horas).
webhooks.post('/wompi', async (c) => {
  const cuerpo: unknown = await c.req.json().catch(() => null)
  const aviso = evento.safeParse(cuerpo)
  if (!aviso.success) return c.json({ error: 'aviso inválido' }, 400)
  if (!c.env.WOMPI_EVENTS_SECRET) {
    console.error('Llegó un aviso de Wompi, pero falta WOMPI_EVENTS_SECRET')
    return c.json({ error: 'sin configurar' }, 503)
  }
  if (!(await eventoAutentico(aviso.data, c.env))) return c.json({ error: 'firma inválida' }, 401)

  // Por ahora solo interesan los pagos.
  if (aviso.data.event !== 'transaction.updated') return c.json({ ok: true })
  const tx = transaccion.safeParse(aviso.data.data.transaction)
  if (!tx.success) return c.json({ error: 'transacción inválida' }, 400)

  // Queda registro de cada aviso. Si Wompi repite uno, no se guarda dos veces.
  const supabase = supabaseServidor(c.env)
  const idExterno = `${tx.data.id}:${tx.data.status}`
  const registro = await supabase.from('eventos').upsert(
    { origen: 'wompi', tipo: aviso.data.event, id_externo: idExterno, datos: cuerpo },
    { onConflict: 'origen,id_externo', ignoreDuplicates: true },
  )
  if (registro.error) throw new Error(`No se pudo registrar el aviso: ${registro.error.message}`)

  // Aplicar un pago dos veces no hace daño: solo la primera vez confirma.
  // Si algo falla aquí, la respuesta es 500 y Wompi lo vuelve a mandar.
  const { problema } = await aplicarPago(supabase, tx.data)
  if (problema) console.error(problema)
  await supabase
    .from('eventos')
    .update({ procesado: true, error: problema })
    .eq('origen', 'wompi')
    .eq('id_externo', idExterno)

  return c.json({ ok: true })
})

webhooks.post('/chatwoot', exigirToken, (c) => {
  // Pendiente: el bot. Recibe el mensaje, responde con Claude Haiku y usa las
  // herramientas consultar_disponibilidad, cotizar_estadia, crear_enlace_pago
  // y pasar_a_humano.
  return c.json({ error: 'pendiente' }, 501)
})
