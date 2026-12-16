import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
process.env.GESTORIA_URL = 'https://mi-gestoria.test'
process.env.GESTORIA_SESSION_SECRET = 'x'.repeat(40)
const { cleanCrm, CRM_PATH } = require('../server/crm.cjs')
const mcp = require('../server/mcp.cjs')

function fakeBlob(files) {
  let n = 0
  const store = new Map(Object.entries(files).map(([k, v]) => [k, { body: JSON.stringify(v), etag: 'e' + (n++) }]))
  class BlobPreconditionFailedError extends Error {}
  return { store, BlobPreconditionFailedError,
    async get(p) { const f = store.get(p); return f && { stream: new Response(f.body).body, blob: { url: p, etag: f.etag } } },
    async head(u) { return { etag: store.get(u).etag } },
    async put(p, body, o) { const f = store.get(p); if (o.ifMatch && f?.etag !== o.ifMatch) throw new BlobPreconditionFailedError(); if (!o.allowOverwrite && f) throw new BlobPreconditionFailedError()
      const etag = 'e' + (n++); store.set(p, { body, etag }); return { etag } } }
}

// Une carte complète, tous les champs remplis : le piège n°1 est un champ
// absent de la liste blanche du serveur, jeté en silence à l'enregistrement.
const complete = {
  id: 'lab_patisserie_cannette', proprietaireType: 'amely', clientId: '', proprietaireNom: 'Amely',
  titre: 'Gâteaux en canette', reve: 'De vrais gâteaux de pâtisserie française, vendus en canette sertie.',
  etat: 'en_test', specialiste: 'Pâtissière qui a vendu en épicerie fine',
  specialisteAngle: 'Elle regarde la tenue après trois semaines, pas le goût du premier jour.',
  hypothese: 'Un gâteau bijou en canette se vend comme cadeau, pas comme dessert.',
  analyse: 'A'.repeat(8000),
  plusPetitTest: 'Vingt canettes posées un week-end, sans marque ni site.',
  reussiSi: 'La moitié part sans qu’on ait à expliquer ce que c’est.',
  coutTemps: 'deux après-midis', coutArgent: 'les ingrédients et les canettes',
  dateDecision: '', decisionQuand: 'au retour du restaurateur en mars 2027',
  phases: [{ titre: 'Analyse', etat: 'fait', detail: 'Viabilité regardée.', preuve: '' },
    { titre: 'Papier sanitaire', etat: 'en_cours', detail: 'Opérateur à valider.', preuve: 'Réponse écrite reçue.' },
    { titre: 'Test un week-end', etat: 'a_faire', detail: '', preuve: '' }],
  preuves: [{ date: '2026-12-16', texte: 'Accès à une cuisine de restaurant à Campos proposé.' },
    { date: '2027-03-05', texte: 'Premier essai de tenue.' }],
  verdict: '', creeLe: '2026-12-16', majLe: '2026-12-16T10:00',
}

test('Labo : une carte complète traverse cleanCrm sans perdre un champ', () => {
  const crm = cleanCrm({ labo: [complete] })
  assert.deepEqual(crm.labo, [complete], 'tous les champs, preuves et analyse de 8 000 caractères conservés')
  assert.deepEqual(cleanCrm(crm).labo, [complete], 'et encore après un deuxième passage (enregistrement puis relecture)')
  assert.deepEqual(cleanCrm({}).labo, [], 'un CRM d’avant le Labo repart avec un Labo vide')
})

test('Labo : carte d’Amely sans cliente, carte cliente orpheline jamais supprimée', () => {
  const crm = cleanCrm({
    clients: [{ id: 'cli_vanessa', nom: 'Vanessa' }],
    labo: [
      { id: 'lab_amely', proprietaireType: 'amely', clientId: 'cli_vanessa', titre: 'À moi' },
      { id: 'lab_vanessa', proprietaireType: 'cliente', clientId: 'cli_vanessa', proprietaireNom: 'Vanessa', titre: 'Guidance en petit groupe' },
      { id: 'lab_disparue', proprietaireType: 'cliente', clientId: 'cli_supprimee', proprietaireNom: 'Ancienne cliente', titre: 'Toujours là', etat: 'termine', verdict: 'Non.' },
      { id: 'lab_sans_crm', proprietaireType: 'cliente', clientId: '', proprietaireNom: 'Pas encore au CRM', titre: 'Idée' },
    ],
  })
  assert.equal(crm.labo.length, 4)
  assert.equal(crm.labo[0].clientId, '', 'une carte d’Amely ne porte pas de cliente')
  assert.equal(crm.labo[2].proprietaireNom, 'Ancienne cliente', 'le nom de secours reste affichable')
  assert.equal(crm.labo[2].verdict, 'Non.')
  // La cliente disparaît du CRM : sa carte reste, contrairement à un projet.
  const apres = cleanCrm({ ...crm, clients: [], projets: [{ id: 'prj_1', clientId: 'cli_vanessa', nom: 'P' }] })
  assert.equal(apres.projets.length, 0)
  assert.deepEqual(apres.labo.map(c => c.id), ['lab_amely', 'lab_vanessa', 'lab_disparue', 'lab_sans_crm'])
})

