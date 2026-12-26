// Clients, projets, espaces clients et prospection.
// Fichier privé séparé du dossier fiscal (workspace.json), pour ne jamais toucher à sa structure.
const crypto = require('crypto')
const { readVersionedBlob } = require('./private-blob.cjs')

const CRM_PATH = 'mi-gestoria/crm/v1/crm.json'

const str = (v, max = 200) => typeof v === 'string' ? v.slice(0, max) : ''
const id = v => typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : null
const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''
const cents = v => Number.isSafeInteger(v) && Math.abs(v) <= 1e10 ? v : 0
const oneOf = (v, list, fallback) => list.includes(v) ? v : fallback
const fichier = v => typeof v === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v) ? v : ''
const url = v => { const s = str(v, 600).trim(); return /^https:\/\//i.test(s) ? s : '' }
const token = v => typeof v === 'string' && /^[A-Za-z0-9_-]{32}$/.test(v) ? v : null

// Adresses iCal acceptées : Google Agenda, Outlook et iCloud, en https uniquement (pas d'autre site appelé par le serveur).
const icalUrl = v => {
  try {
    const u = new URL(str(v, 1000).trim().replace(/^webcal:/i, 'https:'))
    const ok = u.protocol === 'https:' && (u.hostname === 'calendar.google.com' || u.hostname === 'outlook.live.com' ||
      u.hostname === 'outlook.office365.com' || /^p\d+-caldav\.icloud\.com$/.test(u.hostname))
    return ok ? u.href : ''
  } catch { return '' }
}
const newId = prefix => prefix + '_' + crypto.randomBytes(6).toString('hex')
const newToken = () => crypto.randomBytes(24).toString('base64url')

const CLIENT_STATUS = ['actif', 'pause', 'termine', 'archive']
const PROJECT_STATUS = ['a_demarrer', 'en_cours', 'suivi', 'en_pause', 'livre']
const PROSPECT_STATUS = ['nouveau', 'contacte', 'rdv', 'devis', 'gagne', 'perdu']
const CANAUX = ['instagram', 'linkedin', 'indeed', 'site']
const CANAL_STATUS = ['a_creer', 'en_cours', 'actif']
const DEVIS_STATUS = ['brouillon', 'envoye', 'signe', 'refuse']

// Relevé LiveMentor : dernier montant exact lu sur le tableau de facturation + apprenants actifs.
function cleanLivementor(l) {
  l = l && typeof l === 'object' ? l : {}
  const r = l.releve && typeof l.releve === 'object' ? l.releve : null
  return {
    tarifMoisCents: cents(l.tarifMoisCents) || 6510,
    releve: r && date(r.date) ? { date: date(r.date), montantCents: cents(r.montantCents), actifs: Math.max(0, Math.min(500, Math.round(Number(r.actifs) || 0))),
      apprenants: (Array.isArray(r.apprenants) ? r.apprenants : []).slice(0, 100).map(a => ({ nom: str(a.nom, 80), montantCents: cents(a.montantCents), jours: Math.max(0, Math.min(31, Math.round(Number(a.jours) || 0))) })) } : null,
    // Mois terminé pas encore facturé, tel que LiveMentor l'affiche (« période terminée, envoie ta facture »).
    aFacturer: l.aFacturer && /^\d{4}-\d{2}$/.test(String(l.aFacturer.mois || '')) && cents(l.aFacturer.montantCents) > 0
      ? { mois: String(l.aFacturer.mois), montantCents: cents(l.aFacturer.montantCents) } : null,
  }
}

function cleanClient(c) {
  return {
    id: id(c.id) || newId('cli'), nom: str(c.nom, 120).trim() || 'Sans nom', contact: str(c.contact, 120),
    type: oneOf(c.type, ['entreprise', 'particulier'], 'entreprise'), pays: str(c.pays, 40), canal: str(c.canal, 40),
    statut: oneOf(c.statut, CLIENT_STATUS, 'actif'), tarifJourCents: cents(c.tarifJourCents), email: str(c.email, 160),
    raisonSociale: str(c.raisonSociale, 160), nif: str(c.nif, 40), adresse: str(c.adresse, 400), notes: str(c.notes, 2000),
    // Coordonnées de facturation détaillées (elles priment sur « adresse », gardée pour les anciennes fiches).
    rue: str(c.rue, 200), codePostal: str(c.codePostal, 20), ville: str(c.ville, 80), rcs: str(c.rcs, 60),
    regimeDefaut: oneOf(c.regimeDefaut, ['', 'es21', 'eu', 'other'], ''),
    irpfDefaut: c.irpfDefaut === '' || c.irpfDefaut === undefined || c.irpfDefaut === null ? '' : String(Math.min(Math.max(Math.round(Number(c.irpfDefaut) || 0), 0), 21)),
    source: oneOf(c.source, ['', 'direct', 'malt', 'livementor'], ''), portalToken: token(c.portalToken) || newToken(),
    createdAt: date(c.createdAt) || new Date().toISOString().slice(0, 10),
    // Chiffres de suivi propres au client (ex. LiveMentor : jauge, apprenants actifs), avec leur date.
    indicateurs: (Array.isArray(c.indicateurs) ? c.indicateurs : []).slice(0, 12).filter(x => x && str(x.label).trim()).map(x => ({
      id: id(x.id) || newId('ind'), label: str(x.label, 80).trim(), valeur: str(x.valeur, 60).trim(), date: date(x.date), note: str(x.note, 300),
    })),
  }
}

function cleanProject(p) {
  return {
    id: id(p.id) || newId('prj'), clientId: id(p.clientId) || '', nom: str(p.nom, 120).trim() || 'Projet',
    statut: oneOf(p.statut, PROJECT_STATUS, 'en_cours'), etape: str(p.etape, 120), montantCents: cents(p.montantCents),
    echeance: date(p.echeance), messageClient: str(p.messageClient, 1500), visibleClient: p.visibleClient !== false,
    notes: str(p.notes, 20000), prochainRdv: str(p.prochainRdv, 30), rythme: str(p.rythme, 400),
    actions: (Array.isArray(p.actions) ? p.actions : []).slice(0, 120).filter(a => a && str(a.label).trim()).map(a => ({
      id: id(a.id) || newId('act'), label: str(a.label, 200).trim(), detail: str(a.detail, 1500), groupe: str(a.groupe, 40),
      pour: oneOf(a.pour, ['client', 'amely'], 'client'), fait: a.fait === true, faitLe: date(a.faitLe),
    })),
    // Plan par étapes et notes partagées : visibles dans l'espace du client.
    plan: (Array.isArray(p.plan) ? p.plan : []).slice(0, 20).filter(e => e && (str(e.titre).trim() || str(e.periode).trim())).map(e => ({
      id: id(e.id) || newId('etp'), periode: str(e.periode, 80), titre: str(e.titre, 140), amely: str(e.amely, 800), client: str(e.client, 800),
    })),
    notesPartagees: (Array.isArray(p.notesPartagees) ? p.notesPartagees : []).slice(0, 80).filter(n => n && str(n.texte).trim()).map(n => ({
      id: id(n.id) || newId('not'), date: str(n.date, 30), titre: str(n.titre, 200), texte: str(n.texte, 12000),
    })),
    // Documents partagés : un lien https, ou un fichier déposé (par Amely ou par le client) dans le stockage privé.
    documents: (Array.isArray(p.documents) ? p.documents : []).slice(0, 60).filter(d => d && (url(d.url) || fichier(d.fileId))).map(d => ({
      id: id(d.id) || newId('doc'), label: str(d.label, 120).trim() || 'Document', url: fichier(d.fileId) ? '' : url(d.url),
      fileId: fichier(d.fileId), mime: fichier(d.fileId) ? str(d.mime, 40) : '', par: oneOf(d.par, ['amely', 'client'], 'amely'), date: date(d.date),
    })),
    // Espace partagé : type de projet (une formation ajoute le brief et les leçons), brief, leçons, questions, créneaux de visio.
    type: oneOf(p.type, ['standard', 'formation', 'accompagnement'], 'standard'),
    // Visios : nombre vendu au devis, durée d'un rendez-vous, lien de visio, visios déjà réservées par la cliente.
    visiosVendues: Math.max(0, Math.min(60, Math.round(Number(p.visiosVendues) || 0))), dureeVisio: [30, 45, 60, 90].includes(Number(p.dureeVisio)) ? Number(p.dureeVisio) : 60,
    rythmeVisio: oneOf(p.rythmeVisio, ['', 'semaine'], ''),
    lienVisio: url(p.lienVisio), visios: (Array.isArray(p.visios) ? p.visios : []).slice(-60).map(v => str(v, 16)).filter(v => STAMP.test(v) && v.length === 16),
    brief: (Array.isArray(p.brief) ? p.brief : []).slice(0, 15).filter(b => b && str(b.q).trim()).map(b => ({
      id: id(b.id) || newId('brf'), q: str(b.q, 200).trim(), r: str(b.r, 3000),
    })),
    lecons: (Array.isArray(p.lecons) ? p.lecons : []).slice(0, 60).filter(l => l && str(l.titre).trim()).map(l => ({
      id: id(l.id) || newId('lec'), titre: str(l.titre, 160).trim(), objectif: str(l.objectif, 1500), points: str(l.points, 4000),
      video: url(l.video), statut: oneOf(l.statut, ['brouillon', 'a_valider', 'validee'], 'brouillon'), retour: str(l.retour, 2000),
    })),
    questions: (Array.isArray(p.questions) ? p.questions : []).slice(0, 100).filter(q => q && str(q.texte).trim()).map(q => ({
      id: id(q.id) || newId('qst'), date: str(q.date, 30), texte: str(q.texte, 2000).trim(), reponse: str(q.reponse, 3000), traitee: q.traitee === true,
    })),
    creneaux: (Array.isArray(p.creneaux) ? p.creneaux : []).slice(0, 40).filter(c => c && str(c.titre).trim() && str(c.date).trim()).map(c => ({
      id: id(c.id) || newId('crn'), titre: str(c.titre, 140).trim(), date: str(c.date, 30), lien: url(c.lien), reserve: c.reserve === true,
    })),
    construction: cleanConstruction(p.construction),
  }
}

// Atelier : le carnet de construction d'un outil (cahier, étapes, liens de test). Jamais visible du client.
const ETAPE_ETATS = ['a_faire', 'en_cours', 'a_tester', 'a_corriger', 'validee']
function cleanConstruction(c) {
  if (!c || typeof c !== 'object') return null
  return {
    actif: c.actif === true, demande: str(c.demande, 25), majLe: str(c.majLe, 25), cahierValide: c.cahierValide === true,
    repo: str(c.repo, 120), urlTest: url(c.urlTest), urlProd: url(c.urlProd), cahier: str(c.cahier, 30000), note: str(c.note, 1500),
    etapes: (Array.isArray(c.etapes) ? c.etapes : []).slice(0, 40).filter(e => e && str(e.titre).trim()).map(e => ({
      id: id(e.id) || newId('etc'), titre: str(e.titre, 160).trim(), detail: str(e.detail, 3000), etat: oneOf(e.etat, ETAPE_ETATS, 'a_faire'),
      lienTest: url(e.lienTest), fait: str(e.fait, 3000), aVerifier: str(e.aVerifier, 2000), retour: str(e.retour, 2000), majLe: str(e.majLe, 25),
    })),
  }
}

function cleanProspect(p) {
  return {
    id: id(p.id) || newId('pro'), nom: str(p.nom, 120).trim() || 'Sans nom', entreprise: str(p.entreprise, 120),
    source: str(p.source, 40), statut: oneOf(p.statut, PROSPECT_STATUS, 'nouveau'), valeurCents: cents(p.valeurCents),
    email: str(p.email, 160), lien: url(p.lien), relance: date(p.relance), besoin: str(p.besoin, 1000),
    notes: str(p.notes, 3000), clientId: id(p.clientId) || '', signeLe: date(p.signeLe),
    // Annonces trouvées par l'agent Prospection : Amely trie (ça m'intéresse / pas pour moi) puis contacte ou non.
    origine: oneOf(p.origine, ['moi', 'agent'], 'moi'), decision: oneOf(p.decision, ['', 'interesse', 'refuse', 'plus_tard'], ''),
    raison: str(p.raison, 200), pourquoi: str(p.pourquoi, 600), brouillon: str(p.brouillon, 4000), plateforme: str(p.plateforme, 60),
    publieLe: date(p.publieLe), trouveLe: date(p.trouveLe), decideLe: date(p.decideLe), pertinence: Math.max(0, Math.min(3, Math.round(Number(p.pertinence) || 0))),
  }
}

// Projets / Labo : les projets testés en petit, ceux d'Amely et ceux de ses
// clientes. Privé : jamais dans l'espace d'une cliente (api/gestoria-espace.js
// ne renvoie que des champs choisis un par un, labo n'y figure pas).
// La cliente est optionnelle, et une carte n'est JAMAIS supprimée parce que
// sa cliente a disparu du CRM (contrairement aux projets, devis et
// échéances) : proprietaireNom garde alors le nom à afficher.
// Le QG n'a pas d'IA intégrée : le spécialiste et son angle sont définis dans
// la carte, et c'est Muse qui produit l'analyse sous cet angle, de son côté,
// puis l'écrit ici via l'outil MCP labo_ecrire. Aucune clé API, aucun service payant.
const LABO_ETATS = ['idee', 'en_test', 'termine']
const LABO_PHASE_ETATS = ['a_faire', 'en_cours', 'fait', 'bloque']
// Phases de test dans l'ordre : une seule en cours par projet (la première
// gagne, les autres retombent à faire), pour voir clair d'un coup d'œil.
function cleanLaboPhases(list) {
  let enCours = false
  return (Array.isArray(list) ? list : []).filter(x => x && str(x.titre).trim()).slice(0, 12).map(x => {
    let etat = oneOf(x.etat, LABO_PHASE_ETATS, 'a_faire')
    if (etat === 'en_cours') { if (enCours) etat = 'a_faire'; else enCours = true }
    return { titre: str(x.titre, 160), etat, detail: str(x.detail, 300), preuve: str(x.preuve, 300) }
  })
}
const labId = v => typeof v === 'string' && /^lab[\w-]{1,61}$/.test(v) ? v : null
function cleanLaboCarte(x) {
  x = x && typeof x === 'object' ? x : {}
  const proprietaireType = oneOf(x.proprietaireType, ['amely', 'cliente'], 'amely')
  return {
    id: labId(x.id) || newId('lab'),
    proprietaireType,
    // Une carte d'Amely ne porte pas de cliente ; une carte cliente peut
    // n'avoir que proprietaireNom (cliente pas encore au CRM, ou disparue).
    clientId: proprietaireType === 'cliente' ? id(x.clientId) || '' : '',
    proprietaireNom: str(x.proprietaireNom, 120),
    titre: str(x.titre, 200), reve: str(x.reve, 2000),
    etat: oneOf(x.etat, LABO_ETATS, 'idee'),
    specialiste: str(x.specialiste, 300), specialisteAngle: str(x.specialisteAngle, 1000),
    hypothese: str(x.hypothese, 2000), analyse: str(x.analyse, 12000),
    plusPetitTest: str(x.plusPetitTest, 2000), reussiSi: str(x.reussiSi, 1000),
    coutTemps: str(x.coutTemps, 300), coutArgent: str(x.coutArgent, 300),
    dateDecision: date(x.dateDecision), decisionQuand: str(x.decisionQuand, 300),
    phases: cleanLaboPhases(x.phases),
    preuves: (Array.isArray(x.preuves) ? x.preuves : []).filter(p => p && str(p.texte).trim()).slice(0, 40)
      .map(p => ({ date: date(p.date), texte: str(p.texte, 1000) })),
    verdict: str(x.verdict, 2000),
    creeLe: str(x.creeLe, 25) || new Date().toISOString().slice(0, 10), majLe: str(x.majLe, 25),
  }
}
function cleanLabo(list) {
  const out = []
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || typeof x !== 'object') continue
    const carte = cleanLaboCarte(x)
    if (!out.some(c => c.id === carte.id)) out.push(carte)
  }
  return out.slice(0, 60)
}

