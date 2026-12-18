import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
process.env.GESTORIA_URL = 'https://mi-gestoria.test'
process.env.GESTORIA_SESSION_SECRET = 'x'.repeat(40)
const { seedCrm, CRM_PATH } = require('../server/crm.cjs')
const mcp = require('../server/mcp.cjs')
const { validWorkspace } = require('../api/gestoria-workspace.js')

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
const read = (blob, p) => JSON.parse(blob.store.get(p).body)
const WS = 'mi-gestoria/personal/v1/workspace.json'

test('connexion OAuth : PKCE obligatoire, code à usage unique, révocation', async () => {
  const blob = fakeBlob({})
  const redirect = 'https://claude.ai/api/mcp/auth_callback'
  const { client_id } = mcp.registerClient({ redirect_uris: [redirect] })
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const request = mcp.authorize({ client_id, redirect_uri: redirect, response_type: 'code', code_challenge_method: 'S256', code_challenge: challenge, resource: mcp.resource(), state: 'abc' })
  const url = new URL(mcp.approve(request))
  assert.equal(url.origin + url.pathname, redirect)
  assert.equal(url.searchParams.get('state'), 'abc')
  const code = url.searchParams.get('code')
  const body = { grant_type: 'authorization_code', resource: mcp.resource(), client_id, redirect_uri: redirect, code }
  await assert.rejects(mcp.exchange({ ...body, code_verifier: randomBytes(32).toString('base64url') }, blob), 'mauvais verifier refusé')
  const { access_token } = await mcp.exchange({ ...body, code_verifier: verifier }, blob)
  await assert.rejects(mcp.exchange({ ...body, code_verifier: verifier }, blob), 'code réutilisé refusé')
  await mcp.authenticate('Bearer ' + access_token, blob)
  await assert.rejects(mcp.authenticate('Bearer abc.def', blob))
  await mcp.revokeAll(blob)
  await assert.rejects(mcp.authenticate('Bearer ' + access_token, blob), 'jeton coupé après révocation')
  assert.throws(() => mcp.registerClient({ redirect_uris: ['https://evil.example/cb'] }))
})

