// Le pide a la API publicada que compare todo con Smoobu ya mismo, sin esperar
// la tarea de cada 15 minutos. Se corre desde la carpeta api:
//
//   node --env-file=.dev.vars pruebas/sincronizar.ts
//
// Trae a la base de datos lo que haya en Smoobu y sube las reservas confirmadas
// que falten allá.

const API = process.env.API_URL ?? 'https://cmarinadelrey-api.joxhe.workers.dev'
const token = process.env.WEBHOOK_TOKEN

if (!token) {
  console.error('Falta WEBHOOK_TOKEN en .dev.vars')
  process.exitCode = 1
} else {
  const respuesta = await fetch(`${API}/webhooks/smoobu/sincronizar?token=${encodeURIComponent(token)}`, {
    method: 'POST',
  })
  const texto = await respuesta.text()
  if (respuesta.ok) {
    const r = JSON.parse(texto) as {
      traidas: number
      subidas: number
      quedanPendientes: boolean
      problemas: string[]
    }
    console.log(`Traídas de Smoobu: ${r.traidas}`)
    console.log(`Subidas a Smoobu: ${r.subidas}`)
    if (r.quedanPendientes) console.log('Quedaron cambios pendientes: corre esto otra vez.')
    for (const problema of r.problemas) console.log(`OJO: ${problema}`)
  } else {
    console.error(`La API respondió ${respuesta.status}: ${texto.slice(0, 300)}`)
    process.exitCode = 1
  }
}
