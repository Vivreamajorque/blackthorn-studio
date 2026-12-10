// Matrice d'Eisenhower du QG : ce qui remonte tout seul (factures, échéances, clients, messages…)
// + les tâches ajoutées par Amely ou par Alfred. Utilisée par l'accueil et par le connecteur Claude.

export const QUADRANTS = [
  { id: 'faire', titre: 'À faire maintenant', sous: 'Urgent et important' },
  { id: 'planifier', titre: 'À planifier', sous: 'Important, pas urgent' },
  { id: 'deleguer', titre: 'À confier', sous: 'Urgent, pas important · un agent s’en charge' },
  { id: 'plus_tard', titre: 'Plus tard', sous: 'Ni urgent ni important' },
]

export const AGENTS = [
  { id: 'alfred', nom: 'Alfred', role: 'Majordome et chef de cabinet', mission: 'Reçoit tout ce que tu lui donnes, le classe, remplit ta matrice et te donne ta priorité du jour.' },
  { id: 'courrier', nom: 'Messages', role: 'Proton, Malt et Decathlon', mission: 'Relève tes mails et messages pro 3 fois par jour et les résume pour Alfred. N’envoie jamais rien.' },
  { id: 'clients', nom: 'Clients & projets', role: 'Suivi des clients', mission: 'Surveille les espaces partagés, prépare les comptes rendus, signale un client qui bloque.' },
  { id: 'commercial', nom: 'Prospection', role: 'Nouvelles pistes et relances', mission: 'Cherche des pistes qui collent à ton offre, prépare les premiers messages et les relances.' },
  { id: 'communication', nom: 'Communication', role: 'Contenus et canaux', mission: 'Prépare tes contenus de la semaine et te rappelle tes actions Instagram, LinkedIn, page web.' },
  { id: 'compta', nom: 'Compta & fiscal', role: 'Factures et déclarations', mission: 'Factures, dépenses, 303/130, alertes de trésorerie.' },
  { id: 'plateformes', nom: 'LiveMentor', role: 'Gains et apprenants', mission: 'Relève chaque matin tes gains LiveMentor.' },
  { id: 'atelier', nom: 'Atelier', role: 'Construction des outils clients', mission: 'Rédige le cahier de construction, puis construit une étape à la fois dans une version de test. Tu testes et tu valides.' },
]

