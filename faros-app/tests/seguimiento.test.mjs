// Seguimiento de un alumno virtual (src/lib/virtual/seguimiento.ts).
// node --test tests/seguimiento.test.mjs   (Node 22.18+ carga el .ts directo)

import assert from 'node:assert/strict'
import { it } from 'node:test'
import { avisoReporte, porcentaje, seguimiento } from '../src/lib/virtual/seguimiento.ts'

const dia = (fecha, sobre = {}) => ({
  id: `a_${fecha}`, alumnoId: 'a', profesorId: 'p', fecha, tipo: 'entrenamiento', titulo: fecha, descripcion: '',
  carga: 3, duracionMin: null, distanciaM: null, lugar: null, enlace: null, ejercicios: [], hechas: [],
  completado: false, completadoEn: null, esfuerzo: null, comentario: null, creadoEn: 0, actualizadoEn: 0, ...sobre,
})

it('cuenta lo vencido, ignora descansos, lo de hoy sin hacer y lo de fuera de la ventana', () => {
  const s = seguimiento([
    dia('2026-11-01', { completado: true, completadoEn: 1 }),                   // fuera de los 28 días
    dia('2026-11-20', { completado: true, completadoEn: 2, esfuerzo: 8, comentario: 'Duro' }),
    dia('2026-12-01', { completado: true, completadoEn: 3, esfuerzo: 6 }),      // primer día de la semana
    dia('2026-12-03'),                                                           // no lo hizo
    dia('2026-12-06', { tipo: 'descanso', carga: 0 }),
    dia('2026-12-07'),                                                           // hoy: todavía puede hacerlo
    dia('2026-12-09'),                                                           // próxima semana
    dia('2026-12-15'),                                                           // más allá de 7 días
  ], '2026-12-07')

  assert.deepEqual(s.semana, { hechos: 1, planeados: 2 })
  assert.deepEqual(s.mes, { hechos: 2, planeados: 3 })
  assert.equal(porcentaje(s.mes), 67)
  assert.equal(s.proximos, 1)
  assert.equal(s.esfuerzoMedio, 7)
  assert.equal(s.ultimoReporte.fecha, '2026-12-01')
  assert.equal(s.ultimaVez, 3)
})

it('sin nada planificado no inventa un porcentaje', () => {
  const s = seguimiento([], '2026-12-07')
  assert.equal(porcentaje(s.semana), null)
  assert.equal(s.esfuerzoMedio, null)
  assert.equal(s.ultimoReporte, null)
})

it('arma el aviso al profe solo cuando el alumno tiene algo que contar', () => {
  assert.equal(avisoReporte(dia('2026-12-07'), 'Mateo', 'lunes 7 de diciembre'), null)

  const largo = avisoReporte(dia('2026-12-07', { completado: true, esfuerzo: 7, comentario: 'x'.repeat(200) }), 'Mateo', 'lunes 7 de diciembre')
  assert.equal(largo.titulo, 'Mateo terminó su entrenamiento')
  const [linea, esfuerzo, comentario] = largo.mensaje.split('\n')
  assert.equal(linea, '2026-12-07 · lunes 7 de diciembre')
  assert.equal(esfuerzo, 'Esfuerzo 7/10')
  assert.equal(comentario, `“${'x'.repeat(139)}…”`)

  const solo = avisoReporte(dia('2026-12-07', { comentario: 'Me dolió el hombro' }), 'Mateo', 'lunes 7 de diciembre')
  assert.equal(solo.titulo, 'Mateo te contó cómo le fue')
  assert.equal(solo.mensaje, '2026-12-07 · lunes 7 de diciembre\n“Me dolió el hombro”')
})
