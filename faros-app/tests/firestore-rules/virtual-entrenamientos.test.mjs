// ============================================================
// virtual_entrenamientos/{alumnoId}_{fecha}
//   · el profesor/admin escribe el contenido del día (y sus ejercicios)
//   · el alumno dueño SOLO su avance: lo hecho, completado, esfuerzo, comentario
//   · `plan()` no trae los campos nuevos: así siguen valiendo los docs de antes
//   · un solo plan por alumno y día (lo impone el id)
// ============================================================

import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, it } from 'node:test'
import { assertFails, assertSucceeds, como, crearEntorno, reiniciar, repetir, sin } from './helpers.mjs'

const COL = 'virtual_entrenamientos'
const ID = 'alum1_2026-10-28'

const plan = (sobre = {}) => ({
  alumnoId: 'alum1', profesorId: 'prof1', fecha: '2026-10-28', tipo: 'entrenamiento',
  titulo: 'Umbral', descripcion: 'Calentamiento: 400 m libre\nSerie principal: 8x100', carga: 4,
  duracionMin: 60, distanciaM: 2400, lugar: 'Tu piscina habitual', enlace: null,
  completado: false, completadoEn: null, creadoEn: 1000, actualizadoEn: 1000,
  ...sobre,
})
const idDe = (p) => `${p.alumnoId}_${p.fecha}`
// Para PROBAR LA CREACIÓN el día no debe existir ya (si existe, set() sería una actualización).
const nuevo = (sobre = {}) => plan({ fecha: '2026-11-05', ...sobre })

async function sembrar(d) {
  await d.doc(`${COL}/${ID}`).set(plan())                                                          // alum1 · prof1
  await d.doc(`${COL}/alum2_2026-10-28`).set(plan({ alumnoId: 'alum2', profesorId: 'prof2' }))     // alum2 · prof2
  await d.doc(`${COL}/suspendido_2026-10-28`).set(plan({ alumnoId: 'suspendido', profesorId: 'prof1' }))
  await d.doc(`${COL}/alum1_2026-10-30`).set(plan({ fecha: '2026-10-30', titulo: 'Fondo' }))        // otro día de alum1
  await d.doc(`${COL}/alum1_2026-12-20`).set(plan({ fecha: '2026-12-20', titulo: 'Fuera del rango' }))
  await d.doc(`${COL}/alum1_2026-10-31`).set(plan({ fecha: '2026-10-31', profesorId: 'profSuspendido' }))
}

let entorno
before(async () => { entorno = await crearEntorno() })
after(async () => { await entorno.cleanup() })
beforeEach(() => reiniciar(entorno, sembrar))
const db = (uid) => como(entorno, uid)

// ── Lectura de un día ───────────────────────────────────────

describe('lectura de un día (get)', () => {
  it('el alumno dueño lee su día', () => assertSucceeds(db('alum1').doc(`${COL}/${ID}`).get()))
  it('su profesor lo lee', () => assertSucceeds(db('prof1').doc(`${COL}/${ID}`).get()))
  it('el admin lo lee', () => assertSucceeds(db('admin1').doc(`${COL}/${ID}`).get()))

  it('otro alumno NO lo lee', () => assertFails(db('alum2').doc(`${COL}/${ID}`).get()))
  it('otro profesor NO lo lee', () => assertFails(db('prof2').doc(`${COL}/${ID}`).get()))
  it('sin sesión NO', () => assertFails(db(null).doc(`${COL}/${ID}`).get()))
  it('un autenticado sin documento en usuarios NO', () => assertFails(db('sinPerfil').doc(`${COL}/${ID}`).get()))
  it('un profesor suspendido NO lee ni lo que tiene asignado', () =>
    assertFails(db('profSuspendido').doc(`${COL}/alum1_2026-10-31`).get()))

  it('el profesor SÍ puede hacer get de un día que aún no tiene plan (lo hace guardarEntrenamiento antes de crear)', async () => {
    const snap = await assertSucceeds(db('prof1').doc(`${COL}/alum1_2026-11-05`).get())
    assert.equal(snap.exists, false)
  })
})

// ── Lectura de consultas ────────────────────────────────────
// Una regla de lectura no "filtra" resultados: si la consulta no GARANTIZA que
// todos los documentos que devolvería son legibles, se niega entera.