test('Labo : valeurs invalides écartées, plafonds tenus, champs inconnus jetés', () => {
  const crm = cleanCrm({ labo: [
    'pas une carte', null, 42,
    { id: 'javascript:alert(1)', proprietaireType: 'patron', etat: 'presque', titre: 'X'.repeat(500),
      analyse: 'B'.repeat(20000), dateDecision: 'demain', clientId: 'cli avec espaces', pirate: 'x',
      preuves: [{ date: 'hier', texte: 'Fait.' }, { date: '2026-12-16', texte: '   ' }, 'rien', { texte: 12 }],
      creeLe: 12 },
    { id: 'lab_doublon', titre: 'Premier' }, { id: 'lab_doublon', titre: 'Deuxième' },
    { id: 'lab_preuves', titre: 'Beaucoup', preuves: Array.from({ length: 80 }, (_, i) => ({ date: '2026-12-16', texte: 'Preuve ' + i })) },
    { id: 'lab_sans_preuves', titre: 'Sans', preuves: 'non' },
  ] })
  assert.equal(crm.labo.length, 4, 'non-cartes et doublon d’id écartés')
  const c = crm.labo[0]
  assert.match(c.id, /^lab_[\w-]+$/, 'un id invalide est remplacé, jamais gardé')
  assert.equal(c.proprietaireType, 'amely'); assert.equal(c.etat, 'idee'); assert.equal(c.clientId, '')
  assert.equal(c.titre.length, 200); assert.equal(c.analyse.length, 12000); assert.equal(c.dateDecision, '')
  assert.equal(c.pirate, undefined)
  assert.deepEqual(c.preuves, [{ date: '', texte: 'Fait.' }], 'preuves vides ou illisibles écartées, date invalide vidée')
  assert.match(c.creeLe, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(crm.labo[1].titre, 'Premier')
  assert.equal(crm.labo[2].preuves.length, 40)
  assert.deepEqual(crm.labo[3].preuves, [])
  const ph = cleanCrm({ labo: [{ id: 'lab_ph', titre: 'P', phases: [
    { titre: 'A', etat: 'en_cours' }, { titre: 'B', etat: 'en_cours' }, { titre: '  ', etat: 'fait' },
    { titre: 'C', etat: 'presque', detail: 'x'.repeat(500) }, 'rien'] }] }).labo[0].phases
  assert.deepEqual(ph.map(x => [x.titre, x.etat]), [['A', 'en_cours'], ['B', 'a_faire'], ['C', 'a_faire']], 'une seule phase en cours')
  assert.equal(ph[2].detail.length, 300)
  assert.deepEqual(cleanCrm({ labo: [{ id: 'lab_x', titre: 'X' }] }).labo[0].phases, [])
  const plein = cleanCrm({ labo: Array.from({ length: 90 }, (_, i) => ({ id: 'lab_' + i, titre: 'Carte ' + i })) })
  assert.equal(plein.labo.length, 60)
})

test('Labo MCP : lire sans montant, semis idempotent, fusion champ par champ', async () => {
  const blob = fakeBlob({ [CRM_PATH]: cleanCrm({ clients: [{ id: 'cli_vanessa', nom: 'Vanessa', tarifJourCents: 12345, email: 'v@example.com' }] }) })
  let lu = await mcp.callTool('labo_lire', {}, blob)
  assert.deepEqual(lu.labo, [])
  assert.deepEqual(lu.clientes, [{ id: 'cli_vanessa', nom: 'Vanessa' }], 'id et nom seulement, aucun montant ni fiche')

  // Semis avec un id inconnu mais valide, rejoué : une seule carte.
  const semis = { id: 'lab_patisserie_cannette', proprietaireType: 'amely', titre: 'Gâteaux en canette',
    reve: complete.reve, specialiste: complete.specialiste, specialisteAngle: complete.specialisteAngle,
    decisionQuand: 'au retour du restaurateur en mars 2027', creeLe: '2026-12-16' }
  const creee = await mcp.callTool('labo_ecrire', semis, blob)
  assert.equal(creee.id, 'lab_patisserie_cannette'); assert.equal(creee.etat, 'idee'); assert.equal(creee.creeLe, '2026-12-16')
  assert.ok(creee.majLe, 'date de mise à jour posée par le serveur')
  await mcp.callTool('labo_ecrire', semis, blob)
  assert.equal((await mcp.callTool('labo_lire', {}, blob)).labo.length, 1, 'semis rejoué sans doublon')

  // Muse écrit l’analyse seule : rien d’autre ne bouge.
  const maj = await mcp.callTool('labo_ecrire', { id: 'lab_patisserie_cannette', analyse: 'C'.repeat(8000), etat: 'en_test' }, blob)
  assert.equal(maj.analyse.length, 8000); assert.equal(maj.etat, 'en_test')
  assert.equal(maj.reve, complete.reve, 'les champs non fournis sont conservés')
  assert.equal(maj.decisionQuand, 'au retour du restaurateur en mars 2027')
  assert.equal(maj.creeLe, '2026-12-16')
  const vide = await mcp.callTool('labo_ecrire', { id: 'lab_patisserie_cannette', decisionQuand: '', dateDecision: '2027-03-31' }, blob)
  assert.equal(vide.decisionQuand, '', 'une chaîne vide efface le champ'); assert.equal(vide.dateDecision, '2027-03-31')

  // Carte cliente : le nom de secours suit la cliente choisie.
  const v = await mcp.callTool('labo_ecrire', { proprietaireType: 'cliente', clientId: 'cli_vanessa', titre: 'Guidance en petit groupe',
    preuves: [{ date: '2026-12-16', texte: 'Trois demandes reçues.' }] }, blob)
  assert.match(v.id, /^lab_/); assert.equal(v.proprietaireNom, 'Vanessa')
  lu = await mcp.callTool('labo_lire', {}, blob)
  assert.equal(lu.labo.length, 2)
  assert.deepEqual(cleanCrm(JSON.parse(blob.store.get(CRM_PATH).body)).labo, lu.labo,
    'ce que le MCP écrit est exactement ce que la lecture garde')

  const avecPhases = await mcp.callTool('labo_ecrire', { id: 'lab_patisserie_cannette', phases: complete.phases }, blob)
  assert.deepEqual(avecPhases.phases, complete.phases)
  assert.equal(avecPhases.reve, complete.reve, 'écrire les phases ne touche pas le reste')
  await assert.rejects(mcp.callTool('labo_ecrire', { id: 'lab_patisserie_cannette', phases: [{ titre: 'X', etat: 'presque' }] }, blob), /phase/)
  await assert.rejects(mcp.callTool('labo_ecrire', { id: 'patisserie', titre: 'X' }, blob), /préfixe lab/)
  await assert.rejects(mcp.callTool('labo_ecrire', { titre: 'X', etat: 'presque' }, blob), /etat/)
  await assert.rejects(mcp.callTool('labo_ecrire', { titre: 'X', dateDecision: 'en mars' }, blob), /dateDecision/)
  await assert.rejects(mcp.callTool('labo_ecrire', { analyse: 'sans titre' }, blob), /titre/)
  await assert.rejects(mcp.callTool('labo_ecrire', { proprietaireType: 'cliente', clientId: 'cli_faute', titre: 'X' }, blob), /introuvable/)
  assert.equal((await mcp.callTool('labo_lire', {}, blob)).labo.length, 2, 'aucun refus n’a écrit quoi que ce soit')
})

test('Labo MCP : les outils existent et disent honnêtement qui produit l’analyse', () => {
  for (const nom of ['labo_lire', 'labo_ecrire']) {
    const t = mcp.TOOLS.find(x => x.name === nom)
    assert.ok(t, nom)
    assert.match(t.description, /n’a pas d’IA intégrée/)
    assert.match(t.description, /c’est Muse qui produit l’analyse/)
    assert.match(t.description, /Aucune clé API, aucun service payant/)
  }
  assert.equal(mcp.TOOLS.find(x => x.name === 'labo_lire').annotations.readOnlyHint, true)
  assert.equal(mcp.TOOLS.find(x => x.name === 'labo_ecrire').annotations.readOnlyHint, false)
  // Les arguments de labo_ecrire sont les champs de la carte, pas une deuxième langue.
  const champs = Object.keys(mcp.TOOLS.find(x => x.name === 'labo_ecrire').inputSchema.properties)
  assert.deepEqual(champs.filter(k => k !== 'creeLe'), Object.keys(complete).filter(k => k !== 'creeLe' && k !== 'majLe'))
})
