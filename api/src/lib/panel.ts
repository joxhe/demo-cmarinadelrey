// Lo que ve el anfitrión en el panel. Solo lee; los cambios están en
// cancelaciones.ts y giros.ts.

import { hoyEnColombia } from './fechas.ts'
import {
  esSimulado,
  girosDisponibles,
  girosSimulados,
  nombreBanco,
  puedeAprobar,
  type Destino,
  type QuienAprueba,
} from './giros.ts'
import type { ClienteSupabase } from './supabase.ts'

const PERSONA = 'cabanas ( nombre ), contactos ( nombre, telefono )'
const CAMPOS_RESERVA = `
  codigo, estado, canal, llegada, salida, huespedes, total, anticipo, huesped, pagada_en,
  ${PERSONA}
`

type Persona = {
  cabanas: { nombre: string } | null
  contactos: { nombre: string | null; telefono: string | null } | null
}
type FilaReserva = Persona & {
  codigo: string | null
  estado: string
  canal: string
  llegada: string
  salida: string
  huespedes: number
  total: number | null
  anticipo: number | null
  huesped: string | null
  pagada_en: string | null
}
type FilaDevolucion = {
  id: string
  enlace: string
  estado: 'pendiente' | 'enviada' | 'hecha'
  motivo: string
  pagado: number
  porcentaje: number
  comision: number
  valor: number
  limite: string
  destino: Destino | null
  destino_en: string | null
  aprobada_por: string | null
  aprobada_en: string | null
  hecha_en: string | null
  comprobante: string | null
  ultimo_error: string | null
  pago_id: string | null
  huesped_confirma: 'llego' | 'no_llego' | null
  huesped_confirma_en: string | null
  creada_en: string
  reservas: (Persona & { codigo: string; llegada: string; salida: string }) | null
}

type Movimiento = {
  fecha: string
  tipo: 'entrada' | 'salida'
  concepto: string
  codigo: string
  huesped: string | null
  valor: number
  /** Salió, pero el banco todavía no confirma que llegó. */
  enCamino: boolean
}

/** Días que se muestran los problemas que dejaron los avisos de Smoobu y Wompi. */
const DIAS_DE_PROBLEMAS = 7

/** Wompi dice que un giro a otro banco se demora máximo 24 horas. Si pasa de ahí, se alerta. */
const HORAS_EN_CAMINO = 24

export async function resumenDelPanel(env: Env, supabase: ClienteSupabase, quien: QuienAprueba) {
  const haceUnosDias = new Date(Date.now() - DIAS_DE_PROBLEMAS * 86_400_000).toISOString()
  const [proximas, sinDefinir, pagadas, devoluciones, problemas] = await Promise.all([
    supabase
      .from('reservas')
      .select(CAMPOS_RESERVA)
      .in('estado', ['confirmada', 'apartada'])
      .gte('salida', hoyEnColombia())
      .order('llegada')
      .limit(200),
    // Directas pagadas que se cancelaron en Smoobu: falta decir quién canceló
    // para saber cuánto se devuelve.
    supabase
      .from('reservas')
      .select(CAMPOS_RESERVA)
      .eq('estado', 'cancelada')
      .not('wompi_transaccion', 'is', null)
      .is('cancelada_por', null)
      .order('llegada'),
    supabase
      .from('reservas')
      .select(CAMPOS_RESERVA)
      .not('wompi_transaccion', 'is', null)
      .order('pagada_en', { ascending: false }),
    supabase
      .from('devoluciones')
      .select(
        `id, enlace, estado, motivo, pagado, porcentaje, comision, valor, limite, destino, destino_en,
         aprobada_por, aprobada_en, hecha_en, comprobante, ultimo_error, creada_en, pago_id,
         huesped_confirma, huesped_confirma_en,
         reservas ( codigo, llegada, salida, ${PERSONA} )`,
      )
      .order('limite'),
    supabase
      .from('eventos')
      .select('id, error, recibido_en')
      .not('error', 'is', null)
      .gte('recibido_en', haceUnosDias)
      .order('recibido_en', { ascending: false })
      .limit(10),
  ])
  for (const { error } of [proximas, sinDefinir, pagadas, devoluciones, problemas]) {
    if (error) throw new Error(`No se pudo armar el panel: ${error.message}`)
  }

  const filas = devoluciones.data as unknown as FilaDevolucion[]
  const movimientos = armarMovimientos(pagadas.data as unknown as FilaReserva[], filas)
  return {
    usuario: { nombre: quien.nombre, rol: quien.rol, tope: quien.tope_devolucion },
    hoy: hoyEnColombia(),
    girosDisponibles: girosDisponibles(env),
    girosSimulados,
    reservas: (proximas.data as unknown as FilaReserva[]).map(verReserva),
    sinDefinir: (sinDefinir.data as unknown as FilaReserva[]).map(verReserva),
    devoluciones: filas.map((d) => verDevolucion(d, quien)),
    movimientos,
    saldo: movimientos.reduce((s, m) => s + (m.tipo === 'entrada' ? m.valor : -m.valor), 0),
    problemas: problemas.data as { id: number; error: string; recibido_en: string }[],
  }
}

