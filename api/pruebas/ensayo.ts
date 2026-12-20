// Le habla al bot por la API, sin Chatwoot. Lo usan bot.ts y examen.ts.

import type { Memoria, Respuesta } from '../src/bot/conversar.ts'
import type { Modelo } from '../src/bot/modelo.ts'

const API = process.env.API_URL ?? 'http://localhost:5173'

export const MEMORIA_VACIA: Memoria = { historial: [], borrador: null }

export async function ensayar(
  texto: string,
  memoria: Memoria,
  modelo?: Modelo,
): Promise<Respuesta> {
  const token = process.env.WEBHOOK_TOKEN
  if (!token) throw new Error('Falta WEBHOOK_TOKEN en api/.dev.vars')
  const respuesta = await fetch(
    `${API}/webhooks/chatwoot/ensayo?token=${encodeURIComponent(token)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texto, memoria, modelo }),
    },
  ).catch(() => {
    throw new Error(`No hay nadie en ${API}. Prende la API con "npm run dev" en la carpeta api.`)
  })
  if (!respuesta.ok) {
    throw new Error(`La API respondió ${respuesta.status}: ${(await respuesta.text()).slice(0, 300)}`)
  }
  return (await respuesta.json()) as Respuesta
}
