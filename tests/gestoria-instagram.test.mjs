import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { cleanInstagram } = require('../server/instagram.cjs')

test('la grille Instagram est nettoyée avant enregistrement', () => {
  const clean = cleanInstagram({
    jours: { '2026-12-01': [{ sujet: 'Marès', statut: 'n’importe quoi', s24: { vues: '120', partages: -3 } }], 'pas-une-date': [{ sujet: 'x' }] },
    idees: [{ sujet: '' }, { sujet: 'Talaiots', hook: 'h' }],
  })
  assert.deepEqual(Object.keys(clean.jours), ['2026-12-01'])
  const slot = clean.jours['2026-12-01'][0]
  assert.equal(slot.statut, 'idée')
  assert.equal(slot.s24.vues, 120)
  assert.equal(slot.s24.partages, null)
  assert.equal(clean.idees.length, 1)
})