test('facture dictée : préparation sans écriture, émission après confirmation, registre valide', async () => {
  const crm = seedCrm()
  crm.emetteur.nif = 'X0000000T'
  const decat = crm.clients.find(c => c.nom === 'Decathlon')
  Object.assign(crm.clients.find(c => c.nom === 'Nisha'), { rue: 'Rue A 1', codePostal: '1000', ville: 'Bruxelles' })
  Object.assign(decat, { raisonSociale: 'DECATHLON SE', rue: '4 bd de Mons', codePostal: '59650', ville: 'Villeneuve-d’Ascq', nif: 'FR00000000000' })
  const blob = fakeBlob({ [CRM_PATH]: crm, [WS]: { entries: [
    { id: 'inv_old', kind: 'invoice', date: '2026-10-01', label: 'X', reference: 'A-2026-004', amountCents: 100, payment: 'paid', paymentDate: '2026-10-02' },
  ], records: {} } })
  const prep = await mcp.callTool('preparer_facture', { client: 'nisha', projet: 'formation', lignes: [{ description: 'Accompagnement', quantite: 3, prix_ht: 290 }] }, blob)
  assert.equal(prep.numero, 'A-2026-005')
  assert.equal(prep.base_ht.replace(/\s/g, ' '), '870,00 €')
  assert.equal(read(blob, WS).entries.length, 1, 'rien n’est écrit à la préparation')
  await assert.rejects(mcp.callTool('emettre_facture', { jeton: prep.jeton, confirmation: 'non' }, blob))
  const done = await mcp.callTool('emettre_facture', { jeton: prep.jeton, confirmation: 'emettre' }, blob)
  assert.equal(done.numero, 'A-2026-005')
  const ws = read(blob, WS)
  assert.ok(await validWorkspace(ws), 'le dossier fiscal reste valide')
  const entry = ws.entries.find(e => e.reference === 'A-2026-005')
  assert.equal(entry.vat.category, 'sale_es'); assert.equal(entry.amountCents, 105270)
  const c = read(blob, CRM_PATH)
  assert.equal(c.liens[entry.id].clientId, crm.clients.find(x => x.nom === 'Nisha').id)
  assert.equal(c.factures[entry.id].lignes[0].prixCents, 29000)
  await assert.rejects(mcp.callTool('emettre_facture', { jeton: prep.jeton, confirmation: 'emettre' }, blob), 'pas de doublon de numéro')

  const eu = await mcp.callTool('preparer_facture', { client: 'Decathlon', lignes: [{ description: 'Kits', quantite: 10, prix_ht: 290 }], date: '2026-11-30' }, blob)
  assert.match(eu.regime_iva, /Autoliquidation/)
  await mcp.callTool('emettre_facture', { jeton: eu.jeton, confirmation: 'emettre' }, blob)

  const paid = await mcp.callTool('pointer_paiement', { numero: 'A-2026-005', date: '2026-12-01', confirmation: 'pointer' }, blob)
  assert.equal(paid.pointee, true)
  await mcp.callTool('ajouter_depense', { libelle: 'Abonnement', fournisseur: 'Vercel', date: '2026-11-03', montant_ttc: 24.2, iva: 4.2, confirmation: 'ajouter' }, blob)
  await mcp.callTool('ajouter_prospect', { nom: 'Laura', entreprise: 'Studio yoga', valeur_ht: 1400 }, blob)
  assert.ok(await validWorkspace(read(blob, WS)))
  const resume = await mcp.callTool('resume_activite', { annee: 2026 }, blob)
  assert.equal(resume.a_encaisser.length, 1)
  assert.equal(read(blob, CRM_PATH).prospects[0].nom, 'Laura')
  const annonce = { nom: 'Atelier Brun', lien: 'https://www.codeur.com/projects/123-outil-de-suivi', besoin: 'Un outil de suivi clients', pourquoi: 'Outil métier sur mesure', pertinence: 3, brouillon: 'Bonjour…', publie_le: '2026-11-22' }
  assert.equal((await mcp.callTool('ajouter_prospect', annonce, blob)).ajoute, true)
  assert.equal((await mcp.callTool('ajouter_prospect', annonce, blob)).deja_presente, true)
  const op = read(blob, CRM_PATH).prospects[0]
  assert.equal(op.origine, 'agent'); assert.equal(op.plateforme, 'codeur.com'); assert.equal(op.lien, annonce.lien); assert.equal(op.decision, '')
  const liste = await mcp.callTool('lister_prospects', {}, blob)
  assert.equal(liste.opportunites[0].decision, 'a_trier')
  assert.ok(liste.opportunites[0].id, 'lister_prospects expose l’id pour supprimer_prospect')
  await assert.rejects(mcp.callTool('supprimer_prospect', { id: liste.opportunites[0].id }, blob), /Confirmation/)
  const del = await mcp.callTool('supprimer_prospect', { id: liste.opportunites[0].id, confirmation: 'supprimer' }, blob)
  assert.equal(del.supprime, true); assert.equal(del.nom, 'Atelier Brun')
  assert.equal(read(blob, CRM_PATH).prospects.length, 1)
  await assert.rejects(mcp.callTool('supprimer_prospect', { lien: annonce.lien, confirmation: 'supprimer' }, blob), /introuvable/)
  await assert.rejects(mcp.callTool('preparer_facture', { client: 'Inconnu', lignes: [{ description: 'x', quantite: 1, prix_ht: 1 }] }, blob), /introuvable/)
})

