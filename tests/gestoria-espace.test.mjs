import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { seedCrm, CRM_PATH } = require('../server/crm.cjs')
const espace = require('../api/gestoria-espace.js')

function fakeBlob(files) {
  let n = 0
  const store = new Map(Object.entries(files).map(([k, v]) => [k, { body: JSON.stringify(v), etag: 'e' + (n++) }]))
  class BlobPreconditionFailedError extends Error {}
  return {
    store, BlobPreconditionFailedError,
    async get(path) { const f = store.get(path); return f && { stream: new Response(f.body).body, blob: { url: path, etag: f.etag } } },
    async head(url) { return { etag: store.get(url).etag } },
    async put(path, body, opts) {
      const f = store.get(path)
      if (opts.ifMatch && f?.etag !== opts.ifMatch) throw new BlobPreconditionFailedError()
      const etag = 'e' + (n++); store.set(path, { body, etag }); return { etag }
    },
  }
}

function call(req) {
  return new Promise(resolve => {
    const res = { headers: {}, statusCode: 200, setHeader(k, v) { this.headers[k] = v },
      status(c) { this.statusCode = c; return this }, json(d) { resolve({ status: this.statusCode, data: d }) }, end() { resolve({ status: this.statusCode }) } }
    espace({ headers: { 'content-type': 'application/json' }, ...req }, res)
  })
}

test('espace client : ne montre que le dossier du client et protège les actions', async () => {
  const crm = seedCrm()
  const nisha = crm.clients.find(c => c.nom === 'Nisha')
  const decathlon = crm.clients.find(c => c.nom === 'Decathlon')
  const projet = crm.projets.find(p => p.clientId === nisha.id)
  projet.actions = [{ id: 'a1', label: 'Décrire les parents', pour: 'client', fait: false }, { id: 'a2', label: 'Construire la page', pour: 'amely', fait: false }]
  projet.notes = 'SECRET interne'
  crm.liens = { inv_n: { clientId: nisha.id } }
  const workspace = { entries: [
    { id: 'inv_n', kind: 'invoice', date: '2026-11-05', label: 'Nisha', reference: 'A-2026-001', amountCents: 93775, payment: 'pending' },
    { id: 'inv_m', kind: 'invoice', date: '2026-11-05', label: 'Malt', reference: 'ESRE01', amountCents: 116000, payment: 'paid', source: 'malt' },
    { id: 'exp_1', kind: 'expense', date: '2026-11-05', label: 'Loyer', reference: '', amountCents: 50000, payment: 'paid' },
  ], records: {} }
  espace.blobForTests = fakeBlob({ [CRM_PATH]: crm, 'mi-gestoria/personal/v1/workspace.json': workspace })

  let r = await call({ method: 'GET', query: { t: nisha.portalToken } })
  assert.equal(r.status, 200)
  assert.deepEqual(r.data.factures.map(f => f.reference), ['A-2026-001'])
  const text = JSON.stringify(r.data)
  assert.ok(!text.includes('SECRET') && !text.includes('Decathlon') && !text.includes('Loyer') && !text.includes('portalToken'))

  crm.echeances = [{ id: 'ech_1', clientId: nisha.id, label: 'Novembre', date: '2026-11-21', montantCents: 75000, factureId: 'inv_n' },
    { id: 'ech_2', clientId: nisha.id, label: 'Décembre', date: '2026-12-05', montantCents: 75000 }, { id: 'ech_3', clientId: decathlon.id, label: 'Autre', montantCents: 1 }]
  espace.blobForTests = fakeBlob({ [CRM_PATH]: crm, 'mi-gestoria/personal/v1/workspace.json': workspace })
  r = await call({ method: 'GET', query: { t: nisha.portalToken } })
  assert.deepEqual(r.data.echeancier.map(e => [e.label, e.statut]), [['Novembre', 'facturee'], ['Décembre', 'a_venir']], 'échéancier propre au client')

  r = await call({ method: 'GET', query: { t: decathlon.portalToken } })
  assert.deepEqual(r.data.factures.map(f => f.reference), ['ESRE01'], 'les factures Malt vont à Decathlon')

  r = await call({ method: 'POST', body: { t: nisha.portalToken, projetId: projet.id, actionId: 'a1', fait: true } })
  assert.equal(r.status, 200)
  assert.equal(r.data.projets.find(p => p.id === projet.id).actions[0].fait, true)
  r = await call({ method: 'POST', body: { t: nisha.portalToken, projetId: projet.id, actionId: 'a2', fait: true } })
  assert.equal(r.status, 403)
  r = await call({ method: 'GET', query: { t: 'x'.repeat(32) } })
  assert.equal(r.status, 404)
})

