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
      // Cuando la página esté publicada se agrega su dirección aquí.
      ORIGENES_PERMITIDOS: bindings.text('http://localhost:3000'),

      // Secretos: en local van en .dev.vars (ver .dev.vars.example).
      SUPABASE_SECRET_KEY: bindings.secret(),
      ANTHROPIC_API_KEY: bindings.secret(),
      SMOOBU_API_KEY: bindings.secret(),
      WOMPI_PRIVATE_KEY: bindings.secret(),
      WOMPI_EVENTS_SECRET: bindings.secret(),
      WOMPI_INTEGRITY_SECRET: bindings.secret(),
      WEBHOOK_TOKEN: bindings.secret(),
    },
    // Una sola tarea cada 5 minutos; src/tareas.ts decide qué hacer en cada vuelta.
    triggers: [triggers.scheduled({ schedule: '*/5 * * * *' })],
  },
})
