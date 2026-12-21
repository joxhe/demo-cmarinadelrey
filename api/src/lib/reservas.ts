// Reservas directas (las de la página y las del bot): se apartan, se pagan con
// Wompi y se confirman.

import { avisarPago } from '../bot/avisos.ts'
import { anotarDevolucionCompleta } from './cancelaciones.ts'
import { POLITICA, textoPolitica, type Politica } from './devoluciones.ts'
import { consultarEstadia } from './estadias.ts'
import { smoobuConfigurado } from './smoobu.ts'
import { sigueLibreEnSmoobu, subirReserva } from './sincronizacion.ts'
import { CRUCE_DE_RESERVAS, type ClienteSupabase } from './supabase.ts'
import {
  enlaceDePago,
  firmaDeEnlace,
  firmaDeEnlaceValida,
  type Transaccion,
  type UsoDelEnlace,
} from './wompi.ts'

/**
 * Minutos que una reserva directa queda apartada mientras se paga el anticipo.
 * Alcanza para tarjeta, Nequi o PSE, sin bloquear mucho tiempo la cabaña si el
 * huésped no paga. Si cambia, cambiar también MINUTOS_APARTADO en la página.
 */
export const MINUTOS_APARTADO = 15

/** Lo que se lee de una reserva para pagarla o mostrarla. */
const CAMPOS = `
  id, codigo, estado, llegada, salida, huespedes, total, anticipo, apartada_hasta,
  wompi_transaccion, conversacion_id, motivo_viaje, registro_en, tra_enviada_en,
  cabanas ( nombre ),
  contactos ( nombre, correo, telefono )
`

type EstadoReserva = 'apartada' | 'confirmada' | 'cancelada' | 'vencida'

export type Reserva = {
  id: string
  codigo: string
  estado: EstadoReserva
  llegada: string
  salida: string
  huespedes: number
  total: number
  anticipo: number
  apartada_hasta: string | null
  wompi_transaccion: string | null
  /** El chat donde se hizo. Null si se hizo en la página. */
  conversacion_id: string | null
  /** El principal motivo del viaje, que pide la TRA. */
  motivo_viaje: string | null
  /** Cuándo llenó el huésped el registro para la TRA. Null si todavía no. */
  registro_en: string | null
  /** Cuándo se reportó a la TRA. Desde ahí el registro ya no se corrige. */
  tra_enviada_en: string | null
  cabanas: { nombre: string } | null
  contactos: { nombre: string | null; correo: string | null; telefono: string | null } | null
}

// ---------------------------------------------------------------------------
// Códigos y teléfonos
// ---------------------------------------------------------------------------

// Sin 0, O, 1, I ni L, para que el código se pueda dictar por teléfono.
const LETRAS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'

function aleatorio(largo: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(largo))
  return Array.from(bytes, (b) => LETRAS.charAt(b % LETRAS.length)).join('')
}

/** Código de la reserva para el huésped y el anfitrión, p. ej. MDR-7K3P9Q. */
const nuevoCodigo = () => `MDR-${aleatorio(6)}`

/**
 * Wompi no acepta dos pagos con la misma referencia, así que cada intento
 * lleva el código de la reserva más un sufijo: MDR-7K3P9Q-4XZ2.
 */
const nuevaReferencia = (codigo: string) => `${codigo}-${aleatorio(4)}`

/** MDR-7K3P9Q-4XZ2 → MDR-7K3P9Q */
const codigoDeReferencia = (referencia: string) => referencia.split('-').slice(0, 2).join('-')

/** Deja el celular como +57XXXXXXXXXX. Acepta "300 123 4567", "+57 300 123 4567"… */
export function normalizarTelefono(texto: string): string {
  const digitos = texto.replace(/\D/g, '')
  if (!texto.trim().startsWith('+') && digitos.length === 10 && digitos.startsWith('3')) {
    return `+57${digitos}`
  }
  return `+${digitos}`
}

// ---------------------------------------------------------------------------
// Apartar
// ---------------------------------------------------------------------------

