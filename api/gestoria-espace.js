// Espace client public : accès uniquement par lien personnel. Le client ne voit que son propre dossier.
const { readCrm, writeCrm, cleanCrm } = require('../server/crm.cjs')

const validToken = t => typeof t === 'string' && /^[A-Za-z0-9_-]{32}$/.test(t)

function invoicesFor(entries, crm, client) {
  return entries
    .filter(e => e.kind === 'invoice' && (e.entity || 'independent') === 'independent')
    .filter(e => crm.liens[e.id] ? crm.liens[e.id].clientId === client.id : (client.source && e.source === client.source))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(e => {
      const d = crm.factures?.[e.id]
      const baseCents = d ? d.lignes.reduce((t, l) => t + Math.round(l.quantite * l.prixCents), 0) : e.amountCents
      return { reference: e.reference, date: e.date, amountCents: e.amountCents, baseCents, payment: e.payment, projetId: crm.liens[e.id]?.projetId || '',
        ...(d && { detail: { lignes: d.lignes, echeance: d.echeance, regime: d.regime, irpf: d.irpf, note: d.note } }) }
    })
}

// Lundi de la semaine d'une date « AAAA-MM-JJ… » : sert au rythme « une visio par semaine ».
const lundi = d => { const t = new Date(d.slice(0, 10) + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return t.toISOString().slice(0, 10) }
// La visio hebdomadaire est commune à tous les projets du client : une seule par semaine, quel que soit le projet.
const semaineDejaPrise = (crm, projet, date) => projet.rythmeVisio === 'semaine' &&
  crm.projets.filter(x => x.clientId === projet.clientId && x.rythmeVisio === 'semaine').some(x => x.visios.some(v => lundi(v) === lundi(date)))

function echeancesFor(crm, client, entries) {
  return (crm.echeances || []).filter(e => e.clientId === client.id)
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))
    .map(e => {
      const facture = e.factureId && entries.find(x => x.id === e.factureId)
      return { label: e.label, date: e.date, montantCents: e.montantCents, statut: !facture ? 'a_venir' : facture.payment === 'paid' ? 'payee' : 'facturee' }
    })
}

// Devis montrés au client : seulement ceux envoyés ou signés (jamais les brouillons).
function devisFor(crm, client) {
  return (crm.devis || []).filter(d => d.clientId === client.id && (d.statut === 'envoye' || d.statut === 'signe'))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .map(d => ({ id: d.id, projetId: d.projetId || '', numero: d.numero, date: d.date, validite: d.validite, statut: d.statut, regime: d.regime,
      lignes: d.lignes, intro: d.intro, perimetre: d.perimetre, note: d.note, outils: d.outils, signeLe: d.signeLe, signePar: d.signePar, lienPaiement: d.lienPaiement,
      echeances: (crm.echeances || []).filter(e => e.devisId ? e.devisId === d.id : e.clientId === client.id).map(e => ({ label: e.label, date: e.date, montantCents: e.montantCents })) }))
}

function view(crm, client, entries) {
  return {
    client: { nom: client.nom, contact: client.contact, raisonSociale: client.raisonSociale, adresse: client.adresse, rue: client.rue, codePostal: client.codePostal, ville: client.ville, rcs: client.rcs, nif: client.nif, pays: client.pays, type: client.type },
    consultante: { nom: crm.emetteur?.nom || 'Amely', email: crm.emetteur?.email || '' },
    emetteur: crm.emetteur || {},
    devis: devisFor(crm, client),
    projets: crm.projets.filter(p => p.clientId === client.id && p.visibleClient).map(p => ({
      id: p.id, nom: p.nom, statut: p.statut, etape: p.etape, messageClient: p.messageClient,
      actions: p.actions.map(({ id, label, detail, groupe, pour, fait }) => ({ id, label, detail, groupe, pour, fait })),
      plan: p.plan, notes: p.notesPartagees, prochainRdv: p.prochainRdv, rythme: p.rythme,
      documents: p.documents.map(({ id, label, url, fileId, mime, par, date }) => ({ id, label, url, fileId, mime, par, date })),
      type: p.type, brief: p.brief, lecons: p.lecons, questions: p.questions, creneaux: p.creneaux,
      visiosVendues: p.visiosVendues, rythmeVisio: p.rythmeVisio || '', dureeVisio: p.dureeVisio, lienVisio: p.lienVisio, visios: p.visios,
    })),
    factures: invoicesFor(entries, crm, client),
    echeancier: echeancesFor(crm, client, entries),
  }
}

