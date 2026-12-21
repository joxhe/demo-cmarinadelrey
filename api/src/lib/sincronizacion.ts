// Mantiene iguales las reservas de Smoobu y las de nuestra base de datos.
//
//   Smoobu → base de datos: las de Airbnb, Booking y Expedia, y lo que cambie el
//                           anfitrión en Smoobu. Llegan por aviso (webhook).
//   Base de datos → Smoobu: las directas, cuando se paga el anticipo.
//
// Si algo no coincide, manda Smoobu: es quien habla con los demás canales.

import { hoyEnColombia, sumarDias } from './fechas.ts'
import {
  CANALES_SMOOBU,
  canalDe,
  cancelarReserva,
  consultarReserva,
  crearReserva,
  ErrorSmoobu,
  estaCancelada,
  listarCabanas,
  listarReservas,
  marcaCanal,
  marcaReserva,
  reservaMarcada,
  type Canal,
  type ReservaSmoobu,
} from './smoobu.ts'
import type { Canal as CanalDelChat } from './reservas.ts'
import { CRUCE_DE_RESERVAS, type ClienteSupabase } from './supabase.ts'

/** Código de Postgres cuando ya existe una fila con ese valor único. */
const REPETIDA = '23505'

/** Cuánto hacia adelante se compara con Smoobu. */
const DIAS_ADELANTE = 365

/**
 * Cambios por vuelta de la sincronización. El plan gratis de Cloudflare permite
 * 50 consultas externas por ejecución y cada cambio gasta 4 o 5. Lo que falte
 * queda para la siguiente vuelta.
 */
const CAMBIOS_POR_VUELTA = 7

/** Una reserva de nuestra base de datos, con lo que se compara con Smoobu. */
const CAMPOS =
  'id, codigo, cabana_id, llegada, salida, huespedes, canal, estado, total, huesped, smoobu_id, wompi_transaccion, cancelada_por'

type Fila = {
  id: string
  codigo: string | null
  cabana_id: number
  llegada: string
  salida: string
  huespedes: number
  canal: Canal
  estado: 'apartada' | 'confirmada' | 'cancelada' | 'vencida'
  total: number | null
  huesped: string | null
  smoobu_id: number | null
  wompi_transaccion: string | null
  cancelada_por: string | null
}

export type ResultadoReserva = {
  cambio: boolean
  /** Algo que el anfitrión tiene que revisar a mano (p. ej. una doble reserva). */
  problema: string | null
}

const SIN_CAMBIOS: ResultadoReserva = { cambio: false, problema: null }

// ---------------------------------------------------------------------------
// Cabañas
// ---------------------------------------------------------------------------

/**
 * Busca cada cabaña en Smoobu por su nombre y guarda el id que tiene allá.
 * Así, para cambiar de cuenta de Smoobu basta con cambiar las llaves.
 * Devuelve id de Smoobu → id nuestro.
 */
async function emparejarCabanas(env: Env, supabase: ClienteSupabase): Promise<Map<number, number>> {
  const [enSmoobu, nuestras] = await Promise.all([
    listarCabanas(env),
    supabase.from('cabanas').select('id, nombre, smoobu_id'),
  ])
  if (nuestras.error) throw new Error(`No se pudieron leer las cabañas: ${nuestras.error.message}`)

  const pares = new Map<number, number>()
  for (const cabana of nuestras.data as { id: number; nombre: string; smoobu_id: number | null }[]) {
    const igual = enSmoobu.find((c) => c.name.trim().toLowerCase() === cabana.nombre.trim().toLowerCase())
    if (!igual) continue
    pares.set(igual.id, cabana.id)
    if (cabana.smoobu_id === igual.id) continue
    const { error } = await supabase.from('cabanas').update({ smoobu_id: igual.id }).eq('id', cabana.id)
    if (error) throw new Error(`No se pudo emparejar ${cabana.nombre} con Smoobu: ${error.message}`)
  }
  return pares
}

/** Nuestro id de una cabaña de Smoobu. Null si no es ninguna de las nuestras. */
async function idDeCabana(env: Env, supabase: ClienteSupabase, smoobuId: number): Promise<number | null> {
  const { data, error } = await supabase.from('cabanas').select('id').eq('smoobu_id', smoobuId).maybeSingle()
  if (error) throw new Error(`No se pudo buscar la cabaña: ${error.message}`)
  return (data?.id as number | undefined) ?? (await emparejarCabanas(env, supabase)).get(smoobuId) ?? null
}

