import { zValidator } from '@hono/zod-validator'
import { Hono } from 'hono'
import { z } from 'zod'
import { POLITICA, textoPolitica } from '../lib/devoluciones.ts'
import { consultarEstadia } from '../lib/estadias.ts'
import { hoyEnColombia } from '../lib/fechas.ts'
import {
  BANCOS,
  confirmarLlegada,
  cuentaCorta,
  destino,
  esSimulado,
  guardarDestino,
  revisarGiros,
} from '../lib/giros.ts'
import { buscarConContacto, datosDeBusqueda, devolucionDe, siCancelaHoy } from '../lib/mi-reserva.ts'
import {
  datosRegistro,
  enlaceDeRegistro,
  errorDelRegistro,
  guardarRegistro,
  porQueNoSeRegistra,
  vistaDelRegistro,
} from '../lib/registro.ts'
import {
  aplicarPago,
  buscarReserva,
  codigoDeEnlaceCorto,
  enlaceCorto,
  enlaceParaReserva,
  reservarDirecta,
  resumenPublico,
  tiempoParaPagar,
  type Reserva,
} from '../lib/reservas.ts'
import { supabaseServidor } from '../lib/supabase.ts'
import { datosHuesped, errorFechas, estadia, salidaDespuesDeLlegada } from '../lib/validacion.ts'
import { consultarTransaccion, wompiConfigurado } from '../lib/wompi.ts'
import { corsPagina, origenesPermitidos, primerError } from './comun.ts'

export const publicas = new Hono<{ Bindings: Env }>()

publicas.use('/cotizar', corsPagina)
publicas.use('/reservas', corsPagina)
publicas.use('/pagos/*', corsPagina)
publicas.use('/pagar/*', corsPagina)
publicas.use('/devoluciones/*', corsPagina)
publicas.use('/registro/*', corsPagina)
publicas.use('/mi-reserva', corsPagina)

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
    ...datosHuesped,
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
    const r = await reservarDirecta(c.env, supabase, { ...datos, canal: 'web' })
    if ('error' in r) return c.json({ error: r.error }, r.status)

    const urlPago = await enlaceParaReserva(c.env, r.reserva, urlDeRegreso(c.env, c.req.header('Origin')))
    return c.json({ reserva: resumenPublico(r.reserva), urlPago }, 201)
  },
)

/** Lo que va en /registro?r=, si la reserva ya está pagada y confirmada. */
const registroDe = (env: Env, r: Reserva) =>
  r.estado === 'confirmada' ? enlaceDeRegistro(env, r.codigo) : Promise.resolve(null)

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
    registro: await registroDe(c.env, r),
  })
})

// El bot no manda el enlace de Wompi, que es larguísimo y lleva el nombre, el
// correo y el celular del huésped, sino /pagar?r=<enlace corto> en la página. La
// página pregunta aquí y recibe un enlace de Wompi nuevo, si todavía hay tiempo.
const ENLACE_DE_PAGO_MALO = { error: 'Este enlace de pago no es válido. Pide uno nuevo por el chat.' }

publicas.get('/pagar/:enlace', async (c) => {
  if (!wompiConfigurado(c.env)) return c.json({ error: SIN_WOMPI }, 503)
  const codigo = await codigoDeEnlaceCorto(c.env, c.req.param('enlace'))
  if (!codigo) return c.json(ENLACE_DE_PAGO_MALO, 404)
  const r = await buscarReserva(supabaseServidor(c.env), codigo)
  if (!r) return c.json(ENLACE_DE_PAGO_MALO, 404)

  const puedePagar = r.estado === 'apartada' && tiempoParaPagar(r) > MINIMO_PARA_REINTENTAR_MS
  return c.json({
    reserva: resumenPublico(r),
    urlPago: puedePagar
      ? await enlaceParaReserva(c.env, r, urlDeRegreso(c.env, c.req.header('Origin')))
      : null,
    registro: await registroDe(c.env, r),
  })
})

// El huésped abre /registro?r=<enlace> para llenar los datos de los que vienen,
// que pide la TRA. El enlace lleva el código de la reserva y una firma, como el
// de pago, y le llega por el chat y en la página del pago.
const REGISTRO_MALO = { error: 'Este enlace de registro no es válido. Pídelo de nuevo por el chat.' }

async function reservaDelRegistro(env: Env, enlace: string): Promise<Reserva | null> {
  const codigo = await codigoDeEnlaceCorto(env, enlace, 'registro')
  return codigo ? buscarReserva(supabaseServidor(env), codigo) : null
}

publicas.get('/registro/:enlace', async (c) => {
  const r = await reservaDelRegistro(c.env, c.req.param('enlace'))
  if (!r) return c.json(REGISTRO_MALO, 404)
  return c.json(await vistaDelRegistro(supabaseServidor(c.env), r))
})

publicas.post(
  '/registro/:enlace',
  zValidator('json', datosRegistro, (r, c) => {
    if (!r.success) return c.json({ error: errorDelRegistro(r.error) }, 400)
  }),
  async (c) => {
    const r = await reservaDelRegistro(c.env, c.req.param('enlace'))
    if (!r) return c.json(REGISTRO_MALO, 404)
    const cerrado = porQueNoSeRegistra(r)
    if (cerrado) return c.json({ error: cerrado }, 409)
    const datos = c.req.valid('json')
    if (datos.huespedes.length > r.huespedes) {
      return c.json(
        { error: `Tu reserva es para ${r.huespedes} ${r.huespedes === 1 ? 'persona' : 'personas'}. Quita a quien sobra.` },
        400,
      )
    }

    const supabase = supabaseServidor(c.env)
    const problema = await guardarRegistro(supabase, r.id, datos)
    if (problema) return c.json({ error: problema }, 409)
    const guardada = await buscarReserva(supabase, r.codigo)
    return c.json(await vistaDelRegistro(supabase, guardada ?? r))
  },
)

// El huésped busca su reserva en /mi-reserva con el código y el celular o correo con
// que reservó. Va por POST para que esos datos no queden en ninguna dirección. No
// cancela nada: dice cuánto se devolvería, y la cancelación la hace una persona.
const NO_ESTA = { error: 'No encontramos una reserva con esos datos.' }

publicas.post(
  '/mi-reserva',
  zValidator('json', datosDeBusqueda, (r, c) => {
    if (!r.success) return c.json(NO_ESTA, 404)
  }),
  async (c) => {
    const { codigo, contacto } = c.req.valid('json')
    const supabase = supabaseServidor(c.env)
    const r = await buscarConContacto(supabase, codigo, contacto)
    if (!r) return c.json(NO_ESTA, 404)

    const puedePagar = r.estado === 'apartada' && tiempoParaPagar(r) > MINIMO_PARA_REINTENTAR_MS
    // Si ya se fue, el registro está cerrado: no se ofrece.
    const yaSeFue = r.salida < hoyEnColombia()
    const [pagar, registro, cancelacion, devolucion] = await Promise.all([
      puedePagar ? enlaceCorto(c.env, r.codigo) : null,
      yaSeFue ? null : registroDe(c.env, r),
      siCancelaHoy(supabase, r),
      devolucionDe(supabase, r),
    ])
    return c.json({ reserva: resumenPublico(r), pagar, registro, siCancelaHoy: cancelacion, devolucion })
  },
)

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
