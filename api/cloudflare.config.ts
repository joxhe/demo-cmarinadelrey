import { bindings, defineConfig, triggers } from 'cf/config'
// Ojo: este archivo no debe importar nada más de src/. El plugin de Cloudflare
// para Vite bloquea los archivos que importa la configuración, y el Worker ya
// no podría cargarlos en `npm run dev`.
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'cmarinadelrey-api',
    compatibilityDate: '2026-12-08',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint,
    env: {
      // Datos públicos
      SUPABASE_URL: bindings.text('https://tjdfoqprnjmlzdcsmwno.supabase.co'),
      // Páginas que pueden llamar a la API desde el navegador, separadas por coma.
      // La primera es la página publicada. lvh.me apunta a 127.0.0.1: sirve para
      // probar pagos en local, porque Wompi no acepta direcciones de regreso a localhost.
      ORIGENES_PERMITIDOS: bindings.text(
        'https://cmarinadelrey-web.joxhe.workers.dev,http://localhost:3000,http://lvh.me:3000',
      ),

      // La IA del bot (Workers AI). No lleva llave: usa la sesión de `cf auth login`.
      // No se puede simular, así que en local también gasta del cupo diario.
      AI: bindings.ai({ dev: { remote: true } }),

      // Los chats que el bot tiene que responder. La cola se crea una sola vez (ver README).
      CHATS: bindings.queue<string>({ name: 'cmarinadelrey-chats' }),

      // Secretos: en local van en .dev.vars (ver .dev.vars.example).
      SUPABASE_SECRET_KEY: bindings.secret(),
      CHATWOOT_BOT_TOKEN: bindings.secret(),
      // Smoobu firma cada consulta con HMAC: hace falta la llave y su secreto.
      SMOOBU_API_KEY: bindings.secret(),
      SMOOBU_API_SECRET: bindings.secret(),
      // La llave pública de Wompi no es secreta, pero va con las otras tres
      // para cambiar las cuatro juntas al pasar de pruebas a producción.
      WOMPI_PUBLIC_KEY: bindings.secret(),
      WOMPI_PRIVATE_KEY: bindings.secret(),
      WOMPI_EVENTS_SECRET: bindings.secret(),
      WOMPI_INTEGRITY_SECRET: bindings.secret(),
      WEBHOOK_TOKEN: bindings.secret(),
    },
    // Los registros no guardan lo que va después del "?" de cada URL: ahí viajan el
    // token de los webhooks y los enlaces de los huéspedes.
    observability: { enabled: true, redactQueryString: true },
    triggers: [
      // Una sola tarea cada minuto; src/tareas.ts decide qué hacer en cada vuelta.
      triggers.scheduled({ schedule: '* * * * *' }),
      // De a un chat y sin esperar a que se junten varios, para responder de una vez.
      triggers.queue({
        name: 'cmarinadelrey-chats',
        maxBatchSize: 1,
        maxBatchTimeout: 0,
        maxRetries: 2,
        retryDelay: 10,
      }),
    ],
  },
})
