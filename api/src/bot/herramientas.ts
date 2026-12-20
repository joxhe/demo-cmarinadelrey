// Lo que el bot puede hacer. El modelo decide cuál usar; las reglas que importan
// (precios, cupos, que el huésped haya aceptado) se revisan aquí.

import { z } from 'zod'
import { PORCENTAJE_ANTICIPO } from '../lib/cotizacion.ts'
import { pesos, POLITICA, textoPolitica } from '../lib/devoluciones.ts'
import { consultarEstadia, NOCHES_MAXIMAS } from '../lib/estadias.ts'
import {
  diasEntre,
  fechaEnTexto,
  horaEnTexto,
  hoyEnColombia,
  nochesEntre,
  sumarAnos,
  sumarDias,
} from '../lib/fechas.ts'
import {
  enlaceParaReserva,
  reservarDirecta,
  reservasDelChat,
  tiempoParaPagar,
  type DatosReserva,
  type Reserva,
} from '../lib/reservas.ts'
import type { ClienteSupabase } from '../lib/supabase.ts'
import { datosHuesped, errorFechas, estadia, salidaDespuesDeLlegada } from '../lib/validacion.ts'
import { wompiConfigurado } from '../lib/wompi.ts'
import { origenesPermitidos } from '../rutas/comun.ts'
import type { Herramienta } from './modelo.ts'

/** Una reserva que ya se le mostró al huésped y que falta que acepte. */
export type Borrador = Omit<DatosReserva, 'canal' | 'conversacionId'> & {
  cabana: string
  total: number
}

export type Traspaso = { motivo: string; resumen: string }

/** Lo que tienen a la mano las herramientas mientras se responde un turno. */
export type Turno = {
  env: Env
  supabase: ClienteSupabase
  canal: DatosReserva['canal']
  /** Null cuando se conversa desde la consola (pruebas/bot.ts). */
  conversacionId: string | null
  /** El que se mostró en un turno anterior: el huésped ya lo vio y respondió. */
  borrador: Borrador | null
  /** El que queda para el próximo turno. */
  borradorNuevo: Borrador | null
  pasar: Traspaso | null
}

/**
 * `paraModelo` es el resultado. Si viene `paraHuesped`, el sistema le manda ese
 * texto tal cual y el turno termina ahí: así los precios, la política y el enlace
 * de pago no pasan por las manos del modelo.
 */
type Resultado = { paraModelo: string; paraHuesped?: string }

const fallo = (mensaje: string): Resultado => ({ paraModelo: `Error: ${mensaje}` })

const fecha = (que: string) => ({ type: 'string', description: `${que}, AAAA-MM-DD` })
const HUESPEDES = {
  type: 'integer',
  description: 'Cuántas personas van, contando niños. De 1 a 6.',
}

