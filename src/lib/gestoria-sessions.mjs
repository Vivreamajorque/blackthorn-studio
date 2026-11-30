// Ma journée : on regroupe tout ce qui attend Amely en sessions de travail.
// Quatre piliers : Clients (une session par client), Compta, Développer, Communication. Le reste va dans Perso.
const DAY = 864e5
const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10)
const plat = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const MOTS_VIDES = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'pour', 'mon', 'ma', 'mes', 'via', 'outil', 'projet', 'suivi', 'premiere', 'formation', 'base', 'espace', 'parents', 'communication', 'marketing', 'france', 'locale', 'activation', 'ressources', 'unifiee', 'livementor', 'instant', 'present'])
function motsDuClient(c, crm) {
  const mots = new Set()
  const ajoute = t => plat(t).split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !MOTS_VIDES.has(w)).forEach(w => mots.add(w))
  ajoute(c.nom); ajoute(String(c.contact || '').split(/[ ,]/)[0])
  for (const p of crm.projets || []) if (p.clientId === c.id && ['en_cours', 'a_demarrer'].includes(p.statut)) ajoute(String(p.nom).split(/[—(-]/)[0])
  return mots
}
const SUJETS = {
  developper: { nom: 'Développer', lettre: 'D', couleur: '#7a4bb0', go: 'prospection', page: 'Ouvrir Développer' },
  compta: { nom: 'Compta', lettre: '€', couleur: '#b5651d', go: 'finance', page: 'Ouvrir la compta' },
  communication: { nom: 'Communication', lettre: 'C', couleur: '#24527a', go: 'prospection', page: 'Ouvrir mes canaux' },
  divers: { nom: 'Perso', lettre: 'P', couleur: '#6b7a3a', go: null },
}
const COULEURS_CLIENTS = ['#2e7d72', '#24527a', '#8a5a2b', '#5b6b2e', '#7a3b5c', '#3d5a80']
export const duree = min => { const m = Math.max(5, Math.round(min / 5) * 5); return '~' + (m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '')) }

