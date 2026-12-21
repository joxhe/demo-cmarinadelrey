// Conversa con el bot desde la consola, sin Chatwoot. Primero se prende la API
// (`npm run dev` en la carpeta api) y, en otra terminal, también desde api:
//
//   node --env-file=.dev.vars pruebas/bot.ts
//
// Usa la IA, el calendario y Wompi de prueba de verdad: si aceptas una reserva, la
// cabaña queda apartada unos minutos. Para salir, escribe "salir".

import { createInterface } from 'node:readline/promises'
import { ensayar, MEMORIA_VACIA } from './ensayo.ts'

async function charlar() {
  const consola = createInterface({ input: process.stdin, output: process.stdout })
  let memoria = MEMORIA_VACIA
  console.log('Escríbele al bot como si fueras un huésped. Para salir, escribe: salir\n')

  try {
    while (true) {
      const texto = (await consola.question('Tú: ')).trim()
      if (texto === 'salir') break
      if (!texto) continue
      const inicio = Date.now()
      const r = await ensayar(texto, memoria)
      memoria = r.memoria
      console.log(`\nBot (${Math.round((Date.now() - inicio) / 1000)} s): ${r.mensaje}\n`)
      // En Chatwoot salen como botones; aquí se responden escribiendo el texto.
      if (r.botones) console.log(`[Botones: ${r.botones.join(' | ')}]\n`)
      if (r.pasar) {
        console.log(`[El chat pasa a una persona. Motivo: ${r.pasar.motivo}]`)
        console.log(`[Nota para el equipo: ${r.pasar.resumen}]`)
        break
      }
    }
  } finally {
    consola.close()
  }
}

try {
  await charlar()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
