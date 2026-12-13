// Se ejecuta cada 5 minutos (el horario está en cloudflare.config.ts).
export async function tareasProgramadas(
  controlador: ScheduledController,
  _env: Env,
  _ctx: ExecutionContext,
): Promise<void> {
  // En cada vuelta. Pendiente: pasar a 'vencida' las reservas 'apartada' cuyo
  // `apartada_hasta` ya pasó, y volver a dejar libres sus noches.

  // Cada 15 minutos (una de cada tres vueltas).
  const minuto = new Date(controlador.scheduledTime).getUTCMinutes()
  if (minuto % 15 === 0) {
    // Pendiente: traer de Smoobu las reservas de los próximos 12 meses y
    // corregir `disponibilidad` si algo no coincide.
  }
}
