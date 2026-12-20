// Dice por qué el bot no contesta: revisa cada paso entre Chatwoot y la API
// publicada. Se corre desde la carpeta api:
//
//   node --env-file=.dev.vars pruebas/chatwoot.ts
//        solo mira, no cambia nada
//
//   node --env-file=.dev.vars pruebas/chatwoot.ts responder
//        además prueba la IA publicada y le pide al bot que responda el último chat
//
// Para otra cuenta de Chatwoot se pone su número al final. Es el que sale en la
// dirección: app.chatwoot.com/app/accounts/<número>/...

import { z } from 'zod'
import { supabaseServidor } from '../src/lib/supabase.ts'

const API = process.env.API_URL ?? 'https://cmarinadelrey-api.joxhe.workers.dev'
const CUENTA = process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? '203626'
const RESPONDER = process.argv.includes('responder')
/** El bot no puede pedir la lista de chats, así que se buscan por número. */
const CHATS = 15
const ESPERA_MAXIMA_MS = 120_000

const ESTADOS: Record<string, string> = {
  open: 'Abierto',
  pending: 'Pendiente',
  resolved: 'Resuelto',
  snoozed: 'Pospuesto',
}

const chatDeChatwoot = z.object({
  id: z.number(),
  status: z.string(),
  messages: z.array(z.object({ content: z.string().nullish() })).nullish(),
})

function variable(nombre: string): string {
  const valor = process.env[nombre]
  if (!valor) throw new Error(`Falta ${nombre} en .dev.vars`)
  return valor
}

const pedirALaApi = (ruta: string, cuerpo: object) =>
  fetch(`${API}${ruta}?token=${encodeURIComponent(variable('WEBHOOK_TOKEN'))}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(ESPERA_MAXIMA_MS),
  })

/** Hace el pedido y cuenta cómo le fue y cuánto se demoró. */
async function cronometrar(ruta: string, cuerpo: object): Promise<string> {
  const inicio = Date.now()
  const segundos = () => `${Math.round((Date.now() - inicio) / 1000)} s`
  try {
    const r = await pedirALaApi(ruta, cuerpo)
    const texto = await r.text()
    return r.ok ? `bien, en ${segundos()}` : `falló a los ${segundos()}. ${r.status}: ${texto.slice(0, 500)}`
  } catch (error) {
    return `no terminó en ${segundos()}. ${String(error)}`
  }
}

/** Null si la API publicada está lista para recibir avisos; si no, qué hacer. */
async function revisarApi(): Promise<string | null> {
  // Un aviso vacío: la API lo recibe y no hace nada.
  const r = await pedirALaApi('/webhooks/chatwoot', {})
  if (r.ok) return null
  if (r.status === 401) return 'El WEBHOOK_TOKEN publicado no es el de .dev.vars. Publica la API otra vez.'
  if (r.status === 503) return 'La API se publicó sin CHATWOOT_BOT_TOKEN. Publícala otra vez.'
  return `La API publicada respondió ${r.status}.`
}

/** Los chats de la cuenta, o null si Chatwoot no acepta el token del bot. */
async function traerChats() {
  const token = variable('CHATWOOT_BOT_TOKEN')
  const numeros = Array.from({ length: CHATS }, (_, i) => i + 1)
  const respuestas = await Promise.all(
    numeros.map((n) =>
      fetch(`https://app.chatwoot.com/api/v1/accounts/${CUENTA}/conversations/${n}`, {
        headers: { api_access_token: token },
      }),
    ),
  )
  if (respuestas.some((r) => r.status === 401)) return null
  const raro = respuestas.find((r) => !r.ok && r.status !== 404)
  if (raro) throw new Error(`Chatwoot respondió ${raro.status}. Prueba otra vez en un minuto.`)
  const existen = respuestas.filter((r) => r.ok)
  return Promise.all(existen.map(async (r) => chatDeChatwoot.parse(await r.json())))
}

