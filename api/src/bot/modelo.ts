// La IA que piensa las respuestas. Es de Workers AI, en la misma cuenta de
// Cloudflare: no lleva llave, y el plan gratis trae un cupo diario.

import { z } from 'zod'

/**
 * Los que se pueden usar. pruebas/examen.ts los compara. Para probar otro, tiene que
 * saber usar herramientas: https://developers.cloudflare.com/workers-ai/models/
 */
export const MODELOS = ['@cf/zai-org/glm-4.7-flash', '@cf/google/gemma-4-26b-a4b-it'] as const
export type Modelo = (typeof MODELOS)[number]

/**
 * El que atiende a los huéspedes. En el examen del 19 de diciembre de 2026 Gemma sacó
 * 15 de 16 y GLM 13 de 16. GLM es más rápido, pero contestó en español a quien escribió
 * en inglés y su español es más enredado.
 */
export const MODELO: Modelo = '@cf/google/gemma-4-26b-a4b-it'
const ESPERA_MAXIMA_MS = 25_000

export type Mensaje =
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; tool_calls?: Uso[] }
  | { role: 'tool'; tool_call_id: string; content: string }

/** Una herramienta que el modelo pidió usar. `arguments` es un texto en JSON. */
export type Uso = { id: string; type: 'function'; function: { name: string; arguments: string } }

export type Herramienta = { name: string; description: string; parameters: Record<string, unknown> }

const respuesta = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        message: z.object({
          content: z.string().nullish(),
          tool_calls: z
            .array(
              z.object({
                id: z.string(),
                function: z.object({ name: z.string(), arguments: z.string() }),
              }),
            )
            .nullish(),
        }),
      }),
    )
    .min(1),
})

/** Le manda la conversación al modelo. Devuelve lo que contestó o las herramientas que pide. */
export async function preguntar(
  ia: Ai,
  modelo: Modelo,
  instrucciones: string,
  herramientas: Herramienta[],
  conversacion: Mensaje[],
): Promise<{ texto: string; usos: Uso[] }> {
  const pedir = () =>
    ia.run(
      modelo,
      {
        messages: [{ role: 'system', content: instrucciones }, ...conversacion],
        tools: herramientas.map((h) => ({ type: 'function' as const, function: h })),
        max_completion_tokens: 4000,
      },
      { signal: AbortSignal.timeout(ESPERA_MAXIMA_MS) },
    )
  const cruda = await pedir().catch(async (error: unknown) => {
    // Casi siempre es que Cloudflare está lleno o que se demoró de más, y a la segunda
    // sale bien. Si se acabó el cupo del día, repetir no sirve.
    if (seAcaboElCupo(error)) throw error
    await new Promise((listo) => setTimeout(listo, 1000))
    return pedir()
  })

  const { finish_reason, message } = respuesta.parse(cruda).choices[0]!
  if (finish_reason === 'length') throw new Error('El modelo se pasó del largo máximo')
  return {
    // El razonamiento llega aparte. Si alguna vez se cuela, el huésped no lo debe ver.
    texto: (message.content ?? '').replace(/^[\s\S]*<\/think>/, '').trim(),
    usos: (message.tool_calls ?? []).map((u) => ({ ...u, type: 'function' })),
  }
}

/** True si se gastó el cupo gratis del día. Se renueva a las 7:00 p. m. de Colombia. */
export const seAcaboElCupo = (error: unknown) => String(error).includes('3036')
