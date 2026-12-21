// Pago del anticipo con el Web Checkout de Wompi. Aquí no se toca la base de datos.
//
// Documentación:
//   https://docs.wompi.co/docs/colombia/widget-checkout-web/
//   https://docs.wompi.co/docs/colombia/eventos/
//   https://docs.wompi.co/docs/colombia/datos-de-prueba-en-sandbox/

import { z } from 'zod'

const URL_CHECKOUT = 'https://checkout.wompi.co/p/'

/** Las llaves de pruebas (prv_test_) van contra el ambiente de pruebas (Sandbox). */
const urlApi = (llavePrivada: string) =>
  llavePrivada.startsWith('prv_prod_')
    ? 'https://production.wompi.co/v1'
    : 'https://sandbox.wompi.co/v1'

/** PENDING es el único estado que todavía puede cambiar. */
export const transaccion = z.object({
  id: z.string(),
  reference: z.string(),
  status: z.enum(['PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR']),
  amount_in_cents: z.number().int(),
  currency: z.string(),
})
export type Transaccion = z.infer<typeof transaccion>

/** True si están las cuatro llaves de Wompi. Sin ellas no se aparta nada. */
export const wompiConfigurado = (env: Env) =>
  Boolean(
    env.WOMPI_PUBLIC_KEY &&
      env.WOMPI_PRIVATE_KEY &&
      env.WOMPI_EVENTS_SECRET &&
      env.WOMPI_INTEGRITY_SECRET,
  )

export type DatosPago = {
  /** Única por intento de pago. */
  referencia: string
  montoCentavos: number
  /** Hasta cuándo se puede pagar. */
  expiracion: Date
  /** A dónde vuelve el huésped después de pagar. Wompi le agrega ?id=<transacción>. */
  urlRegreso: string
  cliente: { nombre: string | null; correo: string | null; telefono: string | null }
}

/** Enlace al checkout de Wompi para un pago. */
export async function enlaceDePago(env: Env, p: DatosPago): Promise<string> {
  // Formato que pide Wompi: 2027-01-10T15:30:00.000Z (UTC, sin milésimas de más).
  const expiracion = new Date(Math.floor(p.expiracion.getTime() / 1000) * 1000).toISOString()
  // Firma de integridad: SHA-256 de referencia + monto + moneda + expiración + secreto.
  // Así nadie puede cambiar el monto en el enlace.
  const firma = await sha256(
    `${p.referencia}${p.montoCentavos}COP${expiracion}${env.WOMPI_INTEGRITY_SECRET}`,
  )

  const url = new URL(URL_CHECKOUT)
  const q = url.searchParams
  q.set('public-key', env.WOMPI_PUBLIC_KEY)
  q.set('currency', 'COP')
  q.set('amount-in-cents', String(p.montoCentavos))
  q.set('reference', p.referencia)
  q.set('signature:integrity', firma)
  q.set('expiration-time', expiracion)
  q.set('redirect-url', p.urlRegreso)
  // Datos del huésped, para que no tenga que escribirlos otra vez.
  if (p.cliente.correo) q.set('customer-data:email', p.cliente.correo)
  if (p.cliente.nombre) q.set('customer-data:full-name', p.cliente.nombre)
  const celular = p.cliente.telefono?.match(/^\+57(\d{10})$/)?.[1]
  if (celular) {
    q.set('customer-data:phone-number', celular)
    q.set('customer-data:phone-number-prefix', '+57')
  }
  return url.toString()
}

/** Para qué es el enlace. Cada uso firma con su etiqueta: uno no abre el otro. */
const ETIQUETAS = { pago: 'enlace-de-pago', registro: 'registro-de-huespedes' } as const
export type UsoDelEnlace = keyof typeof ETIQUETAS

/**
 * Firma de los enlaces cortos que se le mandan al huésped: el de pago
 * (`/pagar?r=MDR-7K3P9Q-3fa9c2e1b7d4`) y el del registro de huéspedes. Sin ella,
 * quien adivinara un código podría abrir el pago de otro huésped, que trae su
 * nombre, correo y celular. Usa el secreto de integridad, que nunca sale de la
 * API, con una etiqueta propia para no confundirse con la firma que pide Wompi.
 */
export async function firmaDeEnlace(env: Env, codigo: string, uso: UsoDelEnlace = 'pago'): Promise<string> {
  const llave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.WOMPI_INTEGRITY_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const firma = await crypto.subtle.sign('HMAC', llave, new TextEncoder().encode(`${ETIQUETAS[uso]}:${codigo}`))
  // 12 caracteres (48 bits) bastan: cada intento de adivinar es una consulta a la API.
  return Array.from(new Uint8Array(firma).slice(0, 6), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** True si la firma corresponde al código. */
export async function firmaDeEnlaceValida(
  env: Env,
  codigo: string,
  firma: string,
  uso: UsoDelEnlace = 'pago',
): Promise<boolean> {
  return mismoTexto(await firmaDeEnlace(env, codigo, uso), firma)
}

/** Le pregunta a Wompi cómo quedó una transacción. Null si no existe. */
export async function consultarTransaccion(env: Env, id: string): Promise<Transaccion | null> {
  const llave = env.WOMPI_PRIVATE_KEY
  const respuesta = await fetch(`${urlApi(llave)}/transactions/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${llave}` },
  })
  if (respuesta.status === 404) return null
  if (!respuesta.ok) {
    throw new Error(`Wompi respondió ${respuesta.status} al consultar la transacción ${id}`)
  }
  const cuerpo = (await respuesta.json()) as { data?: unknown }
  return transaccion.parse(cuerpo.data)
}

/** Aviso (evento) que Wompi manda a la URL de eventos. */
export const evento = z.object({
  event: z.string(),
  // Se guarda tal cual: la firma se calcula sobre estos datos.
  data: z.record(z.string(), z.unknown()),
  environment: z.string().optional(),
  signature: z.object({
    properties: z.array(z.string()),
    checksum: z.string(),
  }),
  timestamp: z.number().int(),
})
export type Evento = z.infer<typeof evento>

/**
 * Confirma que el aviso lo mandó Wompi. La firma es el SHA-256 de los valores
 * que nombra `signature.properties`, en ese orden, + timestamp + secreto de eventos.
 */
export async function eventoAutentico(ev: Evento, env: Env): Promise<boolean> {
  const valores = ev.signature.properties.map((ruta) => valorEnRuta(ev.data, ruta))
  if (valores.some((v) => v === undefined)) return false
  const esperado = await sha256(`${valores.join('')}${ev.timestamp}${env.WOMPI_EVENTS_SECRET}`)
  return mismoTexto(esperado, ev.signature.checksum.toLowerCase())
}

/** valorEnRuta({ transaction: { id: 'x' } }, 'transaction.id') → 'x' */
function valorEnRuta(objeto: unknown, ruta: string): string | undefined {
  let actual = objeto
  for (const parte of ruta.split('.')) {
    if (typeof actual !== 'object' || actual === null) return undefined
    actual = (actual as Record<string, unknown>)[parte]
  }
  return typeof actual === 'string' || typeof actual === 'number' ? String(actual) : undefined
}

async function sha256(texto: string): Promise<string> {
  const huella = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return Array.from(new Uint8Array(huella), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Compara sin cortar en la primera diferencia, para no dar pistas por el tiempo de respuesta. */
function mismoTexto(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diferencia = 0
  for (let i = 0; i < a.length; i++) diferencia |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diferencia === 0
}
