// Cliente de Chatwoot, la bandeja donde el equipo ve los chats. El bot entra con
// su propio token, que solo sirve para escribir y cambiar el estado de los chats.
//
// Documentación: https://developers.chatwoot.com/

import { z } from 'zod'

const SERVIDOR = 'https://app.chatwoot.com'

/** "203626-15" → cuenta 203626, conversación 15. */
export const idDeConversacion = (cuenta: number, numero: number) => `${cuenta}-${numero}`

async function pedir(env: Env, id: string, ruta: string, cuerpo?: object): Promise<unknown> {
  const [cuenta, numero] = id.split('-')
  const respuesta = await fetch(
    `${SERVIDOR}/api/v1/accounts/${cuenta}/conversations/${numero}${ruta}`,
    {
      method: cuerpo ? 'POST' : 'GET',
      headers: { api_access_token: env.CHATWOOT_BOT_TOKEN, 'Content-Type': 'application/json' },
      body: cuerpo && JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(10_000),
    },
  )
  const texto = await respuesta.text()
  if (!respuesta.ok) {
    throw new Error(`Chatwoot respondió ${respuesta.status} en ${ruta || '/'}: ${texto.slice(0, 200)}`)
  }
  return texto ? JSON.parse(texto) : null
}

/** Le escribe al huésped. */
export const mandarMensaje = (env: Env, id: string, texto: string) =>
  pedir(env, id, '/messages', { content: texto, message_type: 'outgoing' })

/**
 * Le escribe al huésped con botones de respuesta debajo del último párrafo. Lo
 * demás va antes, en otro mensaje: WhatsApp no deja más de 1.024 letras en un
 * mensaje con botones. En WhatsApp, tocar uno llega como un mensaje del huésped;
 * en la página, como un cambio de este mensaje (ver `leerAviso` en bot/atender.ts).
 */
export async function mandarConBotones(env: Env, id: string, texto: string, botones: string[]) {
  const corte = texto.lastIndexOf('\n\n')
  if (corte !== -1) await mandarMensaje(env, id, texto.slice(0, corte))
  const pregunta = corte === -1 ? texto : texto.slice(corte + 2)
  try {
    await pedir(env, id, '/messages', {
      content: pregunta,
      message_type: 'outgoing',
      content_type: 'input_select',
      content_attributes: { items: botones.map((b) => ({ title: b, value: b })) },
    })
  } catch (error) {
    // Lo primero ya se mandó: si esto falla, se reintentaría todo y saldría repetido.
    // Sin botones, el huésped igual puede responder escribiendo.
    console.error(`Chatwoot no aceptó los botones en ${id}. Va la pregunta sin botones.`, error)
    await mandarMensaje(env, id, pregunta)
  }
}

/** Deja una nota que solo ve el equipo. */
export const mandarNota = (env: Env, id: string, texto: string) =>
  pedir(env, id, '/messages', { content: texto, message_type: 'outgoing', private: true })

/** Pasa el chat a "abierto": sale en la bandeja del equipo y el bot deja de responder. */
export const pasarAlEquipo = (env: Env, id: string) =>
  pedir(env, id, '/toggle_status', { status: 'open' })

/** Muestra "escribiendo…". Si falla no importa: es solo un adorno. */
export async function mostrarEscribiendo(env: Env, id: string, escribiendo: boolean): Promise<void> {
  await pedir(env, id, '/toggle_typing_status', { typing_status: escribiendo ? 'on' : 'off' }).catch(
    () => null,
  )
}

/** True si el chat lo tiene el bot. Chatwoot los deja en "pending" hasta que pasan a una persona. */
export async function loTieneElBot(env: Env, id: string): Promise<boolean> {
  const chat = z.object({ status: z.string() }).parse(await pedir(env, id, ''))
  return chat.status === 'pending'
}
