// Qué datos se aceptan para cotizar y reservar. Lo usan la página y el bot.

import { z } from 'zod'
import { normalizarTelefono } from './reservas.ts'

// Las fechas llegan como AAAA-MM-DD; comparadas como texto quedan en orden.
export const salidaDespuesDeLlegada = (d: { llegada: string; salida: string }) => d.salida > d.llegada
export const errorFechas = { message: 'La salida debe ser después de la llegada.', path: ['salida'] }

export const estadia = {
  llegada: z.iso.date('Revisa la fecha de llegada.'),
  salida: z.iso.date('Revisa la fecha de salida.'),
  huespedes: z.number().int().min(1).max(6, 'Máximo 6 huéspedes por cabaña.'),
}

export const datosHuesped = {
  nombre: z.string().trim().min(2, 'Escribe tu nombre.').max(120),
  telefono: z
    .string()
    .trim()
    .transform(normalizarTelefono)
    .refine((t) => /^\+\d{10,15}$/.test(t), 'Revisa el número de celular.'),
  correo: z.email('Revisa el correo.'),
}
