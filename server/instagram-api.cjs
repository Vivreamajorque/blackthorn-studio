const { readVersionedBlob } = require('./private-blob.cjs')

// Liaison Instagram du QG (lecture seule).
// Une clé d'accès par compte (« Instagram API with Instagram Login »), gardée dans le stockage privé.
// La clé n'est jamais renvoyée au navigateur. Rien n'est publié ni modifié sur Instagram.
const CONN_PATH = 'mi-gestoria/instagram/v1/connexion.json'
const STATS_PATH = 'mi-gestoria/instagram/v1/stats.json'
const COMPTES = ['Amely à Majorque', 'Range Ton Biz']
const API = 'https://graph.instagram.com'
const RENOUVELER_APRES = 7 * 24 * 3600e3 // la clé dure 60 jours : on la prolonge chaque semaine
const FRAIS_PENDANT = 3 * 3600e3 // les chiffres sont recalculés au plus toutes les 3 h
const MEDIAS_MAX = 40

const nowIso = () => new Date().toISOString()
const num = v => Number.isFinite(Number(v)) ? Number(v) : null

async function readJson(blob, path) {
  const result = await readVersionedBlob(blob, path)
  if (!result) return null
  return new Response(result.content.stream).json()
}
const writeJson = (blob, path, data) => blob.put(path, JSON.stringify(data), {
  access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json',
})

async function igGet(path, params, fetchImpl = fetch) {
  const url = new URL(API + path)
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v))
  const r = await fetchImpl(url, { headers: { Accept: 'application/json' } })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || j.error) {
    const e = new Error(j.error?.message || 'Instagram ne répond pas.')
    e.code = j.error?.code; e.status = r.status
    throw e
  }
  return j
}

// Message clair pour Amely selon l'erreur renvoyée par Instagram.
function messageErreur(e) {
  if (e.code === 190 || e.status === 401) return 'La clé Instagram n’est plus valable. Recolle une nouvelle clé dans Repères › Connexion Instagram.'
  if (e.code === 10 || e.code === 200) return 'Il manque une autorisation : coche « instagram_business_manage_insights » en générant la clé.'
  if (e.code === 4 || e.code === 17 || e.code === 32) return 'Instagram limite les demandes pour le moment. Réessaie dans une heure.'
  return 'Instagram n’a pas répondu. Réessaie dans un instant.'
}

const cleanToken = t => typeof t === 'string' ? t.trim().replace(/\s+/g, '') : ''

async function readConnexion(blob) {
  const d = await readJson(blob, CONN_PATH)
  return { comptes: d?.comptes && typeof d.comptes === 'object' ? d.comptes : {} }
}

// Ce que le navigateur a le droit de voir : jamais la clé.
function etatPublic(conn) {
  return Object.fromEntries(COMPTES.map(nom => {
    const c = conn.comptes[nom]
    if (!c) return [nom, { relie: false }]
    const fin = new Date(new Date(c.renouveleLe || c.connecteLe).getTime() + 60 * 24 * 3600e3)
    return [nom, { relie: true, username: c.username, connecteLe: c.connecteLe, valableJusquau: fin.toISOString().slice(0, 10) }]
  }))
}

async function connecter(blob, nom, token, fetchImpl = fetch) {
  if (!COMPTES.includes(nom)) throw Object.assign(new Error('Compte inconnu.'), { public: true })
  const clef = cleanToken(token)
  if (clef.length < 40 || clef.length > 600 || !/^[A-Za-z0-9_\-.|]+$/.test(clef)) {
    throw Object.assign(new Error('Cette clé ne ressemble pas à une clé Instagram. Recopie-la en entier.'), { public: true })
  }
  let profil
  try {
    profil = await igGet('/me', { fields: 'user_id,username,account_type', access_token: clef }, fetchImpl)
  } catch (e) {
    throw Object.assign(new Error(messageErreur(e)), { public: true })
  }
  // Si la clé est déjà « longue durée », on la prolonge tout de suite (60 jours de plus).
  let finale = clef
  try {
    const r = await igGet('/refresh_access_token', { grant_type: 'ig_refresh_token', access_token: clef }, fetchImpl)
    if (r.access_token) finale = r.access_token
  } catch { /* clé trop récente pour être prolongée : on garde celle-ci */ }
  const conn = await readConnexion(blob)
  conn.comptes[nom] = { token: finale, userId: String(profil.user_id || profil.id || ''), username: profil.username || '', connecteLe: nowIso(), renouveleLe: nowIso() }
  await writeJson(blob, CONN_PATH, conn)
  const stats = (await readJson(blob, STATS_PATH)) || {}
  delete stats[nom]
  await writeJson(blob, STATS_PATH, stats)
  return etatPublic(conn)
}