/** El id en Smoobu de una cabaña nuestra. Null si allá no existe. */
async function idEnSmoobu(env: Env, supabase: ClienteSupabase, cabanaId: number): Promise<number | null> {
  const { data, error } = await supabase.from('cabanas').select('smoobu_id').eq('id', cabanaId).maybeSingle()
  if (error) throw new Error(`No se pudo buscar la cabaña: ${error.message}`)
  if (data?.smoobu_id) return data.smoobu_id as number
  for (const [enSmoobu, nuestro] of await emparejarCabanas(env, supabase)) {
    if (nuestro === cabanaId) return enSmoobu
  }
  return null
}

// ---------------------------------------------------------------------------
// De Smoobu a la base de datos
// ---------------------------------------------------------------------------

/**
 * La cancelamos nosotros, pero en Smoobu sigue activa porque no se pudo avisar.
 * Es el único caso en que no manda Smoobu.
 */
const faltaCancelarAlla = (actual: Fila | null, r: ReservaSmoobu) =>
  Boolean(actual?.cancelada_por) && !estaCancelada(r)

/** Lo que hay que escribir para que nuestra reserva quede como la de Smoobu. Null si ya está igual. */
function cambiosPara(actual: Fila | null, r: ReservaSmoobu, cabanaId: number): Partial<Fila> | null {
  // Una cancelada que nunca tuvimos no interesa.
  if (!actual && estaCancelada(r)) return null
  if (faltaCancelarAlla(actual, r)) return null

  const nuevos: Partial<Fila> = {
    smoobu_id: r.id,
    cabana_id: cabanaId,
    llegada: r.arrival,
    salida: r.departure,
    estado: estaCancelada(r) ? 'cancelada' : 'confirmada',
  }
  // En las que creamos nosotros, el precio, el canal y el huésped ya los tenemos.
  const esNuestra = actual !== null && (actual.codigo !== null || reservaMarcada(r) === actual.id)
  if (!esNuestra) {
    nuevos.canal = canalDe(r)
    nuevos.huespedes = Math.min(Math.max((r.adults ?? 0) + (r.children ?? 0), 1), 12)
    nuevos.total = r.price == null ? null : Math.round(r.price)
    nuevos.huesped = r['guest-name']?.trim() || null
  }
  if (!actual) return nuevos
  const distinto = (Object.keys(nuevos) as (keyof Fila)[]).some((campo) => nuevos[campo] !== actual[campo])
  return distinto ? nuevos : null
}

/** Nuestra fila para una reserva de Smoobu: por su id de allá o por la marca que le pusimos. */
async function buscarFila(supabase: ClienteSupabase, r: ReservaSmoobu): Promise<Fila | null> {
  const porId = await supabase.from('reservas').select(CAMPOS).eq('smoobu_id', r.id).maybeSingle()
  if (porId.error) throw new Error(`No se pudo buscar la reserva: ${porId.error.message}`)
  if (porId.data) return porId.data as unknown as Fila
  const marcada = reservaMarcada(r)
  if (!marcada) return null
  const porMarca = await supabase.from('reservas').select(CAMPOS).eq('id', marcada).maybeSingle()
  if (porMarca.error) throw new Error(`No se pudo buscar la reserva: ${porMarca.error.message}`)
  return porMarca.data as unknown as Fila | null
}