const verReserva = (r: FilaReserva) => ({
  codigo: r.codigo,
  estado: r.estado,
  canal: r.canal,
  cabana: r.cabanas?.nombre ?? null,
  huesped: r.contactos?.nombre ?? r.huesped,
  telefono: r.contactos?.telefono ?? null,
  llegada: r.llegada,
  salida: r.salida,
  huespedes: r.huespedes,
  total: r.total,
  anticipo: r.anticipo,
  // Solo las directas con el anticipo pagado se cancelan desde aquí.
  cancelable: r.pagada_en !== null,
})

const verDevolucion = (d: FilaDevolucion, quien: QuienAprueba) => ({
  id: d.id,
  enlace: d.enlace,
  estado: d.estado,
  motivo: d.motivo,
  pagado: d.pagado,
  porcentaje: d.porcentaje,
  comision: d.comision,
  valor: d.valor,
  limite: d.limite,
  destino: d.destino && { ...d.destino, nombreBanco: nombreBanco(d.destino.banco) },
  destinoEn: d.destino_en,
  aprobadaPor: d.aprobada_por,
  aprobadaEn: d.aprobada_en,
  hechaEn: d.hecha_en,
  comprobante: d.comprobante,
  referencia: d.pago_id,
  simulada: esSimulado(d.pago_id),
  demorada:
    d.estado === 'enviada' &&
    d.aprobada_en !== null &&
    Date.now() - Date.parse(d.aprobada_en) > HORAS_EN_CAMINO * 3_600_000,
  confirma: d.huesped_confirma,
  confirmaEn: d.huesped_confirma_en,
  ultimoError: d.ultimo_error,
  puedoAprobar: puedeAprobar(quien, d.valor),
  codigo: d.reservas?.codigo ?? null,
  cabana: d.reservas?.cabanas?.nombre ?? null,
  huesped: d.reservas?.contactos?.nombre ?? null,
  telefono: d.reservas?.contactos?.telefono ?? null,
  llegada: d.reservas?.llegada ?? null,
  salida: d.reservas?.salida ?? null,
})

/** Toda la plata que entró por la página y la que salió en devoluciones, de lo más nuevo a lo más viejo. */
function armarMovimientos(pagadas: FilaReserva[], devoluciones: FilaDevolucion[]): Movimiento[] {
  const movimientos: Movimiento[] = []
  for (const r of pagadas) {
    if (!r.pagada_en || !r.anticipo || !r.codigo) continue
    movimientos.push({
      fecha: r.pagada_en,
      tipo: 'entrada',
      concepto: 'Anticipo',
      codigo: r.codigo,
      huesped: r.contactos?.nombre ?? null,
      valor: r.anticipo,
      enCamino: false,
    })
  }
  for (const d of devoluciones) {
    const deQuien = { codigo: d.reservas?.codigo ?? '', huesped: d.reservas?.contactos?.nombre ?? null }
    // Estos pagos no confirmaron ninguna reserva, así que no están en la lista de arriba.
    if (d.motivo === 'pago_repetido' || d.motivo === 'pago_sin_cabana') {
      movimientos.push({
        ...deQuien,
        fecha: d.creada_en,
        tipo: 'entrada',
        concepto: d.motivo === 'pago_repetido' ? 'Pago repetido' : 'Pago sin cabaña',
        valor: d.pagado,
        enCamino: false,
      })
    }
    if (d.estado !== 'pendiente') {
      movimientos.push({
        ...deQuien,
        fecha: d.hecha_en ?? d.aprobada_en ?? d.creada_en,
        tipo: 'salida',
        concepto: 'Devolución',
        valor: d.valor,
        enCamino: d.estado === 'enviada',
      })
    }
  }
  return movimientos.sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha))
}
