# Página de Cabañas Marina del Rey

Next.js 16 con exportación estática, React 19 y Tailwind CSS 4. Está en español (`/`) y en inglés (`/en`).

```bash
npm install
npm run dev      # http://localhost:3000 (para probar pagos, http://lvh.me:3000)
npm run lint
npm run deploy   # construye y publica la carpeta `out`
```

Las variables están explicadas en `.env.example`.

## Dónde está cada cosa

| Carpeta | Qué tiene |
|---|---|
| `src/app/(es)`, `src/app/(en)/en`, `src/app/(panel)` | Las rutas. Son tres `<html>` distintos: español, inglés y el panel. Cada `page.tsx` solo dice qué página es y en qué idioma |
| `src/paginas` | El contenido de cada página, con los textos en los dos idiomas |
| `src/components` | Lo que se mueve en el navegador: calendario, reserva, pago, registro, devolución, panel |
| `src/components/sitio` | Encabezado, pie, cambio de idioma, chat y la barra "Reservar" del celular |
| `src/components/base` | Piezas pequeñas: avisos, íconos, fotos, preguntas |
| `src/lib/negocio.ts` | Dirección, WhatsApp, redes y **lo que falta por confirmar con el dueño** |
| `src/lib/paginas.ts` | Título y descripción de cada página para Google y WhatsApp |
| `src/app/globals.css` | Colores y letras. Salen como clases de Tailwind: `text-tinta`, `bg-sol`, `font-titulo` |
| `src/app/marina.css` | Los componentes: botones, campos, avisos, calendario, recibo |
| `public/fotos` | Las fotos, en tres anchos cada una (480, 800 y 1366 px) |

## Textos en dos idiomas

Van juntos, en el mismo sitio donde se usan:

```tsx
const t = traductor(idioma);          // en las páginas
const { t, f, ruta } = useIdioma();   // en los componentes del navegador

t("Reservar", "Book now");
f.dinero(702000);                     // "$ 702.000" o "COP 702,000"
ruta("/cabanas");                     // "/cabanas" o "/en/cabanas"
```

La API contesta en español. En la página en inglés, sus mensajes se traducen en `src/lib/errores.ts` y la política de cancelación en `src/lib/politica.ts`. Si se agrega un mensaje en la API, hay que agregarlo allá; mientras tanto, en inglés sale uno general.

La API y el bot siempre mandan a la página en español (`/pago`, `/pagar`…). Si la persona venía en inglés, esas páginas la pasan solas a `/en`, porque el navegador recuerda el idioma que escogió.

## De demo a página final

Mientras `NEXT_PUBLIC_DEMO` no diga `no`, la página es demo: sale la franja de arriba, los datos para probar pagos y las notas rojas de lo que falta, y Google no la muestra. Para publicar la final:

1. Llenar lo que falta en `src/lib/negocio.ts`. Lo que siga en `null` no se muestra, y el RNT es obligatorio.
2. Cambiar el borrador de `src/paginas/Legales.tsx` por el texto del abogado.
3. Poner las fotos originales en `public/fotos` (las de ahora son de 1366 px).
4. En `.env.production.local`, `NEXT_PUBLIC_DEMO=no`. Si el dominio no es `https://cmarinadelrey.com`, también `NEXT_PUBLIC_URL_SITIO`.
5. En la API, poner el dominio nuevo **de primero** en `ORIGENES_PERMITIDOS`: de ahí salen los enlaces que manda el bot.

## Para tener en cuenta

- El chat no va en `/pagar`, `/registro` ni `/devolucion`: Chatwoot recibe la dirección de la página, y en esas la dirección es el enlace privado de una reserva. Ahí la ayuda es por WhatsApp. Por eso los botones que llevan a esas páginas son `<a>` y no `<Link>`: así la página carga de cero, sin el chat.
- En Chatwoot (Ajustes → Entradas → la de la página), el color que va con la página es `#0A6675`.
- El resumen de la política de cancelación está escrito en `Preguntas.tsx` y en la primera pregunta de `Inicio.tsx`. Si cambia `POLITICA` en la API, hay que cambiarlo ahí. Lo que el huésped acepta al reservar sale siempre de la API.
- Los precios de la página salen de las tablas `tarifas` y `temporadas` de Supabase, las mismas con las que cobra el sistema.
- `/mi-reserva` busca con `POST /mi-reserva` en la API. Mientras esa ruta no esté publicada, la página ofrece buscarla por WhatsApp.