/** Guarda en la base de datos una reserva tal como está en Smoobu. Se puede repetir sin daño. */
async function guardarReserva(
  supabase: ClienteSupabase,
  r: ReservaSmoobu,
  cabanaId: number,
): Promise<ResultadoReserva> {
  for (let intento = 1; intento <= 3; intento++) {
    const actual = await buscarFila(supabase, r)
    const cambios = cambiosPara(actual, r, cabanaId)
    if (!cambios) return SIN_CAMBIOS

    const { error } = actual
      ? await supabase
          .from('reservas')
          .update({ ...cambios, actualizada_en: new Date().toISOString() })
          .eq('id', actual.id)
      : await supabase.from('reservas').insert(cambios)
    if (!error) {
      // Una directa pagada que cancelaron en Smoobu y no en nuestro sistema.
      const sinDevolucion =
        actual?.estado === 'confirmada' && cambios.estado === 'cancelada' && actual.wompi_transaccion !== null
      return {
        cambio: true,
        problema: sinDevolucion
          ? `${actual.codigo} se canceló en Smoobu y tiene el anticipo pagado. Falta definir la devolución.`
          : null,
      }
    }

    // Otro aviso de la misma reserva la guardó un instante antes: se vuelve a mirar.
    if (error.code === REPETIDA) continue
    if (error.code !== CRUCE_DE_RESERVAS) {
      throw new Error(`No se pudo guardar la reserva ${r.id} de Smoobu: ${error.message}`)
    }

    // Choca con otra. Si es un apartado sin pagar, gana la de Smoobu, que ya es
    // una reserva firme. Si ese huésped alcanza a pagar, aplicarPago avisa que
    // hay que devolverle el dinero.
    const apartados = await supabase
      .from('reservas')
      .update({ estado: 'vencida', actualizada_en: new Date().toISOString() })
      .eq('cabana_id', cabanaId)
      .eq('estado', 'apartada')
      .lt('llegada', r.departure)
      .gt('salida', r.arrival)
      .select('id')
    if (apartados.error) throw new Error(`No se pudo liberar el apartado: ${apartados.error.message}`)
    if (apartados.data.length === 0) break
  }
  return {
    cambio: false,
    problema: `Posible doble reserva: la ${r.id} de Smoobu (${r.channel.name}, ${r.apartment.name}, ${r.arrival} a ${r.departure}) choca con otra confirmada. Revisar a mano.`,
  }
}

/**
 * Le pregunta a Smoobu cómo está una reserva y la deja igual en la base de datos.
 * `cabanas` (id de Smoobu → id nuestro) ahorra una consulta si ya se tiene.
 */
export async function traerReserva(
  env: Env,
  supabase: ClienteSupabase,
  smoobuId: number,
  cabanas?: Map<number, number>,
): Promise<ResultadoReserva> {
  const r = await consultarReserva(env, smoobuId)
  if (!r) {
    // La borraron en Smoobu.
    const { data, error } = await supabase
      .from('reservas')
      .update({ estado: 'cancelada', actualizada_en: new Date().toISOString() })
      .eq('smoobu_id', smoobuId)
      .eq('estado', 'confirmada')
      .select('id')
    if (error) throw new Error(`No se pudo cancelar la reserva ${smoobuId}: ${error.message}`)
    return { cambio: data.length > 0, problema: null }
  }
  const cabanaId = cabanas?.get(r.apartment.id) ?? (await idDeCabana(env, supabase, r.apartment.id))
  if (!cabanaId) return { cambio: false, problema: cabanaDesconocida(r) }
  if (faltaCancelarAlla(await buscarFila(supabase, r), r)) {
    await cancelarReserva(env, smoobuId)
    return { cambio: true, problema: null }
  }
  return guardarReserva(supabase, r, cabanaId)
}

const cabanaDesconocida = (r: ReservaSmoobu) =>
  `La reserva ${r.id} de Smoobu es de "${r.apartment.name}", que no se llama como ninguna de nuestras cabañas.`

// ---------------------------------------------------------------------------
// De la base de datos a Smoobu
// ---------------------------------------------------------------------------

/** Reservas activas de Smoobu que ocupan alguna noche entre esas fechas. */
async function reservasQueCruzan(env: Env, cabanaSmoobuId: number, llegada: string, salida: string) {
  // Se piden 30 días antes para no perder una estadía que empezó antes de la llegada.
  const cercanas = await listarReservas(env, { desde: sumarDias(llegada, -30), hasta: salida, cabanaSmoobuId })
  return cercanas.filter((r) => !estaCancelada(r) && r.arrival < salida && r.departure > llegada)
}

/**
 * Para la nota de Smoobu. Allá todas salen como "Reserva directa", que es lo que
 * son: no pasaron por Airbnb, Booking ni Expedia.
 */
const DESDE_UN_CHAT: Record<CanalDelChat, string> = {
  web: 'hecha en el chat de la página',
  whatsapp: 'hecha por WhatsApp',
  instagram: 'hecha por Instagram',
  facebook: 'hecha por Facebook',
}
const deDonde = (chat: CanalDelChat | undefined) =>
  (chat && DESDE_UN_CHAT[chat]) ?? 'hecha en la página'

