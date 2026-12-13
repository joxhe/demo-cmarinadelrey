import { zValidator } from '@hono/zod-validator'
import { Hono } from 'hono'
import type { MiddlewareHandler } from 'hono'
import { cors } from 'hono/cors'
import { z } from 'zod'

export const publicas = new Hono<{ Bindings: Env }>()

// Solo la página de las cabañas puede llamar estas rutas desde el navegador.
// Va ruta por ruta para que no se aplique también a los webhooks.
const corsPagina: MiddlewareHandler<{ Bindings: Env }> = (c, next) =>
  cors({ origin: c.env.ORIGENES_PERMITIDOS.split(',').map((o) => o.trim()) })(c, next)

publicas.use('/cotizar', corsPagina)
publicas.use('/reservas', corsPagina)

// Las fechas llegan como AAAA-MM-DD; comparadas como texto quedan en orden.
const salidaDespuesDeLlegada = (d: { llegada: string; salida: string }) => d.salida > d.llegada
const errorFechas = { message: 'La salida debe ser después de la llegada', path: ['salida'] }

const estadia = {
  llegada: z.iso.date(),
  salida: z.iso.date(),
  huespedes: z.number().int().min(1).max(6),
}

const cotizacion = z
  .object({
    ...estadia,
    // Opcional: las 6 cabañas tienen la misma tarifa.
    cabanaId: z.number().int().positive().optional(),
  })
  .refine(salidaDespuesDeLlegada, errorFechas)

const reserva = z
  .object({
    ...estadia,
    cabanaId: z.number().int().positive(),
    nombre: z.string().trim().min(2).max(120),
    telefono: z.string().trim().min(7).max(20),
    correo: z.email(),
    // Ley 1581 de 2012: sin autorización no se guardan los datos.
    aceptaDatos: z.literal(true),
  })
  .refine(salidaDespuesDeLlegada, errorFechas)

publicas.post('/cotizar', zValidator('json', cotizacion), (c) => {
  const datos = c.req.valid('json')
  // Pendiente: leer temporadas y tarifas de Supabase y devolver
  // precio por noche, total, anticipo (30 %) y saldo.
  return c.json({ error: 'pendiente', recibido: datos }, 501)
})

publicas.post('/reservas', zValidator('json', reserva), (c) => {
  const datos = c.req.valid('json')
  // Pendiente:
  // 1. Confirmar con Smoobu (checkApartmentAvailability) que la cabaña sigue libre.
  // 2. Guardar el contacto y la reserva como 'apartada' por 30 minutos.
  // 3. Marcar esas noches como ocupadas en `disponibilidad`.
  // 4. Devolver el enlace de pago del anticipo en Wompi.
  return c.json({ error: 'pendiente', recibido: datos }, 501)
})
