import { retomarChats } from './bot/atender.ts'
import { revisarGiros } from './lib/giros.ts'
import { reportarALaTra } from './lib/registro.ts'
import { smoobuConfigurado } from './lib/smoobu.ts'
import { sincronizarConSmoobu } from './lib/sincronizacion.ts'
import { supabaseServidor } from './lib/supabase.ts'

// Se ejecuta cada minuto (el horario está en cloudflare.config.ts).
export async function tareasProgramadas(
  controlador: ScheduledController,
  env: Env,
  _ctx: ExecutionContext,
): Promise<void> {
  // En cada vuelta: los apartados que no se pagaron a tiempo pasan a 'vencida'
  // y sus noches vuelven a quedar libres en el calendario.
  const supabase = supabaseServidor(env)
  const { data: vencidas, error } = await supabase.rpc('vencer_reservas_apartadas')
  if (error) console.error('No se pudieron vencer los apartados', error)
  else if (vencidas) console.log(`Apartados vencidos: ${vencidas}`)

  // Las devoluciones en camino: si el banco ya respondió, quedan hechas o
  // vuelven a pendientes. Si esto falla, lo de Smoobu tiene que seguir.
  try {
    await revisarGiros(env, supabase)
  } catch (error) {
    console.error('No se pudieron revisar los giros en camino', error)
  }

  try {
    await retomarChats(env, supabase)
  } catch (error) {
    console.error('No se pudieron retomar los chats sin responder', error)
  }

  // Desde la noche del día de llegada, el registro de los huéspedes se reporta a
  // la TRA (por ahora, simulado) y ya no se puede corregir.
  try {
    const reportadas = await reportarALaTra(supabase)
    if (reportadas.length > 0) console.log(`Reportadas a la TRA: ${reportadas.join(', ')}`)
  } catch (error) {
    console.error('No se pudieron reportar los registros a la TRA', error)
  }

  // Cada 15 minutos (una de cada quince vueltas) se compara todo con Smoobu,
  // por si se perdió un aviso o no se pudo subir una reserva directa.
  const minuto = new Date(controlador.scheduledTime).getUTCMinutes()
  if (minuto % 15 === 0 && smoobuConfigurado(env)) {
    const { problemas, ...resumen } = await sincronizarConSmoobu(env, supabase)
    console.log('Sincronización con Smoobu', resumen)
    for (const problema of problemas) console.error(problema)
  }
}