export const HERRAMIENTAS: Herramienta[] = [
  {
    name: 'ver_disponibilidad',
    description:
      'Dice qué cabañas están libres en unas fechas exactas, cuánto cuestan en total y cuánto es el anticipo. Úsala antes de dar cualquier precio.',
    parameters: {
      type: 'object',
      properties: {
        llegada: fecha('Día de llegada'),
        salida: fecha('Día de salida'),
        huespedes: HUESPEDES,
      },
      required: ['llegada', 'salida', 'huespedes'],
      additionalProperties: false,
    },
  },
  {
    name: 'buscar_fechas_libres',
    description:
      'Busca qué días de llegada tienen cabañas libres dentro de un rango, para cuando el huésped es flexible o sus fechas están llenas. No da precios: para eso usa ver_disponibilidad.',
    parameters: {
      type: 'object',
      properties: {
        desde: fecha('Primer día de llegada posible'),
        hasta: fecha('Último día de llegada posible. Máximo 60 días después de "desde"'),
        noches: { type: 'integer', description: `Cuántas noches. De 1 a ${NOCHES_MAXIMAS}.` },
        huespedes: HUESPEDES,
      },
      required: ['desde', 'hasta', 'noches', 'huespedes'],
      additionalProperties: false,
    },
  },
  {
    name: 'preparar_reserva',
    description:
      'Revisa los datos y le muestra al huésped el resumen de la reserva, con el precio, la política de cancelación y la autorización de datos, para que diga si acepta. Todavía no aparta nada. Úsala cuando tengas todos los datos, y otra vez si cambia alguno.',
    parameters: {
      type: 'object',
      properties: {
        llegada: fecha('Día de llegada'),
        salida: fecha('Día de salida'),
        huespedes: HUESPEDES,
        cabana: {
          type: 'string',
          description: 'Nombre de la cabaña como sale en ver_disponibilidad, p. ej. "Cabaña 3"',
        },
        nombre: { type: 'string', description: 'Nombre completo de quien reserva' },
        celular: {
          type: 'string',
          description: 'Celular. Si no es de Colombia, con + y el código del país',
        },
        correo: { type: 'string', description: 'Correo electrónico' },
      },
      required: ['llegada', 'salida', 'huespedes', 'cabana', 'nombre', 'celular', 'correo'],
      additionalProperties: false,
    },
  },
  {
    name: 'confirmar_reserva',
    description:
      'Aparta la cabaña del último resumen y le manda al huésped el enlace de pago. Úsala solo si, después de ver el resumen, el huésped respondió claramente que acepta.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'consultar_mi_reserva',
    description:
      'Dice cómo van las reservas que se hicieron en este chat: si están apartadas, pagadas y confirmadas, vencidas o canceladas. No ve reservas hechas en otro lado.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'reenviar_enlace_de_pago',
    description:
      'Le manda al huésped otro enlace para pagar la reserva que tiene apartada en este chat, si perdió el anterior o el pago fue rechazado.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'pasar_a_persona',
    description:
      'Le pasa el chat a una persona del equipo. El sistema le manda tu despedida al huésped y dejas de responder, hasta que el equipo te devuelva el chat.',
    parameters: {
      type: 'object',
      properties: {
        motivo: { type: 'string', description: 'Por qué, en pocas palabras' },
        resumen: {
          type: 'string',
          description:
            'Lo que el equipo necesita saber para seguir sin volver a preguntar: qué quiere, fechas, personas, datos',
        },
        despedida: {
          type: 'string',
          description:
            'Lo que lee el huésped, en su idioma y en una o dos frases: que una persona del equipo le responde por este mismo chat. No digas cuándo ni des precios: si no hay nadie atendiendo, el sistema agrega el horario.',
        },
      },
      required: ['motivo', 'resumen', 'despedida'],
      additionalProperties: false,
    },
  },
]

/** `argumentos` es el texto en JSON que escribió el modelo: puede venir mal. */
export async function usarHerramienta(
  nombre: string,
  argumentos: string,
  turno: Turno,
): Promise<Resultado> {
  let datos: unknown
  try {
    datos = JSON.parse(argumentos || '{}')
  } catch {
    return fallo('los datos no son un JSON válido.')
  }
  switch (nombre) {
    case 'ver_disponibilidad':
      return verDisponibilidad(datos, turno)
    case 'buscar_fechas_libres':
      return buscarFechasLibres(datos, turno)
    case 'preparar_reserva':
      return prepararReserva(datos, turno)
    case 'confirmar_reserva':
      return confirmarReserva(turno)
    case 'consultar_mi_reserva':
      return consultarMiReserva(turno)
    case 'reenviar_enlace_de_pago':
      return reenviarEnlace(turno)
    case 'pasar_a_persona':
      return pasarAPersona(datos, turno)
    default:
      return fallo(`No existe la herramienta ${nombre}.`)
  }
}

const queFallo = (error: z.ZodError) =>
  fallo(error.issues.map((i) => [...i.path, i.message].join(': ')).join(' '))

// ---------------------------------------------------------------------------
// Fechas y precios
// ---------------------------------------------------------------------------

/**
 * Si el huésped no dice el año, a veces el modelo pone el que no es. Una fecha que
 * pasó hace más de un mes es la del año siguiente. Si pasó hace poco, se deja igual,
 * para que el huésped la corrija.
 */
function anosQueFaltan(fecha: string): number {
  const hoy = hoyEnColombia()
  let anos = 0
  while (diasEntre(sumarAnos(fecha, anos), hoy) > 30) anos++
  return anos
}

