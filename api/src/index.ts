import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { atenderCola } from './bot/atender.ts'
import { panel } from './rutas/panel.ts'
import { publicas } from './rutas/publicas.ts'
import { webhooks } from './rutas/webhooks.ts'
import { tareasProgramadas } from './tareas.ts'

const app = new Hono<{ Bindings: Env }>()

app.get('/', (c) => c.json({ ok: true, servicio: 'cmarinadelrey-api' }))

// Lo que llama la página: cotizar y reservar.
app.route('/', publicas)

// El panel del anfitrión. Pide sesión en todas sus rutas.
app.route('/panel', panel)

// Lo que llaman Smoobu, Wompi y Chatwoot.
app.route('/webhooks', webhooks)

// Un error inesperado queda en el registro y la página recibe un mensaje en JSON.
app.onError((error, c) => {
  if (error instanceof HTTPException) return error.getResponse()
  console.error(error)
  return c.json({ error: 'Algo falló en el sistema de reservas. Intenta de nuevo.' }, 500)
})

export default {
  fetch: app.fetch,
  scheduled: tareasProgramadas,
  queue: atenderCola,
} satisfies ExportedHandler<Env, string>