test('Alfred : noter, faire le point, classer et terminer sans toucher à la compta', async () => {
  const crm = seedCrm()
  const ws = { entries: [{ id: 'inv_1', kind: 'invoice', date: '2026-01-05', reference: 'A-1', amountCents: 10000, payment: 'pending', expectedPaymentDate: '2026-01-10', label: 'X' }], records: {} }
  const blob = fakeBlob({ [CRM_PATH]: crm, [WS]: ws })
  const before = blob.store.get(WS).body
  await mcp.callTool('alfred_noter', { texte: 'Appeler la banque' }, blob)
  await mcp.callTool('alfred_noter', { titre: 'Préparer le carrousel', quadrant: 'planifier', echeance: '2099-12-01' }, blob)
  let p = await mcp.callTool('alfred_point', {}, blob)
  assert.equal(p.boite_alfred_a_classer.length, 1)
  assert.ok(p.matrice.faire.elements.some(e => e.titre.includes('A-1')), 'facture en retard en urgent')
  assert.ok(p.matrice.planifier.elements.some(e => e.titre === 'Préparer le carrousel'))
  await mcp.callTool('alfred_classer', { traites: [{ id: p.boite_alfred_a_classer[0].id, resultat: 'tâche créée' }],
    taches: [{ titre: 'Appeler la banque', quadrant: 'faire' }], priorite: 'Relancer A-1', agent: { id: 'compta', resume: '1 facture en retard' } }, blob)
  p = await mcp.callTool('alfred_point', {}, blob)
  assert.equal(p.boite_alfred_a_classer.length, 0); assert.equal(p.priorite_actuelle, 'Relancer A-1')
  const t = p.matrice.faire.elements.find(e => e.titre === 'Appeler la banque')
  await mcp.callTool('alfred_terminer', { id: t.id }, blob)
  const auto = p.matrice.faire.elements.find(e => e.auto)
  await mcp.callTool('alfred_terminer', { id: auto.id }, blob)
  p = await mcp.callTool('alfred_point', {}, blob)
  assert.ok(!p.matrice.faire.elements.some(e => e.titre === 'Appeler la banque' || e.id === auto.id))
  assert.equal(blob.store.get(WS).body, before, 'compta intacte')
})

test('devis à la voix : préparer, enregistrer, changer de statut', async () => {
  const crm = seedCrm()
  const blob = fakeBlob({ [CRM_PATH]: crm, [WS]: { entries: [], records: {} } })
  const prep = await mcp.callTool('preparer_devis', { client: 'Nisha', intro: 'Outil de location de tire-lait', date: '2026-11-22',
    lignes: [{ description: 'Outil', quantite: 1, prix_ht: 1250 }], echeancier: [{ label: 'Acompte', montant_ht: 625 }, { label: 'Solde', montant_ht: 625, date: '2026-12-20' }] }, blob)
  assert.equal(prep.numero, 'DEV-2026-001'); assert.equal(prep.alerte, null)
  await assert.rejects(mcp.callTool('enregistrer_devis', { jeton: prep.jeton, confirmation: 'non' }, blob))
  const r = await mcp.callTool('enregistrer_devis', { jeton: prep.jeton, confirmation: 'enregistrer' }, blob)
  assert.equal(r.numero, 'DEV-2026-001')
  let list = await mcp.callTool('lister_devis', { client: 'Nisha' }, blob)
  assert.equal(list[0].statut, 'brouillon'); assert.equal(list[0].total_ht.replace(/\s/g, ''), '1250,00€')
  const saved = JSON.parse(blob.store.get(CRM_PATH).body)
  assert.equal(saved.echeances.filter(e => e.devisId).length, 2)
  await mcp.callTool('changer_statut_devis', { numero: 'dev-2026-001', statut: 'signe', confirmation: 'changer', date: '2026-11-23' }, blob)
  list = await mcp.callTool('lister_devis', {}, blob)
  assert.equal(list[0].statut, 'signé'); assert.equal(list[0].signe_le, '2026-11-23')
  await assert.rejects(mcp.callTool('changer_statut_devis', { numero: 'DEV-9', statut: 'signe', confirmation: 'changer' }, blob))
  const again = await mcp.callTool('preparer_devis', { client: 'Nisha', lignes: [{ description: 'X', quantite: 1, prix_ht: 10 }], date: '2026-11-22' }, blob)
  assert.equal(again.numero, 'DEV-2026-002')
})

