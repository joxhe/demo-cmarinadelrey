import { supabaseServidor } from './lib/supabase.ts'

// Se ejecuta cada minuto (el horario está en cloudflare.config.ts).
export async function tareasProgramadas(
  controlador: ScheduledController,
  env: Env,
  _ctx: ExecutionContext,
): Promise<void> {
  // En cada vuelta: los apartados que no se pagaron a tiempo pasan a 'vencida'
  // y sus noches vuelven a quedar libres en el calendario.
  const { data: vencidas, error } = await supabaseServidor(env).rpc('vencer_reservas_apartadas')
  if (error) console.error('No se pudieron vencer los apartados', error)
  else if (vencidas) console.log(`Apartados vencidos: ${vencidas}`)

  // Cada 15 minutos (una de cada quince vueltas).
  const minuto = new Date(controlador.scheduledTime).getUTCMinutes()
  if (minuto % 15 === 0) {
    // Pendiente: traer de Smoobu las reservas de los próximos 12 meses y
    // corregir `disponibilidad` si algo no coincide.
  }
}
