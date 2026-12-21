import { zValidator } from '@hono/zod-validator'
import { Hono } from 'hono'
import type { MiddlewareHandler } from 'hono'
import { z } from 'zod'
import { cancelarReservaPagada, revisarCancelacion } from '../lib/cancelaciones.ts'
import {
  aprobarDevolucion,
  marcarHechaAMano,
  marcarResuelta,
  revisarGiros,
  volverAMandar,
  type QuienAprueba,
} from '../lib/giros.ts'
import { TIPO_EXCEL } from '../lib/excel.ts'
import { libroDeContactos } from '../lib/exportar.ts'
import { hoyEnColombia } from '../lib/fechas.ts'
import { resumenDelPanel } from '../lib/panel.ts'
import { supabaseServidor } from '../lib/supabase.ts'
import { corsPagina, primerError } from './comun.ts'

type Entorno = { Bindings: Env; Variables: { quien: QuienAprueba } }

export const panel = new Hono<Entorno>()

/**
 * Solo entra quien tenga sesión en Supabase Auth y además esté en la tabla
 * panel_usuarios. La sesión se le confirma a Supabase en cada llamada.
 */
const exigirUsuario: MiddlewareHandler<Entorno> = async (c, next) => {
  const token = c.req.header('Authorization')?.match(/^Bearer (.+)$/)?.[1]
  if (!token) return c.json({ error: 'Entra con tu correo y contraseña.' }, 401)

  const supabase = supabaseServidor(c.env)
  const sesion = await supabase.auth.getUser(token)
  if (sesion.error || !sesion.data.user) {
    return c.json({ error: 'Tu sesión se venció. Entra otra vez.' }, 401)
  }
  const { data, error } = await supabase
    .from('panel_usuarios')
    .select('nombre, rol, tope_devolucion')
    .eq('id', sesion.data.user.id)
    .maybeSingle()
  if (error) throw new Error(`No se pudo revisar el usuario del panel: ${error.message}`)
  if (!data) return c.json({ error: 'Tu usuario no tiene permiso para entrar al panel.' }, 403)

  c.set('quien', data as QuienAprueba)
  await next()
}

// Primero CORS: el navegador pregunta antes de llamar, y esa pregunta va sin sesión.
panel.use('*', corsPagina)
panel.use('*', exigirUsuario)

panel.get('/resumen', async (c) => {
  const supabase = supabaseServidor(c.env)
  await revisarGiros(c.env, supabase)
  return c.json(await resumenDelPanel(c.env, supabase, c.get('quien')))
})

// Los contactos y las reservas en Excel. Solo el dueño: son los datos de todos los huéspedes.
panel.get('/excel', async (c) => {
  if (c.get('quien').rol !== 'dueno') {
    return c.json({ error: 'Solo el dueño puede descargar los contactos.' }, 403)
  }
  const libro = await libroDeContactos(supabaseServidor(c.env))
  return c.body(libro, 200, {
    'Content-Type': TIPO_EXCEL,
    'Content-Disposition': `attachment; filename="marina-del-rey-${hoyEnColombia()}.xlsx"`,
    'Cache-Control': 'no-store',
  })
})

const quienCancela = z.enum(['huesped', 'anfitrion'], 'Di quién cancela.')

// Cuánto se devolvería. No cancela nada.
panel.get(
  '/reservas/:codigo/cancelacion',
  zValidator('query', z.object({ por: quienCancela }), (r, c) => {
    if (!r.success) return c.json({ error: primerError(r.error) }, 400)
  }),
  async (c) => {
    const r = await revisarCancelacion(
      supabaseServidor(c.env),
      c.req.param('codigo'),
      c.req.valid('query').por,
    )
    return 'error' in r ? c.json({ error: r.error }, 409) : c.json(r.devolucion)
  },
)