test('espace client : rien n’est visible tant que les fiches n’ont jamais été enregistrées', async () => {
  espace.blobForTests = fakeBlob({})
  const r = await call({ method: 'GET', query: { t: seedCrm().clients[0].portalToken } })
  assert.equal(r.status, 404)
})

test('espace client : devis visibles hors brouillons, brief, leçons, questions et visios', async () => {
  const crm = seedCrm()
  const nisha = crm.clients.find(c => c.nom === 'Nisha')
  const projet = crm.projets.find(p => p.clientId === nisha.id)
  Object.assign(projet, { type: 'formation', brief: [{ id: 'b1', q: 'À quels parents ?', r: '' }],
    lecons: [{ id: 'l1', titre: 'Validée', statut: 'validee' }],
    creneaux: [{ id: 'c1', titre: 'Point hebdo', date: '2026-11-25T18:00' }, { id: 'c2', titre: 'Point hebdo', date: '2026-11-26T18:00' }] })
  crm.devis = [{ id: 'd1', clientId: nisha.id, numero: 'DEV-1', statut: 'signe', lignes: [] }, { id: 'd2', clientId: nisha.id, numero: 'DEV-2', statut: 'brouillon', lignes: [] }]
  const blob = fakeBlob({ [CRM_PATH]: crm, 'mi-gestoria/personal/v1/workspace.json': { entries: [], records: {} } })
  espace.blobForTests = blob
  const t = nisha.portalToken
  let r = await call({ method: 'GET', query: { t } })
  assert.deepEqual(r.data.devis.map(d => d.numero), ['DEV-1'], 'pas de brouillon')

  r = await call({ method: 'POST', body: { t, projetId: projet.id, op: 'brief', reponses: { b1: 'Jeunes parents', bX: 'ignoré' } } })
  assert.equal(r.data.projets[0].brief[0].r, 'Jeunes parents')
  await call({ method: 'POST', body: { t, projetId: projet.id, op: 'brief', reponses: { b1: 'Jeunes parents de Bruxelles' } } })
  const vus = JSON.parse(blob.store.get(CRM_PATH).body).messages.items.filter(m => m.sujet.startsWith('A répondu au questionnaire'))
  assert.equal(vus.length, 1, 'Amely est prévenue, sans doublon')
  assert.match(vus[0].apercu, /Bruxelles/)
  r = await call({ method: 'POST', body: { t, projetId: projet.id, op: 'lecon', lecon: { titre: 'Le sommeil', objectif: 'Comprendre', statut: 'validee' } } })
  const lecons = r.data.projets[0].lecons
  assert.equal(lecons.length, 2); assert.equal(lecons[1].statut, 'brouillon', 'le client ne peut pas valider')
  r = await call({ method: 'POST', body: { t, projetId: projet.id, op: 'lecon', lecon: { id: 'l1', titre: 'Changée' } } })
  assert.equal(r.status, 403, 'leçon validée verrouillée')
  r = await call({ method: 'POST', body: { t, projetId: projet.id, op: 'question', texte: 'Combien de vidéos ?' } })
  assert.equal(r.data.projets[0].questions[0].texte, 'Combien de vidéos ?')
  await call({ method: 'POST', body: { t, projetId: projet.id, op: 'creneau', creneauId: 'c1' } })
  r = await call({ method: 'POST', body: { t, projetId: projet.id, op: 'creneau', creneauId: 'c2' } })
  assert.deepEqual(r.data.projets[0].creneaux.map(c => c.reserve), [false, true], 'un seul horaire réservé par visio')
})

