#!/usr/bin/env node
// ============================================================
// FAROS — Zona Virtual · fotos del modelo 3D
// Abre cada animación de la biblioteca en un Edge sin ventana, deja el
// modelo 3D quieto en su instante de miniatura (tMiniatura) y guarda la
// foto en public/media/cuerpo3d/miniaturas/<id>.webp. Esa foto es la
// miniatura de la tarjeta y la portada del reproductor mientras carga.
//
// Uso, con el servidor de desarrollo corriendo (npm run dev, modo demo):
//   node scripts/miniaturas3d.mjs                 # todas
//   node scripts/miniaturas3d.mjs viraje-abierto  # solo esa
//   node scripts/miniaturas3d.mjs http://localhost:3001 patada-aleteo
// Otro navegador Chromium: variable NAVEGADOR con la ruta del ejecutable.
// Requiere Node 22+ (WebSocket global).
// ============================================================

import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const SALIDA = join(RAIZ, 'public/media/cuerpo3d/miniaturas')
const args = process.argv.slice(2)
const BASE = (args[0]?.startsWith('http') ? args.shift() : 'http://localhost:3000').replace(/\/$/, '')
const SOLO = new Set(args)
const NAVEGADOR = process.env.NAVEGADOR ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const PUERTO = 9333
const DPR = 2        // se pinta al doble y se reduce: bordes más limpios
const ANCHO = 960    // ancho de la foto en px (16:9)
const CALIDAD = 82

// Sesión demo del profesor: en modo demo la app la lee de localStorage.
const PROFE_DEMO = { uid: 'mock-2', email: 'profesor@faros.com', nombres: 'Ana', apellidos: 'Torres', rol: 'profesor', sede: 'UTP' }

const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

async function conectar(url) {
  const ws = new WebSocket(url)
  await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = () => mal(new Error('No se pudo conectar al navegador')) })
  const pendientes = new Map()
  let n = 0
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    const p = pendientes.get(m.id)
    if (!p) return
    pendientes.delete(m.id)
    m.error ? p.mal(new Error(`${p.metodo}: ${m.error.message}`)) : p.ok(m.result)
  }
  const enviar = (metodo, params = {}) => new Promise((ok, mal) => {
    const id = ++n
    pendientes.set(id, { ok, mal, metodo })
    ws.send(JSON.stringify({ id, method: metodo, params }))
  })
  return { enviar, cerrar: () => ws.close() }
}

async function principal() {
  const perfil = mkdtempSync(join(tmpdir(), 'faros-miniaturas-'))
  const nav = spawn(NAVEGADOR, [
    '--headless=new', `--remote-debugging-port=${PUERTO}`, `--user-data-dir=${perfil}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
    '--enable-unsafe-swiftshader', // WebGL aunque no haya GPU disponible para el modo sin ventana
    '--window-size=1280,900', 'about:blank',
  ], { stdio: 'ignore' })

  try {
    let pagina
    for (let i = 0; !pagina; i++) {
      if (i > 50) throw new Error(`El navegador no abrió el puerto ${PUERTO}. ¿Está bien la ruta? ${NAVEGADOR}`)
      await dormir(200)
      const lista = await fetch(`http://127.0.0.1:${PUERTO}/json/list`).then((r) => r.json()).catch(() => [])
      pagina = lista.find((t) => t.type === 'page')
    }
    const { enviar, cerrar } = await conectar(pagina.webSocketDebuggerUrl)

    const evaluar = async (expr) => {
      const r = await enviar('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
      return r.result.value
    }
    const esperar = async (expr, que, ms = 60_000) => {
      for (const fin = Date.now() + ms; ;) {
        const v = await evaluar(expr).catch(() => null)
        if (v) return v
        if (Date.now() > fin) throw new Error(`Tiempo agotado esperando ${que}`)
        await dormir(250)
      }
    }
    const ir = async (ruta) => {
      await enviar('Page.navigate', { url: BASE + ruta })
      await esperar(`location.pathname === ${JSON.stringify(ruta)} && document.readyState === 'complete'`, ruta, 180_000)
    }

    await enviar('Page.enable')
    await enviar('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: DPR, mobile: false })
    // Con movimiento reducido el reproductor abre en pausa, justo en tMiniatura (el mismo cuadro que verá la persona).
    await enviar('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })

    await ir('/manifest.json')
    await evaluar(`localStorage.setItem('faros-mock-user', ${JSON.stringify(JSON.stringify(PROFE_DEMO))}); true`)

    await ir('/virtual/biblioteca')
    const ids = (await esperar(
      `(() => { const b = [...document.querySelectorAll('button[data-animacion]')].map((b) => b.dataset.animacion); return b.length ? b : null })()`,
      'las tarjetas de la biblioteca (¿la app está en modo demo?)', 180_000,
    )).filter((id) => !SOLO.size || SOLO.has(id))
    if (!ids.length) throw new Error(`Ninguna animación coincide con: ${[...SOLO].join(', ')}`)

    mkdirSync(SALIDA, { recursive: true })
    for (const id of ids) {
      await ir('/virtual/biblioteca')
      const sel = JSON.stringify(`button[data-animacion="${id}"]`)
      // Antes de hidratar, el clic se pierde: se repite hasta que aparezca el lienzo del modelo.
      await esperar(
        `document.querySelector('[aria-label^="Modelo 3D"]') ? true : (document.querySelector(${sel})?.click(), false)`,
        `el reproductor de ${id}`,
      )
      const estado = await esperar(`(() => {
        if (/versión simple/.test(document.body.innerText) && !document.querySelector('[aria-label^="Modelo 3D"]')) return 'sin-3d'
        const lienzo = document.querySelector('[aria-label^="Modelo 3D"] canvas')
        return lienzo && !/Cargando el modelo 3D/.test(document.body.innerText) ? 'listo' : null
      })()`, `el modelo 3D de ${id}`)
      if (estado === 'sin-3d') throw new Error(`El navegador no pudo abrir el 3D de ${id} (sin WebGL)`)

      await evaluar(`(() => {
        const s = document.createElement('style')
        s.textContent = '[aria-label="Vista de cámara"], nextjs-portal { display: none !important }'
        document.head.append(s)
        // Sin las esquinas redondeadas del reproductor: la tarjeta pone las suyas.
        document.querySelector('[aria-label^="Modelo 3D"]').parentElement.parentElement.style.borderRadius = '0'
        return true
      })()`)
      await dormir(1200) // termina la entrada del modal y se pinta el cuadro

      const caja = await evaluar(`(() => { const r = document.querySelector('[aria-label^="Modelo 3D"]').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } })()`)
      const { data } = await enviar('Page.captureScreenshot', {
        format: 'webp', quality: CALIDAD,
        clip: { ...caja, scale: ANCHO / (caja.width * DPR) },
      })
      const archivo = join(SALIDA, `${id}.webp`)
      writeFileSync(archivo, Buffer.from(data, 'base64'))
      console.log(`✓ ${id}  ${(Buffer.byteLength(data, 'base64') / 1024).toFixed(0)} KB`)
    }
    cerrar()
  } finally {
    nav.kill()
    await dormir(500)
    try { rmSync(perfil, { recursive: true, force: true }) } catch { /* Windows a veces lo tiene tomado un momento más */ }
  }
}

principal().catch((e) => {
  console.error(e.message ?? e)
  process.exit(1)
})
