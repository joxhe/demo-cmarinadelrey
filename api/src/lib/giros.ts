// Cómo sale la plata de una devolución: el huésped dice a qué cuenta, alguien la
// aprueba en el panel y el giro se manda.
//
// POR AHORA LOS GIROS SON SIMULADOS: no se mueve plata. Para mandarlos de verdad
// con "Pagos a terceros" de Wompi hay que cambiar `mandarGiro`, `consultarGiro`,
// `girosDisponibles` y `PREFIJO`; el resto queda igual. El anfitrión tiene que
// activar ese servicio primero:
//   https://docs.wompi.co/docs/colombia/introduccion-pagos-a-terceros/

import { z } from 'zod'
import type { ClienteSupabase } from './supabase.ts'

// ---------------------------------------------------------------------------
// La cuenta del huésped
// ---------------------------------------------------------------------------

/** Los bancos más usados, con el código que usa Wompi. Nequi y Daviplata van con el celular. */
export const BANCOS: readonly { codigo: string; nombre: string }[] = [
  { codigo: '1507', nombre: 'Nequi' },
  { codigo: '1007', nombre: 'Bancolombia' },
  { codigo: '1551', nombre: 'Daviplata' },
  { codigo: '1051', nombre: 'Davivienda' },
  { codigo: '1809', nombre: 'Nu' },
  { codigo: '1013', nombre: 'BBVA' },
  { codigo: '1001', nombre: 'Banco de Bogotá' },
  { codigo: '1023', nombre: 'Banco de Occidente' },
  { codigo: '1002', nombre: 'Banco Popular' },
  { codigo: '1052', nombre: 'Banco AV Villas' },
  { codigo: '1032', nombre: 'Banco Caja Social' },
  { codigo: '1040', nombre: 'Banco Agrario' },
  { codigo: '1019', nombre: 'Scotiabank Colpatria' },
  { codigo: '1014', nombre: 'Itaú' },
  { codigo: '1062', nombre: 'Banco Falabella' },
  { codigo: '1070', nombre: 'Lulo Bank' },
  { codigo: '1804', nombre: 'Ualá' },
  { codigo: '1811', nombre: 'RappiPay' },
]
const BILLETERAS = ['1507', '1551']

export const nombreBanco = (codigo: string) => BANCOS.find((b) => b.codigo === codigo)?.nombre ?? codigo
const soloDigitos = (texto: string) => texto.replace(/\D/g, '')

/** Lo que Wompi exige para mandar un giro. */
export const destino = z
  .object({
    titular: z.string().trim().min(5, 'Escribe el nombre completo del titular.').max(120),
    tipoDocumento: z.enum(['CC', 'CE', 'NIT'], 'Escoge el tipo de documento.'),
    documento: z
      .string()
      .transform(soloDigitos)
      .refine((d) => /^\d{5,15}$/.test(d), 'Revisa el número de documento.'),
    banco: z.string().refine((c) => BANCOS.some((b) => b.codigo === c), 'Escoge el banco.'),
    tipoCuenta: z.enum(['AHORROS', 'CORRIENTE'], 'Escoge el tipo de cuenta.'),
    cuenta: z
      .string()
      .transform(soloDigitos)
      .refine((c) => /^\d{6,20}$/.test(c), 'Revisa el número de cuenta.'),
    correo: z.email('Revisa el correo.'),
  })
  .refine((d) => !BILLETERAS.includes(d.banco) || /^3\d{9}$/.test(d.cuenta), {
    message: 'Para Nequi o Daviplata escribe el celular, de 10 dígitos.',
    path: ['cuenta'],
  })
export type Destino = z.infer<typeof destino>

/** "Nequi •••1111", para mostrar la cuenta sin dejarla completa. */
export const cuentaCorta = (d: Destino) => `${nombreBanco(d.banco)} •••${d.cuenta.slice(-4)}`

// ---------------------------------------------------------------------------
// Giros simulados
// ---------------------------------------------------------------------------

/** Con esto empieza la referencia de cada giro. Así queda claro para siempre cuáles no movieron plata. */
const PREFIJO = 'SIM-'
export const esSimulado = (referencia: string | null) => referencia?.startsWith('SIM-') ?? false
/** True mientras los giros nuevos no muevan plata. */
export const girosSimulados = esSimulado(PREFIJO)

