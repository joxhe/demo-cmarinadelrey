// Registro de huéspedes antes de llegar (pre-check-in), para la Tarjeta de
// Registro Hotelero (TRA) del Ministerio de Comercio, Industria y Turismo.
//
// El huésped recibe el enlace cuando paga (en el chat y en la página del pago) y
// llena los datos de todos los que vienen. Los puede corregir hasta el reporte,
// la noche del día de llegada. El reporte es simulado mientras no esté el token
// del Ministerio, que se pide con el RNT de las cabañas.

import { z } from 'zod'
import { origenesPermitidos } from '../rutas/comun.ts'
import { fechaEnColombia, horaEnColombia, hoyEnColombia, sumarDias } from './fechas.ts'
import { enlaceCorto, type Reserva } from './reservas.ts'
import type { ClienteSupabase } from './supabase.ts'

/** El reporte sale desde esta hora (en Colombia) del día de llegada. */
export const HORA_DEL_REPORTE = 20

export const TIPOS_DE_DOCUMENTO = ['CC', 'TI', 'CE', 'PA', 'RC'] as const
export const MOTIVOS_DE_VIAJE = ['vacaciones', 'negocios', 'eventos', 'salud', 'otro'] as const
export const PARENTESCOS = ['hijo', 'nieto', 'sobrino', 'hermano', 'otro_familiar', 'ninguno'] as const

type TipoDocumento = (typeof TIPOS_DE_DOCUMENTO)[number]

/** Con estos documentos se pregunta la nacionalidad. Con los demás es Colombia. */
const esExtranjero = (t: TipoDocumento) => t === 'CE' || t === 'PA'
/** Tarjeta de identidad o registro civil: menores de edad. */
const esMenor = (t: TipoDocumento) => t === 'TI' || t === 'RC'

// ---------------------------------------------------------------------------
// Lo que manda la página
// ---------------------------------------------------------------------------

const sinEspaciosDeMas = (texto: string) => texto.trim().replace(/\s+/g, ' ')

