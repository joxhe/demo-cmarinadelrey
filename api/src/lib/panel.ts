// Lo que ve el anfitrión en el panel. Solo lee; los cambios están en
// cancelaciones.ts y giros.ts.

import { hoyEnColombia } from './fechas.ts'
import {
  cuentaCorta,
  esSimulado,
  girosDisponibles,
  girosSimulados,
  nombreBanco,
  puedeAprobar,
  type Destino,
  type QuienAprueba,
} from './giros.ts'
import {
  CAMPOS_HUESPED,
  enlaceDeRegistro,
  reporteSimulado,
  verHuesped,
  type FilaHuesped,
} from './registro.ts'
import type { ClienteSupabase } from './supabase.ts'

const PERSONA = 'cabanas ( nombre ), contactos ( nombre, telefono )'
const CAMPOS_RESERVA = `
  codigo, estado, canal, llegada, salida, huespedes, total, anticipo, huesped, pagada_en,
  ${PERSONA}
`

// Las próximas llevan el registro de huéspedes para la TRA. La tabla se trae como
// `registrados` porque `huespedes` ya es la columna con cuántas personas vienen.
const CAMPOS_PROXIMA = `${CAMPOS_RESERVA}, motivo_viaje, registro_en, tra_enviada_en, tra_referencia,
  registrados:huespedes ( ${CAMPOS_HUESPED} )`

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
type FilaProxima = FilaReserva & {
  motivo_viaje: string | null
  registro_en: string | null
  tra_enviada_en: string | null
  tra_referencia: string | null
  registrados: FilaHuesped[]
}
type FilaHistorial = {
  id: number
  paso:
    | 'cuenta'
    | 'aprobada'
    | 'rechazada'
    | 'hecha'
    | 'hecha_a_mano'
    | 'no_llego'
    | 'llego'
    | 'reabierta'
    | 'resuelta'
  quien: string | null
  referencia: string | null
  detalle: string | null
  destino: Destino | null
  creado_en: string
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
  resuelta_por: string | null
  resuelta_en: string | null
  resuelta_nota: string | null
  creada_en: string
  reservas:
    | (Persona & { codigo: string; llegada: string; salida: string; cancelada_usuario: string | null })
    | null
  devoluciones_historial: FilaHistorial[]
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
      .select(CAMPOS_PROXIMA)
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
         huesped_confirma, huesped_confirma_en, resuelta_por, resuelta_en, resuelta_nota,
         reservas ( codigo, llegada, salida, cancelada_usuario, ${PERSONA} ),
         devoluciones_historial ( id, paso, quien, referencia, detalle, destino, creado_en )`,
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
  for (const d of filas) d.devoluciones_historial.sort((a, b) => a.id - b.id)
  const movimientos = armarMovimientos(pagadas.data as unknown as FilaReserva[], filas)
  return {
    usuario: { nombre: quien.nombre, rol: quien.rol, tope: quien.tope_devolucion },
    hoy: hoyEnColombia(),
    girosDisponibles: girosDisponibles(env),
    girosSimulados,
    reservas: await Promise.all((proximas.data as unknown as FilaProxima[]).map((r) => verProxima(env, r))),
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

/**
 * Una reserva próxima, con su registro de huéspedes. Solo las directas pagadas
 * tienen enlace de registro: las de Airbnb, Booking y Expedia se registran al llegar.
 */
const verProxima = async (env: Env, r: FilaProxima) => ({
  ...verReserva(r),
  registro:
    r.codigo && r.estado === 'confirmada' && r.pagada_en
      ? {
          enlace: await enlaceDeRegistro(env, r.codigo),
          motivo: r.motivo_viaje,
          registradoEn: r.registro_en,
          reportadoEn: r.tra_enviada_en,
          referencia: r.tra_referencia,
          simulado: reporteSimulado(r.tra_referencia),
          huespedes: [...r.registrados].sort((a, b) => a.orden - b.orden).map(verHuesped),
        }
      : null,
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
  resueltaPor: d.resuelta_por,
  resueltaEn: d.resuelta_en,
  resueltaNota: d.resuelta_nota,
  historial: verHistorial(d),
  ultimoError: d.ultimo_error,
  puedoAprobar: puedeAprobar(quien, d.valor),
  codigo: d.reservas?.codigo ?? null,
  cabana: d.reservas?.cabanas?.nombre ?? null,
  huesped: d.reservas?.contactos?.nombre ?? null,
  telefono: d.reservas?.contactos?.telefono ?? null,
  llegada: d.reservas?.llegada ?? null,
  salida: d.reservas?.salida ?? null,
})

/** Todo lo que ha pasado con la devolución, de lo más viejo a lo más nuevo. */
const verHistorial = (d: FilaDevolucion) => [
  {
    paso: 'anotada' as const,
    quien: d.reservas?.cancelada_usuario ?? null,
    referencia: null,
    detalle: null,
    cuenta: null,
    fecha: d.creada_en,
  },
  ...d.devoluciones_historial.map((h) => ({
    paso: h.paso,
    quien: h.quien,
    referencia: h.referencia,
    detalle: h.detalle,
    // Completa solo cuando el huésped la dio; en los demás pasos basta para reconocerla.
    cuenta:
      h.destino &&
      (h.paso === 'cuenta'
        ? `${nombreBanco(h.destino.banco)} ${h.destino.cuenta}, de ${h.destino.titular} (${h.destino.tipoDocumento} ${h.destino.documento})`
        : cuentaCorta(h.destino)),
    fecha: h.creado_en,
  })),
]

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
    // Los giros que el banco devolvió: la plata salió y volvió a entrar.
    let salioEn = d.creada_en
    for (const h of d.devoluciones_historial) {
      if (h.paso === 'hecha' || h.paso === 'hecha_a_mano') salioEn = h.creado_en
      if (h.paso !== 'reabierta') continue
      const giro = { ...deQuien, valor: d.valor, enCamino: false }
      movimientos.push(
        { ...giro, fecha: salioEn, tipo: 'salida', concepto: 'Devolución' },
        { ...giro, fecha: h.creado_en, tipo: 'entrada', concepto: 'Devolución que el banco regresó' },
      )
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
