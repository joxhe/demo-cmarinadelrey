// Recibe los avisos de Chatwoot y responde los chats que tiene el bot.
//
// Chatwoot espera máximo 5 segundos: si la API no contesta, le pasa el chat a una
// persona. Por eso el mensaje se guarda de una vez y se responde después, desde una
// cola de Cloudflare: lo que se deja andando al contestar un aviso se corta a los 30
// segundos, y la IA a veces se demora más.

import { z } from 'zod'
import {
  idDeConversacion,
  loTieneElBot,
  mandarConBotones,
  mandarMensaje,
  mandarNota,
  mostrarEscribiendo,
  pasarAlEquipo,
} from '../lib/chatwoot.ts'
import { reservasDelChat, type Canal } from '../lib/reservas.ts'
import { supabaseServidor, type ClienteSupabase } from '../lib/supabase.ts'
import { conversar, type Memoria, type Persona, type Respuesta } from './conversar.ts'
import { estadoEnTexto, type Traspaso } from './herramientas.ts'

export const botConfigurado = (env: Env) => Boolean(env.CHATWOOT_BOT_TOKEN)

/** Lo que se espera antes de responder, por si el huésped sigue escribiendo. */
const ESPERA_MS = 2000
/** Si el proceso que responde se cae, otro puede seguir después de este tiempo. */
const SEGUNDOS_OCUPADA = 120
/** Tope de mensajes de un huésped en 24 horas. De ahí en adelante lo atiende una persona. */
const MENSAJES_POR_DIA = 80
/** Si el chat estuvo quieto este rato, el bot vuelve a saludar y a dar la bienvenida. */
const MINUTOS_PARA_SALUDAR_OTRA_VEZ = 30
const LARGO_MAXIMO = 2000

// ---------------------------------------------------------------------------
// Recibir
// ---------------------------------------------------------------------------

const chatDelAviso = z.object({
  id: z.number().int(),
  status: z.string(),
  channel: z.string().nullish(),
  meta: z
    .object({
      sender: z
        .object({
          name: z.string().nullish(),
          phone_number: z.string().nullish(),
          email: z.string().nullish(),
        })
        .nullish(),
    })
    .nullish(),
})

/** Lo que interesa de un aviso "message_created" de Chatwoot. */
const avisoMensaje = z.object({
  event: z.literal('message_created'),
  id: z.number().int(),
  content: z.string().nullish(),
  message_type: z.string(),
  private: z.boolean().nullish(),
  sender: z.object({ type: z.string().nullish() }).nullish(),
  attachments: z.array(z.object({ file_type: z.string().nullish() })).nullish(),
  account: z.object({ id: z.number().int() }),
  conversation: chatDelAviso,
})
type AvisoMensaje = z.infer<typeof avisoMensaje>

/**
 * En la página, tocar un botón del bot no manda un mensaje: cambia el del bot y
 * Chatwoot avisa con "message_updated", con lo que se escogió en `submitted_values`.
 * (En WhatsApp sí llega como mensaje del huésped, con el texto del botón.)
 */
const avisoBoton = z.object({
  event: z.literal('message_updated'),
  id: z.number().int(),
  message_type: z.literal('outgoing'),
  content_type: z.literal('input_select'),
  content_attributes: z.object({
    submitted_values: z
      .array(z.object({ title: z.string().nullish(), value: z.string().nullish() }))
      .min(1),
  }),
  account: z.object({ id: z.number().int() }),
  conversation: chatDelAviso,
})

/**
 * Lee un aviso de Chatwoot. Un botón tocado en la página se vuelve un mensaje del
 * huésped con el texto del botón. Los demás avisos (chat abierto, resuelto,
 * cambios de estado de un mensaje) dan null.
 */
export function leerAviso(cuerpo: unknown): AvisoMensaje | null {
  const mensaje = avisoMensaje.safeParse(cuerpo)
  if (mensaje.success) return mensaje.data
  const boton = avisoBoton.safeParse(cuerpo)
  if (!boton.success) return null
  const [escogido] = boton.data.content_attributes.submitted_values
  return {
    event: 'message_created',
    // El mensaje del bot no se guarda, así que su id queda libre. Si Chatwoot
    // repite el aviso, la respuesta no se guarda dos veces.
    id: boton.data.id,
    content: escogido.title ?? escogido.value,
    message_type: 'incoming',
    account: boton.data.account,
    conversation: boton.data.conversation,
  }
}

