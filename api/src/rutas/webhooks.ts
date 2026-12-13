import { Hono } from 'hono'
import type { MiddlewareHandler } from 'hono'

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

webhooks.post('/wompi', (c) => {
  // Wompi no usa el token: cada evento trae una firma que se verifica con
  // WOMPI_EVENTS_SECRET. Pendiente: verificarla y, si el pago quedó aprobado,
  // pasar la reserva de 'apartada' a 'confirmada' y crearla en Smoobu.
  return c.json({ error: 'pendiente' }, 501)
})

webhooks.post('/chatwoot', exigirToken, (c) => {
  // Pendiente: el bot. Recibe el mensaje, responde con Claude Haiku y usa las
  // herramientas consultar_disponibilidad, cotizar_estadia, crear_enlace_pago
  // y pasar_a_humano.
  return c.json({ error: 'pendiente' }, 501)
})
