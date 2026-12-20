import type { MiddlewareHandler } from 'hono'
import { cors } from 'hono/cors'

export const origenesPermitidos = (env: Env) => env.ORIGENES_PERMITIDOS.split(',').map((o) => o.trim())

// Solo la página de las cabañas puede llamar a la API desde el navegador.
// Va ruta por ruta para que no se aplique también a los webhooks.
export const corsPagina: MiddlewareHandler<{ Bindings: Env }> = (c, next) =>
  cors({ origin: origenesPermitidos(c.env) })(c, next)

/** El primer error de validación, en un texto que se le puede mostrar a la persona. */
export const primerError = (error: { issues: readonly { message: string }[] }) =>
  error.issues[0]?.message ?? 'Revisa los datos e intenta de nuevo.'