/** Lo que se demora en "llegar" un giro simulado. */
const SEGUNDOS_SIMULADO = 20

/** Con estos números de cuenta el giro simulado falla, para poder mostrarlo. */
const CUENTA_QUE_NO_EXISTE = '3992222222'
const CUENTA_SIN_SALDO = '3993333333'

/**
 * Con las llaves de producción de Wompi los pagos son de verdad, así que un giro
 * simulado dejaría como hecha una devolución que nadie mandó.
 */
export const girosDisponibles = (env: Env) => !env.WOMPI_PRIVATE_KEY?.startsWith('prv_prod_')

type Giro = { referencia: string; valor: number; destino: Destino }

/** Manda el giro. Devuelve el motivo si no se pudo mandar; null si va en camino. */
async function mandarGiro(_env: Env, giro: Giro): Promise<string | null> {
  if (giro.destino.cuenta === CUENTA_SIN_SALDO) return 'No hay saldo suficiente para hacer el giro.'
  return null
}

type EstadoGiro = { estado: 'en_camino' } | { estado: 'llego' } | { estado: 'rechazado'; motivo: string }

/** Cómo va un giro que ya se mandó. */
async function consultarGiro(_env: Env, giro: Giro & { mandadoEn: Date }): Promise<EstadoGiro> {
  if (Date.now() - giro.mandadoEn.getTime() < SEGUNDOS_SIMULADO * 1000) return { estado: 'en_camino' }
  if (giro.destino.cuenta === CUENTA_QUE_NO_EXISTE) {
    return { estado: 'rechazado', motivo: 'El banco rechazó el giro: esa cuenta no existe.' }
  }
  return { estado: 'llego' }
}

// ---------------------------------------------------------------------------
// El recorrido de una devolución
// ---------------------------------------------------------------------------

type Resultado = { ok: true } | { error: string }
const YA_CAMBIO = {
  error: 'Esta devolución cambió hace un momento. Revísala otra vez antes de seguir.',
}

/** Guarda la cuenta que dio el huésped. Solo mientras nadie haya aprobado el giro. */
export async function guardarDestino(
  supabase: ClienteSupabase,
  enlace: string,
  cuenta: Destino,
): Promise<Resultado> {
  const { data, error } = await supabase
    .from('devoluciones')
    .update({ destino: cuenta, destino_en: new Date().toISOString(), ultimo_error: null })
    .eq('enlace', enlace)
    .eq('estado', 'pendiente')
    .select('id')
  if (error) throw new Error(`No se pudo guardar la cuenta de la devolución: ${error.message}`)
  return data.length ? { ok: true } : { error: 'Esta devolución ya se aprobó, y la cuenta no se puede cambiar.' }
}

export type QuienAprueba = { nombre: string; rol: 'dueno' | 'delegado'; tope_devolucion: number | null }

/** True si esa persona puede aprobar una devolución de ese valor. */
export const puedeAprobar = (u: QuienAprueba, valor: number) =>
  u.rol === 'dueno' || valor <= (u.tope_devolucion ?? 0)

/**
 * Aprueba una devolución y manda el giro. `destinoEn` es la hora de la cuenta que
 * vio quien aprueba: si el huésped la cambió mientras tanto, no se manda.
 */
