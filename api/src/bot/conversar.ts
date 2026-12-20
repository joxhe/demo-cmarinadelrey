// Un turno de conversación con el modelo. No sabe de Chatwoot: recibe lo que
// escribió el huésped y devuelve lo que hay que contestarle. Así se puede probar
// desde la consola (pruebas/bot.ts).

import { fechaEnColombia, fechaEnTexto, horaEnColombia, horaEnTexto } from '../lib/fechas.ts'
import {
  HERRAMIENTAS,
  usarHerramienta,
  type Borrador,
  type Traspaso,
  type Turno,
} from './herramientas.ts'
import { HORARIO, INSTRUCCIONES } from './instrucciones.ts'
import { MODELO, preguntar, seAcaboElCupo, type Mensaje, type Modelo } from './modelo.ts'

/** Veces que el modelo puede usar herramientas antes de contestar. */
const RONDAS_MAXIMAS = 8
/** Mensajes que se guardan de una conversación larga. */
const HISTORIAL_MAXIMO = 60

/** Lo que hay que recordar entre un turno y otro. */
export type Memoria = { historial: Mensaje[]; borrador: Borrador | null }

/** Lo que ya se sabe de quien escribe, sin que lo haya dicho. */
export type Persona = {
  nombre?: string | null
  celular?: string | null
  correo?: string | null
}

export type Entrada = Pick<Turno, 'env' | 'supabase' | 'canal' | 'conversacionId'> & {
  memoria: Memoria
  persona: Persona
  texto: string
  /** Lo que pasó desde el último turno y el huésped no escribió. */
  novedades: string[]
  /** Solo para comparar modelos en las pruebas. */
  modelo?: Modelo
}

export type Respuesta = {
  memoria: Memoria
  /** Lo que hay que mandarle al huésped. */
  mensaje: string
  /** Si viene, el chat pasa a una persona después de mandar el mensaje. */
  pasar: Traspaso | null
}

const DISCULPA =
  'Perdona, tuve un problema para responderte. Ya le avisé al equipo y una persona te escribe por este mismo chat.'

export async function conversar(e: Entrada): Promise<Respuesta> {
  const turno: Turno = {
    env: e.env,
    supabase: e.supabase,
    canal: e.canal,
    conversacionId: e.conversacionId,
    borrador: e.memoria.borrador,
    borradorNuevo: e.memoria.borrador,
    pasar: null,
  }
  // El huésped no puede hacer pasar lo suyo por un contexto del sistema.
  const texto = e.texto.replace(/<\/?contexto>/gi, '')
  const hasta: Mensaje[] = [
    ...recortar(e.memoria.historial),
    { role: 'user', content: `${contexto(e)}\n\n${texto}` },
  ]

  try {
    const { nuevos, mensaje } = await responder(hasta, turno, e.modelo ?? MODELO)
    return {
      memoria: { historial: [...hasta, ...nuevos], borrador: turno.borradorNuevo },
      mensaje: turno.pasar ? avisarHorario(mensaje) : mensaje,
      pasar: turno.pasar,
    }
  } catch (error) {
    console.error('El bot no pudo responder', error)
    return {
      memoria: {
        historial: [...hasta, { role: 'assistant', content: DISCULPA }],
        borrador: turno.borradorNuevo,
      },
      mensaje: avisarHorario(DISCULPA),
      pasar: turno.pasar ?? {
        motivo: seAcaboElCupo(error)
          ? 'Se acabó el cupo gratis de IA de hoy'
          : 'El bot tuvo un error y no pudo responder',
        resumen: `Lo último que escribió el huésped: ${e.texto}`,
      },
    }
  }
}

/** Si a esta hora no hay nadie del equipo, se lo dice al huésped para que no se quede esperando. */
function avisarHorario(mensaje: string): string {
  const hora = horaEnColombia(new Date())
  return hora >= HORARIO.abre && hora < HORARIO.cierra
    ? mensaje
    : `${mensaje}\n\nEl equipo atiende ${HORARIO.texto}, así que te escriben apenas abran.`
}