function conElAnoCorrecto<T extends { llegada: string; salida: string }>(d: T): T {
  const anos = anosQueFaltan(d.llegada)
  return { ...d, llegada: sumarAnos(d.llegada, anos), salida: sumarAnos(d.salida, anos) }
}

const consulta = z
  .object(estadia)
  .transform(conElAnoCorrecto)
  .refine(salidaDespuesDeLlegada, errorFechas)

async function verDisponibilidad(datos: unknown, { supabase }: Turno): Promise<Resultado> {
  const d = consulta.safeParse(datos)
  if (!d.success) return queFallo(d.error)
  const r = await consultarEstadia(supabase, d.data)
  if ('error' in r) return fallo(r.error)
  const { estadia: e } = r
  if (e.cabanasLibres.length === 0) {
    return {
      paraModelo: 'No hay cabañas libres en esas fechas. Busca otras con buscar_fechas_libres.',
    }
  }
  // La frase ya va armada: copiando los datos uno por uno, el modelo se equivoca.
  const libres = e.cabanasLibres.length
  const noches = e.noches.length
  return {
    paraModelo: `Dile esto al huésped, en su idioma y sin cambiar los números:
"${libres === 1 ? 'Queda 1 cabaña libre' : `Hay ${libres} cabañas libres`} para ${cuantasPersonas(e.huespedes)}, del ${fechaEnTexto(e.llegada)} al ${fechaEnTexto(e.salida)}. ${noches === 1 ? 'La noche cuesta' : `Las ${noches} noches cuestan`} ${pesos.format(e.total)} por toda la cabaña. Para reservar pagas un anticipo de ${pesos.format(e.anticipo)} y el resto, ${pesos.format(e.saldo)}, al llegar."

Cabañas libres: ${e.cabanasLibres.map((c) => c.nombre).join(', ')}.
Precio por noche: ${e.noches.map((n) => `${fechaEnTexto(n.noche)}, ${pesos.format(n.precio)}`).join('; ')}.`,
  }
}

const cuantasPersonas = (n: number) => `${n} ${n === 1 ? 'persona' : 'personas'}`

const busqueda = z
  .object({
    desde: z.iso.date(),
    hasta: z.iso.date(),
    noches: z.number().int().min(1).max(NOCHES_MAXIMAS),
    huespedes: estadia.huespedes,
  })
  .transform((d) => {
    const anos = anosQueFaltan(d.hasta)
    return { ...d, desde: sumarAnos(d.desde, anos), hasta: sumarAnos(d.hasta, anos) }
  })
  .refine(
    (d) => d.hasta >= d.desde && diasEntre(d.desde, d.hasta) <= 60,
    '"hasta" va después de "desde", máximo 60 días.',
  )

async function buscarFechasLibres(datos: unknown, { supabase }: Turno): Promise<Resultado> {
  const d = busqueda.safeParse(datos)
  if (!d.success) return queFallo(d.error)
  const { hasta, noches, huespedes } = d.data
  const hoy = hoyEnColombia()
  const desde = d.data.desde < hoy ? hoy : d.data.desde
  if (hasta < desde) return fallo('Esas fechas ya pasaron.')

  const [cabanas, ocupadas] = await Promise.all([
    supabase.from('cabanas').select('id').eq('activa', true).gte('capacidad', huespedes),
    supabase
      .from('disponibilidad')
      .select('cabana_id, noche')
      .eq('libre', false)
      .gte('noche', desde)
      .lt('noche', sumarDias(hasta, noches)),
  ])
  if (cabanas.error || ocupadas.error) {
    throw new Error(
      `No se pudo leer el calendario: ${(cabanas.error ?? ocupadas.error)?.message}`,
    )
  }
  const tomadas = new Set(ocupadas.data.map((o) => `${o.cabana_id}/${o.noche}`))
  const libres = nochesEntre(desde, sumarDias(hasta, 1)).flatMap((llegada) => {
    const estadiaCompleta = nochesEntre(llegada, sumarDias(llegada, noches))
    const cuantas = cabanas.data.filter((c) =>
      estadiaCompleta.every((noche) => !tomadas.has(`${c.id}/${noche}`)),
    ).length
    return cuantas > 0 ? [`${llegada} (${fechaEnTexto(llegada)}): ${cuantas}`] : []
  })
  return {
    paraModelo: libres.length
      ? `Días de llegada con cabañas libres para ${noches} noches, y cuántas hay:\n${libres.join('\n')}`
      : 'No hay ninguna llegada posible en ese rango.',
  }
}