// La TRA solo acepta letras en los nombres. Se dejan tildes, espacios, guiones y
// apóstrofos (María José, Pérez-Gómez, O'Neill).
const nombre = (falta: string, soloLetras: string) =>
  z
    .string()
    .transform(sinEspaciosDeMas)
    .pipe(
      z
        .string()
        .min(1, falta)
        .max(60, 'Ese nombre es muy largo.')
        .regex(/^\p{L}[\p{L}\p{M}' -]*$/u, soloLetras),
    )

const ciudad = (falta: string) =>
  z.string().transform(sinEspaciosDeMas).pipe(z.string().min(2, falta).max(80, 'Ese nombre es muy largo.'))

const persona = z.object({
  tipoDocumento: z.enum(TIPOS_DE_DOCUMENTO, 'Elige el tipo de documento.'),
  // Sin espacios, puntos ni guiones: 1.234.567 queda 1234567.
  documento: z.string().transform((d) => d.replace(/[\s.-]/g, '').toUpperCase()),
  nombres: nombre('Escribe los nombres.', 'Los nombres van solo con letras.'),
  apellidos: nombre('Escribe los apellidos.', 'Los apellidos van solo con letras.'),
  nacionalidad: z.string().transform(sinEspaciosDeMas).pipe(z.string().max(60)).optional(),
  fechaNacimiento: z.iso.date('Revisa la fecha de nacimiento.').optional(),
  parentesco: z.enum(PARENTESCOS, 'Elige el parentesco con el huésped principal.').optional(),
  ciudadResidencia: ciudad('Escribe la ciudad donde vive.'),
  ciudadProcedencia: ciudad('Escribe la última ciudad en la que estuvo antes de venir.'),
})

export const datosRegistro = z
  .object({
    motivo: z.enum(MOTIVOS_DE_VIAJE, 'Elige el motivo del viaje.'),
    huespedes: z.array(persona).min(1, 'Faltan los datos del huésped principal.').max(12),
    aceptaDatos: z.literal(true, 'Falta que autorices el uso de los datos.'),
  })
  .superRefine((d, ctx) => {
    const vistos = new Set<string>()
    const hoy = hoyEnColombia()
    d.huespedes.forEach((p, i) => {
      const problema = (campo: string, message: string) =>
        ctx.addIssue({ code: 'custom', path: ['huespedes', i, campo], message })
      const principal = i === 0

      if (p.tipoDocumento === 'PA' ? !/^[A-Z0-9]{4,20}$/.test(p.documento) : !/^\d{3,15}$/.test(p.documento)) {
        problema(
          'documento',
          p.tipoDocumento === 'PA'
            ? 'Revisa el número del pasaporte: solo letras y números.'
            : 'Revisa el número de documento: va solo con números.',
        )
      }
      if (principal && p.tipoDocumento === 'RC') {
        problema('tipoDocumento', 'El huésped principal no se puede registrar con registro civil.')
      }
      if (p.tipoDocumento !== 'CC' && !p.fechaNacimiento) problema('fechaNacimiento', 'Falta la fecha de nacimiento.')
      if (p.fechaNacimiento && (p.fechaNacimiento < '1900-01-01' || p.fechaNacimiento > hoy)) {
        problema('fechaNacimiento', 'Revisa la fecha de nacimiento.')
      }
      if (esExtranjero(p.tipoDocumento) && !p.nacionalidad) problema('nacionalidad', 'Falta la nacionalidad.')
      if (!principal && esMenor(p.tipoDocumento) && !p.parentesco) {
        problema('parentesco', 'Falta el parentesco con el huésped principal.')
      }
      const documento = `${p.tipoDocumento} ${p.documento}`
      if (vistos.has(documento)) problema('documento', 'Ese documento ya está en otro huésped.')
      vistos.add(documento)
    })
  })

export type DatosRegistro = z.infer<typeof datosRegistro>

/** El primer problema, diciendo de quién es: "Acompañante 2: Escribe los nombres." */
export function errorDelRegistro(error: {
  issues: readonly { path: readonly PropertyKey[]; message: string }[]
}): string {
  const [{ path, message }] = error.issues
  if (path[0] !== 'huespedes' || typeof path[1] !== 'number') return message
  return `${path[1] === 0 ? 'Huésped principal' : `Acompañante ${path[1]}`}: ${message}`
}

// ---------------------------------------------------------------------------
// Guardar y leer
// ---------------------------------------------------------------------------

const PORQUE_NO_SE_GUARDO: Record<string, string> = {
  no_existe: 'No encontramos esa reserva.',
  no_confirmada: 'Esta reserva no está confirmada, así que no hay huéspedes que registrar.',
  ya_reportada: 'Este registro ya se reportó a la TRA y no se puede cambiar. Si algo quedó mal, avísanos al llegar.',
  cuantos: 'Son más huéspedes de los que tiene la reserva.',
}

/** Null si quedó guardado. Si no, por qué, para el huésped. */
export async function guardarRegistro(
  supabase: ClienteSupabase,
  reservaId: string,
  d: DatosRegistro,
): Promise<string | null> {
  const { data, error } = await supabase.rpc('guardar_registro', {
    p_reserva: reservaId,
    p_motivo: d.motivo,
    p_huespedes: d.huespedes.map((p, i) => ({
      tipo_documento: p.tipoDocumento,
      numero_documento: p.documento,
      nombres: p.nombres,
      apellidos: p.apellidos,
      nacionalidad: esExtranjero(p.tipoDocumento) ? p.nacionalidad : 'Colombia',
      fecha_nacimiento: p.tipoDocumento === 'CC' ? null : p.fechaNacimiento,
      parentesco: i > 0 && esMenor(p.tipoDocumento) ? p.parentesco : null,
      ciudad_residencia: p.ciudadResidencia,
      ciudad_procedencia: p.ciudadProcedencia,
    })),
  })
  if (error) throw new Error(`No se pudo guardar el registro: ${error.message}`)
  return data ? (PORQUE_NO_SE_GUARDO[data as string] ?? 'No se pudo guardar el registro.') : null
}

export const CAMPOS_HUESPED = `orden, tipo_documento, numero_documento, nombres, apellidos, nacionalidad,
  fecha_nacimiento, parentesco, ciudad_residencia, ciudad_procedencia`

export type FilaHuesped = {
  orden: number
  tipo_documento: TipoDocumento
  numero_documento: string
  nombres: string
  apellidos: string
  nacionalidad: string
  fecha_nacimiento: string | null
  parentesco: string | null
  ciudad_residencia: string
  ciudad_procedencia: string
}

async function huespedesDe(supabase: ClienteSupabase, reservaId: string): Promise<FilaHuesped[]> {
  const { data, error } = await supabase
    .from('huespedes')
    .select(CAMPOS_HUESPED)
    .eq('reserva_id', reservaId)
    .order('orden')
  if (error) throw new Error(`No se pudieron leer los huéspedes: ${error.message}`)
  return data as FilaHuesped[]
}

/** Todos los datos, para el panel del anfitrión. */
export const verHuesped = (h: FilaHuesped) => ({
  tipoDocumento: h.tipo_documento,
  documento: h.numero_documento,
  nombres: h.nombres,
  apellidos: h.apellidos,
  nacionalidad: h.nacionalidad,
  fechaNacimiento: h.fecha_nacimiento,
  parentesco: h.parentesco,
  ciudadResidencia: h.ciudad_residencia,
  ciudadProcedencia: h.ciudad_procedencia,
})

/**
 * Lo que ve quien abre el enlace: el documento, solo con los últimos números, y
 * sin la fecha de nacimiento, por si alguien más tiene el enlace. Para corregir,
 * el huésped vuelve a escribirlos.
 */
const verHuespedEnElEnlace = (h: FilaHuesped) => ({
  tipoDocumento: h.tipo_documento,
  documento: `•••${h.numero_documento.slice(h.numero_documento.length > 6 ? -4 : -2)}`,
  nombres: h.nombres,
  apellidos: h.apellidos,
  nacionalidad: h.nacionalidad,
  parentesco: h.parentesco,
  ciudadResidencia: h.ciudad_residencia,
  ciudadProcedencia: h.ciudad_procedencia,
})

/** Instante en que sale el reporte: la noche del día de llegada, en Colombia. */
export const momentoDelReporte = (llegada: string) =>
  new Date(`${llegada}T${String(HORA_DEL_REPORTE).padStart(2, '0')}:00:00-05:00`).toISOString()

/** Por qué ya no se puede llenar o corregir el registro. Null si se puede. */
export function porQueNoSeRegistra(r: Reserva): string | null {
  if (r.estado === 'cancelada') return 'Esta reserva se canceló, así que no hay huéspedes que registrar.'
  if (r.estado === 'vencida') return 'Esta reserva no se pagó a tiempo y quedó sin efecto.'
  if (r.estado !== 'confirmada') {
    return 'Esta reserva todavía no está pagada. Apenas pagues el anticipo, puedes registrar a los huéspedes.'
  }
  if (r.tra_enviada_en) {
    return 'Este registro ya se reportó a la TRA y no se puede cambiar. Si algo quedó mal, avísanos al llegar.'
  }
  if (r.salida < hoyEnColombia()) return 'Esta estadía ya terminó.'
  return null
}

/** Lo que ve el huésped en /registro. */
export async function vistaDelRegistro(supabase: ClienteSupabase, r: Reserva) {
  const cerrado = porQueNoSeRegistra(r)
  const huespedes = r.registro_en ? await huespedesDe(supabase, r.id) : []
  return {
    reserva: {
      codigo: r.codigo,
      cabana: r.cabanas?.nombre ?? null,
      llegada: r.llegada,
      salida: r.salida,
      huespedes: r.huespedes,
    },
    estado: r.tra_enviada_en ? ('reportado' as const) : cerrado ? ('cerrado' as const) : ('abierto' as const),
    cerrado,
    corregirHasta: momentoDelReporte(r.llegada),
    registro: r.registro_en
      ? {
          motivo: r.motivo_viaje,
          registradoEn: r.registro_en,
          huespedes: huespedes.map(verHuespedEnElEnlace),
        }
      : null,
  }
}

/** Lo que va después de `/registro?r=`. */
export const enlaceDeRegistro = (env: Env, codigo: string) => enlaceCorto(env, codigo, 'registro')

/** El enlace completo, para mandarlo por el chat. */
export const urlDeRegistro = async (env: Env, codigo: string) =>
  `${origenesPermitidos(env)[0]}/registro?r=${await enlaceDeRegistro(env, codigo)}`

// ---------------------------------------------------------------------------
// Reporte a la TRA
// ---------------------------------------------------------------------------

/** Las referencias de los reportes simulados empiezan así. */
const SIMULADO = 'SIM-'
export const reporteSimulado = (referencia: string | null) => referencia?.startsWith(SIMULADO) ?? false

/**
 * Reporta a la TRA los registros de quienes llegaron, desde las 8 de la noche
 * del día de llegada. Devuelve los códigos de las reservas reportadas.
 */
export async function reportarALaTra(supabase: ClienteSupabase, ahora = new Date()): Promise<string[]> {
  const hoy = fechaEnColombia(ahora)
  const hasta = horaEnColombia(ahora) >= HORA_DEL_REPORTE ? hoy : sumarDias(hoy, -1)
  const { data, error } = await supabase
    .from('reservas')
    .select('id, codigo')
    .eq('estado', 'confirmada')
    .not('registro_en', 'is', null)
    .is('tra_enviada_en', null)
    .lte('llegada', hasta)
    .order('llegada')
    .limit(20)
  if (error) throw new Error(`No se pudieron leer los registros por reportar: ${error.message}`)

  const reportadas: string[] = []
  for (const r of data as { id: string; codigo: string }[]) {
    // Primero se marca, y así el huésped ya no lo puede cambiar mientras sale.
    // Con el token del Ministerio, aquí se leen los huéspedes y se mandan a su
    // sistema: primero el principal y después cada acompañante. Si falla, se
    // desmarca para intentarlo en la siguiente vuelta.
    const referencia = `${SIMULADO}${crypto.randomUUID().slice(0, 8).toUpperCase()}`
    const { data: marcada, error: alMarcar } = await supabase
      .from('reservas')
      .update({ tra_enviada_en: ahora.toISOString(), tra_referencia: referencia })
      .eq('id', r.id)
      .is('tra_enviada_en', null)
      .select('codigo')
      .maybeSingle()
    if (alMarcar) console.error(`No se pudo reportar ${r.codigo} a la TRA`, alMarcar)
    else if (marcada) reportadas.push(r.codigo)
  }
  return reportadas
}
