// Cliente de Smoobu, el calendario central que reparte la disponibilidad a
// Airbnb, Booking y Expedia. Aquí no se toca la base de datos.
//
// Documentación: https://docs.smoobu.com/

import { z } from 'zod'

const SERVIDOR = 'https://login.smoobu.com'

export type LlavesSmoobu = { SMOOBU_API_KEY: string; SMOOBU_API_SECRET: string }

/** True si están la llave y el secreto. Sin ellos, la API trabaja sola con su base de datos. */
export const smoobuConfigurado = (llaves: LlavesSmoobu) =>
  Boolean(llaves.SMOOBU_API_KEY && llaves.SMOOBU_API_SECRET)

/**
 * Ids de los canales en Smoobu (https://docs.smoobu.com/#channels).
 * Por la API solo se pueden crear reservas en canales que la cuenta tenga
 * conectados. La directa siempre sirve; con las otras tres Smoobu responde
 * "Channel with id … not found" si no hay una cuenta real detrás.
 */
export const CANALES_SMOOBU = {
  airbnb: 74,
  booking: 14,
  expedia: 18,
  directa: 13,
} as const

// ---------------------------------------------------------------------------
// Peticiones firmadas
// ---------------------------------------------------------------------------

/** Smoobu respondió con un error. `estado` es el código HTTP. */
export class ErrorSmoobu extends Error {
  estado: number
  constructor(estado: number, mensaje: string) {
    super(mensaje)
    this.name = 'ErrorSmoobu'
    this.estado = estado
  }
}

type Opciones = {
  consulta?: Record<string, string | number | boolean>
  cuerpo?: unknown
}

