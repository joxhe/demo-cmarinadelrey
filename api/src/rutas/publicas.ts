import { zValidator } from '@hono/zod-validator'
import { Hono } from 'hono'
import { z } from 'zod'
import { POLITICA, textoPolitica } from '../lib/devoluciones.ts'
import { consultarEstadia } from '../lib/estadias.ts'
import {
  BANCOS,
  confirmarLlegada,
  cuentaCorta,
  destino,
  esSimulado,
  guardarDestino,
  revisarGiros,
} from '../lib/giros.ts'
import {
  aplicarPago,
  apartarReserva,
  enlaceParaReserva,
  normalizarTelefono,
  resumenPublico,
  tiempoParaPagar,
} from '../lib/reservas.ts'
import { smoobuConfigurado } from '../lib/smoobu.ts'
import { sigueLibreEnSmoobu } from '../lib/sincronizacion.ts'
import { supabaseServidor } from '../lib/supabase.ts'
import { consultarTransaccion, wompiConfigurado } from '../lib/wompi.ts'
import { corsPagina, origenesPermitidos, primerError } from './comun.ts'

export const publicas = new Hono<{ Bindings: Env }>()

publicas.use('/cotizar', corsPagina)
publicas.use('/reservas', corsPagina)
publicas.use('/pagos/*', corsPagina)
publicas.use('/devoluciones/*', corsPagina)

const SIN_WOMPI = 'El pago en línea todavía no está configurado (faltan las llaves de Wompi en la API).'

/**
 * Página a la que vuelve el huésped después de pagar en Wompi: la misma desde
 * donde llamó, si está permitida; si no, la primera de la lista.
 */
function urlDeRegreso(env: Env, origen: string | undefined): string {
  const permitidos = origenesPermitidos(env)
  const pagina = origen && permitidos.includes(origen) ? origen : (permitidos[0] ?? '')
  return `${pagina}/pago`
}

// Las fechas llegan como AAAA-MM-DD; comparadas como texto quedan en orden.
const salidaDespuesDeLlegada = (d: { llegada: string; salida: string }) => d.salida > d.llegada
const errorFechas = { message: 'La salida debe ser después de la llegada.', path: ['salida'] }

const estadia = {
  llegada: z.iso.date('Revisa la fecha de llegada.'),
  salida: z.iso.date('Revisa la fecha de salida.'),
  huespedes: z.number().int().min(1).max(6, 'Máximo 6 huéspedes por cabaña.'),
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
    cabanaId: z.number('Escoge una cabaña.').int().positive(),
    nombre: z.string().trim().min(2, 'Escribe tu nombre.').max(120),
    telefono: z
      .string()
      .trim()
      .transform(normalizarTelefono)
      .refine((t) => /^\+\d{10,15}$/.test(t), 'Revisa el número de celular.'),
    correo: z.email('Revisa el correo.'),
    // Ley 1581 de 2012: sin autorización no se guardan los datos.
    aceptaDatos: z.literal(true, 'Para reservar tienes que autorizar el uso de tus datos.'),
    aceptaPolitica: z.literal(true, 'Para reservar tienes que aceptar la política de cancelación.'),
  })
  .refine(salidaDespuesDeLlegada, errorFechas)

publicas.post('/cotizar', zValidator('json', cotizacion), async (c) => {
  const resultado = await consultarEstadia(supabaseServidor(c.env), c.req.valid('json'))
  if ('error' in resultado) return c.json({ error: resultado.error }, resultado.status)
  const { estadia: cotizada } = resultado
  return c.json({ ...cotizada, politicaCancelacion: textoPolitica(POLITICA, cotizada.anticipo) })
})

publicas.post(
  '/reservas',
  zValidator('json', reserva, (r, c) => {
    if (!r.success) return c.json({ error: primerError(r.error) }, 400)
  }),
  async (c) => {
    const datos = c.req.valid('json')
    if (!wompiConfigurado(c.env)) return c.json({ error: SIN_WOMPI }, 503)
    const supabase = supabaseServidor(c.env)

    // El precio se calcula otra vez aquí: nunca se usa el que manda la página.
    // consultarEstadia también vence los apartados viejos, para que no estorben.
    const consulta = await consultarEstadia(supabase, datos)
    if ('error' in consulta) return c.json({ error: consulta.error }, consulta.status)
    const { estadia: precio } = consulta
    const ocupada = { error: 'Esa cabaña se acaba de ocupar en esas fechas. Escoge otra.' }
    if (precio.cabanasLibres.length === 0) return c.json(ocupada, 409)

    // Por si entró una reserva de otro canal que Smoobu todavía no ha avisado.
    // Si Smoobu no contesta, se sigue con lo que dice nuestra base de datos.
    if (smoobuConfigurado(c.env)) {
      const libre = await sigueLibreEnSmoobu(c.env, supabase, datos).catch((error: unknown) => {
        console.error('No se pudo revisar la disponibilidad en Smoobu', error)
        return true
      })
      if (!libre) return c.json(ocupada, 409)
    }

    const apartada = await apartarReserva(supabase, {
      cabanaId: datos.cabanaId,
      llegada: datos.llegada,
      salida: datos.salida,
      huespedes: datos.huespedes,
      total: precio.total,
      anticipo: precio.anticipo,
      nombre: datos.nombre,
      telefono: datos.telefono,
      correo: datos.correo,
      politica: { ...POLITICA, texto: textoPolitica(POLITICA, precio.anticipo) },
    })
    if (!apartada) return c.json(ocupada, 409)

    const urlPago = await enlaceParaReserva(c.env, apartada, urlDeRegreso(c.env, c.req.header('Origin')))
    return c.json({ reserva: resumenPublico(apartada), urlPago }, 201)
  },
)