// ---------------------------------------------------------------------------
// Reservar
// ---------------------------------------------------------------------------

const propuesta = z
  .object({
    ...estadia,
    cabana: z.string(),
    nombre: datosHuesped.nombre,
    celular: datosHuesped.telefono,
    correo: datosHuesped.correo,
  })
  .transform(conElAnoCorrecto)
  .refine(salidaDespuesDeLlegada, errorFechas)

async function prepararReserva(datos: unknown, turno: Turno): Promise<Resultado> {
  const d = propuesta.safeParse(datos)
  if (!d.success) return queFallo(d.error)
  const { cabana, celular, nombre, correo, llegada, salida, huespedes } = d.data

  const r = await consultarEstadia(turno.supabase, { llegada, salida, huespedes })
  if ('error' in r) return fallo(r.error)
  const { estadia: e } = r
  const libre = e.cabanasLibres.find((c) => c.nombre.toLowerCase() === cabana.trim().toLowerCase())
  if (!libre) {
    const otras = e.cabanasLibres.map((c) => c.nombre).join(', ') || 'ninguna'
    return fallo(`${cabana} no está libre en esas fechas. Libres: ${otras}.`)
  }

  turno.borradorNuevo = {
    cabanaId: libre.id,
    cabana: libre.nombre,
    llegada,
    salida,
    huespedes,
    nombre,
    telefono: celular,
    correo,
    total: e.total,
  }
  const noches = e.noches.length
  const resumen = `Revisa que todo esté bien:

${libre.nombre}, para ${cuantasPersonas(huespedes)}
Llegada: ${fechaEnTexto(llegada)}
Salida: ${fechaEnTexto(salida)} (${noches} ${noches === 1 ? 'noche' : 'noches'})
Total: ${pesos.format(e.total)}
Anticipo para reservar (${Math.round(PORCENTAJE_ANTICIPO * 100)} %): ${pesos.format(e.anticipo)}
Saldo al llegar: ${pesos.format(e.saldo)}

A nombre de ${nombre}
Celular: ${celular}
Correo: ${correo}

Si cancelas:
${textoPolitica(POLITICA, e.anticipo)
  .map((frase) => `- ${frase}`)
  .join('\n')}

Al aceptar, también autorizas a Cabañas Marina del Rey a usar tus datos para gestionar tu reserva, según la Ley 1581 de 2012.

¿Aceptas? Responde "Acepto" y te mando el enlace de pago.`
  return {
    paraHuesped: resumen,
    paraModelo: `Al huésped se le mandó este mensaje. Espera su respuesta:\n\n${resumen}`,
  }
}

async function confirmarReserva(turno: Turno): Promise<Resultado> {
  const { env, supabase, borrador, canal, conversacionId } = turno
  if (!borrador) {
    return fallo(
      'El huésped no ha visto ningún resumen. Usa preparar_reserva y espera a que responda.',
    )
  }
  if (!wompiConfigurado(env)) {
    return fallo('El pago en línea no está funcionando. Pasa el chat a una persona.')
  }

  // Si la respuesta anterior se cortó después de apartar, se manda el enlace de esa.
  let reserva = (await apartadas(turno)).find(
    (r) =>
      r.llegada === borrador.llegada &&
      r.salida === borrador.salida &&
      r.cabanas?.nombre === borrador.cabana,
  )
  if (!reserva) {
    const r = await reservarDirecta(
      env,
      supabase,
      {
        cabanaId: borrador.cabanaId,
        llegada: borrador.llegada,
        salida: borrador.salida,
        huespedes: borrador.huespedes,
        nombre: borrador.nombre,
        telefono: borrador.telefono,
        correo: borrador.correo,
        canal,
        conversacionId,
      },
      borrador.total,
    )
    if ('error' in r) {
      turno.borradorNuevo = null
      return fallo(`${r.error} No se apartó nada.`)
    }
    reserva = r.reserva
  }
  turno.borradorNuevo = null
  return mandarEnlace(
    env,
    reserva,
    `¡Listo! Te aparté la ${borrador.cabana}. Tu código es ${reserva.codigo}.`,
  )
}

