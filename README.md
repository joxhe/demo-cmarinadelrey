# demo-cmarinadelrey

Demo del sistema de reservas de Cabañas Marina del Rey: página con calendario en tiempo real, pago del anticipo, bot y calendario único con Smoobu.

| Carpeta | Qué es | Cómo se corre |
|---|---|---|
| `web/` | Página en Next.js, exportada como sitio estático | `npm run dev` (puerto 3000) |
| `api/` | API en Hono sobre Cloudflare Workers, con la CLI `cf` | `npm run dev` |
| `supabase/` | Migraciones de la base de datos | `npx supabase db push` |

## Variables

- `web/.env.local`: copia `web/.env.example`. Solo datos públicos.
- `web/.env.production.local`: solo `NEXT_PUBLIC_API_URL` con la dirección de la API publicada. Lo lee `npm run build`, no `npm run dev`.
- `api/.dev.vars`: copia `api/.dev.vars.example`. Aquí van las llaves secretas; el archivo no se sube a Git.

## Publicar en Cloudflare

| Qué | Dirección | Cómo se publica |
|---|---|---|
| API | https://cmarinadelrey-api.joxhe.workers.dev | En `api/`: `npx cf deploy --secrets-file .dev.vars` |
| Página | https://cmarinadelrey-web.joxhe.workers.dev | En `web/`: `npm run deploy` (construye y sube la carpeta `out`) |

Antes de publicar, `npx cf auth login` una sola vez por computador.

La página publicada tiene que estar en `ORIGENES_PERMITIDOS` (`api/cloudflare.config.ts`). En Wompi, la "URL de Eventos" del modo de pruebas es `https://cmarinadelrey-api.joxhe.workers.dev/webhooks/wompi`.

## Cómo se mueve el calendario

1. Llega una reserva a Smoobu (de Airbnb, Booking, Expedia o directa).
2. Smoobu avisa por webhook a `api` (`/webhooks/smoobu`).
3. La API guarda la reserva en Supabase, y un disparador de la base de datos recalcula sus noches en la tabla `disponibilidad`.
4. La página escucha esa tabla en tiempo real y repinta el calendario.

Los datos de prueba (6 cabañas ficticias, tarifas, temporadas y reservas de ejemplo) están en `supabase/seed.sql`.

Antes de cobrar, la API vuelve a confirmar con Smoobu que la cabaña sigue libre. Una tarea programada compara todo con Smoobu cada 15 minutos por si se perdió un aviso.

## Cómo se paga el anticipo

1. El huésped cotiza en la página, escoge la cabaña y deja nombre, celular y correo.
2. `POST /reservas` recalcula el precio y aparta la cabaña 15 minutos. La reserva queda `apartada` con un código (p. ej. `MDR-7K3P9Q`), y el calendario la muestra ocupada.
3. El huésped paga el 30 % en el checkout de Wompi. Cada intento usa el código más un sufijo como referencia, porque Wompi no acepta referencias repetidas.
4. Wompi lo devuelve a `/pago?id=<transacción>`. La página llama `GET /pagos/:id`, la API le pregunta a Wompi y, si el pago se aprobó por el monto correcto, la reserva pasa a `confirmada`.
5. Wompi también avisa a `/webhooks/wompi` (firma verificada con el secreto de eventos), por si el huésped cierra la pestaña antes de volver. Cada aviso queda en la tabla `eventos`.
6. Si no paga, la reserva pasa a `vencida` 2 minutos después del límite y las noches vuelven a quedar libres. Lo hace la tarea programada (cada minuto, solo con la API publicada) y también cada cotización, así que en local basta con cotizar. Si el pago se rechaza, la cabaña sigue apartada hasta el límite para que el huésped pueda intentar otra vez.

Para probar pagos en local, abre la página en `http://lvh.me:3000` y no en `localhost:3000`. Wompi bloquea (error 403) los enlaces que regresan a `localhost`, y `lvh.me` es un dominio público que apunta a tu propio computador.

Datos de prueba de Wompi: tarjeta `4242 4242 4242 4242` o Nequi `3991111111` para pago aprobado; tarjeta `4111 1111 1111 1111` o Nequi `3992222222` para rechazado.
