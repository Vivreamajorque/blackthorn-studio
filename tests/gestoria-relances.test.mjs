import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { matrice, memeTitre, tacheEnDouble, lienDe } from '../src/lib/gestoria-matrice.mjs'
const require = createRequire(import.meta.url)

const crm = (extra = {}) => ({ clients: [{ id: 'c1', nom: 'Nisha', statut: 'actif' }], projets: [], prospects: [], taches: [], alfred: {},
  devis: [{ id: 'd1', clientId: 'c1', numero: 'DEV-2026-002', statut: 'envoye', date: '2026-11-21' }], ...extra })

test('même titre, avec ou sans « (message prêt) »', () => {
  assert.ok(memeTitre('Relancer Nisha sur le devis DEV-2026-002 (message prêt)', 'Relancer Nisha sur le devis DEV-2026-002'))
  assert.ok(!memeTitre('Relancer Nisha', 'Relancer Vanessa'))
})

test('une relance faite il y a moins de 14 jours n’est pas recréée', () => {
  const taches = [{ titre: 'Relancer Nisha sur le devis', fait: true, faitLe: '2026-12-01' }]
  assert.ok(tacheEnDouble('Relancer Nisha sur le devis', taches, '2026-12-07'))
  assert.ok(!tacheEnDouble('Relancer Nisha sur le devis', taches, '2026-12-20'))
})

test('la relance automatique disparaît quand sa tâche est cochée', () => {
  const c = crm({ taches: [{ id: 't1', titre: 'Relancer Nisha sur le devis DEV-2026-002 (message prêt)', quadrant: 'faire', fait: true, faitLe: '2026-12-07' }] })
  const m = matrice({ entries: [], crm: c, today: '2026-12-07' })
  assert.equal(Object.values(m).flat().filter(i => /Relancer Nisha/.test(i.titre)).length, 0)
})

test('client affiché sur la relance', () => {
  assert.equal(lienDe({ id: 'tac_1', titre: 'Relancer Nisha pour l’acompte' }, crm()).client, 'Nisha')
})

test('les « C’est fait » ne sont plus oubliés au-delà de 200', () => {
  const { cleanCrm } = require('../server/crm.cjs')
  if (!cleanCrm) return
  const ecartes = Object.fromEntries(Array.from({ length: 500 }, (_, k) => ['auto:msg:gmail:' + k, '2026-12-01']))
  const out = cleanCrm({ ...crm(), alfred: { ecartes } })
  assert.equal(Object.keys(out.alfred.ecartes).length, 500)
})
