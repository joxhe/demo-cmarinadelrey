// Los contactos y las reservas en un Excel, para el dueño. Solo lee.

import { libroDeExcel, type Hoja } from './excel.ts'
import { diasEntre } from './fechas.ts'
import type { Canal as CanalDelChat } from './reservas.ts'
import type { ClienteSupabase } from './supabase.ts'

type FilaContacto = {
  id: string
  nombre: string | null
  telefono: string | null
  correo: string | null
  canal: CanalDelChat
  acepta_datos: boolean
  acepta_datos_en: string | null
  creado_en: string
}

type FilaReserva = {
  codigo: string | null
  estado: 'apartada' | 'confirmada' | 'cancelada'
  canal: string
  llegada: string
  salida: string
  huespedes: number
  total: number | null
  anticipo: number | null
  huesped: string | null
  pagada_en: string | null
  cancelada_en: string | null
  contacto_id: string | null
  cabanas: { nombre: string } | null
  contactos: { nombre: string | null; telefono: string | null; correo: string | null } | null
  conversaciones: { canal: CanalDelChat } | null
}

const CANALES: Record<string, string> = {
  directa: 'Directa',
  airbnb: 'Airbnb',
  booking: 'Booking',
  expedia: 'Expedia',
  otro: 'Otro canal',
}

/** Por dónde escribió. Las de la página no dicen si fue por el formulario o por el chat. */
const DE_DONDE: Record<CanalDelChat, string> = {
  web: 'Página',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  facebook: 'Facebook',
}

/** En las reservas sí se sabe: si no hay chat, se hizo en el formulario. */
const hechaPor = (chat: CanalDelChat | undefined) =>
  chat === 'web' ? 'Chat de la página' : chat ? DE_DONDE[chat] : 'Página'

const ESTADOS: Record<FilaReserva['estado'], string> = {
  apartada: 'Esperando el pago',
  confirmada: 'Confirmada',
  cancelada: 'Cancelada',
}

export async function libroDeContactos(supabase: ClienteSupabase): Promise<Uint8Array<ArrayBuffer>> {
  const [contactos, reservas] = await Promise.all([
    todas<FilaContacto>('los contactos', (desde, hasta) =>
      supabase
        .from('contactos')
        .select('id, nombre, telefono, correo, canal, acepta_datos, acepta_datos_en, creado_en')
        .order('creado_en')
        .order('id')
        .range(desde, hasta),
    ),
    // Las vencidas nunca se pagaron y los bloqueos no son de nadie.
    todas<FilaReserva>('las reservas', (desde, hasta) =>
      supabase
        .from('reservas')
        .select(
          `codigo, estado, canal, llegada, salida, huespedes, total, anticipo, huesped, pagada_en,
           cancelada_en, contacto_id, cabanas ( nombre ), contactos ( nombre, telefono, correo ),
           conversaciones ( canal )`,
        )
        .neq('estado', 'vencida')
        .neq('canal', 'bloqueo')
        .order('llegada', { ascending: false })
        .order('id')
        .range(desde, hasta),
    ),
  ])
  return libroDeExcel([hojaDeContactos(contactos, reservas), hojaDeReservas(reservas)])
}

function hojaDeContactos(contactos: FilaContacto[], reservas: FilaReserva[]): Hoja {
  const confirmadas = new Map<string, FilaReserva[]>()
  for (const r of reservas) {
    if (r.estado !== 'confirmada' || !r.contacto_id) continue
    confirmadas.set(r.contacto_id, [...(confirmadas.get(r.contacto_id) ?? []), r])
  }
  const orden = [...contactos].sort((a, b) =>
    (a.nombre ?? '').localeCompare(b.nombre ?? '', 'es', { sensitivity: 'base' }),
  )
  return {
    nombre: 'Contactos',
    columnas: [
      { titulo: 'Nombre', ancho: 28 },
      { titulo: 'Celular', ancho: 16 },
      { titulo: 'Correo', ancho: 30 },
      { titulo: 'Último canal', ancho: 14 },
      { titulo: 'Reservas confirmadas', ancho: 12, tipo: 'numero' },
      { titulo: 'Última llegada', ancho: 14, tipo: 'fecha' },
      { titulo: 'Total reservado', ancho: 16, tipo: 'pesos' },
      { titulo: 'Autorizó sus datos', ancho: 18, tipo: 'fechaHora' },
      { titulo: 'Registrado', ancho: 18, tipo: 'fechaHora' },
    ],
    filas: orden.map((c) => {
      const suyas = confirmadas.get(c.id) ?? []
      const ultima = suyas.reduce<string | null>((max, r) => (max && max > r.llegada ? max : r.llegada), null)
      return [
        c.nombre,
        c.telefono,
        c.correo,
        DE_DONDE[c.canal] ?? c.canal,
        suyas.length,
        ultima,
        suyas.reduce((suma, r) => suma + (r.total ?? 0), 0),
        c.acepta_datos ? c.acepta_datos_en : null,
        c.creado_en,
      ]
    }),
  }
}

function hojaDeReservas(reservas: FilaReserva[]): Hoja {
  return {
    nombre: 'Reservas',
    columnas: [
      { titulo: 'Código', ancho: 12 },
      { titulo: 'Estado', ancho: 17 },
      { titulo: 'Canal', ancho: 11 },
      { titulo: 'Hecha por', ancho: 12 },
      { titulo: 'Cabaña', ancho: 11 },
      { titulo: 'Llegada', ancho: 12, tipo: 'fecha' },
      { titulo: 'Salida', ancho: 12, tipo: 'fecha' },
      { titulo: 'Noches', ancho: 9, tipo: 'numero' },
      { titulo: 'Huéspedes', ancho: 11, tipo: 'numero' },
      { titulo: 'Total', ancho: 14, tipo: 'pesos' },
      { titulo: 'Anticipo', ancho: 14, tipo: 'pesos' },
      { titulo: 'Huésped', ancho: 28 },
      { titulo: 'Celular', ancho: 16 },
      { titulo: 'Correo', ancho: 30 },
      { titulo: 'Pagada', ancho: 17, tipo: 'fechaHora' },
      { titulo: 'Cancelada', ancho: 17, tipo: 'fechaHora' },
    ],
    filas: reservas.map((r) => [
      r.codigo,
      ESTADOS[r.estado] ?? r.estado,
      CANALES[r.canal] ?? r.canal,
      r.canal === 'directa' ? hechaPor(r.conversaciones?.canal) : null,
      r.cabanas?.nombre ?? null,
      r.llegada,
      r.salida,
      diasEntre(r.llegada, r.salida),
      r.huespedes,
      r.total,
      r.anticipo,
      r.contactos?.nombre ?? r.huesped,
      r.contactos?.telefono ?? null,
      r.contactos?.correo ?? null,
      r.pagada_en,
      r.cancelada_en,
    ]),
  }
}

const DE_A = 1000

/** Supabase entrega máximo 1.000 filas por consulta: se piden de a 1.000 hasta que no haya más. */
async function todas<T>(
  que: string,
  pedir: (
    desde: number,
    hasta: number,
  ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const filas: T[] = []
  for (let desde = 0; ; desde += DE_A) {
    const { data, error } = await pedir(desde, desde + DE_A - 1)
    if (error) throw new Error(`No se pudieron leer ${que}: ${error.message}`)
    filas.push(...((data ?? []) as T[]))
    if (!data || data.length < DE_A) return filas
  }
}