export type Canal = 'web' | 'whatsapp' | 'instagram' | 'facebook'

/** Lo que dice el huésped. Ya tiene que haber aceptado la política y el uso de sus datos. */
export type DatosReserva = {
  cabanaId: number
  llegada: string
  salida: string
  huespedes: number
  nombre: string
  telefono: string
  correo: string
  canal: Canal
  conversacionId?: string | null
}

type NuevaReserva = DatosReserva & {
  total: number
  anticipo: number
  /** La política de cancelación que aceptó, con el texto que leyó. */
  politica: Politica & { texto: string[] }
}

/**
 * Guarda el contacto y aparta la cabaña por MINUTOS_APARTADO minutos.
 * Devuelve null si otra reserva ganó esas noches un instante antes.
 */
async function apartarReserva(
  supabase: ClienteSupabase,
  r: NuevaReserva,
): Promise<Reserva | null> {
  const ahora = new Date()

  // Si el contacto ya existe (mismo celular), se actualizan su nombre y correo.
  const contacto = await supabase
    .from('contactos')
    .upsert(
      {
        nombre: r.nombre,
        telefono: r.telefono,
        correo: r.correo,
        canal: r.canal,
        acepta_datos: true,
        acepta_datos_en: ahora.toISOString(),
      },
      { onConflict: 'telefono' },
    )
    .select('id')
    .single()
  if (contacto.error) throw new Error(`No se pudo guardar el contacto: ${contacto.error.message}`)

  const insercion = await supabase
    .from('reservas')
    .insert({
      cabana_id: r.cabanaId,
      contacto_id: contacto.data.id,
      llegada: r.llegada,
      salida: r.salida,
      huespedes: r.huespedes,
      canal: 'directa',
      estado: 'apartada',
      total: r.total,
      anticipo: r.anticipo,
      apartada_hasta: new Date(ahora.getTime() + MINUTOS_APARTADO * 60_000).toISOString(),
      codigo: nuevoCodigo(),
      politica: r.politica,
      politica_aceptada_en: ahora.toISOString(),
      conversacion_id: r.conversacionId ?? null,
    })
    .select(CAMPOS)
    .single()
  // La base de datos no deja que dos reservas activas compartan noches.
  if (insercion.error?.code === CRUCE_DE_RESERVAS) return null
  if (insercion.error) throw new Error(`No se pudo apartar: ${insercion.error.message}`)
  return insercion.data as unknown as Reserva
}

const OCUPADA = 'Esa cabaña se acaba de ocupar en esas fechas. Escoge otra.'

/**
 * Revisa el precio y la disponibilidad, y aparta la cabaña. El precio se calcula
 * aquí: si quien llama ya le mostró un total al huésped, lo manda en
 * `totalMostrado` y, si cambió, no se aparta.
 */
export async function reservarDirecta(
  env: Env,
  supabase: ClienteSupabase,
  datos: DatosReserva,
  totalMostrado?: number,
): Promise<{ reserva: Reserva } | { error: string; status: 400 | 409 | 500 }> {
  // consultarEstadia también vence los apartados viejos, para que no estorben.
  const consulta = await consultarEstadia(supabase, datos)
  if ('error' in consulta) return consulta
  const { estadia: precio } = consulta
  if (precio.cabanasLibres.length === 0) return { error: OCUPADA, status: 409 }
  if (totalMostrado !== undefined && totalMostrado !== precio.total) {
    return { error: 'El precio de esas fechas cambió. Hay que cotizar otra vez.', status: 409 }
  }

  // Por si entró una reserva de otro canal que Smoobu todavía no ha avisado.
  // Si Smoobu no contesta, se sigue con lo que dice nuestra base de datos.
  if (smoobuConfigurado(env)) {
    const libre = await sigueLibreEnSmoobu(env, supabase, datos).catch((error: unknown) => {
      console.error('No se pudo revisar la disponibilidad en Smoobu', error)
      return true
    })
    if (!libre) return { error: OCUPADA, status: 409 }
  }

  const reserva = await apartarReserva(supabase, {
    ...datos,
    total: precio.total,
    anticipo: precio.anticipo,
    politica: { ...POLITICA, texto: textoPolitica(POLITICA, precio.anticipo) },
  })
  return reserva ? { reserva } : { error: OCUPADA, status: 409 }
}

