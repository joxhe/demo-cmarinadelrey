// Crea un usuario para entrar al panel, con una contraseña al azar que muestra
// una sola vez. Se corre desde la carpeta api:
//
//   node --env-file=.dev.vars pruebas/usuario.ts
//        crea al dueño de prueba: dueno@example.com
//
//   node --env-file=.dev.vars pruebas/usuario.ts correo@ejemplo.com "Nombre"
//        crea otro dueño
//
//   node --env-file=.dev.vars pruebas/usuario.ts correo@ejemplo.com "Nombre" 300000
//        crea un delegado, que aprueba devoluciones hasta ese tope
//
// Si el usuario ya existe, le pone una contraseña nueva.

import { randomBytes } from 'node:crypto'
import { supabaseServidor } from '../src/lib/supabase.ts'

const [correo = 'dueno@example.com', nombre = 'Dueño de prueba', tope] = process.argv.slice(2)

async function crear() {
  if (!/^\S+@\S+\.\S+$/.test(correo)) throw new Error(`"${correo}" no es un correo.`)
  if (tope !== undefined && !/^\d+$/.test(tope)) {
    throw new Error('El tope va en pesos, sin puntos. Por ejemplo: 300000')
  }
  const env = {
    SUPABASE_URL: process.env.SUPABASE_URL ?? 'https://tjdfoqprnjmlzdcsmwno.supabase.co',
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY ?? '',
  } as Env
  if (!env.SUPABASE_SECRET_KEY) throw new Error('Falta SUPABASE_SECRET_KEY en .dev.vars')
  const supabase = supabaseServidor(env)

  // Se revisa antes, para no dejar un usuario creado a medias.
  const tabla = await supabase.from('panel_usuarios').select('id').limit(1)
  if (tabla.error?.code === 'PGRST205' || tabla.error?.code === '42P01') {
    throw new Error(
      'Falta la tabla panel_usuarios. Corre primero, en la raíz del proyecto: npx supabase db push --remote',
    )
  }
  if (tabla.error) throw new Error(`No se pudo leer panel_usuarios: ${tabla.error.message}`)

  const usuarios = await supabase.auth.admin.listUsers({ perPage: 1000 })
  if (usuarios.error) throw new Error(`No se pudieron leer los usuarios: ${usuarios.error.message}`)
  const existente = usuarios.data.users.find((u) => u.email === correo.toLowerCase())

  const clave = randomBytes(9).toString('base64url')
  // Queda confirmado de una vez: Supabase no manda ningún correo.
  const guardado = existente
    ? await supabase.auth.admin.updateUserById(existente.id, { password: clave, email_confirm: true })
    : await supabase.auth.admin.createUser({ email: correo, password: clave, email_confirm: true })
  if (guardado.error) throw new Error(`No se pudo crear el usuario: ${guardado.error.message}`)

  const permiso = await supabase.from('panel_usuarios').upsert({
    id: guardado.data.user.id,
    nombre,
    rol: tope === undefined ? 'dueno' : 'delegado',
    tope_devolucion: tope === undefined ? null : Number(tope),
  })
  if (permiso.error) throw new Error(`No se le pudo dar permiso: ${permiso.error.message}`)

  console.log(existente ? 'Ya existía. Le puse una contraseña nueva:' : 'Usuario creado:')
  console.log(`  Correo:      ${correo}`)
  console.log(`  Contraseña:  ${clave}`)
  console.log('\nGuárdala, no se vuelve a mostrar. Si la pierdes, corre este comando otra vez.')
}

try {
  await crear()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
