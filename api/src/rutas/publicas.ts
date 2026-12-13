import { zValidator } from '@hono/zod-validator'
import { Hono } from 'hono'
import type { MiddlewareHandler } from 'hono'
import { cors } from 'hono/cors'
import { z } from 'zod'
import { cotizar, PORCENTAJE_ANTICIPO, type Tarifa, type Temporada } from '../lib/cotizacion.ts'
import { hoyEnColombia, nochesEntre } from '../lib/fechas.ts'
import { supabaseServidor } from '../lib/supabase.ts'

/** Tope de noches por reserva desde la página. Las estadías largas se hablan por WhatsApp. */
const NOCHES_MAXIMAS = 30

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

publicas.post('/cotizar', zValidator('json', cotizacion), async (c) => {
  const { llegada, salida, huespedes, cabanaId } = c.req.valid('json')

  if (llegada < hoyEnColombia()) {
    return c.json({ error: 'La llegada no puede ser en una fecha que ya pasó.' }, 400)
  }
  const noches = nochesEntre(llegada, salida)
  if (noches.length > NOCHES_MAXIMAS) {
    return c.json({ error: `Desde la página se reservan máximo ${NOCHES_MAXIMAS} noches.` }, 400)
  }
  const ultimaNoche = noches[noches.length - 1]

  const supabase = supabaseServidor(c.env)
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
    return c.json({ error: 'No se pudo calcular la cotización. Intenta de nuevo.' }, 500)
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

  return c.json({
    llegada,
    salida,
    huespedes,
    ...precio,
    porcentajeAnticipo: PORCENTAJE_ANTICIPO,
    cabanasLibres,
  })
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
