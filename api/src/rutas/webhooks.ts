import { Hono } from 'hono'
import type { MiddlewareHandler } from 'hono'
import { z } from 'zod'
import { atender, avisoMensaje, botConfigurado, recibirMensaje } from '../bot/atender.ts'
import { conversar, type Memoria } from '../bot/conversar.ts'
import { MODELOS } from '../bot/modelo.ts'
import { aplicarPago } from '../lib/reservas.ts'
import { smoobuConfigurado } from '../lib/smoobu.ts'
import { sincronizarConSmoobu, traerReserva } from '../lib/sincronizacion.ts'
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

const avisoSmoobu = z.object({ action: z.string(), data: z.unknown() })
const datosDeReserva = z.object({ id: z.number().int() })

/** Los avisos que mueven el calendario. Smoobu también avisa de tarifas y mensajes. */
const AVISOS_DE_RESERVA = [
  'newReservation',
  'updateReservation',
  'cancelReservation',
  'deleteReservation',
]

// Los avisos de Smoobu no traen firma. Por eso del aviso solo se usa el id: la
// reserva se le pregunta a Smoobu, y lo que conteste es lo que se guarda.
webhooks.post('/smoobu', exigirToken, async (c) => {
  if (!smoobuConfigurado(c.env)) return c.json({ error: 'sin configurar' }, 503)
  const aviso = avisoSmoobu.safeParse(await c.req.json().catch(() => null))
  if (!aviso.success) return c.json({ error: 'aviso inválido' }, 400)
  const tipo = aviso.data.action
  if (!AVISOS_DE_RESERVA.includes(tipo)) return c.json({ ok: true })
  const datos = datosDeReserva.safeParse(aviso.data.data)
  if (!datos.success) return c.json({ error: 'aviso inválido' }, 400)
  const { id } = datos.data

  const supabase = supabaseServidor(c.env)
  let problema: string | null = null
  let procesado = true
  try {
    problema = (await traerReserva(c.env, supabase, id)).problema
  } catch (error) {
    // La tarea de cada 15 minutos corrige lo que no se haya podido guardar aquí.
    procesado = false
    problema = error instanceof Error ? error.message : String(error)
  }
  if (problema) console.error(problema)

  // Se registra solo el id, sin los datos personales que trae el aviso.
  const registro = await supabase
    .from('eventos')
    .insert({ origen: 'smoobu', tipo, datos: { reserva: id }, procesado, error: problema })
  if (registro.error) console.error('No se pudo registrar el aviso de Smoobu', registro.error)

  return c.json({ ok: procesado }, procesado ? 200 : 500)
})

// Compara todo con Smoobu ya mismo, sin esperar la tarea de cada 15 minutos.
// Se llama con pruebas/sincronizar.ts.
webhooks.post('/smoobu/sincronizar', exigirToken, async (c) => {
  if (!smoobuConfigurado(c.env)) return c.json({ error: 'Faltan las llaves de Smoobu en la API.' }, 503)
  return c.json(await sincronizarConSmoobu(c.env, supabaseServidor(c.env)))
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
  const { problema } = await aplicarPago(c.env, supabase, tx.data)
  if (problema) console.error(problema)
  await supabase
    .from('eventos')
    .update({ procesado: true, error: problema })
    .eq('origen', 'wompi')
    .eq('id_externo', idExterno)

  return c.json({ ok: true })
})

// Chatwoot avisa de todo lo que pasa en los chats del bot. Con cualquier respuesta
// que no sea 2xx, Chatwoot le pasa el chat a una persona.
webhooks.post('/chatwoot', exigirToken, async (c) => {
  if (!botConfigurado(c.env)) return c.json({ error: 'sin configurar' }, 503)
  const aviso = avisoMensaje.safeParse(await c.req.json().catch(() => null))
  // Los demás avisos (chat abierto, resuelto, actualizado) no interesan.
  if (!aviso.success) return c.json({ ok: true })

  const supabase = supabaseServidor(c.env)
  const id = await recibirMensaje(supabase, aviso.data)
  if (id) await c.env.CHATS.send(id)
  return c.json({ ok: true })
})

// Responde ya lo que esté pendiente en un chat y dice qué falló. Lo usa
// pruebas/chatwoot.ts.
webhooks.post('/chatwoot/responder', exigirToken, async (c) => {
  const d = z.object({ id: z.string().min(1) }).safeParse(await c.req.json().catch(() => null))
  if (!d.success) return c.json({ error: 'falta el id del chat' }, 400)
  try {
    await atender(c.env, supabaseServidor(c.env), d.data.id)
    return c.json({ ok: true })
  } catch (error) {
    console.error(`No se pudo responder el chat ${d.data.id}`, error)
    return c.json({ error: String(error) }, 500)
  }
})

const ensayo = z.object({
  texto: z.string().min(1),
  memoria: z.object({ historial: z.array(z.unknown()), borrador: z.unknown() }),
  modelo: z.enum(MODELOS).optional(),
})

// Para hablar con el bot sin Chatwoot. Lo usan pruebas/bot.ts y pruebas/examen.ts,
// que guardan la memoria.
webhooks.post('/chatwoot/ensayo', exigirToken, async (c) => {
  const d = ensayo.safeParse(await c.req.json().catch(() => null))
  if (!d.success) return c.json({ error: 'ensayo inválido' }, 400)
  const respuesta = await conversar({
    env: c.env,
    supabase: supabaseServidor(c.env),
    canal: 'web',
    conversacionId: null,
    persona: {},
    memoria: d.data.memoria as Memoria,
    texto: d.data.texto,
    novedades: [],
    modelo: d.data.modelo,
  })
  return c.json(respuesta)
})