const CANALES: Record<string, Canal> = {
  'Channel::Whatsapp': 'whatsapp',
  'Channel::Instagram': 'instagram',
  'Channel::FacebookPage': 'facebook',
}

const ADJUNTOS: Record<string, string> = {
  audio: 'un audio',
  image: 'una imagen',
  video: 'un video',
  location: 'una ubicación',
}

function textoDe({ content, attachments }: AvisoMensaje): string {
  const adjuntos = (attachments ?? []).map((a) => ADJUNTOS[a.file_type ?? ''] ?? 'un archivo')
  return [
    content?.trim().slice(0, LARGO_MAXIMO),
    // El bot solo lee texto.
    adjuntos.length && `[Mandó ${adjuntos.join(' y ')}, que no puedes abrir.]`,
  ]
    .filter(Boolean)
    .join('\n')
}

/** En la página, Chatwoot le inventa un nombre a quien no ha dicho el suyo. */
function personaDe(aviso: AvisoMensaje, canal: Canal): Persona {
  const quien = aviso.conversation.meta?.sender
  return {
    nombre: canal === 'web' && !quien?.email ? null : quien?.name,
    celular: quien?.phone_number,
    correo: quien?.email,
  }
}

/** Guarda el mensaje. Devuelve la conversación si le toca responder al bot; si no, null. */
export async function recibirMensaje(
  supabase: ClienteSupabase,
  aviso: AvisoMensaje,
): Promise<string | null> {
  const delHuesped = aviso.message_type === 'incoming'
  // Lo que responde el equipo se guarda para que el bot lo sepa si le devuelven el chat.
  const delEquipo = aviso.message_type === 'outgoing' && aviso.sender?.type === 'user'
  const texto = textoDe(aviso)
  if (aviso.private || !texto || (!delHuesped && !delEquipo)) return null

  const { conversation: chat } = aviso
  const id = idDeConversacion(aviso.account.id, chat.id)
  const canal = CANALES[chat.channel ?? ''] ?? 'web'
  const conversacion = await supabase.from('conversaciones').upsert({
    id,
    canal,
    persona: personaDe(aviso, canal),
    actualizada_en: new Date().toISOString(),
  })
  if (conversacion.error) {
    throw new Error(`No se pudo guardar la conversación ${id}: ${conversacion.error.message}`)
  }
  // Chatwoot puede repetir un aviso: el que ya está guardado no se toca.
  const mensaje = await supabase.from('conversaciones_mensajes').upsert(
    {
      id: String(aviso.id),
      conversacion_id: id,
      de: delHuesped ? 'huesped' : 'persona',
      texto,
    },
    { ignoreDuplicates: true },
  )
  if (mensaje.error) {
    throw new Error(`No se pudo guardar el mensaje ${aviso.id}: ${mensaje.error.message}`)
  }
  return delHuesped && chat.status === 'pending' ? id : null
}

// ---------------------------------------------------------------------------
// Responder
// ---------------------------------------------------------------------------

type Pendiente = {
  id: string
  orden: number
  de: 'huesped' | 'persona' | 'sistema'
  texto: string
  creado_en: string
}

async function leerPendientes(supabase: ClienteSupabase, id: string): Promise<Pendiente[]> {
  const { data, error } = await supabase
    .from('conversaciones_mensajes')
    .select('id, orden, de, texto, creado_en')
    .eq('conversacion_id', id)
    .eq('atendido', false)
    .order('orden')
  if (error) throw new Error(`No se pudieron leer los mensajes de ${id}: ${error.message}`)
  return data as Pendiente[]
}

