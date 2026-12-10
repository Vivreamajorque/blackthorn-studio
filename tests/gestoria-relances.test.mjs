import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { matrice, memeTitre, memeIntention, tacheEnDouble, lienDe, propositionExpiree, propositionsAValider, fermerRepresentationsLiees } from '../src/lib/gestoria-matrice.mjs'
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
  assert.ok(tacheEnDouble('Relancer Nisha sur le devis', taches, '2026-12-20')); assert.ok(!tacheEnDouble('Relancer Nisha sur le devis', taches, '2026-12-20', '2027-02-01'))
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
test('même intention malgré les reformulations (Miriam, Nisha)', () => {
  assert.ok(memeIntention('Dicte-moi le compte rendu de ta séance de ce matin avec Miriam', 'Me dicter le compte rendu de la visio avec Miriam'))
  assert.ok(memeIntention('Dicte-moi le compte rendu de ta séance de ce matin avec Miriam', 'Me dicter le compte rendu de la séance du 9/12 avec Miriam'))
  assert.ok(memeIntention('Proposer la prochaine visio à Nisha (formation parents)', 'Proposer à Nisha deux nouvelles dates de visio de suivi (formation parents)'))
  assert.ok(!memeIntention('Préparer le rendez-vous Vanessa', 'Relire l’ordre du jour Vanessa'))
})
test('les variantes Miriam terminées ne reviennent pas dans la matrice', () => {
  const c = crm({ taches: [
    { id: 't0', titre: 'Dicte-moi le compte rendu de ta séance de ce matin avec Miriam', quadrant: 'faire', fait: true, faitLe: '2026-12-09' },
    { id: 't1', titre: 'Me dicter le compte rendu de la visio avec Miriam', quadrant: 'faire', fait: false },
    { id: 't2', titre: 'Me dicter le compte rendu de la séance du 9/12 avec Miriam', quadrant: 'faire', fait: false },
  ] })
  const m = matrice({ entries: [], crm: c, today: '2026-12-10' })
  assert.equal(Object.values(m).flat().filter(i => /compte rendu/.test(i.titre)).length, 0)
})
test('propositions expirées masquées et visio Nisha en une seule représentation', () => {
  const c = crm({
    taches: [{ id: 't1', titre: 'Proposer la prochaine visio à Nisha (formation parents)', quadrant: 'faire', fait: false }],
    propositions: [
      { id: 'p1', titre: 'Proposer à Nisha la prochaine visio de suivi (formation parents)', statut: 'a_valider', creeLe: '2026-11-30', payload: { dates: ['2026-12-01T18:00', '2026-12-02T18:00'] } },
      { id: 'p2', titre: 'Proposer à Nisha deux nouvelles dates de visio de suivi (formation parents)', statut: 'a_valider', creeLe: '2026-12-09', payload: { dates: ['2026-12-15T18:00'] } },
    ],
  })
  assert.ok(propositionExpiree(c.propositions[0], '2026-12-10'))
  assert.deepEqual(propositionsAValider(c, '2026-12-10').map(p => p.id), ['p2'])
  const m = matrice({ entries: [], crm: c, today: '2026-12-10' })
  assert.equal(Object.values(m).flat().filter(i => /visio à Nisha/.test(i.titre)).length, 0)
})
test('fermer une relance ferme ses représentations liées', () => {
  const c = crm({
    taches: [{ id: 't1', titre: 'Me dicter le compte rendu de la visio avec Miriam', fait: false }],
    propositions: [{ id: 'p1', titre: 'Dicter le compte rendu de la séance avec Miriam', statut: 'a_valider' }],
    messages: { items: [{ id: 'm1', sujet: 'Dicte-moi le compte rendu de ta séance avec Miriam', vu: false }] },
  })
  const out = fermerRepresentationsLiees(c, 'Dicte-moi le compte rendu de ta séance de ce matin avec Miriam', '2026-12-10')
  assert.ok(out.taches[0].fait && out.propositions[0].statut === 'refusee' && out.messages.items[0].vu)
})
