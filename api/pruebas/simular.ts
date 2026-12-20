// Simula una reserva de Airbnb, Booking o Expedia para la demo. Se corre desde
// la carpeta api:
//
//   node --env-file=.dev.vars pruebas/simular.ts airbnb 6 2027-01-20 3
//        (canal, número de cabaña, llegada y noches)
//
//   node --env-file=.dev.vars pruebas/simular.ts cancelar 163689128
//        (id que imprimió al crearla)
//
// Smoobu no deja crear reservas de esos canales sin una cuenta real conectada.
// Por eso entra como directa, con una marca en la nota que dice qué canal simula.
// Desde ahí el recorrido es el de verdad: Smoobu avisa a la API y el calendario
// de la página se mueve solo.

import {
  CANALES_SMOOBU,
  cancelarReserva,
  crearReserva,
  listarCabanas,
  marcaCanal,
} from '../src/lib/smoobu.ts'
import { sumarDias } from '../src/lib/fechas.ts'

const llaves = {
  SMOOBU_API_KEY: process.env.SMOOBU_API_KEY ?? '',
  SMOOBU_API_SECRET: process.env.SMOOBU_API_SECRET ?? '',
}

const HUESPEDES: Record<string, { nombre: string; apellido: string }> = {
  airbnb: { nombre: 'Laura', apellido: 'Ejemplo' },
  booking: { nombre: 'Andrés', apellido: 'Ejemplo' },
  expedia: { nombre: 'Camila', apellido: 'Ejemplo' },
}

const AYUDA = `Uso:
  node --env-file=.dev.vars pruebas/simular.ts <airbnb|booking|expedia> <cabaña 1-6> <llegada AAAA-MM-DD> <noches>
  node --env-file=.dev.vars pruebas/simular.ts cancelar <id>`

async function simular([accion = '', segundo = '', llegada = '', noches = '']: string[]) {
  if (!llaves.SMOOBU_API_KEY || !llaves.SMOOBU_API_SECRET) {
    throw new Error('Faltan SMOOBU_API_KEY o SMOOBU_API_SECRET en .dev.vars')
  }

  if (accion === 'cancelar' && /^\d+$/.test(segundo)) {
    await cancelarReserva(llaves, Number(segundo))
    console.log(`Cancelada la reserva ${segundo}. Las fechas se liberan en la página en unos segundos.`)
    return
  }

  const huesped = HUESPEDES[accion]
  if (!huesped || !/^[1-6]$/.test(segundo) || !/^\d{4}-\d\d-\d\d$/.test(llegada) || !/^[1-9]\d?$/.test(noches)) {
    throw new Error(AYUDA)
  }
  const nombreCabana = `Cabaña ${segundo}`
  const cabana = (await listarCabanas(llaves)).find((c) => c.name === nombreCabana)
  if (!cabana) throw new Error(`En Smoobu no hay una "${nombreCabana}".`)

  const salida = sumarDias(llegada, Number(noches))
  const id = await crearReserva(llaves, {
    ...huesped,
    cabanaSmoobuId: cabana.id,
    canal: CANALES_SMOOBU.directa,
    llegada,
    salida,
    // example.com está reservado para pruebas: ese correo no le llega a nadie.
    correo: `${accion}@example.com`,
    telefono: null,
    adultos: 4,
    total: 780_000 * Number(noches),
    nota: `Reserva simulada para la demo. ${marcaCanal(accion)}`,
  })
  console.log(`Creada en Smoobu: ${accion}, ${nombreCabana}, del ${llegada} al ${salida}.`)
  console.log(`Para cancelarla: node --env-file=.dev.vars pruebas/simular.ts cancelar ${id}`)
}

try {
  await simular(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
