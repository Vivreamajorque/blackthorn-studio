import test from 'node:test'
import assert from 'node:assert/strict'
import crm from '../server/crm.cjs'
import { ACTIVITES, SEMAINES, OBJECTIFS, basculer, moisCourant, objectifsDuMois, semainesDuMois } from '../src/lib/gestoria-annee.mjs'

test('trois activités à égalité : 4 objectifs par mois chacune', () => {
  for (const a of ACTIVITES) for (let m = 1; m <= 12; m++) assert.equal(objectifsDuMois({}, a.id, m).length, 4)
})
test('52 semaines, toutes un lundi, réparties sur les 12 mois ; le nombre d’enquêtes annoncé est juste', () => {
  assert.equal(SEMAINES.length, 52)
  assert.ok(SEMAINES.every(s => new Date(s.date + 'T12:00:00Z').getUTCDay() === 1))
  for (let m = 1; m <= 12; m++) {
    const n = semainesDuMois({}, m).filter(s => !s.repos).length
    assert.match(OBJECTIFS.vam[String(m).padStart(2, '0')][0], new RegExp('^Publier ' + n + ' enquêtes'))
  }
})
test('ce qui est coché ou réécrit survit à l’enregistrement, le reste est écarté', () => {
  let annee = basculer({}, 'vam-01-0'); annee = basculer(annee, '2027-01-04-article')
  const propre = crm.cleanCrm({ annee: { ...annee, faits: [...annee.faits, 'pirate'], textes: { 'rtb-02-1': 'Mon texte', x: 'y' }, semaines: { '2027-01-04': { sujet: 'Autre', titre: '', notes: 'Source A' } } } }).annee
  assert.deepEqual(propre.faits, ['vam-01-0', '2027-01-04-article'])
  assert.deepEqual(propre.textes, { 'rtb-02-1': 'Mon texte' })
  const s = semainesDuMois(propre, 1)[0]
  assert.equal(s.sujet, 'Autre'); assert.equal(s.notes, 'Source A'); assert.ok(s.titre.startsWith('Sant Antoni')); assert.ok(s.etapes.find(e => e.id === 'article').fait)
  assert.deepEqual(crm.cleanCrm(crm.cleanCrm({ annee: propre })).annee, propre)
  assert.equal(basculer(propre, 'vam-01-0').faits.includes('vam-01-0'), false)
})
test('avant 2027 on prépare janvier', () => { assert.equal(moisCourant('2026-12-26'), 1); assert.equal(moisCourant('2027-05-02'), 5) })