// Stats réseaux : relevés datés des statistiques Instagram, un par compte et
// par date, déposés par Muse via l'outil MCP reseaux_releve et relus par
// reseaux_lire. Affichés dans Communication > Instagram > Stats réseaux.
// Privé : jamais dans l'espace d'une cliente. Les chiffres sont ceux lus sur
// Instagram au moment du relevé ; un champ absent reste null (pas de donnée),
// jamais 0 inventé.
const RESEAUX_COMPTES = ['rangetonbizz', 'amely_a_majorque']
const RESEAUX_LIBELLES = { rangetonbizz: 'Range Ton Biz', amely_a_majorque: 'Amely à Majorque' }
const metrique = v => v === null || v === undefined || v === '' ? null
  : Number.isFinite(Number(v)) ? Math.max(0, Math.min(1e9, Math.round(Number(v)))) : null
function cleanReseauReleve(x) {
  x = x && typeof x === 'object' ? x : {}
  return {
    id: id(x.id) || newId('res'),
    compte: oneOf(x.compte, RESEAUX_COMPTES, RESEAUX_COMPTES[0]),
    date: date(x.date),
    periodeDebut: date(x.periodeDebut), periodeFin: date(x.periodeFin),
    abonnes: metrique(x.abonnes), vues: metrique(x.vues), spectateurs: metrique(x.spectateurs),
    interactions: metrique(x.interactions), visitesProfil: metrique(x.visitesProfil),
    clicsBio: metrique(x.clicsBio), netAbonnes: metrique(x.netAbonnes),
    publies: {
      posts: metrique(x.publies && x.publies.posts), reels: metrique(x.publies && x.publies.reels),
      stories: metrique(x.publies && x.publies.stories),
    },
    meilleurs: (Array.isArray(x.meilleurs) ? x.meilleurs : []).filter(m => m && str(m.titre).trim()).slice(0, 10)
      .map(m => ({ titre: str(m.titre, 300), lien: url(m.lien), vues: metrique(m.vues), likes: metrique(m.likes),
        commentaires: metrique(m.commentaires), reposts: metrique(m.reposts) })),
    note: str(x.note, 2000),
    deposeLe: str(x.deposeLe, 25),
  }
}
function cleanReseaux(list) {
  const out = []
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || typeof x !== 'object') continue
    const releve = cleanReseauReleve(x)
    if (!releve.date) continue
    // Un seul relevé par compte et par date : un redépôt remplace l'ancien.
    if (!out.some(r => r.compte === releve.compte && r.date === releve.date)) out.push(releve)
  }
  // Du plus récent au plus ancien, historique borné.
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 120)
}

