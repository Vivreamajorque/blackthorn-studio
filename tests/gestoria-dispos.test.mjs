import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { creneauxLibres } = require('../server/dispos.cjs')

test('créneaux : 7 jours sur 7 de 9 h à 21 h, 24 h à l’avance, rien sur un rendez-vous', () => {
  // lundi 30/11/2026 à 10 h
  const busy = [
    { start: '2026-12-01T10:00', end: '2026-12-01T11:00', title: 'RDV' },
    { start: '2026-12-01T13:30', end: '2026-12-01T16:00', title: 'Pause avec ma fille' },
    { start: '2026-12-02', end: '2026-12-02', allDay: true, title: 'Congé' },
    { start: '2026-12-03', end: '2026-12-03', allDay: true, title: 'Anniversaire' },
  ]
  const s = creneauxLibres({ busy, maintenant: '2026-11-30T10:00', duree: 60, jours: 7 })
  const mardi = s.filter(x => x.startsWith('2026-12-01'))
  assert.ok(!mardi.includes('2026-12-01T09:00') && !mardi.includes('2026-12-01T09:30'), 'moins de 24 h')
  assert.ok(mardi.includes('2026-12-01T11:30') && !mardi.includes('2026-12-01T11:00'), 'marge de 15 min après le RDV')
  assert.ok(mardi.includes('2026-12-01T12:00') && !mardi.includes('2026-12-01T12:30'), 'marge avant la pause')
  assert.ok(!mardi.some(x => x > '2026-12-01T12:30' && x < '2026-12-01T16:15'), 'rien pendant la pause bloquée')
  assert.ok(mardi.includes('2026-12-01T20:00') && !mardi.includes('2026-12-01T20:30'), 'la visio finit avant 21 h')
  assert.equal(s.filter(x => x.startsWith('2026-12-02')).length, 0, 'jour de congé bloqué')
  assert.ok(s.some(x => x.startsWith('2026-12-03')), 'un événement journée ordinaire ne bloque pas')
  assert.ok(s.some(x => x.startsWith('2026-12-05')) && s.some(x => x.startsWith('2026-12-06')), 'week-end inclus')
})

test('un bloc « Clients » de l’agenda reste réservable, un bloc « Perso » non', () => {
  const busy = [{ start: '2026-12-01T09:00', end: '2026-12-01T12:00', title: 'Clients' }, { start: '2026-12-01T16:00', end: '2026-12-01T19:00', title: 'Perso' }]
  const s = creneauxLibres({ busy, maintenant: '2026-11-29T08:00', duree: 60, jours: 2 }).filter(x => x.startsWith('2026-12-01'))
  assert.ok(s.includes('2026-12-01T09:00') && s.includes('2026-12-01T11:00'))
  assert.ok(!s.some(x => x >= '2026-12-01T15:30' && x < '2026-12-01T19:15'))
})