/** Responde lo que esté pendiente. Si otro proceso ya está en eso, no hace nada. */
export async function atender(env: Env, supabase: ClienteSupabase, id: string): Promise<void> {
  let seguir = true
  // Se repite por si el huésped escribió mientras se le respondía.
  while (seguir) {
    const tomada = await supabase.rpc('tomar_conversacion', {
      p_id: id,
      p_segundos: SEGUNDOS_OCUPADA,
    })
    if (tomada.error) {
      throw new Error(`No se pudo tomar la conversación ${id}: ${tomada.error.message}`)
    }
    if (!tomada.data) return
    try {
      await new Promise((listo) => setTimeout(listo, ESPERA_MS))
      seguir = await responderPendientes(env, supabase, id)
    } finally {
      await supabase.from('conversaciones').update({ ocupada_hasta: null }).eq('id', id)
    }
    // Se mira después de soltarla: quien escribió antes la encontró ocupada.
    seguir &&= (await leerPendientes(supabase, id)).some((m) => m.de === 'huesped')
  }
}

/** Devuelve false si el chat ya no es del bot. */
async function responderPendientes(
  env: Env,
  supabase: ClienteSupabase,
  id: string,
): Promise<boolean> {
  const pendientes = await leerPendientes(supabase, id)
  const delHuesped = pendientes.filter((m) => m.de === 'huesped')
  if (delHuesped.length === 0 || !(await loTieneElBot(env, id))) return false

  if (await escribioDemasiado(supabase, id)) {
    await entregar(env, supabase, id, {
      motivo: `El huésped pasó de ${MENSAJES_POR_DIA} mensajes en un día`,
      resumen: 'El bot dejó de responder para no gastar de más. Revisa la conversación.',
    })
    return false
  }

  const { data, error } = await supabase
    .from('conversaciones')
    .select('canal, persona, historial, borrador')
    .eq('id', id)
    .single()
  if (error) throw new Error(`No se pudo leer la conversación ${id}: ${error.message}`)
  const { canal, persona, ...memoria } = data as Memoria & { canal: Canal; persona: Persona }

  await mostrarEscribiendo(env, id, true)
  let r: Respuesta
  try {
    r = await conversar({
      env,
      supabase,
      canal,
      conversacionId: id,
      persona,
      memoria,
      texto: delHuesped.map((m) => m.texto).join('\n'),
      novedades: [
        ...(await siVuelve(supabase, id, delHuesped[0])),
        ...pendientes.flatMap((m) => {
          if (m.de === 'huesped') return []
          return m.de === 'persona' ? `Una persona del equipo le escribió: "${m.texto}"` : m.texto
        }),
      ],
    })
    if (r.botones) await mandarConBotones(env, id, r.mensaje, r.botones)
    else await mandarMensaje(env, id, r.mensaje)
  } finally {
    await mostrarEscribiendo(env, id, false)
  }
  // Se guarda después de mandar: si algo se cae antes, se vuelve a intentar.
  await guardarTurno(supabase, id, r.memoria, pendientes)

  if (r.nota) {
    try {
      await mandarNota(env, id, r.nota)
    } catch (error) {
      // Lo que pasó ya está en el panel. La nota solo avisa.
      console.error(`No se pudo dejar la nota en ${id}`, error)
    }
  }
  if (r.pasar) await entregar(env, supabase, id, r.pasar)
  return !r.pasar
}

/**
 * Si antes de este mensaje el chat estuvo quieto un rato, el aviso para que el
 * bot salude otra vez. Cuenta cualquier mensaje anterior: del huésped, del
 * equipo o del sistema (como el aviso del pago).
 */