describe('lectura de colecciones (list)', () => {
  const trimestre = (q) => q.where('fecha', '>=', '2026-10-01').where('fecha', '<=', '2026-12-31').orderBy('fecha')

  it('el alumno lista SUS días del trimestre', async () => {
    const snap = await assertSucceeds(trimestre(db('alum1').collection(COL).where('alumnoId', '==', 'alum1')).get())
    assert.equal(snap.size, 4)
  })

  it('el profesor lista a un alumno suyo filtrando por profesorId, como hace la app', async () => {
    const snap = await assertSucceeds(
      trimestre(db('prof1').collection(COL).where('profesorId', '==', 'prof1').where('alumnoId', '==', 'alum1')).get(),
    )
    assert.equal(snap.size, 3)
  })

  it('el profesor lista todo lo suyo', () => assertSucceeds(db('prof1').collection(COL).where('profesorId', '==', 'prof1').get()))
  it('el admin lista toda la colección', () => assertSucceeds(db('admin1').collection(COL).get()))

  it('el alumno NO lista sin filtro', () => assertFails(db('alum1').collection(COL).get()))
  it('el alumno NO lista los de otro alumno', () => assertFails(db('alum1').collection(COL).where('alumnoId', '==', 'alum2').get()))
  it('el alumno NO puede "colarse" filtrando por profesorId', () => assertFails(db('alum1').collection(COL).where('profesorId', '==', 'prof1').get()))

  // El `resource == null` de la regla es solo para get() de un día inexistente: no debe abrir las consultas.
  it('el profesor NO lista toda la colección', () => assertFails(db('prof1').collection(COL).get()))
  it('el profesor NO lista por alumno si no filtra por su profesorId', () =>
    assertFails(db('prof1').collection(COL).where('alumnoId', '==', 'alum1').get()))
  it('el profesor NO lista lo de otro profesor', () => assertFails(db('prof1').collection(COL).where('profesorId', '==', 'prof2').get()))
  it('sin sesión NO lista', () => assertFails(db(null).collection(COL).get()))
})

// ── Creación ────────────────────────────────────────────────

const VALIDOS = [
  ['un entrenamiento completo', nuevo()],
  ['un día de descanso con carga 0', nuevo({ tipo: 'descanso', carga: 0, titulo: 'Descanso activo' })],
  ['una clase en vivo con enlace https', nuevo({ tipo: 'clase_en_vivo', enlace: 'https://meet.google.com/abc-defg-hij', lugar: 'En vivo · Meet' })],
  ['un enlace http', nuevo({ enlace: 'http://ejemplo.co/sala' })],
  ['duración, distancia, lugar y enlace en null', nuevo({ duracionMin: null, distanciaM: null, lugar: null, enlace: null })],
  ['carga máxima 5', nuevo({ carga: 5 })],
  ['distancia 0', nuevo({ distanciaM: 0 })],
  ['duración 600 (el tope)', nuevo({ duracionMin: 600 })],
  ['título de exactamente 120 caracteres', nuevo({ titulo: repetir('t', 120) })],
  ['descripción de exactamente 4000 caracteres', nuevo({ descripcion: repetir('d', 4000) })],
  ['descripción vacía', nuevo({ descripcion: '' })],
  ['enlace de exactamente 500 caracteres', nuevo({ enlace: `https://a.co/${repetir('x', 487)}` })],
  ['ejercicios asignados', nuevo({ ejercicios: ['incluido-brazada-crol', 'rec1'] })],
  ['8 ejercicios (el tope)', nuevo({ ejercicios: Array.from({ length: 8 }, (_, i) => `rec${i}`) })],
  ['el avance del alumno en vacío', nuevo({ ejercicios: [], hechas: [], esfuerzo: null, comentario: null })],
]

