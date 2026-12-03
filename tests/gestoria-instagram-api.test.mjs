import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const ig = require('../server/instagram-api.cjs')

// Faux stockage privé (même interface que @vercel/blob pour ce qu'on utilise).
function fakeBlob() {
  const store = new Map()
  return {
    store,
    async put(path, body) { store.set(path, body); return { etag: String(Math.random()), url: path } },
    async get(path) {
      if (!store.has(path)) return null
      const body = store.get(path)
      return { blob: { url: path, etag: 'e' }, stream: new Response(body).body }
    },
    async head() { return { etag: 'e' } },
  }
}

// Faux Instagram : répond selon le chemin demandé.
function fakeInstagram({ invalide = false } = {}) {
  const appels = []
  const f = async url => {
    const u = new URL(url); appels.push(u.pathname + '?' + u.searchParams.get('metric'))
    const ok = body => new Response(JSON.stringify(body), { status: 200 })
    if (invalide) return new Response(JSON.stringify({ error: { message: 'Invalid OAuth access token', code: 190 } }), { status: 400 })
    if (u.pathname === '/me' && u.searchParams.get('fields').includes('followers_count')) return ok({ username: 'amely_a_majorque', followers_count: 812, follows_count: 90, media_count: 40 })
    if (u.pathname === '/me') return ok({ user_id: '1789', username: 'amely_a_majorque', account_type: 'MEDIA_CREATOR' })
    if (u.pathname === '/refresh_access_token') return ok({ access_token: 'LONG'.repeat(20), expires_in: 5184000 })
    if (u.pathname === '/me/media') return ok({ data: [
      { id: 'm1', caption: 'Ces tours ont 3 000 ans…\nsuite', media_type: 'VIDEO', media_product_type: 'REELS', timestamp: '2026-12-02T18:00:00+0000', permalink: 'https://www.instagram.com/reel/abc/', thumbnail_url: 'https://cdn/x.jpg', like_count: 50, comments_count: 4 },
      { id: 'm2', caption: 'Carnet du lundi', media_type: 'CAROUSEL_ALBUM', media_product_type: 'FEED', timestamp: '2026-11-30T09:00:00+0000', permalink: 'https://www.instagram.com/p/def/' },
    ] })
    if (u.pathname === '/m1/insights') return ok({ data: [
      { name: 'views', values: [{ value: 2000 }] }, { name: 'reach', values: [{ value: 1500 }] }, { name: 'likes', values: [{ value: 52 }] },
      { name: 'comments', values: [{ value: 4 }] }, { name: 'saved', values: [{ value: 30 }] }, { name: 'shares', values: [{ value: 10 }] }] })
    if (u.pathname === '/m2/insights' && u.searchParams.get('metric').includes('shares')) return new Response(JSON.stringify({ error: { message: 'metric not supported', code: 100 } }), { status: 400 })
    if (u.pathname === '/m2/insights') return ok({ data: [{ name: 'reach', values: [{ value: 300 }] }, { name: 'likes', values: [{ value: 20 }] }, { name: 'comments', values: [{ value: 1 }] }, { name: 'saved', values: [{ value: 3 }] }] })
    return new Response('{}', { status: 404 })
  }
  f.appels = appels
  return f
}

const CLE = 'IGAA' + 'x'.repeat(120)

test('relier un compte garde la clé au coffre et ne la renvoie jamais', async () => {
  const blob = fakeBlob()
  const etat = await ig.connecter(blob, 'Amely à Majorque', CLE, fakeInstagram())
  assert.equal(etat['Amely à Majorque'].relie, true)
  assert.equal(etat['Amely à Majorque'].username, 'amely_a_majorque')
  assert.equal(etat['Range Ton Biz'].relie, false)
  assert.ok(!JSON.stringify(etat).includes('xxxx'))
  assert.ok(!JSON.stringify(etat).includes('LONG'))
  const coffre = JSON.parse(blob.store.get(ig.CONN_PATH))
  assert.equal(coffre.comptes['Amely à Majorque'].token, 'LONG'.repeat(20))
})

test('une clé refusée par Instagram donne un message clair', async () => {
  const blob = fakeBlob()
  await assert.rejects(ig.connecter(blob, 'Amely à Majorque', CLE, fakeInstagram({ invalide: true })), /plus valable/)
  await assert.rejects(ig.connecter(blob, 'Amely à Majorque', 'trop court', fakeInstagram()), /ne ressemble pas/)
  assert.equal(blob.store.has(ig.CONN_PATH), false)
})

test('les statistiques sont lues, traduites et gardées 3 h', async () => {
  const blob = fakeBlob()
  const f = fakeInstagram()
  await ig.connecter(blob, 'Amely à Majorque', CLE, f)
  const { connexion, stats } = await ig.statistiques(blob, {}, f)
  assert.equal(connexion['Amely à Majorque'].relie, true)
  const s = stats['Amely à Majorque']
  assert.equal(s.profil.abonnes, 812)
  const [reel, carrousel] = s.medias
  assert.deepEqual([reel.type, reel.vues, reel.portee, reel.partages, reel.enregistrements, reel.likes], ['réel', 2000, 1500, 10, 30, 52])
  assert.equal(carrousel.type, 'carrousel')
  assert.equal(carrousel.portee, 300)
  assert.equal(carrousel.partages, null)
  assert.ok(!JSON.stringify(stats).includes('LONG'))
  const avant = f.appels.length
  await ig.statistiques(blob, {}, f)
  assert.equal(f.appels.length, avant, 'pas de nouvel appel avant 3 h')
  await ig.statistiques(blob, { actualiser: true }, f)
  assert.ok(f.appels.length > avant, '« Actualiser » relit Instagram')
})

test('couper le lien efface la clé et les chiffres', async () => {
  const blob = fakeBlob()
  const f = fakeInstagram()
  await ig.connecter(blob, 'Amely à Majorque', CLE, f)
  await ig.statistiques(blob, {}, f)
  const etat = await ig.deconnecter(blob, 'Amely à Majorque')
  assert.equal(etat['Amely à Majorque'].relie, false)
  assert.equal(JSON.parse(blob.store.get(ig.CONN_PATH)).comptes['Amely à Majorque'], undefined)
  assert.equal(JSON.parse(blob.store.get(ig.STATS_PATH))['Amely à Majorque'], undefined)
})
