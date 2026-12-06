// ============================================================
// virtual_recursos/{id} — biblioteca de ejercicios
//   · la leen el staff y los alumnos con Plan Virtual vigente
//   · la escribe SOLO admin/profesor, con enlaces restringidos a http(s)
//   · un recurso es un enlace externo O una animación nativa, nunca las dos
// ============================================================

import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, it } from 'node:test'
import { assertFails, assertSucceeds, como, crearEntorno, reiniciar, repetir, sin } from './helpers.mjs'

const COL = 'virtual_recursos'

const enlace = (sobre = {}) => ({
  titulo: 'Viraje de espalda paso a paso', descripcion: 'Qué se aprende y cuándo conviene verlo.',
  categoria: 'espalda', nivel: 'intermedio', tipo: 'enlace',
  url: 'https://www.youtube.com/watch?v=abc123', animacionId: null,
  creadoPor: 'prof1', creadoEn: 1000, actualizadoEn: 1000, ...sobre,
})
const animacion = (sobre = {}) => enlace({ tipo: 'animacion', url: null, animacionId: 'brazada-crol', ...sobre })

async function sembrar(d) {
  await d.doc(`${COL}/r-enlace`).set(enlace())
  await d.doc(`${COL}/r-anim`).set(animacion({ titulo: 'Ciclo de brazada' }))
}

let entorno
before(async () => { entorno = await crearEntorno() })
after(async () => { await entorno.cleanup() })
beforeEach(() => reiniciar(entorno, sembrar))
const db = (uid) => como(entorno, uid)

// ── Lectura ─────────────────────────────────────────────────

describe('lectura', () => {
  it('un alumno lee un recurso', () => assertSucceeds(db('alum1').doc(`${COL}/r-enlace`).get()))
  it('un alumno lista la biblioteca', async () => {
    const snap = await assertSucceeds(db('alum1').collection(COL).get())
    assert.equal(snap.size, 2)
  })
  it('un profesor lee', () => assertSucceeds(db('prof1').doc(`${COL}/r-anim`).get()))
  it('el admin lee', () => assertSucceeds(db('admin1').doc(`${COL}/r-anim`).get()))

  it('un alumno sin Plan Virtual NO lee ni lista', async () => {
    await assertFails(db('presencial').doc(`${COL}/r-enlace`).get())
    await assertFails(db('presencial').collection(COL).get())
  })
  it('un alumno con el plan vencido NO lee ni lista', async () => {
    await assertFails(db('vencido').doc(`${COL}/r-enlace`).get())
    await assertFails(db('vencido').collection(COL).get())
  })
  it('sin sesión NO', () => assertFails(db(null).doc(`${COL}/r-enlace`).get()))
  it('sin sesión NO lista', () => assertFails(db(null).collection(COL).get()))
  it('un alumno suspendido NO', () => assertFails(db('suspendido').doc(`${COL}/r-enlace`).get()))
  it('un profesor suspendido NO', () => assertFails(db('profSuspendido').doc(`${COL}/r-enlace`).get()))
  it('un autenticado sin documento en usuarios NO', () => assertFails(db('sinPerfil').doc(`${COL}/r-enlace`).get()))
})

// ── Creación ────────────────────────────────────────────────

const CATEGORIAS = ['libre', 'espalda', 'pecho', 'mariposa', 'combinado', 'tecnica', 'respiracion', 'fuerza', 'movilidad']
const ANIMACIONES = [
  'brazada-crol', 'patada-aleteo', 'respiracion-bilateral', 'brazada-espalda', 'patada-espalda',
  'brazada-pecho', 'patada-pecho', 'brazada-mariposa', 'patada-mariposa',
  'salida-poyete', 'salida-espalda', 'viraje-voltereta', 'viraje-abierto',
]

const VALIDOS = [
  ['un enlace https', enlace()],
  ['un enlace http', enlace({ url: 'http://ejemplo.co/video' })],
  ['un enlace de YouTube corto', enlace({ url: 'https://youtu.be/abc123' })],
  ['un enlace de Vimeo', enlace({ url: 'https://vimeo.com/123456' })],
  ['un enlace de exactamente 500 caracteres', enlace({ url: `https://a.co/${repetir('x', 487)}` })],
  ['una descripción vacía', enlace({ descripcion: '' })],
  ['título de exactamente 120 caracteres', enlace({ titulo: repetir('t', 120) })],
  ['descripción de exactamente 1000 caracteres', enlace({ descripcion: repetir('d', 1000) })],
  ...ANIMACIONES.map((a) => [`la animación ${a}`, animacion({ animacionId: a })]),
  ...CATEGORIAS.map((c) => [`la categoría ${c}`, enlace({ categoria: c })]),
  ...['basico', 'intermedio', 'avanzado'].map((n) => [`el nivel ${n}`, enlace({ nivel: n })]),
]

