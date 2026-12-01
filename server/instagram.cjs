const { readVersionedBlob } = require('./private-blob.cjs')

// Onglet Instagram du QG : grille des réels d'essai (10 par jour), statistiques saisies, banque d'idées.
const IG_PATH = 'mi-gestoria/instagram/v1/tests.json'
const STATUTS = ['idée', 'à monter', 'monté', 'publié en essai', 'partagé à tous', 'abandonné']
const STATS = ['vues', 'partages', 'enregistrements', 'likes', 'commentaires']

const text = (v, max) => typeof v === 'string' ? v.slice(0, max) : ''
const num = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), 1e9) : null }
const stats = s => Object.fromEntries(STATS.map(k => [k, num(s?.[k])]))

function cleanSlot(s) {
  return {
    id: text(s?.id, 40) || Math.random().toString(36).slice(2, 10),
    sujet: text(s?.sujet, 160), hook: text(s?.hook, 240), reel: text(s?.reel, 80),
    compte: text(s?.compte, 60) || 'Amely à Majorque',
    statut: STATUTS.includes(s?.statut) ? s.statut : 'idée',
    s24: stats(s?.s24), s72: stats(s?.s72), note: text(s?.note, 1000),
  }
}

function cleanInstagram(data) {
  const jours = {}
  Object.keys(data?.jours || {}).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().slice(-180).forEach(d => {
    const list = Array.isArray(data.jours[d]) ? data.jours[d].slice(0, 15).map(cleanSlot) : []
    if (list.length) jours[d] = list
  })
  const idees = (Array.isArray(data?.idees) ? data.idees : []).slice(0, 400).map(i => ({
    id: text(i?.id, 40) || Math.random().toString(36).slice(2, 10), sujet: text(i?.sujet, 160), hook: text(i?.hook, 240), compte: text(i?.compte, 60) || 'Amely à Majorque',
  })).filter(i => i.sujet)
  return { jours, idees }
}

async function readInstagram(blob) {
  const result = await readVersionedBlob(blob, IG_PATH)
  if (!result) return { revision: null, data: cleanInstagram({}) }
  const data = await new Response(result.content.stream).json()
  return { revision: result.revision, data: cleanInstagram(data) }
}

async function writeInstagram(blob, data, revision) {
  const saved = await blob.put(IG_PATH, JSON.stringify(data), {
    access: 'private', addRandomSuffix: false, contentType: 'application/json',
    allowOverwrite: revision !== null, ...(revision !== null && { ifMatch: revision }),
  })
  return saved.etag
}

module.exports = { IG_PATH, STATUTS, STATS, cleanInstagram, readInstagram, writeInstagram }
