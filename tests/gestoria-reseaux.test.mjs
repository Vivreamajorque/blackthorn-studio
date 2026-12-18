import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
process.env.GESTORIA_URL = 'https://mi-gestoria.test'
process.env.GESTORIA_SESSION_SECRET = 'test-secret-reseaux'
const { seedCrm, cleanCrm, CRM_PATH } = require('../server/crm.cjs')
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
const read = (blob, p) => JSON.parse(blob.store.get(p).body)

const releveMajorque = {
  compte: 'amely_a_majorque', date: '2026-12-18', periode_debut: '2026-11-17', periode_fin: '2026-12-17',
  abonnes: 1393, vues: 123976, spectateurs: 39091, interactions: 4090, visites_profil: 1202, clics_bio: 8, net_abonnes: 507,
  publies_posts: 4, publies_reels: 41, publies_stories: 40,
  meilleurs: [{ titre: 'Teaser Sóller', lien: 'https://www.instagram.com/reel/DgVRVPItLGm/', vues: 18574, likes: 544, commentaires: 124, reposts: 17 }],
  note: 'Relevé du matin.',
}

test('reseaux_releve : dépôt, relecture par compte, redépôt sans doublon', async () => {
  const blob = fakeBlob({ [CRM_PATH]: seedCrm() })
  const vide = await mcp.callTool('reseaux_lire', {}, blob)
  assert.deepEqual(vide.releves, [])

  const dep = await mcp.callTool('reseaux_releve', releveMajorque, blob)
  assert.equal(dep.enregistre, true)
  assert.equal(dep.releve.abonnes, 1393)
  assert.equal(dep.releve.publies.reels, 41)
  assert.equal(dep.releve.meilleurs[0].vues, 18574)
  assert.equal(dep.releves_du_compte, 1)

  await mcp.callTool('reseaux_releve', { compte: 'rangetonbizz', date: '2026-12-18', abonnes: 13, vues: 50 }, blob)
  const tous = await mcp.callTool('reseaux_lire', {}, blob)
  assert.equal(tous.releves.length, 2, 'un relevé par compte, pas mélangés')
  const rtb = await mcp.callTool('reseaux_lire', { compte: 'rangetonbizz' }, blob)
  assert.equal(rtb.releves.length, 1)
  assert.equal(rtb.releves[0].spectateurs, null, 'un chiffre non fourni reste null, jamais 0 inventé')

  // Redépôt même compte + même date : remplace, ne duplique pas.
  const re = await mcp.callTool('reseaux_releve', { ...releveMajorque, abonnes: 1400 }, blob)
  assert.equal(re.releves_du_compte, 1)
  const apres = await mcp.callTool('reseaux_lire', { compte: 'amely_a_majorque' }, blob)
  assert.equal(apres.releves.length, 1)
  assert.equal(apres.releves[0].abonnes, 1400)

  // Le CRM relu depuis le blob garde les relevés (liste blanche du serveur).
  const stocke = read(blob, CRM_PATH)
  assert.equal(cleanCrm(stocke).reseaux.length, 2)

  await assert.rejects(mcp.callTool('reseaux_releve', { compte: 'inconnu' }, blob), /compte/)
  await assert.rejects(mcp.callTool('reseaux_releve', { compte: 'rangetonbizz', date: '18/12/2026' }, blob), /Dates/)
})