// Messages pro relevés dans les boîtes mail (LiveMentor, Malt, clients) : un aperçu, jamais le contenu complet.
const MSG_SOURCES = ['livementor', 'malt', 'client', 'autre']
function cleanMessages(m) {
  m = m && typeof m === 'object' ? m : {}
  const items = (Array.isArray(m.items) ? m.items : []).filter(x => x && str(x.sujet).trim()).slice(0, 200).map(x => ({
    id: str(x.id, 200) || newId('msg'), source: oneOf(x.source, MSG_SOURCES, 'autre'), de: str(x.de, 120), sujet: str(x.sujet, 200),
    apercu: str(x.apercu, 400), date: str(x.date, 25).match(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/) ? str(x.date, 25) : '',
    lien: /^https:\/\//.test(str(x.lien)) ? str(x.lien, 500) : '', clientId: id(x.clientId) || '', vu: x.vu === true,
  }))
  return { majLe: str(m.majLe, 25), items }
}

// Accueil : tâches de la matrice d'Eisenhower, Alfred (majordome) et état des agents.
const QUADRANTS = ['faire', 'planifier', 'deleguer', 'plus_tard']
function cleanTaches(t) {
  return (Array.isArray(t) ? t : []).filter(x => x && str(x.titre).trim()).slice(-1000).map(x => ({
    id: id(x.id) || newId('tac'), titre: str(x.titre, 200).trim(), detail: str(x.detail, 1500), quadrant: oneOf(x.quadrant, QUADRANTS, 'planifier'),
    echeance: date(x.echeance), fait: x.fait === true, faitLe: date(x.faitLe), source: oneOf(x.source, ['moi', 'alfred'], 'moi'),
    domaine: str(x.domaine, 30), clientId: id(x.clientId) || '', note: str(x.note, 1000).trim(), creeLe: date(x.creeLe) || new Date().toISOString().slice(0, 10),
  })).filter(x => !x.fait || !x.faitLe || x.faitLe >= new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10))
}
function cleanAlfred(a) {
  a = a && typeof a === 'object' ? a : {}
  // Jusqu'à 2 000 éléments : au-delà de 200, les plus anciens « C'est fait » étaient oubliés et les éléments revenaient.
  const map = (o, f, n = 5000) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).slice(-n).filter(([k]) => k.length <= 260 && !/[\u0000-\u001f]/.test(k)).map(([k, v]) => [k, f(v)]).filter(([, v]) => v))
  return {
    priorite: str(a.priorite, 300), brief: str(a.brief, 3000), rapport: str(a.rapport, 6000), majLe: str(a.majLe, 25),
    cartes: Object.fromEntries(['clients', 'atelier', 'messages', 'compta', 'developper', 'livementor', 'perso'].map(k => [k, str(a.cartes && a.cartes[k], 600)]).filter(([, v]) => v)),
    inbox: (Array.isArray(a.inbox) ? a.inbox : []).filter(x => x && (str(x.texte).trim() || fichier(x.fichier?.id))).slice(-100).map(x => ({
      id: id(x.id) || newId('inb'), date: str(x.date, 25), texte: str(x.texte, 3000).trim(), traite: x.traite === true, resultat: str(x.resultat, 500),
      // Annotation posée sur un élément de la journée : Alfred sait de quoi elle parle.
      ...(str(x.sur?.titre).trim() && { sur: { id: str(x.sur.id, 120), titre: str(x.sur.titre, 200) } }),
      ...(fichier(x.fichier?.id) && { fichier: { id: x.fichier.id, nom: str(x.fichier.nom, 160) || 'document', mime: oneOf(x.fichier.mime, ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'], 'image/png') } }),
    })),
    // Ce qu'Alfred apprend d'Amely au fil du temps (habitudes, préférences, façons de ranger). Elle peut tout voir et retirer.
    profil: (Array.isArray(a.profil) ? a.profil : []).filter(x => x && str(x.texte).trim()).slice(-80).map(x => ({ id: id(x.id) || newId('apr'), texte: str(x.texte, 300).trim(), le: date(x.le) })),
    // Éléments automatiques déplacés ou écartés depuis l'accueil.
    deplaces: map(a.deplaces, v => oneOf(v, QUADRANTS, '')),
    // Rangements corrigés par Amely (élément → client ou pilier) : ils priment sur le classement automatique.
    ranges: map(a.ranges, v => /^(c:[\w-]{1,40}|compta|developper|communication|divers)$/.test(String(v)) ? String(v) : ''),
    ecartes: map(a.ecartes, v => date(v)),
    // Notes d'Amely posées sur un élément automatique (relance de devis, facture…), affichées sous l'élément.
    notes: map(a.notes, v => str(v, 1000).trim(), 300),
    // Éléments automatiques repoussés : cachés jusqu'à la date indiquée.
    reportes: map(a.reportes, v => date(v)),
    // Priorités du jour cochées « C'est fait » dans l'encart d'Alfred.
    prioFaites: (Array.isArray(a.prioFaites) ? a.prioFaites : []).filter(x => x && str(x.texte).trim()).slice(-500).map(x => ({ texte: str(x.texte, 300), le: date(x.le) })),
    // « Repousser à demain » depuis l'encart D'abord : la priorité disparaît jusqu'à la date « au ».
    prioReportees: (Array.isArray(a.prioReportees) ? a.prioReportees : []).filter(x => x && str(x.texte).trim()).slice(-500).map(x => ({ texte: str(x.texte, 300), le: date(x.le), au: date(x.au) })),
  }
}
const AGENT_KEYS = ['alfred', 'courrier', 'clients', 'commercial', 'communication', 'compta', 'plateformes', 'atelier']
// Propositions des agents : une action prête qu'Amely valide d'un clic (publiée alors dans l'espace du client).
const PROP_TYPES = ['reponse_question', 'compte_rendu', 'message_client', 'creneaux', 'actions', 'etapes']
function cleanPayload(type, x) {
  x = x && typeof x === 'object' ? x : {}
  if (type === 'reponse_question') return { questionId: id(x.questionId) || '', texte: str(x.texte, 3000) }
  if (type === 'compte_rendu') return { titre: str(x.titre, 200), texte: str(x.texte, 12000), date: str(x.date, 30) }
  if (type === 'message_client') return { texte: str(x.texte, 1500) }
  if (type === 'creneaux') return { titre: str(x.titre, 140), lien: url(x.lien), dates: (Array.isArray(x.dates) ? x.dates : []).slice(0, 6).map(v => str(v, 30)).filter(Boolean) }
  if (type === 'actions') return { actions: (Array.isArray(x.actions) ? x.actions : []).slice(0, 20).filter(a => a && str(a.label).trim()).map(a => ({ label: str(a.label, 200).trim(), detail: str(a.detail, 1500), pour: oneOf(a.pour, ['client', 'amely'], 'client') })) }
  if (type === 'etapes') return { plan: (Array.isArray(x.plan) ? x.plan : []).slice(0, 20).filter(e => e && str(e.titre).trim()).map(e => ({ periode: str(e.periode, 80), titre: str(e.titre, 140), amely: str(e.amely, 800), client: str(e.client, 800) })) }
  return {}
}
function cleanPropositions(list, projetIds) {
  return (Array.isArray(list) ? list : []).filter(x => x && PROP_TYPES.includes(x.type) && projetIds.has(x.projetId)).slice(0, 500).map(x => ({
    id: id(x.id) || newId('prp'), agent: oneOf(x.agent, AGENT_KEYS, 'clients'), type: x.type, clientId: str(x.clientId, 64), projetId: x.projetId,
    titre: str(x.titre, 200), payload: cleanPayload(x.type, x.payload), statut: oneOf(x.statut, ['a_valider', 'validee', 'refusee'], 'a_valider'),
    creeLe: str(x.creeLe, 25), traiteLe: str(x.traiteLe, 25),
  }))
}

function cleanAgents(g) {
  g = g && typeof g === 'object' ? g : {}
  return Object.fromEntries(AGENT_KEYS.filter(k => g[k] && typeof g[k] === 'object').map(k => [k, {
    majLe: str(g[k].majLe, 25), resume: str(g[k].resume, 600), attente: str(g[k].attente, 400),
  }]))
}

function cleanCanaux(raw) {
  const d = raw && typeof raw === 'object' ? raw : {}
  return Object.fromEntries(CANAUX.map(key => {
    const c = d[key] && typeof d[key] === 'object' ? d[key] : {}
    return [key, { statut: oneOf(c.statut, CANAL_STATUS, 'a_creer'), lien: url(c.lien), action: str(c.action, 200),
      date: date(c.date), notes: str(c.notes, 3000) }]
  }))
}

function cleanDevis(d) {
  return {
    id: id(d.id) || newId('dev'), clientId: id(d.clientId) || '', projetId: id(d.projetId) || '',
    numero: str(d.numero, 40).trim(), date: date(d.date), validite: date(d.validite),
    statut: oneOf(d.statut, DEVIS_STATUS, 'brouillon'), signeLe: date(d.signeLe),
    signePar: str(d.signePar, 120), lienPaiement: url(d.lienPaiement),
    regime: oneOf(d.regime, ['es21', 'eu', 'other'], 'es21'), irpf: Math.min(Math.max(Number(d.irpf) || 0, 0), 50),
    intro: str(d.intro, 1500), perimetre: (Array.isArray(d.perimetre) ? d.perimetre : []).slice(0, 30).map(x => str(x, 300).trim()).filter(Boolean),
    note: str(d.note, 800), outils: str(d.outils, 800),
    lignes: (Array.isArray(d.lignes) ? d.lignes : []).slice(0, 30).map(l => ({
      description: str(l && l.description, 200), quantite: Math.max(0, Math.min(Number(l && l.quantite) || 0, 100000)), prixCents: cents(l && l.prixCents),
    })).filter(l => l.description.trim()),
  }
}

function cleanEcheance(e) {
  return {
    id: id(e.id) || newId('ech'), clientId: id(e.clientId) || '', label: str(e.label, 200).trim() || 'Échéance',
    date: date(e.date), montantCents: cents(e.montantCents), factureId: id(e.factureId) || '', devisId: id(e.devisId) || '',
  }
}

const STAMP = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/
function cleanImporte(x) {
  if (!x || typeof x !== 'object') return null
  const debut = str(x.debut, 16), fin = str(x.fin, 16), titre = str(x.titre, 200).trim()
  if (!STAMP.test(debut) || !titre) return null
  return { id: str(x.id, 160) || debut + '-' + titre.slice(0, 40), source: str(x.source, 60).trim() || 'Agenda entreprise', titre,
    debut, fin: STAMP.test(fin) ? fin : '', journee: debut.length === 10, lieu: str(x.lieu, 200) }
}

// Mes blocs de travail : c'est Amely qui les fixe (jours, heures, pilier) ; Alfred ne fait que les remplir.
const PILIERS = ['clients', 'compta', 'developper', 'communication', 'perso']
function cleanOrganisation(o) {
  const hm = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || '')) ? String(v) : ''
  return { blocs: (Array.isArray(o?.blocs) ? o.blocs : []).slice(0, 60).map(b => ({
    id: id(b?.id) || newId('blc'), jours: [...new Set((Array.isArray(b?.jours) ? b.jours : []).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))].sort(),
    debut: hm(b?.debut), fin: hm(b?.fin), pilier: oneOf(b?.pilier, PILIERS, 'clients'),
    // Bloc d'un jour précis (sinon : chaque semaine, les jours cochés), client de la session et actions à mener avec leur temps estimé.
    date: date(b?.date), clientId: id(b?.clientId) || '',
    actions: (Array.isArray(b?.actions) ? b.actions : []).filter(a => a && str(a.texte).trim()).slice(0, 20).map(a => ({
      id: id(a.id) || newId('bla'), texte: str(a.texte, 200).trim(), minutes: Math.max(0, Math.min(600, Math.round(Number(a.minutes) || 0))), fait: a.fait === true })),
  })).filter(b => (b.jours.length || b.date) && b.debut && b.fin && b.debut < b.fin) }
}

