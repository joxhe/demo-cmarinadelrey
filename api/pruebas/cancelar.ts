// Cancela una reserva directa pagada, mientras está listo el panel. Se corre
// desde la carpeta api:
//
//   node --env-file=.dev.vars pruebas/cancelar.ts
//        lista las reservas pagadas, con su código
//
//   node --env-file=.dev.vars pruebas/cancelar.ts MDR-XXXXXX huesped
//        muestra cuánto se devolvería, sin cancelar nada
//
//   node --env-file=.dev.vars pruebas/cancelar.ts MDR-XXXXXX huesped confirmar
//        la cancela de verdad, aquí y en Smoobu
//
// En vez de `huesped` se puede poner `anfitrion`: si cancela él, se devuelve todo.

import { cancelarReservaPagada, revisarCancelacion } from '../src/lib/cancelaciones.ts'
import { supabaseServidor } from '../src/lib/supabase.ts'

const [codigo = '', por = '', confirmar = ''] = process.argv.slice(2)

const pesos = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
})

const MOTIVOS: Record<string, string> = {
  politica: 'según la política de cancelación',
  retracto: 'por derecho de retracto (está dentro de los 5 días hábiles)',
  cancela_anfitrion: 'porque cancela el anfitrión',
}

async function listar(supabase: ReturnType<typeof supabaseServidor>) {
  const { data, error } = await supabase
    .from('reservas')
    .select('codigo, llegada, salida, anticipo, cabanas ( nombre )')
    .eq('estado', 'confirmada')
    .not('wompi_transaccion', 'is', null)
    .order('pagada_en', { ascending: false })
    .limit(20)
  if (error) throw new Error(`No se pudieron leer las reservas: ${error.message}`)
  if (data.length === 0) return console.log('No hay reservas directas pagadas.')
  console.log('Reservas directas pagadas, de la más reciente a la más vieja:')
  for (const r of data as unknown as { codigo: string; llegada: string; salida: string; anticipo: number; cabanas: { nombre: string } | null }[]) {
    console.log(`  ${r.codigo}  ${r.cabanas?.nombre}  ${r.llegada} a ${r.salida}  anticipo ${pesos.format(r.anticipo)}`)
  }
}

async function cancelar() {
  if (codigo && (!/^MDR-\w{6}$/.test(codigo) || (por !== 'huesped' && por !== 'anfitrion'))) {
    throw new Error(
      'Uso: node --env-file=.dev.vars pruebas/cancelar.ts MDR-XXXXXX <huesped|anfitrion> [confirmar]',
    )
  }
  const env = {
    SUPABASE_URL: process.env.SUPABASE_URL ?? 'https://tjdfoqprnjmlzdcsmwno.supabase.co',
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY ?? '',
    SMOOBU_API_KEY: process.env.SMOOBU_API_KEY ?? '',
    SMOOBU_API_SECRET: process.env.SMOOBU_API_SECRET ?? '',
  } as Env
  if (!env.SUPABASE_SECRET_KEY) throw new Error('Falta SUPABASE_SECRET_KEY en .dev.vars')

  const supabase = supabaseServidor(env)
  if (!codigo || (por !== 'huesped' && por !== 'anfitrion')) return listar(supabase)

  const enSerio = confirmar === 'confirmar'
  const r = enSerio
    ? await cancelarReservaPagada(env, supabase, codigo, por, 'Consola')
    : await revisarCancelacion(supabase, codigo, por)
  if ('error' in r) throw new Error(r.error)

  const { reserva, devolucion: d } = r
  console.log(`${reserva.codigo}, del ${reserva.llegada} al ${reserva.salida}`)
  console.log(`  Anticipo pagado: ${pesos.format(reserva.anticipo)}`)
  console.log(`  Se devuelve el ${d.porcentaje} %, ${MOTIVOS[d.motivo]}`)
  if (d.comision) console.log(`  Comisión de Wompi que se descuenta: ${pesos.format(d.comision)}`)
  console.log(
    `  Para el huésped: ${pesos.format(d.valor)}${d.valor > 0 ? `, máximo el ${d.limite}` : ''}`,
  )
  console.log(
    enSerio
      ? '\nCancelada. Las noches quedan libres en la página y en Smoobu.'
      : '\nNo se canceló nada. Para cancelarla, agrega "confirmar" al final del comando.',
  )
}

try {
  await cancelar()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