/**
 * Crea en Smoobu una reserva confirmada de nuestra base de datos, para que
 * bloquee los demás canales. Si ya está allá, no hace nada. Devuelve el
 * problema que haya que revisar a mano, o null.
 */
export async function subirReserva(env: Env, supabase: ClienteSupabase, reservaId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('reservas')
    .select(`${CAMPOS}, anticipo, contactos ( nombre, correo, telefono ), conversaciones ( canal )`)
    .eq('id', reservaId)
    .maybeSingle()
  if (error) throw new Error(`No se pudo leer la reserva ${reservaId}: ${error.message}`)
  const r = data as unknown as
    | (Fila & {
        anticipo: number | null
        contactos: { nombre: string | null; correo: string | null; telefono: string | null } | null
        /** El chat donde se hizo. Null si se hizo en el formulario de la página. */
        conversaciones: { canal: CanalDelChat } | null
      })
    | null
  if (!r || r.smoobu_id || r.estado !== 'confirmada') return null

  const nombreCorto = r.codigo ?? `${r.canal} del ${r.llegada} al ${r.salida}`
  const cabanaSmoobuId = await idEnSmoobu(env, supabase, r.cabana_id)
  if (!cabanaSmoobuId) return `No se pudo subir ${nombreCorto}: su cabaña no existe en Smoobu.`

  const [nombre = 'Huésped', ...apellidos] = (r.contactos?.nombre ?? '').split(/\s+/).filter(Boolean)
  let smoobuId: number
  try {
    smoobuId = await crearReserva(env, {
      cabanaSmoobuId,
      canal: CANALES_SMOOBU.directa,
      llegada: r.llegada,
      salida: r.salida,
      nombre,
      apellido: apellidos.join(' ') || '-',
      // Smoobu exige un correo. Los datos de prueba no tienen; ese no le llega a nadie.
      correo: r.contactos?.correo ?? 'sin-correo@example.com',
      telefono: r.contactos?.telefono ?? null,
      adultos: r.huespedes,
      total: r.total ?? 0,
      anticipo: r.anticipo ?? 0,
      nota: [
        r.codigo ? `Reserva ${r.codigo} ${deDonde(r.conversaciones?.canal)}.` : 'Reserva de ejemplo.',
        r.canal === 'directa' ? '' : marcaCanal(r.canal),
        marcaReserva(r.id),
      ]
        .filter(Boolean)
        .join(' '),
    })
  } catch (error) {
    if (!(error instanceof ErrorSmoobu) || error.estado !== 400) throw error
    // Smoobu la rechazó. Si lo que estorba es esta misma reserva, que se subió
    // en un intento anterior, solo falta anotar su id.
    const cruces = await reservasQueCruzan(env, cabanaSmoobuId, r.llegada, r.salida)
    const misma = cruces.find((otra) => reservaMarcada(otra) === r.id)
    if (!misma) {
      return cruces.length > 0
        ? `Doble reserva: ${nombreCorto} está confirmada, pero en Smoobu esas fechas ya son de la reserva ${cruces[0]?.id} (${cruces[0]?.channel.name}). Revisar a mano.`
        : `Smoobu no aceptó ${nombreCorto}. Revisar a mano. ${error.message}`
    }
    smoobuId = misma.id
  }

  // Si el aviso de Smoobu llegó primero, ya quedó anotado y esto no cambia nada.
  const anotar = await supabase.from('reservas').update({ smoobu_id: smoobuId }).eq('id', r.id).is('smoobu_id', null)
  if (anotar.error) throw new Error(`No se pudo anotar el id de Smoobu en ${nombreCorto}: ${anotar.error.message}`)
  return null
}

/**
 * Antes de apartar, confirma con Smoobu que nadie haya tomado esas noches. Si
 * encuentra una reserva que no teníamos, la guarda para que el calendario la muestre.
 */
export async function sigueLibreEnSmoobu(
  env: Env,
  supabase: ClienteSupabase,
  { cabanaId, llegada, salida }: { cabanaId: number; llegada: string; salida: string },
): Promise<boolean> {
  const cabanaSmoobuId = await idEnSmoobu(env, supabase, cabanaId)
  if (!cabanaSmoobuId) return true
  const cruces = await reservasQueCruzan(env, cabanaSmoobuId, llegada, salida)
  for (const r of cruces) {
    const { problema } = await guardarReserva(supabase, r, cabanaId)
    if (problema) console.error(problema)
  }
  return cruces.length === 0
}