// Synthèse mails et messageries du matin : Gmail/Proton/LiveMentor ne sont pas branchés au QG, Muse les
// lit de son côté et dépose ici le tri (à répondre / à trier / à jeter), daté.
// Chaque mail porte une synthèse (2-4 phrases) et un verdict pour qu'Amely
// sache si elle peut traiter depuis le QG ou doit ouvrir sa boîte.
// Compatibilité : l'ancienne catégorie « info » est rangée en « à jeter »,
// et l'ancien résumé d'une ligne « apercu » reste accepté et affiché.

// Identité stable d'un mail (12 déc. 2026 : des mails déjà cliqués
// réapparaissaient). Un redépôt de synthèse créait un nouvel id interne,
// et sans messageId (Proton, LiveMentor) le lien avec l'action demandée
// était perdu. Règle unique, serveur et affichage : même id interne, ou
// même boîte + messageId quand les deux existent (deux messageId
// différents = deux mails différents, même à objet identique), sinon
// même boîte + expéditeur + objet normalisés.
const normMail = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/["'«»]/g, '').replace(/\s+/g, ' ').trim()
function memeMail(a, m) {
  if (!a || !m) return false
  if (a.mailId && a.mailId === m.id) return true
  if (a.id && m.id && a.id === m.id && !a.action) return true
  if ((a.boite || 'gmail') !== (m.boite || 'gmail')) return false
  if (a.messageId && m.messageId) return a.messageId === m.messageId
  return !!normMail(m.sujet) && normMail(a.sujet) === normMail(m.sujet) && normMail(a.de) === normMail(m.de)
}
// Un mail dont l'action supprimer/désabonner/archiver est terminée ne
// revient jamais, même si un passage redépose le même message_id.
const mailTraite = (actions, m) => (actions || []).some(a => a.statut === 'termine' && a.action !== 'annoter' && memeMail(a, m))
function mailsPropres(items, actions) {
  const out = []
  for (const m of items || []) if (!mailTraite(actions, m) && !out.some(x => memeMail(x, m))) out.push(m)
  return out
}

function cleanMailsSynthese(m) {
  m = m && typeof m === 'object' ? m : {}
  return {
    majLe: str(m.majLe, 25),
    items: (Array.isArray(m.items) ? m.items : []).filter(x => x && str(x.sujet).trim()).slice(0, 60).map(x => ({
      id: str(x.id, 120) || newId('mail'), boite: oneOf(x.boite, ['gmail', 'proton', 'livementor'], 'gmail'),
      de: str(x.de, 120), sujet: str(x.sujet, 200).trim(), apercu: str(x.apercu, 400),
      // Synthèse du mail (ce qu'il dit, ce qui est demandé, échéance) et
      // verdict : traiter_ici = tout est dans la synthèse, décision depuis
      // le QG ; a_lire = il faut ouvrir le mail (raison dans la synthèse).
      synthese: str(x.synthese, 1200).trim(),
      // Brouillon de réponse préparé par Muse (messagerie LiveMentor) :
      // Amely le valide ou l'ajuste en session de travail, jamais d'envoi sans elle.
      brouillonReponse: str(x.brouillonReponse, 2000).trim(),
      verdict: oneOf(x.verdict, ['traiter_ici', 'a_lire'], ''),
      // Lien direct vers le mail ou l'action (questionnaire…), https only.
      lien: url(x.lien),
      echeance: date(x.echeance),
      categorie: oneOf(x.categorie === 'info' ? 'a_jeter' : x.categorie, ['a_repondre', 'a_trier', 'a_jeter'], 'a_trier'),
      domaine: oneOf(x.domaine, ['clients', 'developper', 'compta', 'communication', 'perso'], 'clients'),
      date: str(x.date, 25),
      // Identifiant du message dans Gmail/Proton, déposé par Muse : permet
      // de supprimer le bon mail quand Amely clique « Supprimer » dans le QG.
      messageId: str(x.messageId, 200),
    })),
  }
}

// Actions mails demandées par Amely dans le QG (boutons « Supprimer »,
// « Se désabonner », « C'est traité · archiver », et champ « Annoter… ») :
// le QG n'a pas d'accès direct Gmail/Proton, donc la demande attend ici,
// Muse la lit (mails_actions_lire), l'exécute à son prochain passage
// (corbeille, désabonnement + corbeille, archivage, ou interprétation de
// l'annotation : rappel, tâche datée, échéance…), puis marque l'action
// terminée (mails_actions_terminer). Rien n'est prétendu fait côté QG tant
// que Muse ne l'a pas fait. Une annotation terminée reste affichée sous le
// mail avec son résultat ; elle ne retire pas le mail de la synthèse.
// Compatibilité : les anciennes actions déjà en file restent valables.
function cleanMailsActions(list) {
  return (Array.isArray(list) ? list : []).filter(x => x && str(x.sujet).trim()
    && (x.action !== 'annoter' || str(x.annotation).trim())).slice(-500).map(x => ({
    id: str(x.id, 120) || newId('mact'),
    action: oneOf(x.action, ['supprimer', 'desabonner', 'archiver', 'annoter'], 'supprimer'),
    statut: oneOf(x.statut, ['en_attente', 'termine', 'echec', 'annule'], 'en_attente'),
    mailId: str(x.mailId, 120), boite: oneOf(x.boite, ['gmail', 'proton', 'livementor'], 'gmail'),
    messageId: str(x.messageId, 200), de: str(x.de, 120), sujet: str(x.sujet, 200).trim(),
    // Texte libre d'Amely pour le type annoter (« rappeler le 20 »…).
    annotation: str(x.annotation, 500).trim(),
    demandeLe: str(x.demandeLe, 25), termineLe: str(x.termineLe, 25), resultat: str(x.resultat, 300),
  }))
}

// Mon année 2027 : cases cochées, objectifs réécrits et semaines modifiées par Amely.
// Le plan de départ est dans src/lib/gestoria-annee.mjs, ici seulement ses changements.
function cleanAnnee(a) {
  a = a && typeof a === 'object' ? a : {}
  const objet = o => o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o) : []
  const OBJ = /^(vam|rtb|lm)-(0[1-9]|1[0-2])-[0-3]$/
  const ETAPE = /^2027-\d{2}-\d{2}-(carnet|article|reel|lettre|carrousel|plus)$/
  return {
    faits: [...new Set((Array.isArray(a.faits) ? a.faits : []).filter(x => typeof x === 'string' && (OBJ.test(x) || ETAPE.test(x))))].slice(0, 1000),
    textes: Object.fromEntries(objet(a.textes).filter(([k, v]) => OBJ.test(k) && str(v).trim()).map(([k, v]) => [k, str(v, 200).trim()])),
    semaines: Object.fromEntries(objet(a.semaines).filter(([k, v]) => /^2027-\d{2}-\d{2}$/.test(k) && v && typeof v === 'object').slice(0, 60)
      .map(([k, v]) => [k, { sujet: str(v.sujet, 200).trim(), titre: str(v.titre, 200).trim(), notes: str(v.notes, 3000),
        lieu: str(v.lieu, 200).trim(), photo: str(v.photo, 300).trim(),
        publications: (Array.isArray(v.publications) ? v.publications : []).filter(p => p && str(p.texte).trim()).slice(0, 20).map(p => ({ texte: str(p.texte, 200).trim(), fait: p.fait === true })) }])),
  }
}