const INVALIDOS = [
  ['completado en true', nuevo({ completado: true })],
  ['completadoEn con valor', nuevo({ completadoEn: 5 })],
  ['un campo de más', nuevo({ extra: 'x' })],
  ['tipo fuera de la lista', nuevo({ tipo: 'otro' })],
  ['carga 6', nuevo({ carga: 6 })],
  ['carga -1', nuevo({ carga: -1 })],
  ['carga decimal', nuevo({ carga: 2.5 })],
  ['carga como texto', nuevo({ carga: '3' })],
  ['título de 121 caracteres', nuevo({ titulo: repetir('t', 121) })],
  ['título que no es texto', nuevo({ titulo: 5 })],
  ['descripción de 4001 caracteres', nuevo({ descripcion: repetir('d', 4001) })],
  ['duración 0', nuevo({ duracionMin: 0 })],
  ['duración 601', nuevo({ duracionMin: 601 })],
  ['duración decimal', nuevo({ duracionMin: 30.5 })],
  ['duración como texto', nuevo({ duracionMin: '30' })],
  ['distancia negativa', nuevo({ distanciaM: -1 })],
  ['distancia 100001', nuevo({ distanciaM: 100001 })],
  ['lugar de 161 caracteres', nuevo({ lugar: repetir('l', 161) })],
  ['enlace javascript:', nuevo({ enlace: 'javascript:alert(document.cookie)' })],
  ['enlace data:', nuevo({ enlace: 'data:text/html,<script>alert(1)</script>' })],
  ['enlace sin esquema', nuevo({ enlace: 'meet.google.com/abc' })],
  ['enlace ftp', nuevo({ enlace: 'ftp://servidor.co/archivo' })],
  ['enlace de 501 caracteres', nuevo({ enlace: `https://a.co/${repetir('x', 488)}` })],
  ['fecha sin ceros', nuevo({ fecha: '2026-1-5' })],
  ['fecha pegada', nuevo({ fecha: '20261028' })],
  ['fecha vacía', nuevo({ fecha: '' })],
  ['mes 13', nuevo({ fecha: '2026-13-01' })],
  ['mes 00', nuevo({ fecha: '2026-00-10' })],
  ['día 32', nuevo({ fecha: '2026-10-32' })],
  ['día 00', nuevo({ fecha: '2026-10-00' })],
  ['falta la clave duracionMin', sin(nuevo(), 'duracionMin')],
  ['falta la clave enlace', sin(nuevo(), 'enlace')],
  ['falta la clave titulo', sin(nuevo(), 'titulo')],
  ['falta la clave completado', sin(nuevo(), 'completado')],
  ['9 ejercicios', nuevo({ ejercicios: Array.from({ length: 9 }, (_, i) => `rec${i}`) })],
  ['ejercicios que no es una lista', nuevo({ ejercicios: 'rec1' })],
  ['hechas ya con algo (el avance es del alumno)', nuevo({ hechas: ['s0'] })],
  ['esfuerzo con valor', nuevo({ esfuerzo: 5 })],
  ['comentario con valor', nuevo({ comentario: 'Hola' })],
]

describe('creación', () => {
  it('el profesor crea el día de SU alumno', () => assertSucceeds(db('prof1').doc(`${COL}/alum1_2026-11-05`).set(plan({ fecha: '2026-11-05' }))))
  it('el admin crea para el profesor que sea', () =>
    assertSucceeds(db('admin1').doc(`${COL}/alum1_2026-11-05`).set(plan({ fecha: '2026-11-05', profesorId: 'prof2' }))))

  for (const [nombre, datos] of VALIDOS) {
    it(`acepta ${nombre}`, () => assertSucceeds(db('prof1').doc(`${COL}/${idDe(datos)}`).set(datos)))
  }
  for (const [nombre, datos] of INVALIDOS) {
    it(`rechaza ${nombre}`, () => assertFails(db('prof1').doc(`${COL}/${idDe(datos)}`).set(datos)))
  }

  it('rechaza un profesor que pone el profesorId de otro', () =>
    assertFails(db('prof1').doc(`${COL}/alum1_2026-11-05`).set(plan({ fecha: '2026-11-05', profesorId: 'prof2' }))))
  it('rechaza un id que no es alumnoId_fecha', () => assertFails(db('prof1').doc(`${COL}/cualquier-cosa`).set(plan({ fecha: '2026-11-05' }))))
  it('rechaza usar el id de otro alumno para duplicar su día', () =>
    assertFails(db('prof1').doc(`${COL}/alum2_2026-11-05`).set(plan({ fecha: '2026-11-05' }))))
  it('rechaza que el alumno se cree su propio plan', () => assertFails(db('alum1').doc(`${COL}/alum1_2026-11-05`).set(plan({ fecha: '2026-11-05' }))))
  it('rechaza sin sesión', () => assertFails(db(null).doc(`${COL}/alum1_2026-11-05`).set(plan({ fecha: '2026-11-05' }))))
  it('rechaza a un profesor suspendido', () =>
    assertFails(db('profSuspendido').doc(`${COL}/alum1_2026-11-05`).set(plan({ fecha: '2026-11-05', profesorId: 'profSuspendido' }))))
})

// ── Actualización ───────────────────────────────────────────

