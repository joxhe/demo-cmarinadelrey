# demo-cmarinadelrey

Demo del sistema de reservas de Cabañas Marina del Rey: página con calendario en tiempo real, pago del anticipo, bot y calendario único con Smoobu.

| Carpeta | Qué es | Cómo se corre |
|---|---|---|
| `web/` | Página en Next.js, exportada como sitio estático | `npm run dev` (puerto 3000) |
| `api/` | API en Hono sobre Cloudflare Workers, con la CLI `cf` | `npm run dev` |
| `supabase/` | Migraciones de la base de datos | `npx supabase db push` |

## Variables

- `web/.env.local`: copia `web/.env.example`. Solo datos públicos.
- `api/.dev.vars`: copia `api/.dev.vars.example`. Aquí van las llaves secretas; el archivo no se sube a Git.

## Cómo se mueve el calendario

1. Llega una reserva a Smoobu (de Airbnb, Booking, Expedia o directa).
2. Smoobu avisa por webhook a `api` (`/webhooks/smoobu`).
3. La API guarda la reserva en Supabase, y un disparador de la base de datos recalcula sus noches en la tabla `disponibilidad`.
4. La página escucha esa tabla en tiempo real y repinta el calendario.

Los datos de prueba (6 cabañas ficticias, tarifas, temporadas y reservas de ejemplo) están en `supabase/seed.sql`.

Antes de cobrar, la API vuelve a confirmar con Smoobu que la cabaña sigue libre. Una tarea programada compara todo con Smoobu cada 15 minutos por si se perdió un aviso.