test('espace client : accepter un devis envoyé en ligne', async () => {
  const crm = seedCrm()
  const nisha = crm.clients.find(c => c.nom === 'Nisha')
  crm.devis = [
    { id: 'dev_env', clientId: nisha.id, numero: 'DEV-X', statut: 'envoye', validite: '2099-12-31', lignes: [{ description: 'Outil', quantite: 1, prixCents: 125000 }] },
    { id: 'dev_bro', clientId: nisha.id, numero: 'DEV-Y', statut: 'brouillon', lignes: [{ description: 'Outil', quantite: 1, prixCents: 1000 }] },
  ]
  const workspace = { entries: [], records: {} }
  const blob = fakeBlob({ [CRM_PATH]: crm, 'mi-gestoria/personal/v1/workspace.json': workspace })
  espace.blobForTests = blob
  let r = await call({ method: 'POST', body: { t: nisha.portalToken, op: 'accepter_devis', devisId: 'dev_env', nom: '', accepte: true } })
  assert.equal(r.status, 400, 'nom obligatoire')
  r = await call({ method: 'POST', body: { t: nisha.portalToken, op: 'accepter_devis', devisId: 'dev_bro', nom: 'Nisha', accepte: true } })
  assert.equal(r.status, 403, 'un brouillon ne s’accepte pas')
  r = await call({ method: 'POST', body: { t: nisha.portalToken, op: 'accepter_devis', devisId: 'dev_env', nom: 'Nisha D.', accepte: true } })
  assert.equal(r.status, 200)
  const d = r.data.devis.find(x => x.numero === 'DEV-X')
  assert.equal(d.statut, 'signe')
  assert.equal(d.signePar, 'Nisha D.')
  const saved = JSON.parse(blob.store.get(CRM_PATH).body)
  assert.ok(saved.messages.items.some(m => m.id === 'client:devis-accepte-dev_env'), 'Amely est prévenue')
  r = await call({ method: 'POST', body: { t: nisha.portalToken, op: 'accepter_devis', devisId: 'dev_env', nom: 'Nisha D.', accepte: true } })
  assert.equal(r.status, 403, 'pas deux fois')
  espace.blobForTests = null
})

test('espace client : le client dépose un fichier et ne peut télécharger que les siens', async () => {
  const crm = seedCrm()
  const nisha = crm.clients.find(c => c.nom === 'Nisha')
  const decathlon = crm.clients.find(c => c.nom === 'Decathlon')
  const projet = crm.projets.find(p => p.clientId === nisha.id)
  projet.visibleClient = true
  const autre = crm.projets.find(p => p.clientId === decathlon.id); if (autre) autre.visibleClient = true
  const blob = fakeBlob({ [CRM_PATH]: crm })
  const put = blob.put.bind(blob)
  blob.put = async (path, body, opts) => { if (path.includes('/files/')) { blob.store.set(path, { body, etag: 'f', type: opts.contentType }); return {} } return put(path, body, opts) }
  const get = blob.get.bind(blob)
  blob.get = async path => { const f = blob.store.get(path); return f?.type ? { stream: new Response(f.body).body, blob: { contentType: f.type } } : get(path) }
  espace.blobForTests = blob
  const pdf = Buffer.from('%PDF-1.4 test').toString('base64')
  let r = await call({ method: 'POST', body: { t: nisha.portalToken, projetId: projet.id, op: 'document', fichier: { name: 'contrat.pdf', mime: 'application/pdf', base64: pdf } } })
  assert.equal(r.status, 200)
  const doc = r.data.projets.find(p => p.id === projet.id).documents[0]
  assert.equal(doc.par, 'client'); assert.ok(doc.fileId)
  r = await call({ method: 'POST', body: { t: nisha.portalToken, projetId: projet.id, op: 'document', fichier: { name: 'x.exe', mime: 'application/pdf', base64: Buffer.from('MZ').toString('base64') } } })
  assert.equal(r.status, 400, 'un faux PDF est refusé')
  r = await call({ method: 'GET', query: { t: nisha.portalToken, file: doc.fileId } })
  assert.equal(r.status, 200)
  if (autre) { r = await call({ method: 'GET', query: { t: decathlon.portalToken, file: doc.fileId } }); assert.equal(r.status, 404, 'un autre client ne voit pas le fichier') }
})