const ORDRE = ['compta', 'developper', 'communication', 'divers']
const rang = s => s.k.startsWith('c:') ? 0 : 1 + ORDRE.indexOf(s.k)
export function sessionsDuJour({ m, crm, msgs, todayEvents, today }) {
  const clients = (crm.clients || []).filter(c => c.statut !== 'archive')
  const lm = clients.find(c => plat(c.nom).includes('livementor'))
  const mots = clients.filter(c => c !== lm).map(c => [c, motsDuClient(c, crm)])
  const trouve = texte => { const t = plat(texte).split(/[^a-z0-9]+/); if (lm && t.includes('livementor')) return lm; return mots.find(([, ms]) => t.some(w => ms.has(w)))?.[0] }
  // Quatre piliers : Clients (une session par client), Développer, Compta, Communication. Le reste va dans Perso.
  const ranges = crm.alfred?.ranges || {}
  const valide = k => k && (!k.startsWith('c:') || clients.some(c => 'c:' + c.id === k))
  const cle = i => {
    if (valide(ranges[i.id])) return ranges[i.id]
    if (i.domaine === 'compta') return 'compta'
    if (i.domaine === 'communication') return 'communication'
    if (i.domaine === 'livementor' && lm) return 'c:' + lm.id
    if (i.clientId) return 'c:' + i.clientId
    const c = trouve(i.titre + ' ' + (i.detail || '').slice(0, 120))
    if (c) return 'c:' + c.id
    if (i.domaine === 'commercial') return 'developper'
    return 'divers'
  }
  const S = {}
  const get = k => S[k] ||= { k, maintenant: [], ensuite: [], valider: [], messages: [], rdv: [] }
  const proche = i => i.echeance && i.echeance <= addDays(today, 2)
  for (const i of m.faire) get(cle(i)).maintenant.push(i)
  for (const i of [...m.planifier, ...m.deleguer]) (proche(i) ? get(cle(i)).maintenant : get(cle(i)).ensuite).push(i)
  for (const p of (crm.propositions || []).filter(p => p.statut === 'a_valider')) get(p.clientId ? 'c:' + p.clientId : 'divers').valider.push(p)
  for (const x of msgs) {
    if (valide(ranges[x.id])) { get(ranges[x.id]).messages.push(x); continue }
    const c = x.clientId ? clients.find(y => y.id === x.clientId) : x.source === 'livementor' ? lm : trouve(x.de + ' ' + x.sujet)
    get(c ? 'c:' + c.id : x.source === 'malt' ? 'developper' : /instagram|linkedin|facebook|tiktok/i.test(x.de + ' ' + x.sujet) ? 'communication' : 'divers').messages.push(x)
  }
  for (const e of todayEvents) { const c = trouve(e.title); if (c) get('c:' + c.id).rdv.push(e) }
  return Object.values(S).map((s, n) => {
    const c = s.k.startsWith('c:') ? clients.find(x => x.id === s.k.slice(2)) : null
    const prenom = c && String(c.contact || '').split(/[ ,]/)[0]
    const sujet = c ? { nom: prenom && !plat(c.nom).includes(plat(prenom)) ? prenom + ' · ' + c.nom : c.nom, lettre: c.nom[0].toUpperCase(), couleur: COULEURS_CLIENTS[clients.indexOf(c) % COULEURS_CLIENTS.length], go: 'clients', page: 'Ouvrir la fiche de ' + c.nom } : SUJETS[s.k]
    const minutes = s.valider.length * 3 + s.maintenant.length * 15 + s.messages.length * 3
    const morceaux = [s.valider.length && s.valider.length + ' à valider', s.maintenant.length && s.maintenant.length + ' à faire', s.messages.length && s.messages.length + ' message' + (s.messages.length > 1 ? 's' : ''), s.rdv.length && 'RDV ' + s.rdv[0].start.slice(11, 16)].filter(Boolean)
    const premier = s.valider[0]?.titre || s.maintenant[0]?.titre || (s.messages[0] && s.messages[0].de + ' · ' + s.messages[0].sujet) || s.ensuite[0]?.titre || ''
    return { ...s, ...sujet, client: c, minutes, duree: duree(minutes), resume: morceaux.join(' · ') || 'Rien d’urgent', premier, poids: s.maintenant.length * 3 + s.valider.length * 2 + s.messages.length + s.rdv.length * 3 }
  }).filter(s => s.minutes > 0 || s.rdv.length).sort((a, b) => rang(a) - rang(b) || b.poids - a.poids)
}


// Blocs posés dans Google Agenda : un événement dont le titre commence par le pilier
// (« Clients », « Bloc Compta », « Développer · relances »…). « Bloqué … » reste un simple créneau occupé.
const BLOC_RE = /^(?:bloc\s*[:·-]?\s*)?(clients?|compta|d[ée]velopp?er|communication|com|perso)\b/i
const PILIER_DE_MOT = { client: 'clients', clients: 'clients', compta: 'compta', developper: 'developper', developer: 'developper', communication: 'communication', com: 'communication', perso: 'perso' }
export function pilierDuTitre(titre) {
  const m = BLOC_RE.exec(String(titre || '').trim())
  return m ? PILIER_DE_MOT[plat(m[1])] || null : null
}
export function blocsDeLAgenda(events) {
  return events.filter(e => !e.allDay && e.start.length > 10 && pilierDuTitre(e.title)).map(e => ({
    id: 'g-' + e.id, debut: e.start.slice(11, 16), fin: (e.end && e.end.slice(0, 10) === e.start.slice(0, 10) ? e.end.slice(11, 16) : '23:59'),
    pilier: pilierDuTitre(e.title), titre: e.title, google: true,
  }))
}

// Où Amely peut ranger un élément : chaque client actif, puis les piliers.
export function destinations(crm) {
  return [...(crm.clients || []).filter(c => c.statut !== 'archive').map(c => ({ k: 'c:' + c.id, nom: c.nom })),
    { k: 'compta', nom: 'Compta' }, { k: 'developper', nom: 'Développer' }, { k: 'communication', nom: 'Communication' }, { k: 'divers', nom: 'Perso' }]
}
