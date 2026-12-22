# demo-cmarinadelrey

Demo del sistema de reservas de Cabañas Marina del Rey: página con calendario en tiempo real, pago del anticipo, bot y calendario único con Smoobu.

| Carpeta | Qué es | Cómo se corre |
|---|---|---|
| `web/` | Página en Next.js, en español e inglés, exportada como sitio estático ([más](web/README.md)) | `npm run dev` (puerto 3000) |
| `api/` | API en Hono sobre Cloudflare Workers, con la CLI `cf` | `npm run dev` |
| `supabase/` | Migraciones de la base de datos | `npx supabase db push --remote` |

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

Antes de apartar, la API vuelve a confirmar con Smoobu que la cabaña sigue libre. Una tarea programada compara todo con Smoobu cada 15 minutos por si se perdió un aviso.

## Cómo se conecta con Smoobu

- **Cabañas:** se emparejan por nombre (`Cabaña 1` … `Cabaña 6`). Para cambiar de cuenta basta con crear las mismas cabañas allá y cambiar `SMOOBU_API_KEY` y `SMOOBU_API_SECRET`. La llave necesita la casilla **Guest Data (PII)**.
- **Avisos:** en Smoobu, Settings → Advanced → API Keys → Webhook URLs, va `https://cmarinadelrey-api.joxhe.workers.dev/webhooks/smoobu?token=<WEBHOOK_TOKEN>`. No traen firma, así que la API solo usa el id y le pregunta la reserva a Smoobu.
- **Reservas directas:** cuando se paga el anticipo, la API las crea en Smoobu para que bloqueen los demás canales.
- **Choques:** si llega una reserva de otro canal encima de un apartado sin pagar, el apartado se vence. Si choca con una confirmada, no se guarda y queda el problema en `eventos.error`.

Desde `api/`:

| Para qué | Comando |
|---|---|
| Probar la llave | `node --env-file=.dev.vars pruebas/smoobu.ts` |
| Comparar todo con Smoobu ya mismo | `node --env-file=.dev.vars pruebas/sincronizar.ts` |
| Simular una reserva (canal, cabaña, llegada, noches) | `node --env-file=.dev.vars pruebas/simular.ts airbnb 6 2027-01-20 3` |
| Cancelar una simulada | `node --env-file=.dev.vars pruebas/simular.ts cancelar <id>` |

Las simuladas entran a Smoobu como directas, con una marca en la nota que dice el canal: Smoobu no deja crear reservas de Airbnb, Booking o Expedia sin una cuenta real conectada.

Si se vuelven a cargar los datos de prueba (`--include-seed`), primero hay que cancelar en Smoobu las reservas viejas, o van a chocar con las nuevas.

## Cómo se paga el anticipo

1. En `/reservar`, el huésped escoge las fechas en el calendario, ve el precio, escoge la cabaña y deja nombre, celular y correo.
2. `POST /reservas` recalcula el precio y aparta la cabaña 15 minutos. La reserva queda `apartada` con un código (p. ej. `MDR-7K3P9Q`), y el calendario la muestra ocupada.
3. El huésped paga el 30 % en el checkout de Wompi. Cada intento usa el código más un sufijo como referencia, porque Wompi no acepta referencias repetidas.
4. Wompi lo devuelve a `/pago?id=<transacción>`. La página llama `GET /pagos/:id`, la API le pregunta a Wompi y, si el pago se aprobó por el monto correcto, la reserva pasa a `confirmada` y se crea en Smoobu.
5. Wompi también avisa a `/webhooks/wompi` (firma verificada con el secreto de eventos), por si el huésped cierra la pestaña antes de volver. Cada aviso queda en la tabla `eventos`.
6. Si no paga, la reserva pasa a `vencida` 2 minutos después del límite y las noches vuelven a quedar libres. Lo hace la tarea programada (cada minuto, solo con la API publicada) y también cada cotización, así que en local basta con cotizar. Si el pago se rechaza, la cabaña sigue apartada hasta el límite para que el huésped pueda intentar otra vez.

## Cancelaciones y devoluciones

La política está en `POLITICA` (`api/src/lib/devoluciones.ts`) y es **provisional**. De ahí salen el texto que acepta el huésped y los cálculos. Cada reserva guarda la política que aceptó, así que un cambio no afecta las reservas viejas. Solo aplica a las directas.

