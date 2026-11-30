import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { creneauxLibres } = require('../server/dispos.cjs')

test('créneaux : heures de travail, jours ouvrés, 24 h à l’avance, rien sur un rendez-vous', () => {
  // lundi 30/11/2026 à 10 h
  const busy = [
    { start: '2026-12-01T10:00', end: '2026-12-01T11:00', title: 'RDV' },
    { start: '2026-12-02', end: '2026-12-02', allDay: true, title: 'Congé' },
    { start: '2026-12-03', end: '2026-12-03', allDay: true, title: 'Anniversaire' },
  ]
  const s = creneauxLibres({ busy, maintenant: '2026-11-30T10:00', duree: 60, jours: 7 })
  const mardi = s.filter(x => x.startsWith('2026-12-01'))
  assert.ok(!mardi.includes('2026-12-01T09:30'), 'moins de 24 h')
  assert.ok(mardi.includes('2026-12-01T11:30') && !mardi.includes('2026-12-01T11:00'), 'marge de 15 min après le RDV')
  assert.ok(!mardi.includes('2026-12-01T09:30') && !mardi.some(x => x >= '2026-12-01T09:30' && x < '2026-12-01T10:00'))
  assert.ok(mardi.includes('2026-12-01T12:00') && !mardi.includes('2026-12-01T12:30'), 'la visio finit avant 13 h')
  assert.ok(mardi.includes('2026-12-01T16:00') && mardi.includes('2026-12-01T18:00') && !mardi.includes('2026-12-01T18:30'))
  assert.equal(s.filter(x => x.startsWith('2026-12-02')).length, 0, 'jour de congé bloqué')
  assert.ok(s.some(x => x.startsWith('2026-12-03')), 'un événement journée ordinaire ne bloque pas')
  assert.equal(s.filter(x => x.startsWith('2026-12-05') || x.startsWith('2026-12-06')).length, 0, 'pas le week-end')
  const longue = creneauxLibres({ busy: [], maintenant: '2026-11-30T10:00', duree: 90, jours: 2 })
  assert.ok(longue.includes('2026-12-01T11:30') && !longue.includes('2026-12-01T12:00'))
})