/** Las reservas que se hicieron en un chat, de la más nueva a la más vieja. */
export async function reservasDelChat(
  supabase: ClienteSupabase,
  conversacionId: string,
): Promise<Reserva[]> {
  const { data, error } = await supabase
    .from('reservas')
    .select(CAMPOS)
    .eq('conversacion_id', conversacionId)
    .order('creada_en', { ascending: false })
    .limit(5)
  if (error) throw new Error(`No se pudieron leer las reservas del chat: ${error.message}`)
  return data as unknown as Reserva[]
}

// ---------------------------------------------------------------------------
// Pagar
// ---------------------------------------------------------------------------

export async function buscarReserva(supabase: ClienteSupabase, codigo: string): Promise<Reserva | null> {
  const { data, error } = await supabase.from('reservas').select(CAMPOS).eq('codigo', codigo).maybeSingle()
  if (error) throw new Error(`No se pudo leer la reserva ${codigo}: ${error.message}`)
  return data as unknown as Reserva | null
}

/** Enlace de Wompi para pagar el anticipo de una reserva apartada. */
export function enlaceParaReserva(env: Env, r: Reserva, urlRegreso: string): Promise<string> {
  if (!r.apartada_hasta) throw new Error(`La reserva ${r.codigo} no tiene hora límite de pago`)
  return enlaceDePago(env, {
    referencia: nuevaReferencia(r.codigo),
    montoCentavos: r.anticipo * 100,
    expiracion: new Date(r.apartada_hasta),
    urlRegreso,
    cliente: r.contactos ?? { nombre: null, correo: null, telefono: null },
  })
}

/**
 * Lo que va en el enlace corto de pago, después de `/pagar?r=`: el código de la
 * reserva y una firma, p. ej. MDR-7K3P9Q-3fa9c2e1b7d4. Es lo que manda el bot,
 * porque el enlace de Wompi es larguísimo y lleva los datos del huésped. El del
 * registro de huéspedes (`/registro?r=`) se arma igual, con otra firma.
 */
export async function enlaceCorto(env: Env, codigo: string, uso: UsoDelEnlace = 'pago'): Promise<string> {
  return `${codigo}-${await firmaDeEnlace(env, codigo, uso)}`
}

/** El código de la reserva, si el enlace corto es auténtico. Si no, null. */
export async function codigoDeEnlaceCorto(
  env: Env,
  enlace: string,
  uso: UsoDelEnlace = 'pago',
): Promise<string | null> {
  const partes = /^(MDR-[2-9A-Z]{6})-([0-9a-f]{12})$/i.exec(enlace.trim())
  if (!partes) return null
  const codigo = partes[1].toUpperCase()
  return (await firmaDeEnlaceValida(env, codigo, partes[2].toLowerCase(), uso)) ? codigo : null
}

/** Milisegundos que le quedan al apartado para pagarse. */
export const tiempoParaPagar = (r: Reserva) =>
  r.apartada_hasta ? new Date(r.apartada_hasta).getTime() - Date.now() : 0

export type ResultadoPago = {
  reserva: Reserva | null
  /** Algo que el anfitrión tiene que revisar a mano (p. ej. devolver un pago). */
  problema: string | null
}

/**
 * Aplica a la reserva lo que dice Wompi de una transacción. Se puede llamar
 * varias veces con la misma transacción (aviso de Wompi y regreso del huésped):
 * solo la primera confirma.
 */