| Quién y cuándo cancela | Se devuelve del anticipo |
|---|---|
| Huésped, 4 días antes o más | 100 %, menos la comisión de Wompi |
| Huésped, 3 o 2 días antes | 50 % |
| Huésped, el día antes, el mismo día o no llega | Nada |
| Huésped, dentro del derecho de retracto | 100 %, sin descuentos |
| Anfitrión | 100 %, sin descuentos |

- Al cancelar, las noches se liberan en la página y en Smoobu, y queda una fila `pendiente` en `devoluciones`.
- Un pago que llegó cuando la cabaña ya estaba ocupada, o un segundo pago de la misma reserva, también queda ahí para devolver.
- Si una directa pagada se cancela en Smoobu, el sistema no sabe quién la canceló. Sale en el panel para definir la devolución.

También se puede cancelar sin el panel, desde `api/`: `node --env-file=.dev.vars pruebas/cancelar.ts MDR-XXXXXX huesped` muestra cuánto se devolvería, y con `confirmar` al final la cancela.

### Cómo sale la plata

1. El anfitrión le manda al huésped el enlace `/devolucion?e=<enlace>` desde el panel, y el huésped escribe ahí su cuenta.
2. El dueño, o un delegado si no pasa de su tope, aprueba la devolución. Queda `enviada`, con quién la aprobó.
3. Cuando el banco confirma, queda `hecha` con su comprobante. Si la rechaza, vuelve a `pendiente` y el huésped tiene que dar otra cuenta.
4. Si la transferencia se hizo por fuera, se marca a mano con el número del comprobante. Eso no lo verifica nadie.
5. El huésped dice en su página si le llegó. Si dice que no, o si un giro lleva más de 24 horas en camino, sale una alerta en el panel.
6. Si el huésped dijo que no, la alerta se cierra de tres formas: él confirma que ya le llegó, alguien la marca como resuelta y explica cómo lo supo, o, si el banco regresó la plata, se vuelve a mandar. En ese último caso queda `pendiente` y el huésped da la cuenta otra vez.

Cada paso queda en `devoluciones_historial`: qué pasó, quién lo hizo, cuándo y a qué cuenta. La llena un trigger de la base y la API no puede editarla ni borrarla. En el panel se ve en "Historial".