export async function aprobarDevolucion(
  env: Env,
  supabase: ClienteSupabase,
  d: { id: string; destinoEn: string; quien: QuienAprueba },
): Promise<Resultado> {
  if (!girosDisponibles(env)) {
    return {
      error:
        'Los giros automáticos todavía no están conectados. Haz la transferencia por tu banco y anota aquí el comprobante.',
    }
  }
  const leida = await supabase
    .from('devoluciones')
    .select('valor, intentos, destino')
    .eq('id', d.id)
    .eq('estado', 'pendiente')
    .maybeSingle()
  if (leida.error) throw new Error(`No se pudo leer la devolución ${d.id}: ${leida.error.message}`)
  if (!leida.data) return YA_CAMBIO
  const { valor, intentos } = leida.data as { valor: number; intentos: number }
  const cuenta = destino.safeParse(leida.data.destino)
  if (!cuenta.success) return { error: 'Falta que el huésped diga a qué cuenta se le devuelve.' }
  if (!puedeAprobar(d.quien, valor)) {
    return { error: 'Esta devolución pasa de tu tope. La tiene que aprobar el dueño.' }
  }

  // Primero se marca como enviada y después se manda. La condición sobre el estado
  // hace que, de dos clics a la vez, solo uno siga: así no salen dos giros.
  const referencia = `${PREFIJO}${d.id.slice(0, 8)}-${intentos + 1}`
  const marcada = await supabase
    .from('devoluciones')
    .update({
      estado: 'enviada',
      aprobada_por: d.quien.nombre,
      aprobada_en: new Date().toISOString(),
      intentos: intentos + 1,
      pago_id: referencia,
      ultimo_error: null,
    })
    .eq('id', d.id)
    .eq('estado', 'pendiente')
    .eq('intentos', intentos)
    .eq('destino_en', d.destinoEn)
    .select('id')
  if (marcada.error) throw new Error(`No se pudo aprobar la devolución ${d.id}: ${marcada.error.message}`)
  if (!marcada.data.length) return YA_CAMBIO

  const motivo = await mandarGiro(env, { referencia, valor, destino: cuenta.data })
  if (!motivo) return { ok: true }
  await volverAPendiente(supabase, referencia, motivo)
  return { error: motivo }
}

/**
 * Lo que dice el huésped cuando la devolución ya figura como hecha. Puede pasar
 * de "no me ha llegado" a "ya me llegó", pero no al revés.
 */
export async function confirmarLlegada(
  supabase: ClienteSupabase,
  enlace: string,
  llego: boolean,
): Promise<Resultado> {
  const cambio = supabase
    .from('devoluciones')
    .update({
      huesped_confirma: llego ? 'llego' : 'no_llego',
      huesped_confirma_en: new Date().toISOString(),
    })
    .eq('enlace', enlace)
    .eq('estado', 'hecha')
  const { data, error } = await (llego ? cambio : cambio.is('huesped_confirma', null)).select('id')
  if (error) throw new Error(`No se pudo guardar la respuesta del huésped: ${error.message}`)
  return data.length ? { ok: true } : { error: 'Ya teníamos tu respuesta. Recarga la página para verla.' }
}

/** Lee la devolución, si quien la va a cambiar tiene permiso para ese valor. */
async function leerSiPuede(
  supabase: ClienteSupabase,
  id: string,
  quien: QuienAprueba,
): Promise<{ destino: Destino | null } | { error: string }> {
  const { data, error } = await supabase
    .from('devoluciones')
    .select('valor, destino')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(`No se pudo leer la devolución ${id}: ${error.message}`)
  if (!data) return YA_CAMBIO
  if (!puedeAprobar(quien, data.valor as number)) {
    return { error: 'Esta devolución pasa de tu tope. La tiene que hacer el dueño.' }
  }
  return { destino: data.destino as Destino | null }
}

/**
 * El huésped dijo que no le llegó y el banco devolvió la plata: la devolución
 * queda pendiente otra vez. El huésped tiene que volver a dar la cuenta, porque
 * con la anterior no funcionó; la de antes queda en el historial.
 *
 * Solo se puede si el huésped ya dijo que no le llegó. `confirmaEn` es la hora de
 * esa respuesta: así, una pestaña vieja no reabre un giro que se mandó después.
 */
export async function volverAMandar(
  supabase: ClienteSupabase,
  d: { id: string; confirmaEn: string; quien: QuienAprueba },
): Promise<Resultado> {
  const leida = await leerSiPuede(supabase, d.id, d.quien)
  if ('error' in leida) return leida
  const cuenta = leida.destino ? ` a ${cuentaCorta(leida.destino)}` : ''
  const { data, error } = await supabase
    .from('devoluciones')
    .update({
      estado: 'pendiente',
      reabierta_por: d.quien.nombre,
      aprobada_por: null,
      aprobada_en: null,
      hecha_en: null,
      comprobante: null,
      pago_id: null,
      destino: null,
      destino_en: null,
      huesped_confirma: null,
      huesped_confirma_en: null,
      ultimo_error: `El banco devolvió la plata que se mandó${cuenta}.`,
    })
    .eq('id', d.id)
    .eq('estado', 'hecha')
    .eq('huesped_confirma', 'no_llego')
    .eq('huesped_confirma_en', d.confirmaEn)
    .is('resuelta_en', null)
    .select('id')
  if (error) throw new Error(`No se pudo reabrir la devolución ${d.id}: ${error.message}`)
  return data.length ? { ok: true } : YA_CAMBIO
}

