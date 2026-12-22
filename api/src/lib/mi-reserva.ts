// "Mi reserva": el huésped encuentra su reserva en la página con el código y el
// celular o el correo con que reservó, sin depender del enlace que le llegó.

import { z } from 'zod'
import { revisarCancelacion } from './cancelaciones.ts'
import { hoyEnColombia } from './fechas.ts'
import { buscarReserva, normalizarTelefono, type Reserva } from './reservas.ts'
import type { ClienteSupabase } from './supabase.ts'

export const datosDeBusqueda = z.object({
  // Acepta "mdr 7k3p9q" y "7K3P9Q": el código se dicta y se copia a mano.
  codigo: z
    .string()
    .max(40)
    .transform((c) => c.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/^MDR/, ''))
    .pipe(z.string().regex(/^[2-9A-Z]{6}$/))
    .transform((c) => `MDR-${c}`),
  contacto: z.string().trim().min(5).max(200),
})

/** ¿Es el celular o el correo con que se hizo la reserva? */
export function esSuContacto(contacto: Reserva['contactos'], escrito: string): boolean {
  if (!contacto) return false
  if (escrito.includes('@')) return contacto.correo?.trim().toLowerCase() === escrito.toLowerCase()
  return contacto.telefono !== null && contacto.telefono === normalizarTelefono(escrito)
}

/**
 * La reserva, solo si coinciden el código y el contacto. Si no, null, sin decir cuál
 * de los dos falló: así nadie averigua qué códigos existen ni de quién son.
 */
export async function buscarConContacto(
  supabase: ClienteSupabase,
  codigo: string,
  contacto: string,
): Promise<Reserva | null> {
  const r = await buscarReserva(supabase, codigo)
  return r && esSuContacto(r.contactos, contacto) ? r : null
}

/** Cuánto se devolvería si el huésped cancela hoy. Null si ya no se puede cancelar. */
export async function siCancelaHoy(
  supabase: ClienteSupabase,
  r: Reserva,
): Promise<{ valor: number; comision: number } | null> {
  if (r.estado !== 'confirmada' || r.llegada < hoyEnColombia()) return null
  const revision = await revisarCancelacion(supabase, r.codigo, 'huesped')
  if ('error' in revision) return null
  const { valor, comision } = revision.devolucion
  return { valor, comision }
}

/**
 * Cómo va la devolución más reciente de una reserva cancelada. No trae el enlace a
 * /devolucion: con él se cambia la cuenta a donde va la plata, y para eso no basta
 * con saber el código y el celular. Ese lo sigue mandando el anfitrión.
 */
export async function devolucionDe(
  supabase: ClienteSupabase,
  r: Reserva,
): Promise<{ estado: string; valor: number; limite: string } | null> {
  if (r.estado !== 'cancelada') return null
  const { data, error } = await supabase
    .from('devoluciones')
    .select('estado, valor, limite')
    .eq('reserva_id', r.id)
    .order('creada_en', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(`No se pudo leer la devolución de ${r.codigo}: ${error.message}`)
  return data
}