describe('actualización por el profesor dueño', () => {
  const ruta = `${COL}/${ID}`
  it('cambia el contenido del día', () =>
    assertSucceeds(db('prof1').doc(ruta).update({
      tipo: 'clase_en_vivo', titulo: 'Técnica en vivo', descripcion: 'Conexión: 10 min antes', carga: 2,
      duracionMin: null, distanciaM: 1800, lugar: 'En vivo', enlace: 'https://meet.google.com/x', actualizadoEn: 2000,
    })))

  it('NO puede marcar el día como completado (eso es del alumno)', () =>
    assertFails(db('prof1').doc(ruta).update({ completado: true, completadoEn: 1 })))
  it('NO puede tocar completadoEn', () => assertFails(db('prof1').doc(ruta).update({ completadoEn: 1 })))
  it('NO puede cambiar el alumno', () => assertFails(db('prof1').doc(ruta).update({ alumnoId: 'alum2' })))
  it('NO puede cambiar la fecha', () => assertFails(db('prof1').doc(ruta).update({ fecha: '2026-11-01' })))
  it('NO puede reasignar el día a otro profesor', () => assertFails(db('prof1').doc(ruta).update({ profesorId: 'prof2' })))
  it('NO puede reescribir creadoEn', () => assertFails(db('prof1').doc(ruta).update({ creadoEn: 1 })))
  it('NO puede añadir campos nuevos', () => assertFails(db('prof1').doc(ruta).update({ extra: 1 })))
  it('asigna ejercicios de la biblioteca', () =>
    assertSucceeds(db('prof1').doc(ruta).update({ ejercicios: ['incluido-patada-aleteo', 'rec1'], actualizadoEn: 2000 })))
  it('NO asigna 9 ejercicios', () =>
    assertFails(db('prof1').doc(ruta).update({ ejercicios: Array.from({ length: 9 }, (_, i) => `rec${i}`) })))
  it('NO puede marcar partes como hechas', () => assertFails(db('prof1').doc(ruta).update({ hechas: ['s0'] })))
  it('NO puede poner el esfuerzo del alumno', () => assertFails(db('prof1').doc(ruta).update({ esfuerzo: 3 })))
  it('NO puede escribir el comentario del alumno', () => assertFails(db('prof1').doc(ruta).update({ comentario: 'Todo bien' })))

  for (const [nombre, cambio] of [
    ['carga 6', { carga: 6 }], ['carga como texto', { carga: '3' }], ['tipo inválido', { tipo: 'otro' }],
    ['enlace javascript:', { enlace: 'javascript:alert(1)' }], ['duración 0', { duracionMin: 0 }],
    ['título de 121 caracteres', { titulo: repetir('t', 121) }], ['título que no es texto', { titulo: 7 }],
  ]) {
    it(`rechaza dejarlo con ${nombre}`, () => assertFails(db('prof1').doc(ruta).update(cambio)))
  }

  it('otro profesor NO lo edita', () => assertFails(db('prof2').doc(ruta).update({ titulo: 'Intruso' })))
  it('un profesor suspendido NO edita ni lo suyo', () => assertFails(db('profSuspendido').doc(`${COL}/alum1_2026-10-31`).update({ titulo: 'x' })))
})