test('proposer : un agent dépose une action prête, sans doublon, sans rien publier', async () => {
  const crm = seedCrm()
  const nisha = crm.clients.find(c => c.nom === 'Nisha')
  const p = crm.projets.find(x => x.clientId === nisha.id)
  p.questions = [{ id: 'qst_9', date: '2026-11-27', texte: 'Combien de vidéos ?', reponse: '', traitee: false }]
  const blob = fakeBlob({ [CRM_PATH]: crm })
  const espaces = await mcp.callTool('lire_espaces', { client: 'nisha' }, blob)
  const e = espaces.find(x => x.projet_id === p.id)
  assert.equal(e.questions_non_traitees[0].question_id, 'qst_9')
  const args = { agent: 'clients', propositions: [{ type: 'reponse_question', projet_id: p.id, question_id: 'qst_9', titre: 'Répondre à Nisha', texte: 'Cinq.' }] }
  let r = await mcp.callTool('proposer', args, blob)
  assert.equal(r.propositions_ajoutees, 1)
  r = await mcp.callTool('proposer', args, blob)
  assert.equal(r.doublons_ignores, 1)
  const point = await mcp.callTool('alfred_point', {}, blob)
  assert.equal(point.a_valider.length, 1)
  const after = await mcp.callTool('lire_espaces', { client: 'nisha' }, blob)
  assert.equal(after.find(x => x.projet_id === p.id).questions_non_traitees[0].reponse_deja_ecrite, null, 'rien n’est publié avant validation')
  await assert.rejects(mcp.callTool('proposer', { agent: 'clients', propositions: [{ type: 'compte_rendu', projet_id: 'prj_inconnu', titre: 'x' }] }, blob))
})

test('Alfred : lit une capture déposée, la range chez le client et retient ce qu’il apprend', async () => {
  const crm = seedCrm()
  const nisha = crm.clients.find(c => c.nom === 'Nisha')
  const p = crm.projets.find(x => x.clientId === nisha.id)
  const fid = '11111111-2222-4333-8444-555555555555'
  crm.alfred = { inbox: [{ id: 'inb_doc', date: '2026-11-30T09:00', texte: '', traite: false, fichier: { id: fid, nom: 'capture.png', mime: 'image/png' } }] }
  const blob = fakeBlob({ [CRM_PATH]: crm })
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])
  blob.store.set('mi-gestoria/personal/v1/files/' + fid, { body: png, etag: 'f1' })
  const point = await mcp.callTool('alfred_point', {}, blob)
  assert.match(point.boite_alfred_a_classer[0].fichier, /alfred_lire_fichier/)
  const lu = await mcp.callTool('alfred_lire_fichier', { id: 'inb_doc' }, blob)
  assert.equal(lu.__content[1].type, 'image')
  assert.equal(Buffer.from(lu.__content[1].data, 'base64').equals(png), true)
  const r = await mcp.callTool('alfred_ranger_fichier', { id: 'inb_doc', projet_id: p.id, titre: 'Maquette tire-lait' }, blob)
  assert.match(r.range_dans, /Nisha/)
  const after = read(blob, CRM_PATH)
  assert.equal(after.projets.find(x => x.id === p.id).documents[0].fileId, fid)
  assert.equal(after.alfred.inbox[0].traite, true)
  assert.deepEqual(await mcp.callTool('alfred_ranger_fichier', { id: 'inb_doc', projet_id: p.id }, blob), { deja_range: true })
  await mcp.callTool('alfred_classer', { appris: ['Range les captures de Nisha dans son projet', 'range les captures de nisha dans son projet'] }, blob)
  await mcp.callTool('alfred_classer', { appris: ['Range les captures de Nisha dans son projet'] }, blob)
  const p2 = await mcp.callTool('alfred_point', {}, blob)
  assert.deepEqual(p2.ce_que_tu_sais_d_amely, ['Range les captures de Nisha dans son projet'])
  await assert.rejects(mcp.callTool('alfred_lire_fichier', { id: 'inb_inconnu' }, blob))
})