/** Le pregunta al modelo y usa las herramientas que pida, hasta tener qué contestar. */
async function responder(
  hasta: Mensaje[],
  turno: Turno,
  modelo: Modelo,
): Promise<{ nuevos: Mensaje[]; mensaje: string }> {
  const nuevos: Mensaje[] = []
  let correccion: Mensaje[] = []
  let yaCallo = false

  for (let ronda = 0; ronda < RONDAS_MAXIMAS; ronda++) {
    const conversacion = [...hasta, ...nuevos]
    const { texto, usos } = await preguntar(turno.env.AI, modelo, INSTRUCCIONES, HERRAMIENTAS, [
      ...conversacion,
      ...correccion,
    ])
    correccion = []
    if (usos.length === 0) {
      if (!texto) {
        if (yaCallo) throw new Error('El modelo terminó sin escribir nada')
        yaCallo = true
        continue
      }
      const error = queCorregir(texto, conversacion, turno)
      if (error) {
        console.warn(`El bot tuvo que corregir "${texto}". ${error}`)
        correccion = [
          { role: 'assistant', content: texto },
          {
            role: 'user',
            content: `<contexto>\nEse mensaje no se le mandó al huésped. ${error}\n</contexto>`,
          },
        ]
        continue
      }
      nuevos.push({ role: 'assistant', content: texto })
      return { nuevos, mensaje: texto }
    }
    nuevos.push({ role: 'assistant', content: texto, tool_calls: usos })

    let paraHuesped: string | undefined
    for (const uso of usos) {
      // Un mensaje del sistema termina el turno: lo que venga después no se hace.
      const r = paraHuesped
        ? { paraModelo: 'Error: antes hay que esperar la respuesta del huésped.' }
        : await usarHerramienta(uso.function.name, uso.function.arguments, turno)
      if ('paraHuesped' in r) paraHuesped = r.paraHuesped
      nuevos.push({ role: 'tool', tool_call_id: uso.id, content: r.paraModelo })
    }
    if (paraHuesped) return { nuevos, mensaje: paraHuesped }
  }
  throw new Error(`El modelo no terminó en ${RONDAS_MAXIMAS} rondas`)
}

const PROMETE_UNA_PERSONA =
  /\b(paso|pasamos|comunico|transfiero|conecto) (con|a) (un|uno|una|alguien|nuestr[oa]|el equipo)\b|\bpaso (tu|el|la|esta) (consulta|chat|caso|solicitud|pregunta|conversaci[oó]n)\b|\b(persona|alguien|integrante|equipo)( de(l| nuestro) equipo)? (te|le|les|los) (va|van|responde|escribe|contacta|atiende|ayuda)|\b(transfer|connect|pass)(ing)? you\b|\bour team will\b/i

/** Lo que está mal en una respuesta que todavía no se ha mandado, o null. */
function queCorregir(texto: string, conversacion: Mensaje[], turno: Turno): string | null {
  const inventado = precioInventado(texto, conversacion)
  if (inventado) {
    return `${inventado} no sale de ninguna herramienta. Escríbelo otra vez, solo con precios de ver_disponibilidad y sin hacer cuentas.`
  }
  if (!turno.pasar && PROMETE_UNA_PERSONA.test(texto)) {
    return 'Le prometes que una persona le va a responder, pero no usaste pasar_a_persona y nadie se enteraría. Úsala ahora.'
  }
  return null
}

/** El primer precio del texto que no aparece antes en la conversación, o null. */
function precioInventado(texto: string, conversacion: Mensaje[]): string | null {
  const numeros = (t: string) => t.replace(/(\d)[.,](?=\d{3})/g, '$1')
  const conocidos = numeros(conversacion.map((m) => m.content).join('\n'))
  const precios = texto.match(/\$\s?\d[\d.,]*\d/g) ?? []
  return precios.find((p) => !conocidos.includes(numeros(p).replace(/\D/g, ''))) ?? null
}

/** Deja los últimos mensajes, empezando por uno que haya escrito el huésped. */
function recortar(historial: Mensaje[]): Mensaje[] {
  if (historial.length <= HISTORIAL_MAXIMO) return historial
  const ultimos = historial.slice(-HISTORIAL_MAXIMO)
  const inicio = ultimos.findIndex((m) => m.role === 'user')
  return inicio === -1 ? [] : ultimos.slice(inicio)
}

const CANALES = {
  web: 'la página',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  facebook: 'Facebook',
}

/**
 * Lo que el bot tiene que saber en este momento. Va con el mensaje y no en las
 * instrucciones, que no cambian.
 */
function contexto({ canal, persona, novedades }: Entrada): string {
  const ahora = new Date()
  const datos = [
    persona.nombre && `nombre ${persona.nombre}`,
    persona.celular && `celular ${persona.celular}`,
    persona.correo && `correo ${persona.correo}`,
  ].filter(Boolean)
  return [
    '<contexto>',
    `Hoy es ${fechaEnTexto(fechaEnColombia(ahora))}, ${horaEnTexto(ahora)} en Colombia.`,
    `El huésped escribe por ${CANALES[canal]}.`,
    ...(datos.length ? [`Datos que ya tenemos: ${datos.join(', ')}.`] : []),
    ...novedades,
    '</contexto>',
  ].join('\n')
}
