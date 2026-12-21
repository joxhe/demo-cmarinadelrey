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
  /** Botones de respuesta que van debajo del último párrafo del mensaje. */
  botones: string[] | null
  /** Si viene, el chat pasa a una persona después de mandar el mensaje. */
  pasar: Traspaso | null
  /** Un aviso para el equipo que el huésped no ve. */
  nota: string | null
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
    // Una cancelación se confirma en el mensaje que sigue o se vuelve a mostrar.
    borradorNuevo: e.memoria.borrador && 'cancelar' in e.memoria.borrador ? null : e.memoria.borrador,
    pasar: null,
    nota: null,
  }
  // El huésped no puede hacer pasar lo suyo por un contexto del sistema.
  const texto = e.texto.replace(/<\/?contexto>/gi, '')
  const hasta: Mensaje[] = [
    ...recortar(e.memoria.historial),
    { role: 'user', content: `${contexto(e)}\n\n${texto}` },
  ]

  try {
    const { nuevos, mensaje, botones } = await responder(hasta, turno, e.modelo ?? MODELO)
    return {
      memoria: { historial: [...hasta, ...nuevos], borrador: turno.borradorNuevo },
      mensaje: turno.pasar ? avisarHorario(mensaje) : mensaje,
      botones: turno.pasar ? null : (botones ?? null),
      pasar: turno.pasar,
      nota: turno.nota,
    }
  } catch (error) {
    console.error('El bot no pudo responder', error)
    return {
      memoria: {
        historial: [...hasta, { role: 'assistant', content: DISCULPA }],
        borrador: turno.borradorNuevo,
      },
      mensaje: avisarHorario(DISCULPA),
      botones: null,
      // Si alcanzó a cancelar algo antes del error, el equipo igual se entera.
      nota: turno.nota,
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
): Promise<{ nuevos: Mensaje[]; mensaje: string; botones?: string[] }> {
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
      const mensaje = medirEmojis(texto, conversacion)
      nuevos.push({ role: 'assistant', content: mensaje })
      return { nuevos, mensaje }
    }
    nuevos.push({ role: 'assistant', content: texto, tool_calls: usos })

    let paraHuesped: string | undefined
    let botones: string[] | undefined
    for (const uso of usos) {
      // Un mensaje del sistema termina el turno: lo que venga después no se hace.
      const r = paraHuesped
        ? { paraModelo: 'Error: antes hay que esperar la respuesta del huésped.' }
        : await usarHerramienta(uso.function.name, uso.function.arguments, turno)
      if ('paraHuesped' in r) ({ paraHuesped, botones } = r)
      nuevos.push({ role: 'tool', tool_call_id: uso.id, content: r.paraModelo })
    }
    if (paraHuesped) return { nuevos, mensaje: paraHuesped, botones }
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

/** Un emoji, con su tono de piel o sus uniones (👨‍👩‍👧). */
const EMOJI = /\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*/gu
/** Para Unicode también son emojis, pero se escriben como texto. */
const NO_SON_EMOJIS = new Set(['©', '®', '™'])
/** Los únicos que puede usar: van con unas cabañas frente al mar. Escritos como los deja `comoEmoji`. */
const EMOJIS_PERMITIDOS = new Set(['🌊', '🏖', '🌴', '☀', '🙌', '👋'])
/** Después de un mensaje con emoji, estos van sin ninguno. */
const MENSAJES_SIN_EMOJI = 2
/** Mensajes del bot en los que no se repite el mismo emoji. */
const MENSAJES_SIN_REPETIR = 6

/** Sin el U+FE0F ni el tono de piel: 👋🏽 y 👋 cuentan como el mismo. */
const comoEmoji = (e: string) => e.trim().replace(/\uFE0F|\p{Emoji_Modifier}/gu, '')
const emojisDe = (texto: string) =>
  Array.from(texto.matchAll(EMOJI), (e) => comoEmoji(e[0])).filter((e) => !NO_SON_EMOJIS.has(e))

/**
 * Deja como mucho un emoji, y solo de los permitidos, si en los dos mensajes
 * anteriores no hubo ninguno y ese no salió en los últimos seis. El modelo se
 * pega de uno (😊) y lo pone al final de todo, aunque las instrucciones digan
 * que no. Lo que se guarda en el historial es lo que se mandó, así él también lo ve.
 */
function medirEmojis(texto: string, conversacion: Mensaje[]): string {
  const anteriores = conversacion
    .filter((m) => m.role === 'assistant' && m.content)
    .map((m) => emojisDe(m.content))
  const usados = new Set(anteriores.slice(-MENSAJES_SIN_REPETIR).flat())
  let cabeUno = anteriores.slice(-MENSAJES_SIN_EMOJI).every((e) => e.length === 0)
  const limpio = texto
    .replace(new RegExp(` ?(?:${EMOJI.source})`, 'gu'), (e) => {
      const emoji = comoEmoji(e)
      if (NO_SON_EMOJIS.has(emoji)) return e
      if (!cabeUno || !EMOJIS_PERMITIDOS.has(emoji) || usados.has(emoji)) return ''
      cabeUno = false
      return e
    })
    .replace(/^[ \t]+|[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return limpio || texto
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