test('fiche client : récap avant/après, rien sans jeton ni oui, montants intacts, PDF au nom légal', async () => {
  const crm = seedCrm()
  const lmId = crm.clients.find(c => c.nom === 'LiveMentor').id
  Object.assign(crm.clients.find(c => c.id === lmId), { pays: 'France', type: 'entreprise', raisonSociale: '', rcs: '', nif: '' })
  const ws = { entries: [{ id: 'inv_lm', kind: 'invoice', date: '2026-12-01', reference: 'LL-2026-003', amountCents: 68572, payment: 'pending', label: 'X' }], records: {} }
  const blob = fakeBlob({ [CRM_PATH]: crm, [WS]: ws })
  const wsAvant = blob.store.get(WS).body
  const prep = await mcp.callTool('preparer_modif_client', { client: 'livementor', nom_legal: 'LEARNINGSHELTER', rue: '10 rue de Penthièvre',
    code_postal: '75008', ville: 'Paris', pays: 'France', rcs: 'RCS Paris 752 946 863', tva_intracom: 'FR49752946863' }, blob)
  assert.equal(prep.recapitulatif.length, 6, 'pays inchangé : pas dans le récap')
  assert.deepEqual(prep.recapitulatif[0], { champ: 'Nom légal (factures)', avant: '—', apres: 'LEARNINGSHELTER' })
  assert.equal(read(blob, CRM_PATH).clients.find(c => c.id === lmId).raisonSociale, '', 'rien écrit à la préparation')
  await assert.rejects(mcp.callTool('modifier_client', { jeton: prep.jeton + 'x', confirmation: 'modifier' }, blob), /Jeton/)
  await assert.rejects(mcp.callTool('preparer_modif_client', { client: 'livementor', email: 'pas-un-mail' }, blob), /E-mail invalide/)
  await mcp.callTool('modifier_client', { jeton: prep.jeton, confirmation: 'modifier' }, blob)
  const lm = read(blob, CRM_PATH).clients.find(c => c.id === lmId)
  assert.equal(lm.nom, 'LiveMentor', 'le nom affiché ne bouge pas')
  assert.equal(lm.raisonSociale, 'LEARNINGSHELTER')
  assert.equal(lm.rcs, 'RCS Paris 752 946 863')
  assert.equal(blob.store.get(WS).body, wsAvant, 'aucune facture ni montant touché')
  const liste = await mcp.callTool('lister_clients', {}, blob)
  const l = liste.find(x => x.nom === 'LiveMentor')
  assert.equal(l.nom_legal, 'LEARNINGSHELTER'); assert.equal(l.tva_intracom, 'FR49752946863'); assert.equal(l.code_postal, '75008')
  const { buildDocumentHtml } = await import('../src/lib/gestoria-documents.mjs')
  const html = buildDocumentHtml({ kind: 'invoice', numero: 'LL-2026-003', date: '2026-12-01', client: lm, emetteur: crm.emetteur,
    lignes: [{ description: 'Mentorat', quantite: 1, prixCents: 68572 }], regime: 'eu', irpf: 0 })
  for (const t of ['LEARNINGSHELTER', '10 rue de Penthièvre', '75008 Paris', 'RCS Paris 752 946 863', 'FR49752946863', 'LL-2026-003', '685,72']) assert.ok(html.includes(t), t)
})

test('LiveMentor : lire, déposer la prépa du RDV et noter, sans toucher au reste de la fiche', async () => {
  const LM = 'mi-gestoria/livementor/v1/apprenants.json'
  const blob = fakeBlob({ [CRM_PATH]: seedCrm(), [LM]: { apprenants: [{ id: 'ap1', nom: 'Diego Verastegui', statut: 'formation', objectif: 'Lancer sa page', journal: [], taches: [{ id: 't1', texte: 'Livrable 2', fait: false }] }] } })
  const liste = await mcp.callTool('livementor_lire', {}, blob)
  assert.equal(liste.apprenants[0].taches_ouvertes, 1)
  await assert.rejects(mcp.callTool('livementor_preparer_rdv', { apprenant: 'diego', rdv: 'demain', objectif_du_rdv: 'x' }, blob), /invalide/)
  await mcp.callTool('livementor_preparer_rdv', { apprenant: 'diego', rdv: '2099-12-02T12:00', objectif_du_rdv: 'Valider le livrable 2', questions: ['Où bloques-tu ?'] }, blob)
  await mcp.callTool('livementor_noter', { apprenant: 'Diego Verastegui', texte: 'Visio : livrable 2 validé', source: 'visio' }, blob)
  const a = (await mcp.callTool('livementor_lire', { apprenant: 'diego' }, blob))
  assert.equal(a.prepaRdv.objectif, 'Valider le livrable 2')
  assert.equal(a.objectif, 'Lancer sa page', 'le reste de la fiche ne bouge pas')
  assert.equal(a.journal.at(-1).source, 'transcription')
})
