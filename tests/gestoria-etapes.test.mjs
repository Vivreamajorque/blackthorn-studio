import test from 'node:test'
import assert from 'node:assert/strict'
import { plageEtape, indexEtapeEnCours, statutEtape } from '../src/lib/gestoria-etapes.mjs'

// Plan Vanessa (devis DEV-2026-003) : le 11 décembre 2026, l'étape en cours
// est « Offres et tarification », même si projet.etape dit encore l'étape 1.
const vanessa = {
  etape: 'Diagnostic et positionnement',
  plan: [
    { periode: '1er au 7 décembre', titre: 'Diagnostic et positionnement' },
    { periode: '8 au 14 décembre', titre: 'Offres et tarification' },
    { periode: '15 au 21 décembre', titre: 'Storytelling et messages' },
    { periode: '22 décembre au 4 janvier', titre: 'Ajustements et validation' },
    { periode: 'avant le 11 janvier', titre: 'Bilan et feuille de route 90 jours' },
  ],
}

test('plages lues dans les périodes en texte libre', () => {
  assert.deepEqual(plageEtape(vanessa.plan[0], '2026-12-11'), { debut: '2026-12-01', fin: '2026-12-07' })
  assert.deepEqual(plageEtape(vanessa.plan[3], '2026-12-11'), { debut: '2026-12-22', fin: '2027-01-04' })
  assert.deepEqual(plageEtape(vanessa.plan[4], '2026-12-11'), { debut: '', fin: '2027-01-11' })
  assert.deepEqual(plageEtape({ periode: 'Semaine 2' }, '2026-12-11'), { debut: '', fin: '' })
})

test('étape en cours déduite de la date, pas du champ etape périmé', () => {
  assert.equal(indexEtapeEnCours(vanessa, '2026-12-11'), 1)
  assert.equal(indexEtapeEnCours(vanessa, '2026-12-03'), 0)
  assert.equal(indexEtapeEnCours(vanessa, '2026-12-28'), 3)
  assert.equal(indexEtapeEnCours(vanessa, '2027-01-08'), 4)
  assert.equal(statutEtape(0, 1), 'faite')
  assert.equal(statutEtape(1, 1), 'en_cours')
  assert.equal(statutEtape(2, 1), 'a_venir')
})

test('sans dates lisibles, repli sur le champ etape', () => {
  const p = { etape: 'Construction', plan: [{ periode: '', titre: 'Cadrage' }, { periode: '', titre: 'Construction' }] }
  assert.equal(indexEtapeEnCours(p, '2026-12-11'), 1)
  assert.equal(indexEtapeEnCours({ plan: [] }, '2026-12-11'), -1)
})
