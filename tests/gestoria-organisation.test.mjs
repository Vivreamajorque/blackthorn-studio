import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { cleanCrm, seedCrm } = require('../server/crm.cjs')

test('mes blocs : jours, heures et pilier propres, les blocs invalides sont écartés', () => {
  const c = cleanCrm({ ...seedCrm(), organisation: { blocs: [
    { jours: [1, 2, 2, 9], debut: '09:00', fin: '11:30', pilier: 'compta' },
    { jours: [1], debut: '12:00', fin: '11:00', pilier: 'clients' },
    { jours: [], debut: '09:00', fin: '10:00' },
    { jours: [0, 6], debut: '16:00', fin: '18:00', pilier: 'inconnu' },
  ] } })
  assert.deepEqual(c.organisation.blocs.map(b => [b.jours, b.debut, b.fin, b.pilier]), [[[1, 2], '09:00', '11:30', 'compta'], [[0, 6], '16:00', '18:00', 'clients']])
  assert.deepEqual(cleanCrm(seedCrm()).organisation, { blocs: [] })
})