describe('actualización por el alumno dueño: SOLO su avance', () => {
  const ruta = `${COL}/${ID}`
  it('lo marca como realizado', () => assertSucceeds(db('alum1').doc(ruta).update({ completado: true, completadoEn: 1700000000000 })))
  it('lo desmarca', async () => {
    await assertSucceeds(db('alum1').doc(ruta).update({ completado: true, completadoEn: 1700000000000 }))
    await assertSucceeds(db('alum1').doc(ruta).update({ completado: false, completadoEn: null }))
  })

  it('marca partes como hechas', () => assertSucceeds(db('alum1').doc(ruta).update({ hechas: ['s0', 'e:rec1'] })))
  it('termina todo de una vez', () =>
    assertSucceeds(db('alum1').doc(ruta).update({ hechas: ['s0', 's1'], completado: true, completadoEn: 1700000000000 })))
  it('le cuenta a su profe cómo le fue', () => assertSucceeds(db('alum1').doc(ruta).update({ esfuerzo: 7, comentario: 'Me costó la serie principal' })))
  it('borra su reporte', async () => {
    await assertSucceeds(db('alum1').doc(ruta).update({ esfuerzo: 10, comentario: repetir('c', 500) }))
    await assertSucceeds(db('alum1').doc(ruta).update({ esfuerzo: null, comentario: null }))
  })
  for (const [nombre, cambio] of [
    ['esfuerzo 0', { esfuerzo: 0 }], ['esfuerzo 11', { esfuerzo: 11 }], ['esfuerzo decimal', { esfuerzo: 5.5 }],
    ['esfuerzo como texto', { esfuerzo: '7' }], ['comentario de 501 caracteres', { comentario: repetir('c', 501) }],
    ['comentario que no es texto', { comentario: 3 }], ['hechas que no es lista', { hechas: 's0' }],
    ['hechas con 41 partes', { hechas: Array.from({ length: 41 }, (_, i) => `s${i}`) }],
  ]) {
    it(`rechaza ${nombre}`, () => assertFails(db('alum1').doc(ruta).update(cambio)))
  }
  it('NO puede cambiar los ejercicios que le asignaron', () => assertFails(db('alum1').doc(ruta).update({ ejercicios: [] })))
  it('NO puede cambiar el título', () => assertFails(db('alum1').doc(ruta).update({ titulo: 'Fácil' })))
  it('NO puede bajarse la carga', () => assertFails(db('alum1').doc(ruta).update({ carga: 0 })))
  it('NO puede mezclar completado con otro campo', () => assertFails(db('alum1').doc(ruta).update({ completado: true, completadoEn: 1, carga: 0 })))
  it('NO puede cambiarse el profesor', () => assertFails(db('alum1').doc(ruta).update({ profesorId: 'prof2' })))
  it('NO puede mover el día a otra fecha', () => assertFails(db('alum1').doc(ruta).update({ fecha: '2026-11-01' })))
  it('NO acepta completado que no sea booleano', () => assertFails(db('alum1').doc(ruta).update({ completado: 'si', completadoEn: 1 })))
  it('NO acepta completadoEn que no sea número ni null', () => assertFails(db('alum1').doc(ruta).update({ completado: true, completadoEn: 'ayer' })))

  it('otro alumno NO lo marca', () => assertFails(db('alum2').doc(ruta).update({ completado: true, completadoEn: 1 })))
  it('un alumno suspendido NO puede marcar su día', () =>
    assertFails(db('suspendido').doc(`${COL}/suspendido_2026-10-28`).update({ completado: true, completadoEn: 1 })))
  it('sin sesión NO', () => assertFails(db(null).doc(ruta).update({ completado: true, completadoEn: 1 })))
})

describe('actualización por el admin', () => {
  it('puede editar cualquier día', () => assertSucceeds(db('admin1').doc(`${COL}/${ID}`).update({ titulo: 'Corregido por admin', profesorId: 'prof2' })))
})

// ── Borrado ─────────────────────────────────────────────────

describe('borrado', () => {
  it('el profesor dueño borra el día', () => assertSucceeds(db('prof1').doc(`${COL}/${ID}`).delete()))
  it('el admin borra cualquiera', () => assertSucceeds(db('admin1').doc(`${COL}/alum2_2026-10-28`).delete()))
  it('el alumno NO borra su día', () => assertFails(db('alum1').doc(`${COL}/${ID}`).delete()))
  it('otro profesor NO borra', () => assertFails(db('prof2').doc(`${COL}/${ID}`).delete()))
  it('sin sesión NO', () => assertFails(db(null).doc(`${COL}/${ID}`).delete()))
})

// ── El flujo real del planificador ──────────────────────────

describe('flujo de guardarEntrenamiento() (lee, luego crea o actualiza)', () => {
  it('día nuevo: get (no existe) → set; luego get (existe) → update solo del contenido', async () => {
    const ruta = `${COL}/alum1_2026-11-12`
    const antes = await assertSucceeds(db('prof1').doc(ruta).get())
    assert.equal(antes.exists, false)
    await assertSucceeds(db('prof1').doc(ruta).set(plan({ fecha: '2026-11-12' })))

    const despues = await assertSucceeds(db('prof1').doc(ruta).get())
    assert.equal(despues.exists, true)
    await assertSucceeds(db('prof1').doc(ruta).update({ titulo: 'Reprogramado', carga: 3, actualizadoEn: 3000 }))
  })

  it('el alumno lo completa y el profesor puede seguir editando el contenido sin pisar lo completado', async () => {
    const ruta = `${COL}/${ID}`
    await assertSucceeds(db('alum1').doc(ruta).update({ completado: true, completadoEn: 5 }))
    await assertSucceeds(db('prof1').doc(ruta).update({ titulo: 'Ajustado', actualizadoEn: 6 }))
    const snap = await assertSucceeds(db('alum1').doc(ruta).get())
    assert.equal(snap.data().completado, true)
    assert.equal(snap.data().titulo, 'Ajustado')
  })
})