/** Las apartadas en este chat a las que todavía les alcanza el tiempo para pagar. */
async function apartadas({ supabase, conversacionId }: Turno): Promise<Reserva[]> {
  if (!conversacionId) return []
  const reservas = await reservasDelChat(supabase, conversacionId)
  return reservas.filter((r) => r.estado === 'apartada' && tiempoParaPagar(r) > 2 * 60_000)
}

async function mandarEnlace(env: Env, r: Reserva, saludo: string): Promise<Resultado> {
  const enlace = await enlaceParaReserva(env, r, `${origenesPermitidos(env)[0]}/pago`)
  const limite = new Date(Date.now() + tiempoParaPagar(r))
  const texto = (url: string) => `${saludo}

Tienes hasta las ${horaEnTexto(limite)} para pagar el anticipo de ${pesos.format(r.anticipo)} aquí:
${url}

Apenas entre el pago te confirmo por este chat.`
  return {
    paraHuesped: texto(enlace),
    paraModelo: `Al huésped se le mandó este mensaje:\n\n${texto('[enlace de pago]')}`,
  }
}

async function reenviarEnlace(turno: Turno): Promise<Resultado> {
  const [reserva] = await apartadas(turno)
  if (!reserva) {
    return fallo(
      'No tiene ninguna reserva apartada con tiempo para pagar. Si todavía la quiere, usa preparar_reserva.',
    )
  }
  return mandarEnlace(
    turno.env,
    reserva,
    `Aquí tienes otro enlace para tu reserva ${reserva.codigo}.`,
  )
}

async function consultarMiReserva({ supabase, conversacionId }: Turno): Promise<Resultado> {
  const reservas = conversacionId ? await reservasDelChat(supabase, conversacionId) : []
  if (reservas.length === 0) {
    return {
      paraModelo: `En este chat no se ha hecho ninguna reserva, y no hay forma de buscarla por nombre, código ni celular: no le pidas esos datos para eso.
Si dice que ya pagó o que ya tiene una reserva, usa pasar_a_persona ahora mismo, sin preguntarle si quiere.
Si lo que quiere es reservar, pregúntale las fechas y cuántas personas van.`,
    }
  }
  return { paraModelo: JSON.stringify(reservas.map(contarReserva)) }
}

function contarReserva(r: Reserva) {
  return {
    codigo: r.codigo,
    estado: estadoEnTexto(r),
    cabana: r.cabanas?.nombre,
    llegada: fechaEnTexto(r.llegada),
    salida: fechaEnTexto(r.salida),
    total: pesos.format(r.total),
    anticipo: pesos.format(r.anticipo),
  }
}

export function estadoEnTexto(r: Reserva): string {
  if (r.estado === 'confirmada') return 'pagada y confirmada'
  if (r.estado === 'cancelada') return 'cancelada'
  const minutos = Math.floor(tiempoParaPagar(r) / 60_000)
  return r.estado === 'apartada' && minutos > 0
    ? `apartada, falta pagar el anticipo; le quedan ${minutos} minutos`
    : 'vencida: no se pagó a tiempo y la cabaña quedó libre'
}

// ---------------------------------------------------------------------------
// Pasar a una persona
// ---------------------------------------------------------------------------

const DESPEDIDA = 'Listo, una persona del equipo te responde por este mismo chat.'

const traspaso = z.object({
  motivo: z.string().min(1),
  resumen: z.string().min(1),
  // Si el modelo no la escribió bien, va la de siempre: lo importante es pasar el chat.
  despedida: z
    .string()
    .trim()
    .min(1)
    .refine((texto) => !texto.includes('$'))
    .catch(DESPEDIDA),
})

function pasarAPersona(datos: unknown, turno: Turno): Resultado {
  const d = traspaso.safeParse(datos)
  if (!d.success) return queFallo(d.error)
  const { despedida, ...datosTraspaso } = d.data
  turno.pasar = datosTraspaso
  return {
    paraHuesped: despedida,
    paraModelo: `El chat ya lo tiene el equipo. Al huésped se le mandó este mensaje:\n\n${despedida}`,
  }
}