**Los giros son simulados** (`mandarGiro` y `consultarGiro` en `api/src/lib/giros.ts`): no se mueve plata, y "llegan" a los 20 segundos. Su referencia empieza por `SIM-` y el panel los marca como "Giro simulado". Para mandarlos de verdad, el anfitrión tiene que activar [Pagos a terceros](https://docs.wompi.co/docs/colombia/introduccion-pagos-a-terceros/) en Wompi. Con llaves de producción (`prv_prod_`) la API no simula: solo deja marcar a mano.

Cuentas de prueba: Nequi `3991111111` llega, `3992222222` la rechaza el banco y `3993333333` no tiene saldo para salir.

## Mi reserva

En `/mi-reserva`, el huésped encuentra su reserva directa con el código y el celular o correo con que reservó (`POST /mi-reserva`, `api/src/lib/mi-reserva.ts`). Ve cómo está, paga si todavía hay tiempo, registra a los huéspedes y sabe cuánto se le devuelve si cancela hoy.

- Si algo no coincide, la respuesta es siempre la misma, sin decir si el código existe.
- No cancela: lleva a WhatsApp, y lo hace una persona. Así nadie cancela la reserva de otro sabiendo su código y su celular.
- Por lo mismo, tampoco da el enlace de `/devolucion`, donde se escribe la cuenta a donde va la plata. Ese lo manda el anfitrión.

## Panel del anfitrión

Está en `/panel`: devoluciones, próximas reservas, la plata que entra y sale, y los avisos de Smoobu y Wompi. Se entra con un usuario de Supabase Auth que además esté en la tabla `panel_usuarios`. Se crean desde `api/`, y el comando muestra la contraseña una sola vez:

| Para qué | Comando |
|---|---|
| Dueño de prueba (`dueno@example.com`) | `node --env-file=.dev.vars pruebas/usuario.ts` |
| Otro dueño | `node --env-file=.dev.vars pruebas/usuario.ts correo@ejemplo.com "Nombre"` |
| Delegado, con su tope en COP | `node --env-file=.dev.vars pruebas/usuario.ts correo@ejemplo.com "Nombre" 300000` |

Si el usuario ya existe, le pone una contraseña nueva. Para quitarle el acceso a alguien, se borra en Supabase → Authentication → Users.

"Descargar Excel" (solo el dueño) baja un archivo con dos hojas. "Contactos" trae a cada persona que dio sus datos para reservar, cuántas reservas confirmadas tiene y cuándo autorizó el uso de sus datos. "Reservas" trae todas, de todos los canales, menos las vencidas y los bloqueos. El archivo lo arma la API (`GET /panel/excel`, `api/src/lib/exportar.ts`) sin librerías: `api/src/lib/excel.ts` escribe los XML del .xlsx y los empaca en el .zip.

## Registro de huéspedes (TRA)

Todo alojamiento tiene que registrar a cada huésped en la Tarjeta de Registro Hotelero (TRA) del Ministerio de Comercio, Industria y Turismo ([Ley 2068 de 2020, art. 22](https://www.mincit.gov.co/prensa/noticias/turismo/implementacion-tarjeta-de-registro-de-alojamiento)). Aquí el huésped lo llena antes de llegar:

1. Cuando paga, recibe el enlace a `/registro?r=<código>-<firma>`: en el chat, con la confirmación del pago, y como botón en la página del pago. El bot se lo vuelve a mandar si lo pide (herramienta `registrar_huespedes`), y el panel lo manda por WhatsApp o lo copia.
2. Llena el motivo del viaje y, de cada persona, el documento, nombres, apellidos, ciudad donde vive y ciudad de donde viene. Con pasaporte o cédula de extranjería se pide la nacionalidad; con todo lo que no sea cédula, la fecha de nacimiento; y de los menores, el parentesco con el huésped principal. Son los campos del [manual de la TRA](https://quindio.gov.co/home/docs/items/item_109/TURISMO/PRESENTACION_2_TRA.pdf) y de una [tarjeta de registro de un hotel](https://irp.cdn-website.com/8a27b35e/files/uploaded/CIC-TRA-003+TARJETA+DE+REGISTRO+DE+ALOJAMIENTO+%28TRA%29.pdf). Las ciudades se escriben libres, con sugerencias.
3. Lo puede corregir hasta las 8:00 p. m. del día de llegada. A esa hora la tarea de cada minuto lo reporta a la TRA y ya no se puede cambiar.

El reporte es simulado: marca la reserva con una referencia `SIM-…`, y el panel lo dice. Para el de verdad, el anfitrión pide el token al Ministerio con su RNT; con él se cambia el envío en `reportarALaTra` (`api/src/lib/registro.ts`). Los extranjeros también van al SIRE de Migración Colombia, que no está conectado: el panel avisa cuando hay alguno.

En el enlace, los documentos se ven solo con los últimos números y sin fechas de nacimiento, por si alguien más lo tiene. Para corregir, el huésped los escribe otra vez. En el panel, en "Reservas", se ven completos, con "Ver huéspedes". Las reservas de Airbnb, Booking y Expedia no tienen enlace: esos huéspedes se registran al llegar.

## Bot de los chats

Los chats llegan a Chatwoot, la bandeja del equipo. Por ahora, los de la página y WhatsApp (con el número de prueba de Meta); Instagram y Facebook entran por el mismo camino cuando se conecten.

1. El huésped escribe. Chatwoot avisa a la API (`/webhooks/chatwoot`).
2. La API guarda el mensaje y lo deja en una cola de Cloudflare. De ahí lo toma el bot (`api/src/bot/`) y le pregunta a la IA, que consulta el calendario, da precios y prepara la reserva.
3. El huésped ve un resumen y tiene que aceptarlo, con los botones "Acepto" y "Cambiar algo" (o escribiéndolo). En WhatsApp, tocar un botón llega como un mensaje con ese texto; en la página, Chatwoot avisa con `message_updated` y la API lo vuelve un mensaje del huésped. La pregunta con los botones va en un mensaje aparte porque WhatsApp no deja más de 1.024 letras en un mensaje con botones. Ahí se aparta la cabaña y recibe un enlace corto a `/pagar?r=<código>-<firma>`. Esa página pide a la API (`GET /pagar/:enlace`) un enlace de Wompi nuevo, le muestra al huésped lo que va a pagar y lo lleva a Wompi. El enlace de Wompi no va en el chat porque es larguísimo y lleva el nombre, el correo y el celular del huésped. La firma sale del secreto de integridad de Wompi, para que nadie abra el pago de otro adivinando el código.
4. Cuando paga, la confirmación le llega al mismo chat, con el enlace del registro de huéspedes.

El resumen y el enlace de pago los escribe la API, no la IA. La IA tampoco puede apartar sin que el huésped haya visto el resumen, y el precio se vuelve a calcular antes de apartar.

El bot también cancela las reservas pagadas que se hicieron en ese mismo chat, para que nadie cancele la de otro sabiendo el código:

1. El huésped dice que quiere cancelar. La API le muestra cuánto se le devuelve según la política que aceptó, con los botones "Sí, cancelar" y "No, la dejo".
2. Si confirma en el mensaje siguiente, la API cancela igual que el panel: libera las noches aquí y en Smoobu y anota la devolución. Si responde otra cosa, hay que mostrarle la cancelación de nuevo. Si entre una cosa y otra cambió el valor (porque cambió el día), se le muestra el nuevo antes de cancelar.
3. Le llega el enlace a `/devolucion` para dar su cuenta, y al equipo una nota privada en Chatwoot. La plata no sale sola: el anfitrión aprueba la devolución en el panel.

Las reservas de Airbnb, Booking, Expedia, de la página o de otro chat, y las estadías que ya empezaron, las ve una persona.

Si el huésped pregunta por el registro o el check-in, el bot le manda otra vez el enlace del registro de huéspedes. Los documentos no se piden ni se reciben por el chat: van solo en el enlace.

El modelo se pega de un emoji (😊) y lo pone en todos los mensajes. Además de pedirle que casi no los use, la API deja pasar solo uno por mensaje y solo de estos: 🌊 🏖️ 🌴 ☀️ 🙌 👋. Los dos mensajes que siguen a uno con emoji van sin ninguno, y el mismo no se repite en 6 mensajes.

El bot saluda, da la bienvenida y se presenta en su primer mensaje. Si el chat estuvo quieto 30 minutos o más, la API le avisa que el huésped volvió y lo saluda otra vez.

El bot le pasa el chat a una persona si el huésped lo pide, si quiere cambiar fechas, si pregunta algo que no sabe o si algo falla. En Chatwoot el chat queda "Abierto", con una nota de lo que se habló, y el bot deja de responder. Para devolvérselo, se marca como "Pendiente".

Lo que el bot sabe de las cabañas está en `api/src/bot/instrucciones.ts`. Para hablar con él sin Chatwoot: se prende la API (`npm run dev` en `api/`) y, en otra terminal, `node --env-file=.dev.vars pruebas/bot.ts`. Después de cambiar las instrucciones o el modelo, `pruebas/examen.ts` le hace 16 preguntas difíciles y dice cuáles contestó mal. Con `todos` al final, compara los modelos de `api/src/bot/modelo.ts`.

La IA es [Workers AI](https://developers.cloudflare.com/workers-ai/), de la misma cuenta de Cloudflare, y no lleva llave. El plan gratis trae 10.000 neuronas al día, que se renuevan a las 7:00 p. m. Si se acaban, el bot se disculpa y le pasa el chat a una persona. El modelo se cambia en `api/src/bot/modelo.ts`.

Para conectarlo:

1. En Chatwoot, Ajustes → Bots → Agregar Bot. La URL es `https://cmarinadelrey-api.joxhe.workers.dev/webhooks/chatwoot?token=<WEBHOOK_TOKEN>`.
2. El "Token de acceso" del bot va en `CHATWOOT_BOT_TOKEN` (`api/.dev.vars`). Antes de publicar por primera vez se crea la cola, desde `api/`: `npx cf queues create --queue-name cmarinadelrey-chats`. Después se publica la API.
3. En Ajustes → Entradas → la de la página → Configuración del bot, se escoge el bot.
4. En la pestaña Ajustes de esa misma entrada se apaga "Activar caja de recolección de correo electrónico": el bot ya pide el correo al reservar.

Si el bot no contesta, `node --env-file=.dev.vars pruebas/chatwoot.ts` (desde `api/`) dice en qué paso se corta.

## Probar pagos

Para probar pagos en local, abre la página en `http://lvh.me:3000` y no en `localhost:3000`. Wompi bloquea (error 403) los enlaces que regresan a `localhost`, y `lvh.me` es un dominio público que apunta a tu propio computador.

Datos de prueba de Wompi: tarjeta `4242 4242 4242 4242` o Nequi `3991111111` para pago aprobado; tarjeta `4111 1111 1111 1111` o Nequi `3992222222` para rechazado.