/** El huésped dijo que no le llegó, pero se revisó y sí le llegó. Hay que decir cómo se supo. */
export async function marcarResuelta(
  supabase: ClienteSupabase,
  d: { id: string; confirmaEn: string; nota: string; quien: QuienAprueba },
): Promise<Resultado> {
  const leida = await leerSiPuede(supabase, d.id, d.quien)
  if ('error' in leida) return leida
  const { data, error } = await supabase
    .from('devoluciones')
    .update({
      resuelta_por: d.quien.nombre,
      resuelta_en: new Date().toISOString(),
      resuelta_nota: d.nota,
    })
    .eq('id', d.id)
    .eq('estado', 'hecha')
    .eq('huesped_confirma', 'no_llego')
    .eq('huesped_confirma_en', d.confirmaEn)
    .is('resuelta_en', null)
    .select('id')
  if (error) throw new Error(`No se pudo cerrar la devolución ${d.id}: ${error.message}`)
  return data.length ? { ok: true } : YA_CAMBIO
}

/** Para cuando la transferencia se hizo por fuera. Sin comprobante no se marca. */
export async function marcarHechaAMano(
  supabase: ClienteSupabase,
  d: { id: string; comprobante: string; quien: QuienAprueba },
): Promise<Resultado> {
  const leida = await leerSiPuede(supabase, d.id, d.quien)
  if ('error' in leida) return leida
  const ahora = new Date().toISOString()
  const { data, error } = await supabase
    .from('devoluciones')
    .update({
      estado: 'hecha',
      aprobada_por: d.quien.nombre,
      aprobada_en: ahora,
      hecha_en: ahora,
      comprobante: d.comprobante,
      ultimo_error: null,
    })
    .eq('id', d.id)
    .eq('estado', 'pendiente')
    .select('id')
  if (error) throw new Error(`No se pudo marcar la devolución ${d.id}: ${error.message}`)
  return data.length ? { ok: true } : YA_CAMBIO
}

/** Pregunta cómo van los giros en camino y actualiza los que ya tienen respuesta. */
export async function revisarGiros(env: Env, supabase: ClienteSupabase): Promise<void> {
  if (!girosDisponibles(env)) return
  const { data, error } = await supabase
    .from('devoluciones')
    .select('pago_id, valor, destino, aprobada_en')
    .eq('estado', 'enviada')
    .order('aprobada_en')
    .limit(10)
  if (error) throw new Error(`No se pudieron leer los giros en camino: ${error.message}`)

  for (const fila of data as { pago_id: string; valor: number; destino: Destino; aprobada_en: string }[]) {
    const giro = await consultarGiro(env, {
      referencia: fila.pago_id,
      valor: fila.valor,
      destino: fila.destino,
      mandadoEn: new Date(fila.aprobada_en),
    })
    if (giro.estado === 'llego') {
      const { error } = await supabase
        .from('devoluciones')
        .update({ estado: 'hecha', hecha_en: new Date().toISOString(), comprobante: fila.pago_id })
        .eq('pago_id', fila.pago_id)
        .eq('estado', 'enviada')
      if (error) throw new Error(`No se pudo cerrar el giro ${fila.pago_id}: ${error.message}`)
    } else if (giro.estado === 'rechazado') {
      // El problema es la cuenta: se borra para que el huésped escriba otra.
      await volverAPendiente(supabase, fila.pago_id, giro.motivo, { destino: null, destino_en: null })
    }
  }
}

async function volverAPendiente(
  supabase: ClienteSupabase,
  referencia: string,
  motivo: string,
  ademas: { destino: null; destino_en: null } | Record<string, never> = {},
) {
  const { error } = await supabase
    .from('devoluciones')
    .update({
      estado: 'pendiente',
      aprobada_por: null,
      aprobada_en: null,
      pago_id: null,
      ultimo_error: motivo,
      ...ademas,
    })
    .eq('pago_id', referencia)
    .eq('estado', 'enviada')
  if (error) throw new Error(`No se pudo devolver a pendiente el giro ${referencia}: ${error.message}`)
}