// ---------------------------------------------------------------------------
// Revisión completa
// ---------------------------------------------------------------------------

export type ResumenSincronizacion = {
  /** Reservas de Smoobu que se guardaron o cambiaron en la base de datos. */
  traidas: number
  /** Reservas nuestras que se crearon en Smoobu. */
  subidas: number
  /** True si quedaron cambios para la siguiente vuelta. */
  quedanPendientes: boolean
  problemas: string[]
}

/** Compara los próximos 12 meses con Smoobu y corrige lo que no coincida. */
export async function sincronizarConSmoobu(env: Env, supabase: ClienteSupabase): Promise<ResumenSincronizacion> {
  const hoy = hoyEnColombia()
  const limite = sumarDias(hoy, DIAS_ADELANTE)
  const cabanas = await emparejarCabanas(env, supabase)
  // Nuestras reservas se leen antes que las de Smoobu: si una directa se sube en
  // medio, aparece en la lista de Smoobu y no se toma por borrada.
  const consulta = await supabase.from('reservas').select(CAMPOS).gte('salida', hoy)
  if (consulta.error) throw new Error(`No se pudieron leer las reservas: ${consulta.error.message}`)
  const filas = consulta.data as unknown as Fila[]
  const enSmoobu = await listarReservas(env, { desde: hoy, hasta: limite })

  const resumen: ResumenSincronizacion = { traidas: 0, subidas: 0, quedanPendientes: false, problemas: [] }
  let cambios = 0
  /** Cuenta un cambio más. False si ya no caben en esta vuelta. */
  const cabeOtro = () => {
    if (cambios >= CAMBIOS_POR_VUELTA) resumen.quedanPendientes = true
    else cambios++
    return !resumen.quedanPendientes
  }
  // Un error en una reserva no debe frenar las demás.
  const intentar = async (tarea: () => Promise<void>) => {
    try {
      await tarea()
    } catch (error) {
      resumen.problemas.push(error instanceof Error ? error.message : String(error))
    }
  }
  // La lista puede tener unos segundos de vieja, así que se vuelve a consultar
  // cada reserva justo antes de guardarla.
  const traer = (smoobuId: number) =>
    intentar(async () => {
      const { cambio, problema } = await traerReserva(env, supabase, smoobuId, cabanas)
      if (cambio) resumen.traidas++
      if (problema) resumen.problemas.push(problema)
    })

  // 1. Lo que hay en Smoobu.
  const porSmoobuId = new Map(filas.map((f) => [f.smoobu_id, f]))
  const porId = new Map(filas.map((f) => [f.id, f]))
  // Primero las canceladas, para que liberen sus noches antes de guardar las demás.
  const enOrden = [...enSmoobu].sort((a, b) => Number(estaCancelada(b)) - Number(estaCancelada(a)))
  for (const r of enOrden) {
    const actual = porSmoobuId.get(r.id) ?? porId.get(reservaMarcada(r) ?? '') ?? null
    const cabanaId = cabanas.get(r.apartment.id)
    if (!cabanaId) {
      if (!estaCancelada(r)) resumen.problemas.push(cabanaDesconocida(r))
      continue
    }
    if (!cambiosPara(actual, r, cabanaId) && !faltaCancelarAlla(actual, r)) continue
    if (!cabeOtro()) return resumen
    await traer(r.id)
  }

  // 2. Las que ya no aparecen en la lista: se pregunta una por una antes de
  //    cancelarlas, por si la lista vino incompleta.
  const idsEnSmoobu = new Set(enSmoobu.map((r) => r.id))
  for (const f of filas) {
    if (!f.smoobu_id || f.estado !== 'confirmada' || idsEnSmoobu.has(f.smoobu_id)) continue
    if (f.salida <= hoy || f.llegada >= limite) continue
    if (!cabeOtro()) return resumen
    await traer(f.smoobu_id)
  }

  // 3. Las confirmadas que no se han podido subir.
  for (const f of filas) {
    if (f.smoobu_id || f.estado !== 'confirmada' || f.llegada < hoy) continue
    if (!cabeOtro()) return resumen
    await intentar(async () => {
      const problema = await subirReserva(env, supabase, f.id)
      if (problema) resumen.problemas.push(problema)
      else resumen.subidas++
    })
  }
  return resumen
}