async function loadEntries(blob) {
  try {
    const { readWorkspace } = require('./gestoria-workspace.js')
    const { data } = await readWorkspace(blob, 'mi-gestoria/personal/v1/workspace.json')
    return data.entries
  } catch {
    return []
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).end()
  try {
    const body = req.method === 'POST' ? (req.body || {}) : {}
    const t = req.method === 'GET' ? req.query?.t : body.t
    if (!validToken(t)) return res.status(404).json({ error: 'Espace introuvable' })
    const blob = module.exports.blobForTests || await import('@vercel/blob')
    let { revision, data: crm } = await readCrm(blob)
    const client = revision !== null && crm.clients.find(c => c.portalToken === t && c.statut !== 'archive')
    if (!client) return res.status(404).json({ error: 'Espace introuvable' })

    // Créneaux libres pour une visio : calculés à partir de l'agenda d'Amely, jamais ses rendez-vous eux-mêmes.
    if (req.method === 'GET' && typeof req.query?.dispos === 'string') {
      const p = crm.projets.find(x => x.id === req.query.dispos && x.clientId === client.id && x.visibleClient)
      if (!p) return res.status(404).end()
      try {
        const { disponibilites } = module.exports.disposForTests || require('../server/dispos.cjs')
        return res.status(200).json({ duree: p.dureeVisio, creneaux: (await disponibilites(crm, p.dureeVisio)).filter(d => !semaineDejaPrise(crm, p, d)) })
      } catch { return res.status(503).json({ error: 'Les disponibilités ne se chargent pas pour le moment. Réessaie dans quelques minutes.' }) }
    }

    // Téléchargement d'un fichier partagé : seulement s'il appartient à un projet visible de CE client.
    if (req.method === 'GET' && typeof req.query?.file === 'string') {
      const doc = crm.projets.filter(p => p.clientId === client.id && p.visibleClient).flatMap(p => p.documents).find(d => d.fileId && d.fileId === req.query.file)
      if (!doc) return res.status(404).end()
      const { signatures } = require('../server/gestoria-attachments.cjs')
      const result = await blob.get('mi-gestoria/personal/v1/files/' + doc.fileId, { access: 'private', useCache: false })
      if (!result || !result.stream || !Object.hasOwn(signatures, result.blob.contentType)) return res.status(404).end()
      res.setHeader('Content-Type', result.blob.contentType)
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Content-Disposition', 'inline; filename="' + doc.label.slice(0, 120).replace(/[^a-zA-Z0-9_.-]/g, '_') + '"')
      return res.end(Buffer.from(await new Response(result.stream).arrayBuffer()))
    }

    if (req.method === 'POST') {
      if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return res.status(403).end()
      const today = new Date().toISOString().slice(0, 10)
      const log = texte => { crm.journal = [{ date: new Date().toISOString(), texte: client.nom + ' ' + texte }, ...crm.journal].slice(0, 200) }
      // Prévenir Amely dans Le QG (Messages, non lu). Une même clé remplace le message précédent au lieu d'en empiler.
      const prevenir = (cle, sujet, apercu) => {
        const msgs = crm.messages && typeof crm.messages === 'object' ? crm.messages : { items: [] }
        const id = 'client:' + cle
        const items = (msgs.items || []).filter(m => m.id !== id)
        crm.messages = { ...msgs, items: [{ id, source: 'client', de: client.nom, sujet: String(sujet).slice(0, 200), apercu: String(apercu || '').slice(0, 600),
          date: new Date(Date.now() + 3600e3).toISOString().slice(0, 16), lien: '', clientId: client.id, vu: false }, ...items].slice(0, 60) }
      }
      const op = body.op || 'action'
      const projet = crm.projets.find(p => p.id === body.projetId && p.clientId === client.id && p.visibleClient)
      if (!projet && op !== 'accepter_devis') return res.status(403).json({ error: 'Projet introuvable' })
      if (op === 'accepter_devis') {
        // Acceptation en ligne : nom tapé + case cochée. Seul un devis envoyé et encore valable peut être accepté.
        const d = (crm.devis || []).find(x => x.id === body.devisId && x.clientId === client.id)
        const nom = String(body.nom || '').trim().slice(0, 120)
        if (!d || d.statut !== 'envoye') return res.status(403).json({ error: 'Ce devis ne peut pas être accepté en ligne.' })
        if (d.validite && d.validite < today) return res.status(403).json({ error: 'Ce devis a expiré : demande-en un nouveau.' })
        if (body.accepte !== true || nom.length < 2) return res.status(400).json({ error: 'Indique ton nom et coche la case pour accepter.' })
        d.statut = 'signe'; d.signeLe = today; d.signePar = nom
        const now = new Date(Date.now() + 3600e3).toISOString().slice(0, 16)
        const msgs = crm.messages && typeof crm.messages === 'object' ? crm.messages : { items: [] }
        crm.messages = { ...msgs, items: [{ id: 'client:devis-accepte-' + d.id, source: 'client', de: client.nom, sujet: 'A accepté le devis ' + d.numero + ' en ligne : émettre la facture d’acompte',
          apercu: 'Accepté par ' + nom + ' le ' + today.split('-').reverse().join('/') + '.', date: now, lien: '', clientId: client.id, vu: false }, ...(msgs.items || [])].slice(0, 60) }
        log(`a accepté en ligne le devis ${d.numero} (${nom})`)
      } else if (op === 'action') {
        const action = projet.actions.find(a => a.id === body.actionId)
        if (!action || action.pour !== 'client') return res.status(403).json({ error: 'Action non modifiable' })
        action.fait = body.fait === true
        action.faitLe = action.fait ? today : ''
        log(`a ${action.fait ? 'terminé' : 'rouvert'} « ${action.label} »`)
        const faites = projet.actions.filter(a => a.pour === 'client' && a.fait).length
        const total = projet.actions.filter(a => a.pour === 'client').length
        if (action.fait) prevenir('action-' + projet.id + '-' + today, 'A avancé dans son espace · ' + projet.nom,
          'Dernière action faite : « ' + action.label + ' ». ' + faites + ' sur ' + total + ' de ses actions sont faites.')
      } else if (op === 'brief') {
        const rep = body.reponses && typeof body.reponses === 'object' ? body.reponses : {}
        projet.brief = projet.brief.map(b => typeof rep[b.id] === 'string' ? { ...b, r: rep[b.id] } : b)
        log('a mis à jour son brief')
        const remplies = projet.brief.filter(b => String(b.r || '').trim())
        // Questionnaire complet : l'action « Remplir le questionnaire » se coche toute seule.
        if (projet.brief.length && remplies.length === projet.brief.length) projet.actions.forEach(a => {
          if (a.pour === 'client' && !a.fait && /questionnaire/i.test(a.label)) { a.fait = true; a.faitLe = today }
        })
        prevenir('brief-' + projet.id + '-' + today, 'A répondu au questionnaire · ' + projet.nom,
          remplies.length + ' réponse' + (remplies.length > 1 ? 's' : '') + ' sur ' + projet.brief.length + '. ' + remplies.slice(0, 2).map(b => b.q + ' → ' + String(b.r).slice(0, 140)).join(' · '))
      } else if (op === 'lecon') {
        const l = body.lecon && typeof body.lecon === 'object' ? body.lecon : {}
        const existing = l.id && projet.lecons.find(x => x.id === l.id)
        const fields = { titre: l.titre, objectif: l.objectif, points: l.points, video: l.video, statut: l.statut === 'a_valider' ? 'a_valider' : 'brouillon' }
        if (existing) {
          if (existing.statut === 'validee') return res.status(403).json({ error: 'Leçon déjà validée' })
          Object.assign(existing, fields)
        } else projet.lecons.push({ ...fields })
        log(`a ${existing ? 'modifié' : 'ajouté'} la leçon « ${String(l.titre || '').slice(0, 80)} »`)
        prevenir('lecon-' + projet.id + '-' + today, (fields.statut === 'a_valider' ? 'Leçon à relire · ' : 'A travaillé une leçon · ') + projet.nom, '« ' + String(l.titre || '').slice(0, 120) + ' »')
      } else if (op === 'question') {
        const texte = String(body.texte || '').trim()
        if (!texte) return res.status(400).json({ error: 'Question vide' })
        projet.questions.push({ date: today, texte: texte.slice(0, 4000) })
        // Prévient Amely dans ses Messages du QG (Alfred le voit aussi).
        const now = new Date(Date.now() + 3600e3).toISOString().slice(0, 16)
        const msgs = crm.messages && typeof crm.messages === 'object' ? crm.messages : { items: [] }
        crm.messages = { ...msgs, items: [{ id: 'client:espace-' + client.id + '-' + Date.now(), source: 'client', de: client.nom, sujet: 'Message dans son espace · ' + projet.nom,
          apercu: texte.slice(0, 200), date: now, lien: '', clientId: client.id, vu: false }, ...(msgs.items || [])].slice(0, 60) }
        log('a écrit un message')
      } else if (op === 'document') {
        // Le client dépose un fichier (PDF ou image, 3 Mo max) dans le projet.
        if (projet.documents.filter(d => d.par === 'client').length >= 30) return res.status(400).json({ error: 'Trop de documents déposés : demande à ta consultante de faire du tri.' })
        const { storeAttachment } = require('../server/gestoria-attachments.cjs')
        const f = body.fichier && typeof body.fichier === 'object' ? body.fichier : {}
        const stored = await storeAttachment(blob, { name: f.name, mime: f.mime, base64: f.base64 })
        if (!stored || stored.mime === 'text/csv') return res.status(400).json({ error: 'Choisis un PDF, JPEG, PNG ou WebP de 3 Mo maximum.' })
        projet.documents.unshift({ label: String(body.label || stored.name).trim().slice(0, 120), fileId: stored.id, mime: stored.mime, par: 'client', date: today })
        const now = new Date(Date.now() + 3600e3).toISOString().slice(0, 16)
        const msgs = crm.messages && typeof crm.messages === 'object' ? crm.messages : { items: [] }
        crm.messages = { ...msgs, items: [{ id: 'client:espace-doc-' + client.id + '-' + Date.now(), source: 'client', de: client.nom, sujet: 'Document déposé dans son espace · ' + projet.nom,
          apercu: stored.name, date: now, lien: '', clientId: client.id, vu: false }, ...(msgs.items || [])].slice(0, 60) }
        log(`a déposé le document « ${stored.name.slice(0, 80)} »`)
      } else if (op === 'creneau') {
        const c = projet.creneaux.find(x => x.id === body.creneauId)
        if (!c) return res.status(404).json({ error: 'Créneau introuvable' })
        // Un seul créneau réservé par intitulé : réserver l'un libère les autres horaires de la même visio.
        const reserve = body.reserve !== false
        projet.creneaux = projet.creneaux.map(x => x.titre === c.titre ? { ...x, reserve: reserve && x.id === c.id } : x)
        log(`a ${reserve ? 'réservé' : 'libéré'} le créneau « ${c.titre} » (${c.date})`)
      } else if (op === 'reserver_visio') {
        const date = String(body.date || '')
        if (projet.visiosVendues && projet.visios.length >= projet.visiosVendues) return res.status(403).json({ error: 'Toutes les visios prévues sont déjà réservées. Écris à ta consultante pour en ajouter.' })
        if (projet.prochainRdv && projet.prochainRdv.slice(0, 16) > new Date(Date.now() + 3600e3).toISOString().slice(0, 16) && projet.visios.includes(projet.prochainRdv.slice(0, 16))) return res.status(403).json({ error: 'Tu as déjà une visio réservée. Elle doit avoir lieu avant d’en réserver une autre.' })
        if (semaineDejaPrise(crm, projet, date)) return res.status(403).json({ error: 'Tu as déjà une visio cette semaine-là. Choisis un créneau dans une autre semaine.' })
        const { disponibilites } = module.exports.disposForTests || require('../server/dispos.cjs')
        let libres
        try { libres = await disponibilites(crm, projet.dureeVisio) } catch { return res.status(503).json({ error: 'Réservation impossible pour le moment. Réessaie dans quelques minutes.' }) }
        if (!libres.includes(date)) return res.status(409).json({ error: 'Ce créneau vient d’être pris. Choisis-en un autre.' })
        projet.prochainRdv = date
        projet.visios = [...projet.visios, date]
        const fin = new Date(Date.parse(date + ':00Z') + projet.dureeVisio * 60000).toISOString().slice(0, 16)
        crm.agenda = { ...crm.agenda, importes: [...(crm.agenda.importes || []), { id: 'visio-' + projet.id + '-' + date, source: 'Le QG', titre: 'Visio ' + client.nom + ' · ' + projet.nom, debut: date, fin, lieu: projet.lienVisio || '' }] }
        const msgs = crm.messages && typeof crm.messages === 'object' ? crm.messages : { items: [] }
        const quand = new Date(date + ':00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) + ' à ' + date.slice(11, 16).replace(':', ' h ')
        crm.messages = { ...msgs, items: [{ id: 'client:visio-' + projet.id + '-' + date, source: 'client', de: client.nom, sujet: 'A réservé une visio le ' + quand,
          apercu: projet.nom + (projet.visiosVendues ? ' · visio ' + projet.visios.length + ' sur ' + projet.visiosVendues : '') + (projet.lienVisio ? '' : ' · ajoute le lien de visio dans le projet'), date: new Date(Date.now() + 3600e3).toISOString().slice(0, 16), lien: '', clientId: client.id, vu: false }, ...(msgs.items || [])].slice(0, 60) }
        log(`a réservé une visio le ${date.replace('T', ' à ')}`)
      } else return res.status(400).json({ error: 'Opération inconnue' })
      crm = cleanCrm(crm)
      try { await writeCrm(blob, crm, revision) }
      catch { return res.status(409).json({ error: 'Modification en cours ailleurs, recharge la page.' }) }
    }
    return res.status(200).json(view(crm, client, await loadEntries(blob)))
  } catch {
    return res.status(503).json({ error: 'Espace momentanément indisponible' })
  }
}