async function pedir(
  llaves: LlavesSmoobu,
  metodo: 'GET' | 'POST' | 'PUT' | 'DELETE',
  ruta: string,
  { consulta = {}, cuerpo }: Opciones = {},
): Promise<unknown> {
  // Los parámetros se firman en orden alfabético; se mandan igual en la URL.
  const parametros = Object.entries(consulta)
    .map(([clave, valor]) => [codificar(clave), codificar(String(valor))] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([clave, valor]) => `${clave}=${valor}`)
    .join('&')
  const texto = cuerpo === undefined ? '' : JSON.stringify(cuerpo)
  const url = `${SERVIDOR}${ruta}${parametros ? `?${parametros}` : ''}`

  const respuesta = await fetch(url, {
    method: metodo,
    headers: {
      ...(await firmar(llaves, metodo, ruta, parametros, texto)),
      Accept: 'application/json',
      ...(texto ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(texto ? { body: texto } : {}),
  })

  const contenido = await respuesta.text()
  if (!respuesta.ok) {
    throw new ErrorSmoobu(
      respuesta.status,
      `Smoobu respondió ${respuesta.status} a ${metodo} ${ruta}: ${detalleDelError(contenido)}`,
    )
  }
  return contenido ? JSON.parse(contenido) : null
}

/**
 * Firma que pide Smoobu: HMAC-SHA256 en base64, con el secreto, de estas
 * líneas: método, ruta, parámetros, hora, nonce, huella del cuerpo y llave.
 * Cada firma sirve una sola vez y durante 5 minutos.
 */
async function firmar(
  llaves: LlavesSmoobu,
  metodo: string,
  ruta: string,
  parametros: string,
  cuerpo: string,
): Promise<Record<string, string>> {
  const texto = new TextEncoder()
  // Sin milésimas: 2026-04-01T12:00:00Z
  const hora = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
  const nonce = crypto.randomUUID()
  const huella = hexadecimal(await crypto.subtle.digest('SHA-256', texto.encode(cuerpo)))
  const lineas = [metodo, ruta, parametros, hora, nonce, huella, llaves.SMOOBU_API_KEY].join('\n')

  const secreto = await crypto.subtle.importKey(
    'raw',
    texto.encode(llaves.SMOOBU_API_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const firma = new Uint8Array(await crypto.subtle.sign('HMAC', secreto, texto.encode(lineas)))

  return {
    'X-API-Key': llaves.SMOOBU_API_KEY,
    'X-Timestamp': hora,
    'X-Nonce': nonce,
    'X-Signature': btoa(String.fromCharCode(...firma)),
  }
}

/** Codifica como pide el RFC 3986. encodeURIComponent deja pasar ! ' ( ) y *. */
const codificar = (texto: string) =>
  encodeURIComponent(texto).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  )

const hexadecimal = (datos: ArrayBuffer) =>
  Array.from(new Uint8Array(datos), (b) => b.toString(16).padStart(2, '0')).join('')

/** Saca el mensaje útil de un error de Smoobu. */
function detalleDelError(contenido: string): string {
  try {
    const { detail, validation_messages: mensajes } = JSON.parse(contenido) as {
      detail?: string
      validation_messages?: unknown
    }
    return mensajes ? JSON.stringify(mensajes) : (detail ?? contenido.slice(0, 300))
  } catch {
    return contenido.slice(0, 300)
  }
}

// ---------------------------------------------------------------------------
// Cabañas
// ---------------------------------------------------------------------------

const listaDeCabanas = z.object({
  apartments: z.array(z.object({ id: z.number().int(), name: z.string() })),
})

/** Las cabañas de la cuenta, con el id que Smoobu les puso. */
export async function listarCabanas(llaves: LlavesSmoobu) {
  return listaDeCabanas.parse(await pedir(llaves, 'GET', '/api/apartments')).apartments
}

// ---------------------------------------------------------------------------
// Reservas
// ---------------------------------------------------------------------------

/** Una reserva como la entrega Smoobu. Solo se validan los campos que usamos. */
export const reservaSmoobu = z.object({
  id: z.number().int(),
  // 'reservation', 'modification of booking' o 'cancellation'
  type: z.string(),
  arrival: z.string(),
  departure: z.string(),
  apartment: z.object({ id: z.number().int(), name: z.string() }),
  // `channel_id` es el de CANALES_SMOOBU; `id` es el del canal dentro de la cuenta.
  channel: z.object({
    id: z.number().int(),
    channel_id: z.number().int().nullish(),
    name: z.string(),
  }),
  // Los datos del huésped llegan vacíos si la llave no tiene marcada la
  // casilla "Guest Data (PII)".
  'guest-name': z.string().nullish(),
  email: z.string().nullish(),
  phone: z.string().nullish(),
  adults: z.number().int().nullish(),
  children: z.number().int().nullish(),
  price: z.number().nullish(),
  notice: z.string().nullish(),
  'is-blocked-booking': z.boolean(),
})
export type ReservaSmoobu = z.infer<typeof reservaSmoobu>

export const estaCancelada = (r: ReservaSmoobu) => r.type === 'cancellation'

// Marcas que van en la nota de las reservas que creamos nosotros.

/** Dice a qué reserva nuestra corresponde, para reconocerla cuando Smoobu nos avise de ella. */
export const marcaReserva = (id: string) => `[ref ${id}]`
export const reservaMarcada = (r: ReservaSmoobu) => r.notice?.match(/\[ref ([0-9a-f-]{36})\]/)?.[1] ?? null

/** Solo para la demo: la reserva entra como directa, pero se muestra con este canal. */
export const marcaCanal = (canal: string) => `[canal ${canal}]`

export type Canal = 'directa' | 'airbnb' | 'booking' | 'expedia' | 'otro' | 'bloqueo'

/** El canal de una reserva de Smoobu, con los nombres de nuestra base de datos. */
export function canalDe(r: ReservaSmoobu): Canal {
  if (r['is-blocked-booking']) return 'bloqueo'
  // Se mira el nombre porque la lista de reservas no trae `channel_id`.
  if (/airbnb/i.test(r.channel.name)) return 'airbnb'
  if (/booking\.com/i.test(r.channel.name)) return 'booking'
  if (/expedia/i.test(r.channel.name)) return 'expedia'
  const esDirecta =
    r.channel.channel_id === CANALES_SMOOBU.directa || /direct|homepage/i.test(r.channel.name)
  if (!esDirecta) return 'otro'
  const simulado = r.notice?.match(/\[canal (airbnb|booking|expedia)\]/)?.[1]
  return (simulado as Canal | undefined) ?? 'directa'
}

export type NuevaReservaSmoobu = {
  cabanaSmoobuId: number
  canal: number
  llegada: string
  salida: string
  nombre: string
  apellido: string
  /** Smoobu lo exige. */
  correo: string
  telefono: string | null
  adultos: number
  /** En pesos. */
  total: number
  /** Anticipo ya pagado, en pesos. */
  anticipo?: number
  nota?: string
}

/** Crea una reserva y devuelve su id en Smoobu. Falla si se cruza con otra. */
export async function crearReserva(llaves: LlavesSmoobu, r: NuevaReservaSmoobu): Promise<number> {
  const respuesta = await pedir(llaves, 'POST', '/api/reservations', {
    cuerpo: {
      apartmentId: r.cabanaSmoobuId,
      channelId: r.canal,
      arrivalDate: r.llegada,
      departureDate: r.salida,
      firstName: r.nombre,
      lastName: r.apellido,
      email: r.correo,
      ...(r.telefono ? { phone: r.telefono } : {}),
      adults: r.adultos,
      price: r.total,
      ...(r.anticipo ? { prepayment: r.anticipo, prepaymentStatus: 1 } : {}),
      notice: r.nota ?? '',
      language: 'es',
    },
  })
  return z.object({ id: z.number().int() }).parse(respuesta).id
}

/** Null si la reserva no existe. */
export async function consultarReserva(
  llaves: LlavesSmoobu,
  id: number,
): Promise<ReservaSmoobu | null> {
  try {
    return reservaSmoobu.parse(await pedir(llaves, 'GET', `/api/reservations/${id}`))
  } catch (error) {
    if (error instanceof ErrorSmoobu && error.estado === 404) return null
    throw error
  }
}

const paginaDeReservas = z.object({ page_count: z.number().int(), bookings: z.array(z.unknown()) })

/** Todas las reservas que tocan un rango de fechas, también las canceladas. */
export async function listarReservas(
  llaves: LlavesSmoobu,
  { desde, hasta, cabanaSmoobuId }: { desde: string; hasta: string; cabanaSmoobuId?: number },
): Promise<ReservaSmoobu[]> {
  const reservas: ReservaSmoobu[] = []
  for (let pagina = 1, paginas = 1; pagina <= paginas; pagina++) {
    const respuesta = paginaDeReservas.parse(
      await pedir(llaves, 'GET', '/api/reservations', {
        consulta: {
          from: desde,
          to: hasta,
          showCancellation: true,
          page: pagina,
          pageSize: 100,
          ...(cabanaSmoobuId ? { apartmentId: cabanaSmoobuId } : {}),
        },
      }),
    )
    paginas = respuesta.page_count
    for (const item of respuesta.bookings) {
      // Una reserva con algo raro no debe frenar las demás.
      const r = reservaSmoobu.safeParse(item)
      if (r.success) reservas.push(r.data)
      else console.error('Smoobu mandó una reserva que no se pudo leer', r.error.message)
    }
  }
  return reservas
}

/** La cancela: Smoobu la conserva como cancelada y libera las fechas. */
export async function cancelarReserva(llaves: LlavesSmoobu, id: number): Promise<void> {
  await pedir(llaves, 'DELETE', `/api/reservations/${id}`)
}