test('espace client : réserver une visio sur un créneau libre, voir sa facture en PDF', async () => {
  const crm = seedCrm()
  const nisha = crm.clients.find(c => c.nom === 'Nisha')
  const projet = crm.projets.find(p => p.clientId === nisha.id)
  Object.assign(projet, { visibleClient: true, visiosVendues: 2, dureeVisio: 45, lienVisio: 'https://meet.google.com/abc', visios: [], prochainRdv: '' })
  crm.liens = { inv_n: { clientId: nisha.id } }
  crm.factures = { inv_n: { lignes: [{ description: 'Acompte', quantite: 1, prixCents: 55000 }], regime: 'eu', irpf: 0, echeance: '2026-11-30', note: '' } }
  const workspace = { entries: [{ id: 'inv_n', kind: 'invoice', date: '2026-11-05', label: 'Nisha', reference: 'A-2026-001', amountCents: 55000, payment: 'paid' }], records: {} }
  const blob = fakeBlob({ [CRM_PATH]: crm, 'mi-gestoria/personal/v1/workspace.json': workspace })
  espace.blobForTests = blob
  const libres = ['2099-12-03T10:00', '2099-12-03T16:00']
  espace.disposForTests = { disponibilites: async (c, duree) => { assert.equal(duree, 45); return libres } }
  let r = await call({ method: 'GET', query: { t: nisha.portalToken } })
  assert.equal(r.data.factures[0].detail.lignes[0].prixCents, 55000, 'détail pour le PDF')
  r = await call({ method: 'GET', query: { t: nisha.portalToken, dispos: projet.id } })
  assert.deepEqual(r.data, { duree: 45, creneaux: libres })
  r = await call({ method: 'POST', body: { t: nisha.portalToken, projetId: projet.id, op: 'reserver_visio', date: '2099-12-04T10:00' } })
  assert.equal(r.status, 409, 'créneau pas libre')
  r = await call({ method: 'POST', body: { t: nisha.portalToken, projetId: projet.id, op: 'reserver_visio', date: '2099-12-03T10:00' } })
  assert.equal(r.status, 200)
  const p = r.data.projets.find(x => x.id === projet.id)
  assert.equal(p.prochainRdv, '2099-12-03T10:00')
  assert.deepEqual(p.visios, ['2099-12-03T10:00'])
  const saved = JSON.parse(blob.store.get(CRM_PATH).body)
  assert.ok(saved.agenda.importes.some(e => e.debut === '2099-12-03T10:00' && e.fin === '2099-12-03T10:45' && e.source === 'Le QG'), 'dans l’agenda du QG')
  assert.ok(saved.messages.items[0].sujet.startsWith('A réservé une visio'), 'Amely est prévenue')
  r = await call({ method: 'POST', body: { t: nisha.portalToken, projetId: projet.id, op: 'reserver_visio', date: '2099-12-03T16:00' } })
  assert.equal(r.status, 403, 'une visio à venir à la fois')
  r = await call({ method: 'GET', query: { t: nisha.portalToken, dispos: 'prj_autre' } })
  assert.equal(r.status, 404)
  delete espace.disposForTests
})

test('espace client : une visio par semaine, et « Déjà réglé » compte l’acompte payé du projet', async () => {
  const crm = seedCrm()
  const nisha = crm.clients.find(c => c.nom === 'Nisha')
  const projet = crm.projets.find(p => p.clientId === nisha.id)
  Object.assign(projet, { visibleClient: true, rythmeVisio: 'semaine', visiosVendues: 0, dureeVisio: 45, visios: ['2099-11-30T10:00'], prochainRdv: '2099-11-30T10:00' })
  crm.liens = { inv_n: { clientId: nisha.id, projetId: projet.id } }
  crm.factures = { inv_n: { lignes: [{ description: 'Acompte', quantite: 1, prixCents: 55000 }], regime: 'es21', irpf: 0, echeance: '2026-11-30', note: '' } }
  const workspace = { entries: [{ id: 'inv_n', kind: 'invoice', date: '2026-11-05', label: 'Nisha', reference: 'A-2026-001', amountCents: 66550, payment: 'paid' }], records: {} }
  espace.blobForTests = fakeBlob({ [CRM_PATH]: crm, 'mi-gestoria/personal/v1/workspace.json': workspace })
  espace.disposForTests = { disponibilites: async () => ['2099-12-02T10:00', '2099-12-08T10:00'] }
  let r = await call({ method: 'GET', query: { t: nisha.portalToken } })
  assert.equal(r.data.factures[0].projetId, projet.id)
  assert.equal(r.data.factures[0].baseCents, 55000, 'le réglé se compte en HT')
  assert.equal(r.data.projets.find(p => p.id === projet.id).rythmeVisio, 'semaine')
  r = await call({ method: 'GET', query: { t: nisha.portalToken, dispos: projet.id } })
  assert.deepEqual(r.data.creneaux, ['2099-12-08T10:00'], 'la semaine déjà prise disparaît')
  const autre = { ...projet, id: 'prj_autre2', nom: 'Autre', visios: [], prochainRdv: '' }
  crm.projets.push(autre)
  espace.blobForTests = fakeBlob({ [CRM_PATH]: crm, 'mi-gestoria/personal/v1/workspace.json': workspace })
  r = await call({ method: 'GET', query: { t: nisha.portalToken, dispos: autre.id } })
  assert.deepEqual(r.data.creneaux, ['2099-12-08T10:00'], 'une seule visio par semaine, tous projets confondus')
  delete espace.disposForTests
})