async function siVuelve(supabase: ClienteSupabase, id: string, primero: Pendiente): Promise<string[]> {
  const { data, error } = await supabase
    .from('conversaciones_mensajes')
    .select('creado_en')
    .eq('conversacion_id', id)
    .lt('orden', primero.orden)
    .order('orden', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(`No se pudo leer el último mensaje de ${id}: ${error.message}`)
  if (!data) return []
  const minutos = Math.floor((Date.parse(primero.creado_en) - Date.parse(data.creado_en)) / 60_000)
  if (minutos < MINUTOS_PARA_SALUDAR_OTRA_VEZ) return []
  return [
    `El huésped vuelve a escribir después de ${cuantoTiempo(minutos)} sin hablar. Salúdalo otra vez, dale la bienvenida a Cabañas Marina del Rey y recuérdale que eres el asistente virtual, en una frase corta. Después responde lo que dice.`,
  ]
}

/** 45 → "45 minutos", 150 → "2 horas", 3000 → "2 días". */
function cuantoTiempo(minutos: number): string {
  const [n, unidad] =
    minutos < 60
      ? [minutos, 'minuto']
      : minutos < 1440
        ? [Math.floor(minutos / 60), 'hora']
        : [Math.floor(minutos / 1440), 'día']
  return `${n} ${unidad}${n === 1 ? '' : 's'}`
}

async function guardarTurno(
  supabase: ClienteSupabase,
  id: string,
  memoria: Memoria,
  atendidos: Pendiente[],
): Promise<void> {
  const conversacion = await supabase
    .from('conversaciones')
    .update({ ...memoria, actualizada_en: new Date().toISOString() })
    .eq('id', id)
  const mensajes = await supabase
    .from('conversaciones_mensajes')
    .update({ atendido: true })
    .in(
      'id',
      atendidos.map((m) => m.id),
    )
  const error = conversacion.error ?? mensajes.error
  if (error) throw new Error(`No se pudo guardar el turno de ${id}: ${error.message}`)
}

/** Le pasa el chat al equipo, con una nota que el huésped no ve. */
async function entregar(
  env: Env,
  supabase: ClienteSupabase,
  id: string,
  { motivo, resumen }: Traspaso,
): Promise<void> {
  try {
    // El resumen lo escribe la IA y puede equivocarse. Lo de las reservas sale de la base.
    const reservas = (await reservasDelChat(supabase, id)).map(
      (r) => `- ${r.codigo}, ${r.cabanas?.nombre}: ${estadoEnTexto(r)}`,
    )
    const partes = [
      `El bot pasó este chat.\nMotivo: ${motivo}`,
      resumen,
      `Reservas de este chat, según el sistema:\n${reservas.join('\n') || '- Ninguna'}`,
    ]
    await mandarNota(env, id, partes.join('\n\n'))
  } catch (error) {
    // La nota ayuda, pero lo que no puede faltar es que el chat le llegue a alguien.
    console.error(`No se pudo dejar la nota en ${id}`, error)
  }
  await pasarAlEquipo(env, id)
}

async function escribioDemasiado(supabase: ClienteSupabase, id: string): Promise<boolean> {
  const ayer = new Date(Date.now() - 86_400_000).toISOString()
  const { count, error } = await supabase
    .from('conversaciones_mensajes')
    .select('id', { count: 'exact', head: true })
    .eq('conversacion_id', id)
    .eq('de', 'huesped')
    .gte('creado_en', ayer)
  if (error) throw new Error(`No se pudieron contar los mensajes de ${id}: ${error.message}`)
  return (count ?? 0) > MENSAJES_POR_DIA
}

/** Lo que llega por la cola: el id de cada chat que tiene mensajes nuevos. */
export async function atenderCola(cola: MessageBatch<string>, env: Env): Promise<void> {
  const supabase = supabaseServidor(env)
  for (const { body: id } of cola.messages) {
    try {
      await atender(env, supabase, id)
    } catch (error) {
      console.error(`No se pudo responder el chat ${id}`, error)
      // La cola lo vuelve a entregar. Si tampoco sale, queda la tarea de cada minuto.
      throw error
    }
  }
}

// ---------------------------------------------------------------------------
// Retomar
// ---------------------------------------------------------------------------

/**
 * Responde los chats que se quedaron esperando porque algo se cayó a mitad de
 * camino y la cola no pudo. La llama la tarea de cada minuto.
 */
export async function retomarChats(env: Env, supabase: ClienteSupabase): Promise<void> {
  if (!botConfigurado(env)) return
  const haceMinutos = (m: number) => new Date(Date.now() - m * 60_000).toISOString()
  const { data, error } = await supabase
    .from('conversaciones_mensajes')
    .select('conversacion_id')
    .eq('de', 'huesped')
    .eq('atendido', false)
    .gte('creado_en', haceMinutos(10))
    .lte('creado_en', haceMinutos(1))
    .limit(20)
  if (error) throw new Error(`No se pudieron buscar chats sin responder: ${error.message}`)

  // Pocos por vuelta, para no pasar del tope de consultas de Cloudflare.
  const chats = [...new Set(data.map((m) => m.conversacion_id as string))].slice(0, 2)
  for (const id of chats) await atender(env, supabase, id)
}