function cleanCrm(data) {
  const d = data && typeof data === 'object' ? data : {}
  const clients = (Array.isArray(d.clients) ? d.clients : []).slice(0, 300).map(cleanClient)
  const ids = new Set(clients.map(c => c.id))
  const projets = (Array.isArray(d.projets) ? d.projets : []).slice(0, 600).map(cleanProject).filter(p => ids.has(p.clientId))
  const projetIds = new Set(projets.map(p => p.id))
  const liens = {}
  for (const [entryId, l] of Object.entries(d.liens && typeof d.liens === 'object' ? d.liens : {})) {
    if (id(entryId) && l && ids.has(l.clientId)) liens[entryId] = { clientId: l.clientId, ...(projetIds.has(l.projetId) && { projetId: l.projetId }) }
  }
  // Détail des factures émises depuis l'atelier (lignes, régime), pour pouvoir les réimprimer.
  const factures = {}
  for (const [entryId, f] of Object.entries(d.factures && typeof d.factures === 'object' ? d.factures : {}).slice(0, 2000)) {
    if (!id(entryId) || !f || typeof f !== 'object') continue
    factures[entryId] = {
      regime: oneOf(f.regime, ['es21', 'eu', 'other'], 'es21'), irpf: Math.min(Math.max(Number(f.irpf) || 0, 0), 50),
      note: str(f.note, 300), echeance: date(f.echeance),
      lignes: (Array.isArray(f.lignes) ? f.lignes : []).slice(0, 30).map(l => ({
        description: str(l.description, 200), quantite: Math.max(0, Math.min(Number(l.quantite) || 0, 100000)), prixCents: cents(l.prixCents),
      })),
    }
  }
  const devis = (Array.isArray(d.devis) ? d.devis : []).slice(0, 300).map(cleanDevis).filter(x => ids.has(x.clientId) && x.numero)
  const echeances = (Array.isArray(d.echeances) ? d.echeances : []).slice(0, 600).map(cleanEcheance).filter(x => ids.has(x.clientId))
  const journal = (Array.isArray(d.journal) ? d.journal : []).slice(0, 200)
    .filter(j => j && typeof j.texte === 'string').map(j => ({ date: str(j.date, 30), texte: str(j.texte, 300) }))
  const e = d.emetteur && typeof d.emetteur === 'object' ? d.emetteur : {}
  const emetteur = {
    nom: str(e.nom, 120), activite: str(e.activite, 160), nif: str(e.nif, 40), adresse: str(e.adresse, 400),
    email: str(e.email, 160), iban: str(e.iban, 60), serie: str(e.serie, 12).replace(/[^\w]/g, '') || 'A',
  }
  const objectifs = {}
  for (const [year, value] of Object.entries(d.objectifs && typeof d.objectifs === 'object' ? d.objectifs : {})) {
    if (/^20\d{2}$/.test(year) && cents(value) > 0) objectifs[year] = cents(value)
  }
  // Agenda : calendriers Google lus par leur adresse secrète iCal, et lien d'abonnement du QG.
  const a = d.agenda && typeof d.agenda === 'object' ? d.agenda : {}
  const agenda = {
    feedToken: token(a.feedToken) || newToken(),
    sources: (Array.isArray(a.sources) ? a.sources : []).slice(0, 6).map(x => ({
      id: id(x && x.id) || newId('cal'), label: str(x && x.label, 60).trim() || 'Google Agenda',
      url: icalUrl(x && x.url), type: oneOf(x && x.type, ['google', 'livementor', 'perso', 'autre'], 'google'),
    })).filter(x => x.url),
    // Agendas sans adresse iCal (ex. agenda d'entreprise) : événements recopiés par un agent via le connecteur.
    importes: (Array.isArray(a.importes) ? a.importes : []).map(cleanImporte).filter(Boolean).slice(0, 800),
    importesMaj: str(a.importesMaj, 20),
  }
  const mailsActions = cleanMailsActions(d.mailsActions)
  const syntheseBrute = cleanMailsSynthese(d.mailsSynthese)
  const mailsSynthese = { ...syntheseBrute, items: mailsPropres(syntheseBrute.items, mailsActions) }
  return {
    version: 1, emetteur, objectifs, clients, projets, liens, factures, devis, echeances, journal, canaux: cleanCanaux(d.canaux), agenda, organisation: cleanOrganisation(d.organisation), livementor: cleanLivementor(d.livementor), messages: cleanMessages(d.messages), taches: cleanTaches(d.taches), alfred: cleanAlfred(d.alfred), agents: cleanAgents(d.agents), propositions: cleanPropositions(d.propositions, projetIds), mailsSynthese, mailsActions,
    prospects: (Array.isArray(d.prospects) ? d.prospects : []).slice(0, 600).map(cleanProspect),
    // Pas de filtre sur les clientes existantes, exprès : voir cleanLabo.
    labo: cleanLabo(d.labo),
    reseaux: cleanReseaux(d.reseaux),
    annee: cleanAnnee(d.annee),
  }
}