const DAY = 864e5
const days = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DAY)
const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10)
const fr = d => d ? new Date(d.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : ''
const eur = c => ((c || 0) / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

function taxDates(y) {
  return [[y + '-01-30', 'T4 ' + (y - 1)], [y + '-04-20', 'T1'], [y + '-07-20', 'T2'], [y + '-10-20', 'T3']]
    .map(([date, t]) => ({ date, label: 'Déclarations 303 et 130 · ' + t }))
}

// Éléments automatiques. Chacun a un id stable pour pouvoir être déplacé ou écarté.
export function autoItems({ entries = [], crm, today, lm = null }) {
  const out = []
  const add = (id, quadrant, titre, extra = {}) => out.push({ id: 'auto:' + id, auto: true, quadrant, titre, ...extra })
  const client = id => crm.clients.find(c => c.id === id)
  const mine = entries.filter(e => (e.entity || 'independent') === 'independent')

  for (const e of mine.filter(e => e.kind === 'invoice' && e.payment !== 'paid')) {
    if (e.expectedPaymentDate && e.expectedPaymentDate < today) add('retard:' + e.id, 'faire', 'Relancer le paiement de la facture ' + e.reference, { detail: eur(e.amountCents) + ' · attendu le ' + fr(e.expectedPaymentDate), domaine: 'compta', go: 'clients' })
  }
  const y = Number(today.slice(0, 4))
  for (const t of [...taxDates(y), ...taxDates(y + 1)]) {
    const n = days(today, t.date)
    if (n >= 0 && n <= 30) add('tax:' + t.date, n <= 10 ? 'faire' : 'planifier', t.label, { detail: n === 0 ? 'aujourd’hui' : 'dans ' + n + ' jours · ' + fr(t.date), echeance: t.date, domaine: 'compta', go: 'tasks' })
  }
  if (Number(today.slice(8, 10)) <= 5) {
    const prev = new Date(Date.parse(today.slice(0, 7) + '-01T12:00:00Z') - DAY).toISOString().slice(0, 7)
    const done = mine.some(e => e.kind === 'invoice' && e.source === 'livementor' && e.date >= today.slice(0, 7) + '-01') ||
      mine.some(e => e.kind === 'invoice' && /livementor/i.test(e.label || '') && e.date.slice(0, 7) === today.slice(0, 7))
    if (!done && !crm.livementor?.aFacturer) add('lm:' + prev, 'faire', 'Envoyer ta facture LiveMentor de ' + MOIS[Number(prev.slice(5, 7)) - 1], { detail: 'Le montant est sur ton tableau de facturation LiveMentor.', domaine: 'compta', go: 'clients' })
  }
  for (const e of (crm.echeances || []).filter(e => !e.factureId && e.date)) {
    const n = days(today, e.date), c = client(e.clientId)
    if (n <= 3) add('ech:' + e.id, 'faire', 'Facturer ' + (c ? c.nom : '') + ' · ' + e.label, { detail: eur(e.montantCents) + ' · prévu le ' + fr(e.date), domaine: 'compta', go: 'clients', clientId: e.clientId, facturer: { echeanceId: e.id } })
    else if (n <= 14) add('ech:' + e.id, 'planifier', 'Facturer ' + (c ? c.nom : '') + ' · ' + e.label, { detail: eur(e.montantCents) + ' · le ' + fr(e.date), echeance: e.date, domaine: 'compta', go: 'clients', clientId: e.clientId, facturer: { echeanceId: e.id } })
  }
  // Mois LiveMentor terminé et pas encore facturé : prêt à facturer en un geste.
  const lmf = crm.livementor?.aFacturer
  const lmClient = crm.clients.find(c => c.source === 'livementor') || crm.clients.find(c => /livementor/i.test(c.nom))
  // Déjà facturé dans le QG (facture LiveMentor qui cite ce mois, ou émise le mois suivant) : rien à faire.
  const moisLong = lmf ? MOIS[Number(lmf.mois.slice(5, 7)) - 1] : ''
  const moisSuivant = lmf ? new Date(Date.parse(lmf.mois + '-01T12:00:00Z') + 32 * DAY).toISOString().slice(0, 7) : ''
  const dejaFacture = lmf && mine.some(e => e.kind === 'invoice' && (e.source === 'livementor' || /livementor/i.test(e.label || '')) &&
    (e.date.slice(0, 7) === moisSuivant || new RegExp(moisLong + '\\s+' + lmf.mois.slice(0, 4), 'i').test(e.label || '')))
  if (lmf && lmClient && !dejaFacture && today.slice(0, 7) > lmf.mois) {
    const moisNom = new Date(lmf.mois + '-15T12:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
    add('lmfact:' + lmf.mois, 'faire', 'Facturer LiveMentor · ' + moisNom, { detail: eur(lmf.montantCents) + ' HT · à envoyer avant le 16', domaine: 'livementor', go: 'clients', clientId: lmClient.id,
      facturer: { label: 'Mentorat LiveMentor · ' + moisNom, montantCents: lmf.montantCents, lmMois: lmf.mois } })
  }
  for (const p of crm.projets) {
    const c = client(p.clientId)
    if (!c || c.statut === 'archive') continue
    if (p.prochainRdv) {
      const n = days(today, p.prochainRdv.slice(0, 10))
      if (n >= 0 && n <= 1) add('rdv:' + p.id + ':' + p.prochainRdv, 'faire', 'Préparer le rendez-vous ' + c.nom, { detail: (n === 0 ? 'aujourd’hui' : 'demain') + (p.prochainRdv.length > 10 ? ' à ' + p.prochainRdv.slice(11, 16) : '') + ' · ' + p.nom, domaine: 'clients', go: 'clients', clientId: c.id })
    }
    const qs = (p.questions || []).filter(q => !q.traitee)
    const ls = (p.lecons || []).filter(l => l.statut === 'a_valider')
    if (qs.length || ls.length) add('espace:' + p.id + ':' + [...qs.map(q => q.id), ...ls.map(l => l.id)].join(','), 'faire', c.nom + ' attend ta réponse', { detail: [qs.length && qs.length + ' question' + (qs.length > 1 ? 's' : ''), ls.length && ls.length + ' leçon' + (ls.length > 1 ? 's' : '') + ' à relire'].filter(Boolean).join(' · ') + ' · ' + p.nom, domaine: 'clients', go: 'clients', clientId: c.id })
    const k = p.construction
    if (k?.actif) {
      for (const e of k.etapes.filter(e => e.etat === 'a_tester')) add('atelier:' + e.id, 'faire', 'Tester « ' + e.titre + ' »', { detail: 'Atelier · ' + p.nom + (e.aVerifier ? ' · ' + e.aVerifier.slice(0, 160) : ''), domaine: 'clients', go: 'clients', clientId: c.id })
      if (k.cahier && !k.cahierValide) add('atelier-cahier:' + p.id, 'planifier', 'Relire le cahier de construction', { detail: 'Atelier · ' + p.nom, domaine: 'clients', go: 'clients', clientId: c.id })
    }
    if (['en_cours', 'a_demarrer'].includes(p.statut)) {
      const a = p.actions.find(a => a.pour === 'amely' && !a.fait)
      if (a) add('act:' + a.id, 'planifier', a.label, { detail: c.nom + ' · ' + p.nom, domaine: 'clients', go: 'clients', clientId: c.id })
    } else if (p.statut === 'en_pause') {
      const a = p.actions.find(a => a.pour === 'amely' && !a.fait)
      if (a) add('act:' + a.id, 'plus_tard', a.label, { detail: c.nom + ' · ' + p.nom + ' (en pause)', domaine: 'clients', go: 'clients', clientId: c.id })
    }
  }
  for (const d of crm.devis || []) {
    const c = client(d.clientId)
    if (!c) continue
    if (d.statut === 'brouillon') add('devis:' + d.id, 'planifier', 'Finaliser et envoyer le devis ' + d.numero, { detail: c.nom, domaine: 'commercial', go: 'clients', clientId: c.id })
    if (d.statut === 'envoye' && d.date && days(d.date, today) >= 7) add('devisrel:' + d.id, 'deleguer', 'Relancer ' + c.nom + ' sur le devis ' + d.numero, { detail: 'envoyé le ' + fr(d.date), domaine: 'commercial', go: 'clients', clientId: c.id, agent: 'commercial' })
  }
  // Annonces trouvées par l'agent, pas encore triées : une seule ligne, pas une par annonce.
  const aTrier = crm.prospects.filter(p => p.origine === 'agent' && !p.decision && p.statut === 'nouveau')
  if (aTrier.length) add('trier:annonces', 'planifier', 'Trier ' + (aTrier.length > 1 ? aTrier.length + ' nouvelles annonces' : 'une nouvelle annonce'), { detail: 'Pour chacune : ça m’intéresse ou pas pour moi.', domaine: 'commercial', go: 'prospection', agent: 'commercial' })
  for (const p of crm.prospects.filter(p => !['gagne', 'perdu'].includes(p.statut))) {
    if (p.relance && p.relance <= addDays(today, 1)) add('rel:' + p.id, 'deleguer', 'Relancer ' + p.nom + (p.entreprise ? ' (' + p.entreprise + ')' : ''), { detail: p.relance < today ? 'prévu le ' + fr(p.relance) : p.relance === today ? 'aujourd’hui' : 'demain', domaine: 'commercial', go: 'prospection', agent: 'commercial' })
    else if (!p.relance && p.statut === 'nouveau' && p.origine !== 'agent') add('pro:' + p.id, 'plus_tard', 'Qualifier la piste ' + p.nom, { detail: p.entreprise || p.source || '', domaine: 'commercial', go: 'prospection' })
  }
  for (const [key, name] of [['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['indeed', 'Indeed'], ['site', 'Page web']]) {
    const c = (crm.canaux || {})[key]
    if (c && c.action) add('canal:' + key, c.date && c.date <= today ? 'planifier' : 'plus_tard', name + ' · ' + c.action, { detail: c.date ? 'prévu le ' + fr(c.date) : '', domaine: 'communication', go: 'prospection', agent: 'communication' })
  }
  for (const m of (crm.messages?.items || []).filter(m => !m.vu)) {
    const important = m.source === 'client' || m.source === 'malt' || !!m.clientId
    const txt = (m.sujet + ' ' + (m.apercu || '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const facture = !important && /factur|invoice|receipt|recu de paiement|aviso de|prelevement|abonnement/.test(txt)
    const notif = !important && (facture || /verificar|verifie|bienvenue|notification|alerte|newsletter|confirm/.test(txt))
    const annonce = /^annonce\s*:/i.test(m.sujet)
    const verbe = annonce ? 'Regarder · ' : facture ? 'Ranger en compta · ' : notif ? 'Lire · ' : 'Répondre · '
    add('msg:' + m.id, important ? 'faire' : notif ? 'plus_tard' : 'deleguer', verbe + m.sujet.replace(/^annonce\s*:\s*/i, ''), { detail: m.de + (m.date ? ' · ' + fr(m.date) : ''), domaine: facture ? 'compta' : 'messages', lien: m.lien, agent: important || notif ? undefined : 'courrier' })
  }
  // Apprenants LiveMentor : rendez-vous, oraux et tâches ouvertes.
  for (const a of (lm?.apprenants || []).filter(a => !a.archive)) {
    const prenom = String(a.nom).split(' ')[0]
    if (a.prochain) {
      const n = days(today, a.prochain)
      if (n >= 0 && n <= 1) add('lmrdv:' + a.id + ':' + a.prochain, 'faire', 'Préparer le RDV LiveMentor de ' + prenom, { detail: (n === 0 ? 'aujourd’hui' : 'demain'), domaine: 'livementor', go: 'livementor', echeance: a.prochain })
      else if (n > 1 && n <= 7) add('lmrdv:' + a.id + ':' + a.prochain, 'planifier', 'RDV LiveMentor · ' + prenom, { detail: 'le ' + fr(a.prochain), domaine: 'livementor', go: 'livementor', echeance: a.prochain })
    }
    if (a.certification) {
      const n = days(today, a.certification)
      if (n >= 0 && n <= 7) add('lmoral:' + a.id, n <= 2 ? 'faire' : 'planifier', 'Oral de certification · ' + prenom, { detail: n === 0 ? 'aujourd’hui' : 'le ' + fr(a.certification), domaine: 'livementor', go: 'livementor', echeance: a.certification })
    }
    const t = (a.taches || []).find(t => !t.fait)
    if (t) add('lmtask:' + a.id + ':' + t.id, 'planifier', prenom + ' · ' + String(t.texte).split(' — ')[0].slice(0, 110), { detail: 'LiveMentor', domaine: 'livementor', go: 'livementor' })
  }
  return out
}

// Deux titres qui parlent de la même chose (« Relancer Nisha sur le devis DEV-2026-002 » et
// « Relancer Nisha sur le devis DEV-2026-002 (message prêt) »).
const plat = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()
export function memeTitre(a, b) {
  const x = plat(a), y = plat(b)
  return !!x && !!y && (x === y || (y.length >= 12 && x.startsWith(y)) || (x.length >= 12 && y.startsWith(x)))
}
// Une tâche identique est déjà ouverte, ou a été faite depuis moins d’un an : on ne la recrée pas.
export function tacheEnDouble(titre, taches = [], today, echeance = null) {
  const depuis = addDays(today, -365)
  return (taches || []).some(t => memeIntention(t.titre, titre) && (!t.fait || !t.faitLe || t.faitLe >= depuis) && !(t.fait && echeance && echeance > today && echeance > addDays(t.faitLe || today, 30)))
}

// Client et projet d'un élément : par son client, sinon par les noms cités dans le titre.
export function lienDe(i, crm) {
  const actifs = c => (crm.projets || []).filter(p => p.clientId === c.id && ['en_cours', 'a_demarrer', 'en_pause'].includes(p.statut))
  const titre = plat(i.titre)
  let c = i.clientId && (crm.clients || []).find(x => x.id === i.clientId)
  if (!c) {
    const mots = t => plat(t).split(' ').filter(w => w.length >= 4)
    c = (crm.clients || []).filter(x => x.statut !== 'archive').find(x => [...mots(x.nom), ...mots(String(x.contact || '').split(/[ ,]/)[0])].some(w => (' ' + titre + ' ').includes(' ' + w + ' ')))
  }
  if (c) {
    const ps = actifs(c)
    const p = ps.find(q => plat(i.detail).includes(plat(q.nom))) || (ps.length === 1 ? ps[0] : null)
    return { client: c.nom, projet: p ? p.nom : '', clientId: c.id }
  }
  const pr = String(i.id).startsWith('auto:rel:') && (crm.prospects || []).find(x => x.id === String(i.id).split(':')[2])
  if (pr) return { client: pr.entreprise || pr.nom, projet: 'Piste', clientId: '' }
  return null
}

// Matrice complète : automatiques (moins les écartés, avec les déplacements) + tâches.
// Un élément automatique qui a déjà sa tâche (ouverte ou faite) n'apparaît pas en double.
export function matrice({ entries, crm, today, lm = null }) {
  // Reset 10 déc. 2026 : génération automatique des relances désactivée (réversible).
  // Les données métier restent intactes ; Muse reconstruira la file.
  return Object.fromEntries(QUADRANTS.map(q => [q.id, []]))
  const al = crm.alfred || {}
  const notes = al.notes || {}
  const items = autoItems({ entries, crm, today, lm })
    .filter(i => !al.ecartes?.[i.id] && !(al.reportes?.[i.id] > today))
    .filter(i => !(crm.taches || []).some(t => memeIntention(t.titre, i.titre)) && !propositionsAValider(crm, today).some(p => memeIntention(p.titre, i.titre)))
    .map(i => al.deplaces?.[i.id] ? { ...i, quadrant: al.deplaces[i.id] } : i)
    .map(i => notes[i.id] ? { ...i, note: notes[i.id] } : i)
  const vues = []; for (const t of crm.taches || []) if (!t.fait && !tacheMasquee(t, crm, today) && !vues.some(v => memeIntention(v, t.titre))) { vues.push(t.titre);
    const late = t.echeance && t.echeance <= today && t.quadrant === 'planifier'
    items.push({ ...t, quadrant: late ? 'faire' : t.quadrant, detailBrut: t.detail || '', detail: [t.detail, t.echeance && 'pour le ' + fr(t.echeance)].filter(Boolean).join(' · ') })
  }
  const by = Object.fromEntries(QUADRANTS.map(q => [q.id, []]))
  for (const i of items) by[i.quadrant]?.push(i)
  return by
}

export { fr as dateCourte, eur as euros }
// Intention stable d'une relance : client + type d'action + objet, sans les dates ni les formulations.
const MOTS_VIDES = new Set('a au aux avec ce ces cet cette dans de des du en et la le les lui me moi par pour qui sa se ses son sur ta te tes ton tu un une vos votre vous y est sont etre'.split(' '))
const SYNONYMES = { dicte: 'dicter', dictee: 'dicter', visio: 'seance', rendez: 'seance', propose: 'proposer', proposition: 'proposer', relance: 'relancer', preparation: 'preparer', envoi: 'envoyer' }
const MOTS_IGNORES = new Set('prochaine prochain nouvelle nouvelles deux trois date dates matin soir aujourd hui demain hier semaine mois'.split(' '))
const MOTS_GENERIQUES = new Set('proposer seance compte rendu dicter relancer preparer envoyer suivi appel message mail email relire valider verifier'.split(' '))
export function jetonsIntention(titre) {
  return new Set(plat(titre).split(' ').map(w => SYNONYMES[w] || w).filter(w => w && !MOTS_VIDES.has(w) && !MOTS_IGNORES.has(w) && (w.length >= 3 || /^\d{3,}$/.test(w))))
}
export function memeIntention(a, b) {
  if (memeTitre(a, b)) return true
  const A = jetonsIntention(a), B = jetonsIntention(b)
  if (Math.min(A.size, B.size) < 3) return false
  const nombres = s => [...s].filter(w => /^\d+$/.test(w))
  const na = nombres(A), nb = nombres(B)
  if (na.length && nb.length && na.join() !== nb.join()) return false
  const communs = [...A].filter(w => B.has(w))
  if (communs.length < 3 || !communs.some(w => !MOTS_GENERIQUES.has(w))) return false
  return communs.length / new Set([...A, ...B]).size >= 2 / 3
}
export function propositionExpiree(p, today) {
  const dates = (p?.payload?.dates || p?.dates || p?.creneaux || []).map(d => typeof d === 'string' ? d : (d?.debut || d?.date || '')).filter(Boolean)
  return dates.length > 0 && dates.every(d => String(d).slice(0, 10) < today)
}
export function propositionsAValider(crm, today) {
  const triees = (crm?.propositions || []).filter(p => p.statut === 'a_valider' && !propositionExpiree(p, today)).slice().sort((a, b) => String(b.creeLe || '').localeCompare(String(a.creeLe || '')))
  const gardees = []
  for (const p of triees) if (!gardees.some(q => memeIntention(q.titre, p.titre))) gardees.push(p)
  return gardees.sort((a, b) => String(a.creeLe || '').localeCompare(String(b.creeLe || '')))
}
function tacheMasquee(t, crm, today) {
  const depuis = addDays(today, -365)
  if ((crm.taches || []).some(x => x !== t && x.fait && (!x.faitLe || x.faitLe >= depuis) && memeIntention(x.titre, t.titre))) return true
  return propositionsAValider(crm, today).some(p => memeIntention(p.titre, t.titre))
}
export function fermerRepresentationsLiees(crm, titre, today) {
  const taches = (crm.taches || []).map(t => !t.fait && memeIntention(t.titre, titre) ? { ...t, fait: true, faitLe: today } : t)
  const propositions = (crm.propositions || []).map(p => p.statut === 'a_valider' && memeIntention(p.titre, titre) ? { ...p, statut: 'refusee', traiteLe: today } : p)
  const al = crm.alfred || {}
  const items = (crm.messages?.items || []).map(m => !m.vu && memeIntention(m.sujet || m.titre || '', titre) ? { ...m, vu: true, traiteLe: today } : m); const messages = { ...(crm.messages || {}), items }
  return { ...crm, taches, propositions, messages }
}
