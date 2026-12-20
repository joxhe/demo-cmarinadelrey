// Prueba la conexión con Smoobu. Se corre desde la carpeta api:
//
//   node --env-file=.dev.vars pruebas/smoobu.ts
//
// Crea una reserva directa en la Cabaña 1, dentro de unos 7 meses, la lee,
// intenta cruzarle otra encima y la cancela. No toca Supabase.
// Usarlo solo con una cuenta de prueba de Smoobu.

import {
  CANALES_SMOOBU,
  cancelarReserva,
  consultarReserva,
  crearReserva,
  ErrorSmoobu,
  listarCabanas,
} from '../src/lib/smoobu.ts'

const llaves = {
  SMOOBU_API_KEY: process.env.SMOOBU_API_KEY ?? '',
  SMOOBU_API_SECRET: process.env.SMOOBU_API_SECRET ?? '',
}

const mensaje = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** Fecha AAAA-MM-DD dentro de tantos días. */
const enDias = (dias: number) =>
  new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)

async function probar() {
  if (!llaves.SMOOBU_API_KEY || !llaves.SMOOBU_API_SECRET) {
    throw new Error('Faltan SMOOBU_API_KEY o SMOOBU_API_SECRET en .dev.vars')
  }

  console.log('1. Cabañas')
  const cabanas = await listarCabanas(llaves)
  const faltan = [1, 2, 3, 4, 5, 6]
    .map((n) => `Cabaña ${n}`)
    .filter((nombre) => !cabanas.some((c) => c.name === nombre))
  console.log(faltan.length ? `   OJO, no aparecen: ${faltan.join(', ')}` : '   Están las 6.')
  const cabana = cabanas.find((c) => c.name === 'Cabaña 1')
  if (!cabana) throw new Error('Sin la "Cabaña 1" no se pueden probar las reservas.')

  const reserva = {
    cabanaSmoobuId: cabana.id,
    canal: CANALES_SMOOBU.directa,
    llegada: enDias(210),
    salida: enDias(213),
    nombre: 'Prueba',
    apellido: 'Demo',
    // example.com está reservado para pruebas: ese correo no le llega a nadie.
    correo: 'prueba@example.com',
    telefono: '+573000000000',
    adultos: 2,
    total: 1_200_000,
    nota: 'Reserva de prueba. Se cancela sola.',
  }

  console.log('\n2. Crear una reserva directa')
  const id = await crearReserva(llaves, reserva)
  console.log(`   Creada con el id ${id}, del ${reserva.llegada} al ${reserva.salida}.`)

  // Desde aquí hay que cancelar pase lo que pase, para no dejar fechas ocupadas.
  try {
    console.log('\n3. Leerla')
    const r = await consultarReserva(llaves, id)
    if (!r) throw new Error('Smoobu no la encuentra.')
    console.log(`   Canal: ${r.channel.name} (${r.channel.channel_id})`)
    console.log(`   Tipo: ${r.type}`)
    console.log(
      r['guest-name'] && r.email && r.phone
        ? '   Datos del huésped: llegan completos.'
        : '   Datos del huésped: llegan VACÍOS. A la llave le falta la casilla Guest Data (PII).',
    )

    console.log('\n4. Cruzarle otra reserva encima')
    try {
      const otra = await crearReserva(llaves, { ...reserva, llegada: enDias(211), salida: enDias(214) })
      console.log('   OJO: Smoobu dejó crear la doble reserva.')
      await cancelarReserva(llaves, otra)
    } catch (error) {
      if (!(error instanceof ErrorSmoobu) || error.estado !== 400) throw error
      console.log(`   Smoobu no dejó, como debe ser. ${error.message}`)
    }
  } finally {
    console.log('\n5. Cancelarla')
    try {
      await cancelarReserva(llaves, id)
      const r = await consultarReserva(llaves, id)
      console.log(`   Cancelada. Tipo: ${r?.type ?? 'ya no aparece'}`)
    } catch (error) {
      console.log(`   Revisa la reserva ${id} en Smoobu y cancélala a mano si sigue activa. ${mensaje(error)}`)
    }
  }
}

try {
  await probar()
  console.log('\nListo.')
} catch (error) {
  console.error(`\nFalló: ${mensaje(error)}`)
  process.exitCode = 1
}
