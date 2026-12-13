import { Hono } from 'hono'
import { publicas } from './rutas/publicas.ts'
import { webhooks } from './rutas/webhooks.ts'
import { tareasProgramadas } from './tareas.ts'

const app = new Hono<{ Bindings: Env }>()

app.get('/', (c) => c.json({ ok: true, servicio: 'cmarinadelrey-api' }))

// Lo que llama la página: cotizar y reservar.
app.route('/', publicas)

// Lo que llaman Smoobu, Wompi y Chatwoot.
app.route('/webhooks', webhooks)

export default {
  fetch: app.fetch,
  scheduled: tareasProgramadas,
} satisfies ExportedHandler<Env>
