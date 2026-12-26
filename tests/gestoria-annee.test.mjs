import test from 'node:test'
import assert from 'node:assert/strict'
import crm from '../server/crm.cjs'
import { ACTIVITES, SEMAINES, basculer, lirePublications, moisCourant, objectifsDuMois, semainesDuMois } from '../src/lib/gestoria-annee.mjs'

test('trois activités à égalité : 4 objectifs par mois chacune', () => {
  for (const a of ACTIVITES) for (let m = 1; m <= 12; m++) assert.equal(objectifsDuMois({}, a.id, m).length, 4)
})
test('52 lundis, tous vides au départ : c’est Amely qui remplit', () => {
  assert.equal(SEMAINES.length, 52); assert.equal(SEMAINES[51], '2027-12-27')
  let n = 0
  for (let m = 1; m <= 12; m++) for (const s of semainesDuMois({}, m)) { n++; assert.ok(s.vide) }
  assert.equal(n, 52)
})
test('ce qu’elle écrit et coche survit à l’enregistrement, le reste est écarté', () => {
  const publications = lirePublications('Réel\n\n Lettre ', [{ texte: 'Réel', fait: true }])
  assert.deepEqual(publications, [{ texte: 'Réel', fait: true }, { texte: 'Lettre', fait: false }])
  const annee = { ...basculer({}, 'vam-01-0'), textes: { 'rtb-02-1': 'Mon texte', x: 'y' }, semaines: { '2027-01-04': { sujet: 'Mon sujet', lieu: 'Campos', photo: 'Une porte', publications }, pirate: {} } }
  annee.faits.push('pirate')
  const propre = crm.cleanCrm({ annee }).annee
  assert.deepEqual(propre.faits, ['vam-01-0']); assert.deepEqual(propre.textes, { 'rtb-02-1': 'Mon texte' }); assert.deepEqual(Object.keys(propre.semaines), ['2027-01-04'])
  const s = semainesDuMois(propre, 1)[0]
  assert.equal(s.sujet, 'Mon sujet'); assert.equal(s.lieu, 'Campos'); assert.deepEqual(s.publications, publications); assert.equal(s.vide, false)
  assert.deepEqual(crm.cleanCrm({ annee: propre }).annee, propre)
})
test('avant 2027 on prépare janvier', () => { assert.equal(moisCourant('2026-12-26'), 1); assert.equal(moisCourant('2027-05-02'), 5) })