const INVALIDOS = [
  ['enlace javascript:', enlace({ url: 'javascript:alert(document.cookie)' })],
  ['enlace data:', enlace({ url: 'data:text/html,<script>alert(1)</script>' })],
  ['enlace vbscript:', enlace({ url: 'vbscript:msgbox(1)' })],
  ['enlace ftp', enlace({ url: 'ftp://servidor.co/video' })],
  ['enlace file:', enlace({ url: 'file:///etc/passwd' })],
  ['enlace sin esquema', enlace({ url: 'www.youtube.com/watch?v=abc' })],
  ['enlace de solo "https://"', enlace({ url: 'https://' })],
  ['enlace de 501 caracteres', enlace({ url: `https://a.co/${repetir('x', 488)}` })],
  ['enlace que no es texto', enlace({ url: 5 })],
  ['tipo enlace SIN url', enlace({ url: null })],
  ['tipo enlace CON animacionId', enlace({ animacionId: 'brazada-crol' })],
  ['tipo animación CON url', animacion({ url: 'https://ejemplo.co' })],
  ['tipo animación SIN animacionId', animacion({ animacionId: null })],
  ['animación inventada', animacion({ animacionId: 'salto-mortal' })],
  ['tipo inventado', enlace({ tipo: 'pdf' })],
  ['categoría inventada', enlace({ categoria: 'otra' })],
  ['nivel inventado', enlace({ nivel: 'experto' })],
  ['título de 121 caracteres', enlace({ titulo: repetir('t', 121) })],
  ['título que no es texto', enlace({ titulo: 5 })],
  ['descripción de 1001 caracteres', enlace({ descripcion: repetir('d', 1001) })],
  ['descripción que no es texto', enlace({ descripcion: 5 })],
  ['creadoPor de otro usuario (suplantación)', enlace({ creadoPor: 'prof2' })],
  ['creadoPor vacío', enlace({ creadoPor: null })],
  ['un campo de más', enlace({ extra: 'x' })],
  ['falta la clave url', sin(enlace(), 'url')],
  ['falta la clave animacionId', sin(enlace(), 'animacionId')],
  ['falta la clave nivel', sin(enlace(), 'nivel')],
  ['falta la clave categoria', sin(enlace(), 'categoria')],
]

describe('creación', () => {
  for (const [nombre, datos] of VALIDOS) {
    it(`el profesor acepta ${nombre}`, () => assertSucceeds(db('prof1').collection(COL).add(datos)))
  }
  for (const [nombre, datos] of INVALIDOS) {
    it(`rechaza ${nombre}`, () => assertFails(db('prof1').collection(COL).add(datos)))
  }

  it('el admin crea (firmado con su propio uid)', () => assertSucceeds(db('admin1').collection(COL).add(enlace({ creadoPor: 'admin1' }))))
  it('un alumno NO crea recursos', () => assertFails(db('alum1').collection(COL).add(enlace({ creadoPor: 'alum1' }))))
  it('un profesor suspendido NO crea', () => assertFails(db('profSuspendido').collection(COL).add(enlace({ creadoPor: 'profSuspendido' }))))
  it('sin sesión NO crea', () => assertFails(db(null).collection(COL).add(enlace())))
})

// ── Actualización ───────────────────────────────────────────

describe('actualización', () => {
  const ruta = `${COL}/r-enlace`
  it('el profesor edita título y descripción', () =>
    assertSucceeds(db('prof1').doc(ruta).update({ titulo: 'Nuevo título', descripcion: 'Nueva', actualizadoEn: 2000 })))
  it('otro profesor también (la biblioteca es compartida por el staff)', () =>
    assertSucceeds(db('prof2').doc(ruta).update({ titulo: 'Editado por otro profesor', actualizadoEn: 2000 })))
  it('el admin edita', () => assertSucceeds(db('admin1').doc(ruta).update({ nivel: 'avanzado', actualizadoEn: 2000 })))
  it('cambia de enlace a animación con todos sus campos coherentes', () =>
    assertSucceeds(db('prof1').doc(ruta).update({ tipo: 'animacion', url: null, animacionId: 'patada-aleteo', actualizadoEn: 2000 })))
  it('cambia el enlace por otro https', () => assertSucceeds(db('prof1').doc(ruta).update({ url: 'https://vimeo.com/999', actualizadoEn: 2000 })))

  it('NO puede cambiar quién lo creó', () => assertFails(db('prof1').doc(ruta).update({ creadoPor: 'prof2' })))
  it('NO puede cambiar creadoEn', () => assertFails(db('prof1').doc(ruta).update({ creadoEn: 1 })))
  it('NO puede añadir campos', () => assertFails(db('prof1').doc(ruta).update({ extra: 1 })))
  it('NO puede dejar un enlace javascript:', () => assertFails(db('prof1').doc(ruta).update({ url: 'javascript:alert(1)' })))
  it('NO puede pasar a animación sin limpiar la url', () => assertFails(db('prof1').doc(ruta).update({ tipo: 'animacion' })))
  it('NO puede dejar una categoría inventada', () => assertFails(db('prof1').doc(ruta).update({ categoria: 'x' })))
  it('NO puede dejar un título que no sea texto', () => assertFails(db('prof1').doc(ruta).update({ titulo: 5 })))

  it('un alumno NO edita', () => assertFails(db('alum1').doc(ruta).update({ titulo: 'Hackeado' })))
  it('sin sesión NO edita', () => assertFails(db(null).doc(ruta).update({ titulo: 'Hackeado' })))
  it('un profesor suspendido NO edita', () => assertFails(db('profSuspendido').doc(ruta).update({ titulo: 'x' })))
})

// ── Borrado ─────────────────────────────────────────────────

describe('borrado', () => {
  it('un profesor borra', () => assertSucceeds(db('prof2').doc(`${COL}/r-enlace`).delete()))
  it('el admin borra', () => assertSucceeds(db('admin1').doc(`${COL}/r-anim`).delete()))
  it('un alumno NO borra', () => assertFails(db('alum1').doc(`${COL}/r-enlace`).delete()))
  it('sin sesión NO borra', () => assertFails(db(null).doc(`${COL}/r-enlace`).delete()))
})