function seedCrm() {
  const today = new Date().toISOString().slice(0, 10)
  const c = (nom, extra) => cleanClient({ nom, createdAt: today, ...extra })
  const decathlon = c('Decathlon', { canal: 'Malt', source: 'malt', pays: 'France', tarifJourCents: 29000, notes: 'Missions via Malt, au mois par mois. Les factures Malt du registre s’affichent ici.' })
  const livementor = c('LiveMentor', { canal: 'LinkedIn', source: 'livementor', pays: 'France', notes: 'Mentor externe : accompagnement des tatoueurs.' })
  const nisha = c('Nisha', { type: 'particulier', canal: 'Bouche-à-oreille', contact: 'Nisha, sage-femme', tarifJourCents: 29000 })
  const miriam = c('Miriam · Symphōnie d’essences', { type: 'particulier', canal: 'Réseau' })
  const p = (client, nom, extra) => cleanProject({ clientId: client.id, nom, ...extra })
  return cleanCrm({
    objectifs: { 2027: 20000000 },
    emetteur: { nom: 'Amely Attias', activite: 'Consultante en organisation et communication', email: 'amely.attias@gmail.com' },
    clients: [decathlon, livementor, nisha, miriam],
    projets: [
      p(nisha, 'Première formation pour les parents', { montantCents: 155000, etape: 'Validation du démarrage' }),
      p(nisha, 'Outil de location de tire-lait', { montantCents: 125000, statut: 'a_demarrer' }),
      p(decathlon, 'Kits d’activation communication locale', {}),
      p(decathlon, 'Outil de pilotage communication locale (Gem)', {}),
      p(livementor, 'Mentorat tatoueurs', {}),
      p(miriam, 'Symphōnie d’essences', { statut: 'suivi' }),
    ],
  })
}

async function readCrm(blob) {
  const result = await readVersionedBlob(blob, CRM_PATH)
  if (!result) return { revision: null, data: seedCrm() }
  const data = await new Response(result.content.stream).json()
  return { revision: result.revision, data: cleanCrm(data), feedTokenSaved: !!(data && data.agenda && token(data.agenda.feedToken)) }
}

async function writeCrm(blob, data, revision) {
  const saved = await blob.put(CRM_PATH, JSON.stringify(data), {
    access: 'private', addRandomSuffix: false, contentType: 'application/json',
    allowOverwrite: revision !== null, ...(revision !== null && { ifMatch: revision }),
  })
  return saved.etag
}

module.exports = { CRM_PATH, cleanCrm, cleanAnnee, seedCrm, readCrm, writeCrm, newToken, memeMail, mailTraite, mailsPropres, cleanLabo, cleanLaboCarte, labId, LABO_ETATS, LABO_PHASE_ETATS, cleanReseaux, cleanReseauReleve, RESEAUX_COMPTES, RESEAUX_LIBELLES }