/** Si un pago no pasó, se ofrece otro intento solo si quedan al menos 2 minutos. */
const MINIMO_PARA_REINTENTAR_MS = 2 * 60_000

// El huésped vuelve de Wompi a /pago?id=<transacción> y la página pregunta aquí.
// Así se confirma la reserva aunque el aviso de Wompi no haya llegado (por
// ejemplo, en local, donde Wompi no puede avisarle a la API).
publicas.get('/pagos/:transaccion', async (c) => {
  if (!wompiConfigurado(c.env)) return c.json({ error: SIN_WOMPI }, 503)
  const id = c.req.param('transaccion')
  if (!/^[\w-]{5,64}$/.test(id)) return c.json({ error: 'No encontramos ese pago.' }, 404)

  const tx = await consultarTransaccion(c.env, id)
  if (!tx) return c.json({ error: 'No encontramos ese pago.' }, 404)

  const { reserva: r, problema } = await aplicarPago(c.env, supabaseServidor(c.env), tx)
  if (problema) console.error(problema)
  if (!r) return c.json({ error: 'Ese pago no corresponde a ninguna reserva.' }, 404)

  const rechazado = tx.status === 'DECLINED' || tx.status === 'VOIDED' || tx.status === 'ERROR'
  const puedeReintentar =
    rechazado && r.estado === 'apartada' && tiempoParaPagar(r) > MINIMO_PARA_REINTENTAR_MS

  return c.json({
    estadoPago: tx.status,
    reserva: resumenPublico(r),
    urlPago: puedeReintentar
      ? await enlaceParaReserva(c.env, r, urlDeRegreso(c.env, c.req.header('Origin')))
      : null,
    requiereRevision: problema !== null,
  })
})

// El huésped abre /devolucion?e=<enlace> para decir a qué cuenta se le devuelve
// y ver cómo va. El enlace es un código imposible de adivinar, distinto en cada
// devolución, y se lo manda el anfitrión desde el panel.
const enlace = z.object({ enlace: z.uuid() })
const ENLACE_MALO = { error: 'Este enlace no es válido. Pídele uno nuevo a las cabañas.' }

publicas.get(
  '/devoluciones/:enlace',
  zValidator('param', enlace, (r, c) => {
    if (!r.success) return c.json(ENLACE_MALO, 404)
  }),
  async (c) => {
    const supabase = supabaseServidor(c.env)
    await revisarGiros(c.env, supabase)
    const { data, error } = await supabase
      .from('devoluciones')
      .select(
        `estado, valor, pagado, limite, destino, hecha_en, ultimo_error, pago_id, huesped_confirma,
         resuelta_en, reservas ( codigo )`,
      )
      .eq('enlace', c.req.valid('param').enlace)
      .maybeSingle()
    if (error) throw new Error(`No se pudo leer la devolución: ${error.message}`)
    if (!data) return c.json(ENLACE_MALO, 404)

    const cuenta = destino.safeParse(data.destino)
    return c.json({
      codigo: (data.reservas as unknown as { codigo: string } | null)?.codigo ?? null,
      estado: data.estado,
      valor: data.valor,
      pagado: data.pagado,
      limite: data.limite,
      hechaEn: data.hecha_en,
      simulada: esSimulado(data.pago_id),
      confirma: data.huesped_confirma,
      resuelta: data.resuelta_en !== null,
      // La cuenta nunca se devuelve completa, por si alguien más tiene el enlace.
      cuenta: cuenta.success ? cuentaCorta(cuenta.data) : null,
      // Solo si hay que escribir otra cuenta. Lo demás es asunto del anfitrión.
      problema: cuenta.success ? null : data.ultimo_error,
      bancos: BANCOS,
    })
  },
)

publicas.post(
  '/devoluciones/:enlace/cuenta',
  zValidator('param', enlace, (r, c) => {
    if (!r.success) return c.json(ENLACE_MALO, 404)
  }),
  zValidator('json', destino, (r, c) => {
    if (!r.success) return c.json({ error: primerError(r.error) }, 400)
  }),
  async (c) => {
    const r = await guardarDestino(
      supabaseServidor(c.env),
      c.req.valid('param').enlace,
      c.req.valid('json'),
    )
    return 'error' in r ? c.json({ error: r.error }, 409) : c.json(r)
  },
)

publicas.post(
  '/devoluciones/:enlace/confirmar',
  zValidator('param', enlace, (r, c) => {
    if (!r.success) return c.json(ENLACE_MALO, 404)
  }),
  zValidator('json', z.object({ llego: z.boolean() }), (r, c) => {
    if (!r.success) return c.json({ error: 'Dinos si te llegó o no.' }, 400)
  }),
  async (c) => {
    const r = await confirmarLlegada(
      supabaseServidor(c.env),
      c.req.valid('param').enlace,
      c.req.valid('json').llego,
    )
    return 'error' in r ? c.json({ error: r.error }, 409) : c.json(r)
  },
)
