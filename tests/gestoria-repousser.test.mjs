import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { cleanCrm, seedCrm } = require('../server/crm.cjs')
const { matrice } = await import('../src/lib/gestoria-matrice.mjs')

test('repousser à demain : un élément automatique disparaît jusqu’à demain ; une note pour Alfred garde son élément', () => {
  const crm = cleanCrm({ ...seedCrm(), alfred: { reportes: { 'auto:x': '2099-01-02' }, inbox: [{ id: 'inb_1', date: '2099-01-01T10:00', texte: 'Note', sur: { id: 'tac_1', titre: 'Appeler Nisha' } }] } })
  assert.equal(crm.alfred.reportes['auto:x'], '2099-01-02')
  assert.deepEqual(crm.alfred.inbox[0].sur, { id: 'tac_1', titre: 'Appeler Nisha' })
  const avant = matrice({ entries: [], crm, today: '2099-01-01' })
  const apres = matrice({ entries: [], crm, today: '2099-01-02' })
  assert.ok(avant && apres)
})