async function deconnecter(blob, nom) {
  const conn = await readConnexion(blob)
  delete conn.comptes[nom]
  await writeJson(blob, CONN_PATH, conn)
  const stats = (await readJson(blob, STATS_PATH)) || {}
  delete stats[nom]
  await writeJson(blob, STATS_PATH, stats)
  return etatPublic(conn)
}

async function prolonger(blob, conn, nom, fetchImpl) {
  const c = conn.comptes[nom]
  if (Date.now() - new Date(c.renouveleLe || 0).getTime() < RENOUVELER_APRES) return
  try {
    const r = await igGet('/refresh_access_token', { grant_type: 'ig_refresh_token', access_token: c.token }, fetchImpl)
    if (r.access_token) {
      c.token = r.access_token; c.renouveleLe = nowIso()
      await writeJson(blob, CONN_PATH, conn)
    }
  } catch { /* on réessaiera au prochain passage */ }
}

// Chiffres d'une publication. Les réels ont « partages » ; si une mesure est refusée, on retente avec l'essentiel.
async function insightsMedia(m, token, fetchImpl) {
  const lots = ['views,reach,likes,comments,saved,shares,total_interactions', 'reach,likes,comments,saved', 'reach']
  for (const metric of lots) {
    try {
      const j = await igGet(`/${m.id}/insights`, { metric, access_token: token }, fetchImpl)
      return Object.fromEntries((j.data || []).map(x => [x.name, num(x.values?.[0]?.value ?? x.total_value?.value)]))
    } catch (e) {
      if (e.code === 190) throw e
    }
  }
  return {}
}

async function collecter(token, fetchImpl = fetch) {
  const profil = await igGet('/me', { fields: 'user_id,username,followers_count,follows_count,media_count', access_token: token }, fetchImpl)
  const liste = await igGet('/me/media', { fields: 'id,caption,media_type,media_product_type,timestamp,permalink,thumbnail_url,media_url,like_count,comments_count', limit: String(MEDIAS_MAX), access_token: token }, fetchImpl)
  const medias = (liste.data || []).slice(0, MEDIAS_MAX)
  const out = []
  for (let i = 0; i < medias.length; i += 8) {
    const lot = medias.slice(i, i + 8)
    const stats = await Promise.all(lot.map(m => insightsMedia(m, token, fetchImpl)))
    lot.forEach((m, k) => {
      const s = stats[k]
      out.push({
        id: m.id,
        legende: (m.caption || '').slice(0, 400),
        type: m.media_product_type === 'REELS' ? 'réel' : m.media_type === 'CAROUSEL_ALBUM' ? 'carrousel' : m.media_type === 'VIDEO' ? 'vidéo' : 'photo',
        date: m.timestamp,
        lien: m.permalink,
        image: m.thumbnail_url || (m.media_type === 'IMAGE' ? m.media_url : '') || '',
        vues: s.views ?? null,
        portee: s.reach ?? null,
        likes: s.likes ?? num(m.like_count),
        commentaires: s.comments ?? num(m.comments_count),
        enregistrements: s.saved ?? null,
        partages: s.shares ?? null,
        interactions: s.total_interactions ?? null,
      })
    })
  }
  return {
    maj: nowIso(),
    profil: { username: profil.username, abonnes: num(profil.followers_count), abonnements: num(profil.follows_count), publications: num(profil.media_count) },
    medias: out,
  }
}

// Renvoie les statistiques de chaque compte relié (cache de 3 h, ou tout de suite si « actualiser »).
async function statistiques(blob, { actualiser = false, compte = null } = {}, fetchImpl = fetch) {
  const conn = await readConnexion(blob)
  const stats = (await readJson(blob, STATS_PATH)) || {}
  let change = false
  for (const nom of COMPTES) {
    if (!conn.comptes[nom]) { if (stats[nom]) { delete stats[nom]; change = true } continue }
    if (compte && compte !== nom) continue
    const vieux = !stats[nom]?.maj || Date.now() - new Date(stats[nom].maj).getTime() > FRAIS_PENDANT
    if (!actualiser && !vieux) continue
    await prolonger(blob, conn, nom, fetchImpl)
    try {
      stats[nom] = await collecter(conn.comptes[nom].token, fetchImpl)
    } catch (e) {
      stats[nom] = { ...(stats[nom] || {}), erreur: messageErreur(e), essai: nowIso() }
    }
    change = true
  }
  if (change) await writeJson(blob, STATS_PATH, stats)
  return { connexion: etatPublic(conn), stats }
}

module.exports = { COMPTES, CONN_PATH, STATS_PATH, connecter, deconnecter, statistiques, etatPublic, collecter, cleanToken, messageErreur }
