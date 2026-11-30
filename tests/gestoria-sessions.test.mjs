import test from 'node:test'
import assert from 'node:assert/strict'
import { sessionsDuJour, duree } from '../src/lib/gestoria-sessions.mjs'

const crm = {
  clients: [{ id: 'c1', nom: 'Nisha', contact: 'Nisha D.' }, { id: 'c2', nom: 'LiveMentor' }, { id: 'c3', nom: 'Vieux', statut: 'archive' }],
  projets: [{ id: 'p1', clientId: 'c1', nom: 'Outil tire-lait', statut: 'en_cours' }],
  propositions: [{ id: 'x1', statut: 'a_valider', clientId: 'c1', titre: 'Répondre à Nisha' }, { id: 'x2', statut: 'valide', clientId: 'c1' }],
}
const vide = { faire: [], planifier: [], deleguer: [], plus_tard: [] }

test('sessions : un client, compta, développer, communication, perso, dans cet ordre', () => {
  const m = { ...vide,
    faire: [{ id: 'a', titre: 'Facturer Nisha', domaine: 'compta', clientId: 'c1' }, { id: 'b', titre: 'Envoyer la maquette tire-lait' }, { id: 'c', titre: 'Acheter des croquettes' }],
    planifier: [{ id: 'd', titre: 'Répondre à une mission Malt', domaine: 'commercial', echeance: '2026-12-01' }, { id: 'e', titre: 'Préparer le post de la semaine', domaine: 'communication' }, { id: 'f', titre: 'Relire le cahier', clientId: 'c1', echeance: '2026-12-20' }],
  }
  const msgs = [{ id: 'm1', source: 'livementor', de: 'Laetitia', sujet: 'Question' }, { id: 'm2', source: 'autre', de: 'Instagram', sujet: 'Nouveau commentaire' }]
  const s = sessionsDuJour({ m, crm, msgs, todayEvents: [{ id: 'ev', title: 'Visio Nisha', start: '2026-11-30T10:00' }], today: '2026-11-30' })
  const k = s.map(x => x.k)
  assert.deepEqual(k.filter(x => x.startsWith('c:')).sort(), ['c:c1', 'c:c2'])
  assert.deepEqual(k.filter(x => !x.startsWith('c:')), ['compta', 'developper', 'communication', 'divers'])
  const nisha = s.find(x => x.k === 'c:c1')
  assert.equal(nisha.valider.length, 1, 'seules les propositions à valider')
  assert.equal(nisha.maintenant[0].id, 'b', 'reconnu par le nom du projet')
  assert.equal(nisha.ensuite[0].id, 'f', 'une échéance lointaine passe en plus tard')
  assert.equal(nisha.rdv.length, 1)
  assert.equal(s.find(x => x.k === 'compta').maintenant[0].id, 'a', 'facturer va en compta')
  assert.equal(s.find(x => x.k === 'developper').maintenant[0].id, 'd', 'échéance proche = maintenant')
  assert.equal(s.find(x => x.k === 'c:c2').messages[0].id, 'm1', 'LiveMentor est un client')
  assert.equal(s.find(x => x.k === 'communication').messages[0].id, 'm2')
  assert.equal(s.find(x => x.k === 'divers').nom, 'Perso')
})

test('durée lisible', () => {
  assert.equal(duree(3), '~5 min')
  assert.equal(duree(48), '~50 min')
  assert.equal(duree(75), '~1 h 15')
  assert.equal(duree(120), '~2 h')
})

test('le prénom du contact précède le nom de l’entreprise', () => {
  const c2 = { clients: [{ id: 'v', nom: 'L’instant Présent', contact: 'Vanessa Faveur' }, { id: 'n', nom: 'Nisha', contact: 'Nisha, sage-femme' }], projets: [], propositions: [] }
  const m = { faire: [{ id: 'a', titre: 'x', clientId: 'v' }, { id: 'b', titre: 'y', clientId: 'n' }], planifier: [], deleguer: [], plus_tard: [] }
  const s = sessionsDuJour({ m, crm: c2, msgs: [], todayEvents: [], today: '2026-11-30' })
  assert.deepEqual(s.map(x => x.nom).sort(), ['Nisha', 'Vanessa · L’instant Présent'])
})

import { pilierDuTitre, blocsDeLAgenda } from '../src/lib/gestoria-sessions.mjs'
test('blocs posés dans Google Agenda', () => {
  assert.equal(pilierDuTitre('Clients'), 'clients')
  assert.equal(pilierDuTitre('Bloc Compta'), 'compta')
  assert.equal(pilierDuTitre('Développer · relances'), 'developper')
  assert.equal(pilierDuTitre('communication'), 'communication')
  assert.equal(pilierDuTitre('Bloqué Perso'), null, '« Bloqué » reste un créneau occupé')
  assert.equal(pilierDuTitre('Diego · Rendez-vous'), null)
  const b = blocsDeLAgenda([{ id: 'e1', title: 'Clients', start: '2026-12-01T09:00', end: '2026-12-01T11:30' }, { id: 'e2', title: 'Perso', start: '2026-12-01', allDay: true }])
  assert.deepEqual(b.map(x => [x.pilier, x.debut, x.fin]), [['clients', '09:00', '11:30']])
})

test('Amely range un élément ailleurs : sa correction prime', () => {
  const c = { clients: [{ id: 'n', nom: 'Nisha' }, { id: 'v', nom: 'L’instant Présent', contact: 'Vanessa' }], projets: [], propositions: [],
    alfred: { ranges: { t1: 'c:v', m1: 'divers', t2: 'c:inconnu' } } }
  const m = { faire: [{ id: 't1', titre: 'Relire le questionnaire de Nisha' }, { id: 't2', titre: 'Payer la cantine', domaine: 'compta' }], planifier: [], deleguer: [], plus_tard: [] }
  const s = sessionsDuJour({ m, crm: c, msgs: [{ id: 'm1', source: 'client', clientId: 'n', de: 'Nisha', sujet: 'Photo' }], todayEvents: [], today: '2026-11-30' })
  assert.equal(s.find(x => x.k === 'c:v').maintenant[0].id, 't1')
  assert.equal(s.find(x => x.k === 'divers').messages[0].id, 'm1')
  assert.equal(s.find(x => x.k === 'compta').maintenant[0].id, 't2', 'une destination inconnue est ignorée')
})