panel.post(
  '/reservas/:codigo/cancelar',
  // `valor` es la devolución que se le mostró a quien cancela.
  zValidator('json', z.object({ por: quienCancela, valor: z.number().int() }), (r, c) => {
    if (!r.success) return c.json({ error: primerError(r.error) }, 400)
  }),
  async (c) => {
    const codigo = c.req.param('codigo')
    const { por, valor } = c.req.valid('json')
    const supabase = supabaseServidor(c.env)

    // Si entre la revisión y el clic cambió el día, también pudo cambiar el valor.
    const antes = await revisarCancelacion(supabase, codigo, por)
    if ('error' in antes) return c.json({ error: antes.error }, 409)
    if (antes.devolucion.valor !== valor) {
      return c.json({ error: 'El valor de la devolución cambió. Revísalo otra vez.' }, 409)
    }
    const r = await cancelarReservaPagada(c.env, supabase, codigo, por, c.get('quien').nombre)
    return 'error' in r ? c.json({ error: r.error }, 409) : c.json({ ok: true })
  },
)

const id = z.object({ id: z.uuid('Esa devolución no existe.') })

panel.post(
  '/devoluciones/:id/aprobar',
  zValidator('param', id, (r, c) => {
    if (!r.success) return c.json({ error: primerError(r.error) }, 400)
  }),
  zValidator('json', z.object({ destinoEn: z.iso.datetime({ offset: true }) }), (r, c) => {
    if (!r.success) return c.json({ error: 'Falta la cuenta del huésped.' }, 400)
  }),
  async (c) => {
    const r = await aprobarDevolucion(c.env, supabaseServidor(c.env), {
      id: c.req.valid('param').id,
      destinoEn: c.req.valid('json').destinoEn,
      quien: c.get('quien'),
    })
    return 'error' in r ? c.json({ error: r.error }, 409) : c.json(r)
  },
)

const comprobante = z.object({
  comprobante: z.string().trim().min(4, 'Escribe el número del comprobante.').max(80),
})

panel.post(
  '/devoluciones/:id/comprobante',
  zValidator('param', id, (r, c) => {
    if (!r.success) return c.json({ error: primerError(r.error) }, 400)
  }),
  zValidator('json', comprobante, (r, c) => {
    if (!r.success) return c.json({ error: primerError(r.error) }, 400)
  }),
  async (c) => {
    const r = await marcarHechaAMano(supabaseServidor(c.env), {
      id: c.req.valid('param').id,
      comprobante: c.req.valid('json').comprobante,
      quien: c.get('quien'),
    })
    return 'error' in r ? c.json({ error: r.error }, 409) : c.json(r)
  },
)

// Las dos salidas cuando el huésped dice que no le llegó. `confirmaEn` es la hora
// de la respuesta que vio quien está en el panel.
const confirmaEn = z.iso.datetime({ offset: true, error: 'Recarga el panel e intenta otra vez.' })

panel.post(
  '/devoluciones/:id/reabrir',
  zValidator('param', id, (r, c) => {
    if (!r.success) return c.json({ error: primerError(r.error) }, 400)
  }),
  zValidator('json', z.object({ confirmaEn }), (r, c) => {
    if (!r.success) return c.json({ error: primerError(r.error) }, 400)
  }),
  async (c) => {
    const r = await volverAMandar(supabaseServidor(c.env), {
      id: c.req.valid('param').id,
      confirmaEn: c.req.valid('json').confirmaEn,
      quien: c.get('quien'),
    })
    return 'error' in r ? c.json({ error: r.error }, 409) : c.json(r)
  },
)

const resolucion = z.object({
  confirmaEn,
  nota: z.string().trim().min(4, 'Escribe cómo se resolvió.').max(200),
})

panel.post(
  '/devoluciones/:id/resolver',
  zValidator('param', id, (r, c) => {
    if (!r.success) return c.json({ error: primerError(r.error) }, 400)
  }),
  zValidator('json', resolucion, (r, c) => {
    if (!r.success) return c.json({ error: primerError(r.error) }, 400)
  }),
  async (c) => {
    const r = await marcarResuelta(supabaseServidor(c.env), {
      id: c.req.valid('param').id,
      ...c.req.valid('json'),
      quien: c.get('quien'),
    })
    return 'error' in r ? c.json({ error: r.error }, 409) : c.json(r)
  },
)