export async function aplicarPago(
  env: Env,
  supabase: ClienteSupabase,
  tx: Transaccion,
): Promise<ResultadoPago> {
  const reserva = await buscarReserva(supabase, codigoDeReferencia(tx.reference))
  if (!reserva) {
    return { reserva: null, problema: `Pago ${tx.id} con referencia ${tx.reference}, que no es de ninguna reserva.` }
  }

  // Solo un pago aprobado cambia la reserva. Si lo rechazaron, sigue apartada
  // y el huésped puede intentar otra vez mientras le quede tiempo. Si es el pago
  // que ya la confirmó, no hay nada que hacer, aunque después la hayan cancelado.
  if (tx.status !== 'APPROVED' || reserva.wompi_transaccion === tx.id) return { reserva, problema: null }

  if (tx.currency !== 'COP' || tx.amount_in_cents !== reserva.anticipo * 100) {
    return {
      reserva,
      problema: `Pago ${tx.id} aprobado por ${tx.amount_in_cents / 100} ${tx.currency}, pero el anticipo de ${reserva.codigo} es ${reserva.anticipo} COP. Revisar a mano.`,
    }
  }
  const devolver = (motivo: 'pago_sin_cabana' | 'pago_repetido') =>
    anotarDevolucionCompleta(supabase, {
      reservaId: reserva.id,
      transaccion: tx.id,
      pagado: reserva.anticipo,
      motivo,
    })
  // Pagó dos veces: por ejemplo, reintentó y el primer pago también se aprobó.
  if (reserva.wompi_transaccion) {
    await devolver('pago_repetido')
    return {
      reserva,
      problema: `Pago ${tx.id} repetido: ${reserva.codigo} ya estaba pagada. Hay que devolver el dinero.`,
    }
  }
  if (reserva.estado === 'cancelada') {
    await devolver('pago_sin_cabana')
    return {
      reserva,
      problema: `Pago ${tx.id} aprobado para ${reserva.codigo}, que estaba cancelada. Hay que devolver el dinero.`,
    }
  }

  // Apartada, o vencida si el pago llegó tarde: se confirma si la cabaña sigue libre.
  const ahora = new Date().toISOString()
  const { data, error } = await supabase
    .from('reservas')
    .update({ estado: 'confirmada', wompi_transaccion: tx.id, pagada_en: ahora, actualizada_en: ahora })
    .eq('id', reserva.id)
    .in('estado', ['apartada', 'vencida'])
    .select(CAMPOS)
    .maybeSingle()
  if (error?.code === CRUCE_DE_RESERVAS) {
    await devolver('pago_sin_cabana')
    return {
      reserva,
      problema: `Pago ${tx.id} aprobado para ${reserva.codigo}, pero el apartado venció y la cabaña ya se ocupó. Hay que devolver el dinero.`,
    }
  }
  if (error) throw new Error(`No se pudo confirmar ${reserva.codigo}: ${error.message}`)

  // Si `data` viene vacío, otro aviso la confirmó un instante antes.
  if (!data) return { reserva: await buscarReserva(supabase, reserva.codigo), problema: null }

  // Se crea en Smoobu para que bloquee Airbnb, Booking y Expedia. Si Smoobu no
  // contesta, el pago igual vale: la tarea de cada 15 minutos lo intenta de nuevo.
  let problema: string | null = null
  if (smoobuConfigurado(env)) {
    try {
      problema = await subirReserva(env, supabase, reserva.id)
    } catch (error) {
      console.error(`No se pudo subir ${reserva.codigo} a Smoobu. Se intentará más tarde.`, error)
    }
  }
  const confirmada = data as unknown as Reserva
  await avisarPago(env, supabase, confirmada)
  return { reserva: confirmada, problema }
}

/** Lo que puede ver el huésped de su reserva (sin datos de contacto). */
export const resumenPublico = (r: Reserva) => ({
  codigo: r.codigo,
  estado: r.estado,
  cabana: r.cabanas?.nombre ?? null,
  llegada: r.llegada,
  salida: r.salida,
  huespedes: r.huespedes,
  total: r.total,
  anticipo: r.anticipo,
  saldo: r.total - r.anticipo,
  apartadaHasta: r.apartada_hasta,
})