/** Por chat, cuántos mensajes le han llegado a la API y cuántos faltan por responder. */
async function traerAvisos() {
  const supabase = supabaseServidor({
    SUPABASE_URL: process.env.SUPABASE_URL ?? 'https://tjdfoqprnjmlzdcsmwno.supabase.co',
    SUPABASE_SECRET_KEY: variable('SUPABASE_SECRET_KEY'),
  } as Env)
  const { data, error } = await supabase
    .from('conversaciones_mensajes')
    .select('conversacion_id, atendido')
    .like('conversacion_id', `${CUENTA}-%`)
  if (error) throw new Error(`No se pudo leer la base de datos: ${error.message}`)
  return (numero: number) => {
    const suyos = data.filter((m) => m.conversacion_id === `${CUENTA}-${numero}`)
    return { llegaron: suyos.length, sinResponder: suyos.filter((m) => !m.atendido).length }
  }
}

function explicar(estado: string, llegaron: number, sinResponder: number, fallo: boolean): string {
  // El letrero se queda en el chat después de arreglarlo: solo cuenta si no ha llegado nada.
  if (fallo && llegaron === 0) {
    return 'Chatwoot intentó avisarle al bot y la API no le contestó bien. Casi siempre es la URL del bot, en Ajustes → Bots: el token del final tiene que ser el WEBHOOK_TOKEN.'
  }
  if (llegaron === 0) {
    return 'A la API no le ha llegado ningún mensaje de este chat. O el bot no está escogido en Ajustes → Entradas → Configuración del bot, o su URL está mal en Ajustes → Bots.'
  }
  if (estado !== 'pending') {
    return 'Los mensajes sí llegan, pero el chat lo tiene el equipo. Para que conteste el bot, márcalo como Pendiente y escribe otra vez.'
  }
  return sinResponder > 0
    ? 'El mensaje llegó y el bot no ha podido responder. Para ver por qué, corre esto otra vez con "responder" al final.'
    : 'Todo en orden: el bot ya respondió lo que había.'
}

async function revisar() {
  const problema = await revisarApi()
  console.log(`1. API publicada: ${problema ?? 'bien'}`)

  const chats = await traerChats()
  console.log(
    `2. Token del bot: ${chats ? 'bien' : 'Chatwoot no lo acepta. En CHATWOOT_BOT_TOKEN va el "Token de acceso" del bot, no el secreto. Cámbialo y publica la API otra vez.'}`,
  )
  if (!chats) return

  const avisos = await traerAvisos()
  console.log('3. Chats:')
  for (const { id, status } of chats) {
    const { llegaron, sinResponder } = avisos(id)
    console.log(
      `   #${id}  ${ESTADOS[status] ?? status}  le llegaron a la API: ${llegaron}, sin responder: ${sinResponder}`,
    )
  }
  const ultimo = chats.at(-1)
  if (!ultimo) return console.log(`   No hay ninguno en la cuenta ${CUENTA}.`)
  const { llegaron, sinResponder } = avisos(ultimo.id)
  // Chatwoot deja este letrero en el chat cuando la API no le contesta bien.
  const fallo = (ultimo.messages ?? []).some((m) => m.content?.includes('error with the agent bot'))
  console.log(`\nEl último, #${ultimo.id}: ${explicar(ultimo.status, llegaron, sinResponder, fallo)}`)
  if (!RESPONDER) return

  const hola = { texto: 'Hola', memoria: { historial: [], borrador: null } }
  console.log(`\n4. La IA publicada: ${await cronometrar('/webhooks/chatwoot/ensayo', hola)}`)
  const id = `${CUENTA}-${ultimo.id}`
  console.log(`5. Responder el chat #${ultimo.id}: ${await cronometrar('/webhooks/chatwoot/responder', { id })}`)
  const quedan = (await traerAvisos())(ultimo.id).sinResponder
  console.log(`6. Mensajes que siguen sin responder: ${quedan}`)
}

try {
  await revisar()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
