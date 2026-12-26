import React, { useEffect, useMemo, useState } from 'react'
import { todayInSpain } from '../lib/gestoria-calendar.mjs'
import { DOMAINES, creeApresReset, dateDe, domaineDe, titreDe } from '../lib/gestoria-reset.mjs'
import { indexEtapeEnCours } from '../lib/gestoria-etapes.mjs'
import { Proposition, propositionsAValider } from './AValider.jsx'
import { baseCents, devisBase, money } from '../lib/gestoria-crm.js'
import { TroisActivites } from './GestoriaAnnee.jsx'
import './gestoria-accueil.css'

// Accueil du matin (refonte 11 décembre 2026, demande d'Amely) :
// en haut, deux petites cartes-chiffres côte à côte — « Tes mails et tes messageries » et
// « Tes tâches du jour » — repliées par défaut, on clique pour traiter ;
// en dessous, « Ton agenda du jour » en pleine largeur, visible d'emblée.
// Pas de bloc « À valider » autonome en haut (demande d'Amely) : les
// propositions en attente vivent dans « Tes tâches du jour », comptées dans
// le chiffre et affichées en premier dans le détail déplié.
// Pas de grand défilement sur ordinateur.
// Mails et messageries : Gmail/Proton/LiveMentor ne sont pas branchés au QG. Muse les lit de son côté
// et dépose ici une synthèse triée (outil MCP mails_synthese), datée.
// Sans dépôt, état vide honnête, aucun compteur simulé.

const tableau = v => (Array.isArray(v) ? v : [])
const fait = i => i?.fait || i?.termine || i?.statut === 'fait' || i?.statut === 'termine'
const dateLisible = iso => iso ? new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : ''
const jourPlus = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10)
const jourCourt = iso => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
const heureLisible = iso => iso && iso.length > 10 ? iso.slice(11, 16).replace(':', ' h ') : ''
// Repère de version discret : l'empreinte du fichier chargé change à chaque
// déploiement, Amely voit d'un coup d'œil si elle a la dernière version.
const versionQG = () => {
  const src = document.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src') || ''
  const m = src.match(/-([A-Za-z0-9_-]{6,})\.js/)
  return m ? m[1].slice(0, 8) : 'dev'
}
const salut = () => { const h = new Date().getHours(); return h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir' }

function Chip({ domaine }) {
  const d = DOMAINES[domaine] || DOMAINES.clients
  return <span className="mat-chip" style={{ background: d.fond, color: d.couleur }}>
    <span className="mat-dot" style={{ background: d.couleur }} />{d.label}</span>
}

// Pastille de domaine d'un événement d'agenda : le type explicite compte
// (client, compta, perso…), LiveMentor = Clients, sinon le titre décide.
const domaineAgenda = e => domaineDe({ titre: e.title, type: e.type === 'livementor' ? 'clients' : e.type })

function Carte({ icone, titre, sousTitre, children, vide, className = '', action }) {
  return <section className={'mat-carte ' + className}>
    <header><span className="mat-icone" aria-hidden="true">{icone}</span>
      <div className="mat-carte-titres"><h2>{titre}</h2>{sousTitre && <p>{sousTitre}</p>}</div>
      {action}</header>
    {children || <p className="mat-vide">{vide}</p>}
  </section>
}

// Petite carte-chiffre : le nombre et la répartition, rien d'autre.
// Au clic, on ouvre une vraie fiche pleine largeur (demande d'Amely,
// 11 déc. 2026 : le détail déplié dans la demi-carte débordait du tableau
// et écrasait le champ d'annotation).
// Toute la carte est cliquable (retour d'Amely, 11 déc. 2026 : « j'ai le
// bouton ouvrir la fiche, alors qu'il faudrait que je clique sur la
// carte ») ; « Ouvrir la fiche → » reste une indication visuelle.
function CarteChiffre({ icone, titre, nombre, detail, sousTitre, onOuvrir }) {
  // Ne pas ouvrir si le clic vise un élément interactif interne éventuel.
  const interactif = e => e.target.closest('a, button, input, textarea, select, label, [data-sans-ouvrir]')
  const cliquer = e => { if (!interactif(e)) onOuvrir() }
  const clavier = e => {
    if (interactif(e)) return
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOuvrir() }
  }
  return <section className="mat-carte mat-chiffre mat-cliquable" role="button" tabIndex={0}
    aria-label={'Ouvrir la fiche ' + titre} onClick={cliquer} onKeyDown={clavier}>
    <div className="mat-chiffre-tete">
      <span className="mat-icone" aria-hidden="true">{icone}</span>
      <span className="mat-chiffre-titres"><strong>{titre}</strong>
        {sousTitre && <small>{sousTitre}</small>}</span>
      <span className="mat-chiffre-nb">{nombre}</span>
      <span className="mat-chevron" aria-hidden="true">›</span>
    </div>
    {detail}
    <span className="mat-ouvrir" aria-hidden="true">Ouvrir la fiche →</span>
  </section>
}

// Fiche pleine largeur (mails ou tâches) avec retour au dashboard.
function Fiche({ icone, titre, sousTitre, onRetour, children }) {
  return <section className="mat-carte mat-fiche">
    <header>
      <span className="mat-icone" aria-hidden="true">{icone}</span>
      <div className="mat-carte-titres"><h2>{titre}</h2>{sousTitre && <p>{sousTitre}</p>}</div>
      <button type="button" className="mat-retour" onClick={onRetour}>← Retour au dashboard</button>
    </header>
    {children}
  </section>
}

// Ordre d'importance demandé par Amely : à répondre d'abord, puis à trier,
// puis à jeter. Compatibilité : l'ancienne catégorie « info » compte en « à jeter ».
const CATEGORIES_MAIL = [
  ['a_repondre', 'À répondre', '✍️'],
  ['a_trier', 'À trier', '🗂️'],
  ['a_jeter', 'À jeter', '🗑️'],
]
const categorieMail = m => m.categorie === 'info' ? 'a_jeter' : (m.categorie || 'a_trier')
// Classement par messagerie et par thème (demandes d'Amely, 11 déc. 2026) :
// filtres cliquables combinables dans la fiche, compteurs sur la carte.
const MESSAGERIES = [['toutes', 'Toutes'], ['gmail', 'Gmail'], ['proton', 'Proton'], ['livementor', '🎓 LiveMentor']]

function Mails({ crm, saveCrm, canSave, fiche, onOuvrir, onRetour }) {
  const synthese = crm.mailsSynthese || {}
  const tousItems = tableau(synthese.items)
  // Actions demandées par Amely : le QG n'a pas d'accès direct Gmail/Proton/LiveMentor,
  // la demande attend dans crm.mailsActions, Muse la lit
  // (mails_actions_lire), l'exécute dans la boîte à ses passages
  // matin/midi/soir, puis marque terminé. Tant que ce n'est pas fait, on
  // affiche honnêtement « en attente », rien n'est prétendu fait.
  // « C'est traité » = archiver : retiré de la boîte de réception, conservé.
  // Annotation libre (« rappeler le 20 », « répondre après la visio »…) :
  // même file, type annoter ; Muse l'interprète à son prochain passage
  // (rappel, tâche datée, échéance…) et le résultat reste affiché sous le
  // mail. Une annotation ne bloque pas les autres boutons, et on peut en
  // mettre plusieurs sur le même mail.
  const actions = tableau(crm.mailsActions)
  // Même règle d'identité que le serveur (server/crm.cjs) : id interne,
  // sinon boîte + messageId quand les deux existent (deux messageId
  // différents = deux mails), sinon boîte + expéditeur + objet normalisés.
  // Sans ça, un mail Proton/LiveMentor sans messageId redéposé perdait le
  // lien avec le clic d'Amely et réapparaissait comme nouveau.
  const normMail = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/["'«»]/g, '').replace(/\s+/g, ' ').trim()
  const memeMail = (a, m) => {
    if (!a || !m) return false
    if (a.mailId && a.mailId === m.id) return true
    if ((a.boite || 'gmail') !== (m.boite || 'gmail')) return false
    if (a.messageId && m.messageId) return a.messageId === m.messageId
    return !!normMail(m.sujet) && normMail(a.sujet) === normMail(m.sujet) && normMail(a.de) === normMail(m.de)
  }
  const demandePour = m => actions.find(a => a.statut === 'en_attente' && a.action !== 'annoter' && memeMail(a, m))
  // 12 déc. 2026 : un mail déjà cliqué (Supprimer, C'est traité, Se
  // désabonner) sort des catégories et du compteur. Il ne reste visible
  // qu'en bas, « En attente d'exécution », avec Annuler. Terminé : disparu.
  const items = tousItems.filter(m => !demandePour(m)
    && !actions.some(a => a.statut === 'termine' && a.action !== 'annoter' && memeMail(a, m)))
  const enAttente = actions.filter(a => a.statut === 'en_attente' && a.action !== 'annoter')
  const annotationsPour = m => actions.filter(a => a.action === 'annoter' && memeMail(a, m)).slice(-3)
  const ATTENTE = {
    supprimer: '⏳ En attente de suppression par Muse',
    desabonner: '⏳ Désabonnement + suppression demandés à Muse',
    archiver: '⏳ Archivage demandé à Muse',
    archiverLivementor: '⏳ Marqué traité, Muse le retirera de la liste',
  }
  const [brouillons, setBrouillons] = useState({})
  const [filtreBoite, setFiltreBoite] = useState('toutes')
  const [filtreTheme, setFiltreTheme] = useState('tous')
  const visible = m => (filtreBoite === 'toutes' || m.boite === filtreBoite)
    && (filtreTheme === 'tous' || domaineDe(m) === filtreTheme)
  const parBoite = b => items.filter(m => m.boite === b).length
  const parTheme = t => items.filter(m => domaineDe(m) === t && (filtreBoite === 'toutes' || m.boite === filtreBoite)).length
  // Mention « Annulé » briève après un clic sur ↩️ Annuler (par mail).
  const [annules, setAnnules] = useState({})
  // Revenir en arrière sur une demande en attente (erreur de clic) : l'action
  // passe en statut annule, elle sort de la file que Muse exécute
  // (mails_actions_lire ne renvoie que les en_attente) et les boutons du
  // mail redeviennent actifs.
  const annuler = (m, a) => {
    saveCrm(d => ({ ...d, mailsActions: tableau(d.mailsActions).map(x =>
      x.id === a.id && x.statut === 'en_attente' ? { ...x, statut: 'annule', resultat: 'Annulé par Amely' } : x) }),
      'Demande annulée, Muse ne la fera pas.')
    setAnnules(s => ({ ...s, [m.id]: true }))
    setTimeout(() => setAnnules(s => ({ ...s, [m.id]: false })), 4000)
  }
  const nouvelleAction = (m, action, annotation = '') => ({
    id: 'mact_' + Math.random().toString(36).slice(2, 10), action, statut: 'en_attente',
    mailId: m.id, boite: m.boite, messageId: m.messageId || '', de: m.de || '', sujet: m.sujet,
    annotation, demandeLe: new Date().toISOString().slice(0, 16), termineLe: '', resultat: '',
  })
  const demander = (m, action, message) => saveCrm(d => tableau(d.mailsActions).some(a => a.statut === 'en_attente' && a.action !== 'annoter' && a.mailId === m.id)
    ? d
    : { ...d, mailsActions: [...tableau(d.mailsActions), nouvelleAction(m, action)] }, message)
  const annoter = m => {
    const texte = (brouillons[m.id] || '').trim()
    if (!texte) return
    saveCrm(d => ({ ...d, mailsActions: [...tableau(d.mailsActions), nouvelleAction(m, 'annoter', texte)] }),
      'Annotation notée, Muse s’en occupe à son prochain passage.')
    setBrouillons(b => ({ ...b, [m.id]: '' }))
  }
  const quand = synthese.majLe
    ? 'Triés par Muse · ' + dateLisible(synthese.majLe) + (heureLisible(synthese.majLe) ? ' à ' + heureLisible(synthese.majLe) : '')
    : 'Gmail, Proton et LiveMentor, triés pour toi'
  const repartition = synthese.majLe
    ? <><p className="mat-repartition">{CATEGORIES_MAIL.map(([cle, label, icone]) =>
        <span key={cle}>{icone} <strong>{items.filter(m => categorieMail(m) === cle).length}</strong> {label.toLowerCase()}</span>)}</p>
      <p className="mat-repartition mat-repartition-boites">{MESSAGERIES.slice(1).map(([cle, label]) =>
        <span key={cle}>{label} <strong>{parBoite(cle)}</strong></span>)}</p>
      {enAttente.length > 0 && <p className="mat-repartition"><span>⏳ <strong>{enAttente.length}</strong> en attente d’exécution par Muse</span></p>}</>
    : <p className="mat-repartition"><span>Pas encore de synthèse déposée par Muse.</span></p>
  if (!fiche) return <CarteChiffre icone="💌" titre="Tes mails et tes messageries" sousTitre={quand}
    nombre={synthese.majLe ? items.length : '—'} detail={repartition} onOuvrir={onOuvrir} />
  return <Fiche icone="💌" titre="Tes mails et tes messageries" sousTitre={quand} onRetour={onRetour}>
    {!items.length && !enAttente.length
      ? <p className="mat-vide">{synthese.majLe
          ? 'Rien à traiter, tout est calme.'
          : 'Gmail, Proton et LiveMentor ne sont pas branchés directement au QG : Muse les lit de son côté et dépose ici le tri, daté. Demande-lui « fais le tri de mes mails et messageries » et les chiffres apparaîtront ici.'}</p>
      : <>
        <div className="mat-filtres" role="group" aria-label="Filtrer par messagerie">
          {MESSAGERIES.map(([cle, label]) => <button key={cle} type="button"
            className={filtreBoite === cle ? 'actif' : ''} aria-pressed={filtreBoite === cle}
            onClick={() => setFiltreBoite(cle)}>{label} <strong>{cle === 'toutes' ? items.length : parBoite(cle)}</strong></button>)}
        </div>
        <div className="mat-filtres" role="group" aria-label="Filtrer par thème">
          <button type="button" className={filtreTheme === 'tous' ? 'actif' : ''} aria-pressed={filtreTheme === 'tous'}
            onClick={() => setFiltreTheme('tous')}>Tous les thèmes</button>
          {Object.keys(DOMAINES).map(t => <button key={t} type="button"
            className={filtreTheme === t ? 'actif' : ''} aria-pressed={filtreTheme === t}
            style={{ '--chip-fond': DOMAINES[t].fond, '--chip-couleur': DOMAINES[t].couleur }}
            onClick={() => setFiltreTheme(filtreTheme === t ? 'tous' : t)}>
            <span className="mat-dot" style={{ background: DOMAINES[t].couleur }} />{DOMAINES[t].label} <strong>{parTheme(t)}</strong></button>)}
        </div>
        {!items.some(visible) && <p className="mat-vide">Rien dans cette messagerie / ce thème pour le moment.
          <button type="button" className="mat-lien" onClick={() => { setFiltreBoite('toutes'); setFiltreTheme('tous') }}> Tout afficher</button></p>}
        {CATEGORIES_MAIL.map(([cle, label, icone]) => {
          const liste = items.filter(m => categorieMail(m) === cle && visible(m))
          if (!liste.length) return null
          return <div key={cle} className="mat-groupe">
            <h3>{icone} {label} <span className="mat-nb">{liste.length}</span></h3>
            <ul className="mat-liste">{liste.map(m => {
              const demande = demandePour(m)
              // Synthèse déposée par Muse (2-4 phrases) + verdict : Amely
              // voit si elle peut traiter ici ou doit ouvrir sa boîte, sans
              // aller lire le mail. Compatibilité : ancien aperçu d'une ligne.
              const syntheseMail = m.synthese || m.apercu || ''
              return <li key={m.id} className={demande ? 'mat-mail-attente' : ''}>
                <span className={'mat-boite ' + m.boite}>{m.boite === 'proton' ? 'Proton' : m.boite === 'livementor' ? '🎓 LiveMentor' : 'Gmail'}</span>
                <span className="mat-texte"><strong>{m.sujet || 'Sans objet'}</strong>
                  {m.de && <small>{m.de}</small>}
                  {(m.verdict || m.echeance) && <span className="mat-mail-badges">
                    {m.verdict === 'traiter_ici' && <span className="mat-verdict traiter">✅ Tu peux traiter ici</span>}
                    {m.verdict === 'a_lire' && <span className="mat-verdict lire">👀 À lire dans ta boîte</span>}
                    {m.echeance && <span className="mat-echeance">⏰ Avant le {dateLisible(m.echeance)}</span>}
                  </span>}
                  {syntheseMail && <span className="mat-synthese">{syntheseMail}</span>}
                  {m.brouillonReponse && <span className="mat-brouillon">✍️ Brouillon de réponse à valider en session de travail :<br />{m.brouillonReponse}</span>}
                  {m.lien && <a className="mat-mail-lien" href={m.lien} target="_blank" rel="noreferrer">Ouvrir le lien du mail ↗</a>}
                  {demande && <small className="mat-attente">{demande.action === 'archiver' && m.boite === 'livementor' ? ATTENTE.archiverLivementor : ATTENTE[demande.action] || ATTENTE.supprimer}
                    {' '}<button type="button" className="mat-annuler" disabled={!canSave}
                      title="Revenir en arrière : Muse n’exécutera pas cette demande"
                      onClick={() => annuler(m, demande)}>↩️ Annuler</button></small>}
                  {!demande && annules[m.id] && <small className="mat-annule">↩️ Annulé</small>}
                  {annotationsPour(m).map(a => <small key={a.id} className="mat-annotation">
                    ✏️ Ton annotation : {a.annotation}
                    {a.statut === 'en_attente' && <> · Muse s’en occupe à son prochain passage
                      {' '}<button type="button" className="mat-annuler" disabled={!canSave}
                        title="Revenir en arrière : Muse n’exécutera pas cette annotation"
                        onClick={() => annuler(m, a)}>↩️ Annuler</button></>}
                    {a.statut === 'termine' && <> · ✅ Fait{a.resultat ? ' : ' + a.resultat : ''}</>}
                    {a.statut === 'echec' && <> · ⚠️ Pas pu{a.resultat ? ' : ' + a.resultat : ''}</>}
                    {a.statut === 'annule' && ' · ↩️ Annulé'}
                  </small>)}
                  <span className="mat-annoter">
                    <label className="mat-annoter-label">✏️ Ton annotation pour Muse</label>
                    <input type="text" value={brouillons[m.id] || ''} disabled={!canSave}
                      placeholder="✏️ Annoter… (ex. rappeler le 20, répondre après la visio)"
                      aria-label={'Annoter le mail ' + (m.sujet || '')}
                      onChange={e => setBrouillons(b => ({ ...b, [m.id]: e.target.value }))}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); annoter(m) } }} />
                    <button type="button" disabled={!canSave || !(brouillons[m.id] || '').trim()}
                      title="Muse lira ton annotation à son prochain passage sur tes mails et mettra le rappel ou la date demandée"
                      onClick={() => annoter(m)}>Envoyer</button>
                  </span></span>
                <Chip domaine={domaineDe(m)} />
                <span className="mat-mail-actions">
                  {m.boite !== 'livementor' && <>
                  <button type="button" disabled={!canSave || !!demande}
                    title="Muse mettra ce mail à la corbeille dans ta boîte"
                    onClick={() => demander(m, 'supprimer', 'Suppression demandée, Muse s’en occupe.')}>🗑️ Supprimer</button>
                  <button type="button" disabled={!canSave || !!demande}
                    title="Muse te désabonnera de la newsletter de cet expéditeur et mettra ce mail à la corbeille"
                    onClick={() => demander(m, 'desabonner', 'Désabonnement + suppression demandés, Muse s’en occupe.')}>🚫 Se désabonner</button>
                  </>}
                  <button type="button" disabled={!canSave || !!demande}
                    title={m.boite === 'livementor' ? 'Tu as répondu en session de travail : ce message sortira de la liste, rien n’est envoyé sans toi' : 'C’est traité : Muse archivera ce mail (retiré de ta boîte de réception, conservé, pas supprimé)'}
                    onClick={() => demander(m, 'archiver', m.boite === 'livementor' ? 'Marqué traité, Muse le retirera de la liste.' : 'Archivage demandé, Muse s’en occupe.')}>✅ {m.boite === 'livementor' ? 'C’est traité' : 'C’est traité · archiver'}</button>
                </span>
              </li>
            })}</ul>
          </div>
        })}
        {enAttente.length > 0 && <div className="mat-groupe">
          <h3>⏳ En attente d’exécution par Muse <span className="mat-nb">{enAttente.length}</span></h3>
          <ul className="mat-liste">{enAttente.map(a => <li key={a.id} className="mat-mail-attente">
            <span className={'mat-boite ' + a.boite}>{a.boite === 'proton' ? 'Proton' : a.boite === 'livementor' ? '🎓 LiveMentor' : 'Gmail'}</span>
            <span className="mat-texte"><strong>{a.sujet}</strong>
              {a.de && <small>{a.de}</small>}
              <small className="mat-attente">{a.action === 'archiver' && a.boite === 'livementor' ? ATTENTE.archiverLivementor : ATTENTE[a.action] || ATTENTE.supprimer}
                {' '}<button type="button" className="mat-annuler" disabled={!canSave}
                  title="Revenir en arrière : Muse n’exécutera pas cette demande"
                  onClick={() => annuler({ id: a.mailId || a.id }, a)}>↩️ Annuler</button></small>
            </span>
          </li>)}</ul>
        </div>}
        </>}
  </Fiche>
}

// Sessions de travail par cliente, intégrées à l'agenda : visios calées
// (aujourd'hui et 7 jours), tâches datées rattachées à une cliente (déposées
// par Muse via alfred_noter avec client + échéance), et quoi préparer =
// actions ouvertes d'Amely dans l'étape en cours de la cliente.
function SessionsTravail({ crm, today, onGo }) {
  const dans7 = new Date(Date.parse(today + 'T12:00:00Z') + 7 * 864e5).toISOString().slice(0, 10)
  const parCliente = new Map()
  const entree = client => {
    if (!parCliente.has(client.id)) parCliente.set(client.id, { client, moments: [], preparer: [], etape: '' })
    return parCliente.get(client.id)
  }
  for (const p of tableau(crm.projets).filter(p => ['en_cours', 'a_demarrer'].includes(p.statut))) {
    const client = tableau(crm.clients).find(c => c.id === p.clientId)
    if (!client) continue
    const e = entree(client)
    const i = indexEtapeEnCours(p, today)
    if (i >= 0 && p.plan[i]) e.etape = p.plan[i].titre
    for (const d of [...tableau(p.creneaux).filter(c => c.reserve).map(c => c.date), p.prochainRdv]) {
      if (d && d.slice(0, 10) >= today && d.slice(0, 10) <= dans7)
        e.moments.push({ quand: d, quoi: 'Visio · ' + p.nom })
    }
    for (const a of tableau(p.actions).filter(a => a.pour === 'amely' && !a.fait)) e.preparer.push(a.label)
  }
  for (const t of tableau(crm.taches).filter(t => !fait(t) && creeApresReset(t) && t.clientId && dateDe(t) && dateDe(t) <= dans7)) {
    const client = tableau(crm.clients).find(c => c.id === t.clientId)
    if (client) entree(client).moments.push({ quand: dateDe(t), quoi: titreDe(t) })
  }
  const liste = [...parCliente.values()]
    .map(e => ({ ...e, moments: e.moments.sort((a, b) => a.quand.localeCompare(b.quand)), preparer: [...new Set(e.preparer)].slice(0, 4) }))
    .filter(e => e.moments.length)
    .sort((a, b) => a.moments[0].quand.localeCompare(b.moments[0].quand))
  return <div className="mat-groupe">
    <h3>🧑‍💻 Sessions de travail</h3>
    {liste.length === 0
      ? <p className="mat-vide">Aucune session cliente calée aujourd’hui ni dans les 7 jours. Quand une visio est réservée ou que Muse dépose une session datée pour une cliente, elle apparaît ici avec quoi préparer.</p>
      : <ul className="mat-liste">{liste.map(e => <li key={e.client.id}>
          <span className="mat-texte">
            <strong>{e.client.nom}{e.etape ? ' · ' + e.etape : ''}</strong>
            {e.moments.map((m, n) => <small key={n}>{m.quand.slice(0, 10) === today ? 'Aujourd’hui' : dateLisible(m.quand)}{heureLisible(m.quand) ? ' à ' + heureLisible(m.quand) : ''} — {m.quoi}</small>)}
            {e.preparer.length > 0 && <small>À préparer : {e.preparer.join(' · ')}</small>}
          </span>
          <Chip domaine="clients" />
          {onGo && <button type="button" className="mat-lien" onClick={() => onGo('clients', e.client.id)}>Fiche</button>}
        </li>)}</ul>}
  </div>
}

// Agenda pleine largeur avec petit sélecteur « Ma journée / Ma semaine »
// (demande d'Amely, 11 déc. 2026) : voir sa journée, ou cocher la semaine
// pour voir ce qui va suivre. Semaine = 7 prochains jours à partir
// d'aujourd'hui, groupés par jour : rendez-vous (agenda importé + visios
// clientes), sessions de travail (tâches datées rattachées à une cliente)
// et tâches datées du jour. Aucun événement inventé : jour vide = « Rien
// de calé ».
function Agenda({ crm, today, onGo }) {
  const [vue, setVue] = useState('jour')
  const [evenements, setEvenements] = useState(null)
  const [erreur, setErreur] = useState(false)
  const finSemaine = jourPlus(today, 6)
  useEffect(() => {
    let annule = false
    fetch('/api/gestoria-agenda?from=' + today + '&to=' + finSemaine)
      .then(r => r.ok ? r.json() : Promise.reject(new Error('agenda')))
      .then(d => { if (!annule) setEvenements(tableau(d?.events)) })
      .catch(() => { if (!annule) { setEvenements([]); setErreur(true) } })
    return () => { annule = true }
  }, [today, finSemaine])
  const visios = tableau(crm.projets).flatMap(p => {
    const client = tableau(crm.clients).find(c => c.id === p.clientId)
    return [...tableau(p.creneaux).filter(c => c.reserve).map(c => c.date), p.prochainRdv]
      .filter(d => d && d.slice(0, 10) >= today && d.slice(0, 10) <= finSemaine)
      .map(d => ({ id: p.id + d, title: 'Visio ' + (client?.nom || p.nom), start: d, type: 'client' }))
  })
  const tous = [...tableau(evenements), ...visios]
    .filter((e, i, a) => a.findIndex(x => x.title === e.title && x.start === e.start) === i)
    .sort((a, b) => String(a.start).localeCompare(String(b.start)))
  const maintenant = new Date().toTimeString().slice(0, 5)
  const ligneRdv = e => {
    const heure = heureLisible(e.start)
    const passe = e.start.slice(0, 10) === today && heure && e.start.slice(11, 16) < maintenant
    return <li key={e.id || e.title + e.start} className={passe ? 'passe' : ''}>
      <span className="mat-heure">{e.allDay || !heure ? 'Journée' : heure}</span>
      <span className="mat-texte"><strong>{e.title}</strong>{e.lieu && <small>{e.lieu}</small>}</span>
      <Chip domaine={domaineAgenda(e)} />
    </li>
  }
  const selecteur = <div className="mat-vue" role="group" aria-label="Voir ma journée ou ma semaine">
    {[['jour', '🌞 Ma journée'], ['semaine', '🗓️ Ma semaine']].map(([cle, label]) =>
      <button key={cle} type="button" aria-pressed={vue === cle}
        className={vue === cle ? 'actif' : ''} onClick={() => setVue(cle)}>{label}</button>)}
  </div>
  const duJour = tous.filter(e => e.start.slice(0, 10) === today)
  // Semaine : par jour, rendez-vous + sessions clientes + tâches datées.
  const semaine = Array.from({ length: 7 }, (_, n) => jourPlus(today, n)).map(jour => {
    const rdvs = tous.filter(e => e.start.slice(0, 10) === jour)
    const sessions = tableau(crm.taches)
      .filter(t => !fait(t) && creeApresReset(t) && t.clientId && dateDe(t) === jour)
      .map(t => ({ id: t.id, texte: (tableau(crm.clients).find(c => c.id === t.clientId)?.nom || 'Cliente') + ' — ' + titreDe(t) }))
    const taches = tableau(crm.taches)
      .filter(t => !fait(t) && creeApresReset(t) && !t.clientId && dateDe(t) && (jour === today ? dateDe(t) <= today : dateDe(t) === jour))
      .map(t => ({ id: t.id, texte: titreDe(t), domaine: domaineDe(t) }))
    return { jour, rdvs, sessions, taches }
  })
  return <Carte icone="🌞" titre={vue === 'jour' ? 'Ton agenda du jour' : 'Ta semaine'}
    sousTitre={vue === 'jour' ? dateLisible(today) : 'Du ' + jourCourt(today) + ' au ' + jourCourt(finSemaine)}
    className="mat-agenda-carte" action={selecteur}>
    {evenements === null ? <p className="mat-vide">Je regarde ton agenda…</p>
      : <>
        {erreur && <p className="mat-vide">Agenda externe momentanément indisponible, voici ce que le QG connaît.</p>}
        {vue === 'jour' ? <>
          {duJour.length === 0 ? <p className="mat-vide">Rien de calé aujourd’hui. Journée libre, profites-en.</p>
            : <ol className="mat-agenda">{duJour.map(ligneRdv)}</ol>}
          <SessionsTravail crm={crm} today={today} onGo={onGo} />
        </> : <div className="mat-semaine">{semaine.map(({ jour, rdvs, sessions, taches }) =>
          <section key={jour} className={'mat-jour' + (jour === today ? ' aujourdhui' : '')}>
            <h3>{jour === today ? 'Aujourd’hui · ' : ''}{jourCourt(jour)}</h3>
            {rdvs.length + sessions.length + taches.length === 0
              ? <p className="mat-vide">Rien de calé.</p>
              : <ul className="mat-jour-liste">
                  {rdvs.map(e => <li key={e.id || e.title + e.start}>
                    <span className="mat-heure">{e.allDay || !heureLisible(e.start) ? 'Journée' : heureLisible(e.start)}</span>
                    <span className="mat-texte"><strong>{e.title}</strong>{e.lieu && <small>{e.lieu}</small>}</span>
                    <Chip domaine={domaineAgenda(e)} />
                  </li>)}
                  {sessions.map(s => <li key={s.id}><span className="mat-heure">🧑‍💻</span>
                    <span className="mat-texte"><strong>{s.texte}</strong><small>Session de travail</small></span>
                    <Chip domaine="clients" /></li>)}
                  {taches.map(t => <li key={t.id}><span className="mat-heure">🎈</span>
                    <span className="mat-texte"><strong>{t.texte}</strong></span>
                    <Chip domaine={t.domaine} /></li>)}
                </ul>}
          </section>)}</div>}
        {onGo && <button type="button" className="mat-lien" onClick={() => onGo('agenda')}>Ouvrir l’agenda complet →</button>}
      </>}
  </Carte>
}

function Taches({ crm, saveCrm, canSave, today, fiche, onOuvrir, onRetour }) {
  const taches = tableau(crm.taches)
    .filter(t => !fait(t) && creeApresReset(t) && dateDe(t) && dateDe(t) <= today)
    .sort((a, b) => dateDe(a).localeCompare(dateDe(b)))
  const cocher = t => saveCrm(d => ({ ...d, taches: tableau(d.taches).map(x => x.id === t.id ? { ...x, fait: true, faitLe: today } : x) }), 'Bravo, c’est fait.')
  const parDomaine = Object.keys(DOMAINES)
    .map(d => [d, taches.filter(t => domaineDe(t) === d)])
    .filter(([, liste]) => liste.length)
  // Les propositions « À valider » sont des tâches comme les autres :
  // comptées dans le chiffre, affichées en premier dans le détail.
  const propositions = propositionsAValider(crm)
  const total = taches.length + propositions.length
  const repartition = <p className="mat-repartition">{total
    ? <>
        {propositions.length > 0 && <span>✅ <strong>{propositions.length}</strong> à valider</span>}
        {parDomaine.map(([d, liste]) => <span key={d}><Chip domaine={d} /> <strong>{liste.length}</strong></span>)}
      </>
    : <span>Rien de daté pour aujourd’hui, tout est à jour.</span>}</p>
  if (!fiche) return <CarteChiffre icone="🎈" titre="Tes tâches du jour"
    sousTitre={total ? 'Choses à faire, clique pour traiter' : 'Ce que tu dois faire aujourd’hui'}
    nombre={total} detail={repartition} onOuvrir={onOuvrir} />
  return <Fiche icone="🎈" titre="Tes tâches du jour"
    sousTitre={total ? total + ' chose' + (total > 1 ? 's' : '') + ' à faire aujourd’hui' : 'Ce que tu dois faire aujourd’hui'}
    onRetour={onRetour}>
    {!total
      ? <p className="mat-vide">Tout est à jour, tu peux souffler.</p>
      : <>
        {propositions.length > 0 && <div className="mat-groupe">
          <h3>✅ À valider <span className="mat-nb">{propositions.length}</span></h3>
          <p className="mat-vide">Déposé par Muse, pas encore publié. Valide pour publier dans l’espace de la cliente, modifie le texte avant si besoin, ou écarte.</p>
          <ul style={{ margin: 0, padding: 0, display: 'grid', gap: 10 }}>
            {propositions.map(p => <Proposition key={p.id} p={p} crm={crm} saveCrm={saveCrm} canSave={canSave} prefixeTitre="À valider : " />)}
          </ul>
        </div>}
        {parDomaine.map(([d, liste]) => <div key={d} className="mat-groupe">
          <h3>{DOMAINES[d].label} <span className="mat-nb">{liste.length}</span></h3>
          <ul className="mat-liste mat-taches">{liste.map(t => <li key={t.id}>
            <input type="checkbox" aria-label={'Fait : ' + titreDe(t)} disabled={!canSave} onChange={() => cocher(t)} />
            <span className="mat-texte"><strong className="mat-titre">{titreDe(t)}</strong>
              <small className="mat-titre">{[dateDe(t) < today ? 'depuis le ' + dateLisible(dateDe(t)) : '', t.detail].filter(Boolean).join(' · ')}</small></span>
          </li>)}</ul>
        </div>)}
      </>}
  </Fiche>
}

function SuiviReplie({ crm, today, onGo }) {
  const projets = tableau(crm.projets).filter(p => ['en_cours', 'a_demarrer'].includes(p.statut))
  const compta = tableau(crm.taches).filter(t => !fait(t) && domaineDe(t) === 'compta' && dateDe(t) >= today && creeApresReset(t))
    .sort((a, b) => dateDe(a).localeCompare(dateDe(b))).slice(0, 5)
  return <details className="mat-replie">
    <summary>Suivi client, compta et LiveMentor</summary>
    <div className="mat-replie-in">
      {projets.length > 0 && <div><h3>Clientes en cours</h3>
        <ul className="mat-liste">{projets.map(p => {
          const client = tableau(crm.clients).find(c => c.id === p.clientId)
          const i = indexEtapeEnCours(p, today)
          return <li key={p.id}><span className="mat-texte"><strong>{client?.nom || p.nom}</strong>
            <small>{[p.nom, i >= 0 && p.plan[i] ? 'étape : ' + p.plan[i].titre : p.etape].filter(Boolean).join(' · ')}</small></span>
            {onGo && client && <button type="button" className="mat-lien" onClick={() => onGo('clients', client.id)}>Ouvrir</button>}</li>
        })}</ul></div>}
      <div><h3>Compta</h3>
        {compta.length ? <ul className="mat-liste">{compta.map(t => <li key={t.id}>
          <span className="mat-texte"><strong>{titreDe(t)}</strong><small>{dateLisible(dateDe(t))}</small></span>
          <Chip domaine="compta" /></li>)}</ul>
          : <p className="mat-vide">Aucune échéance compta datée à venir.</p>}</div>
      <div><h3>LiveMentor</h3>
        <p className="mat-vide">Messagerie à vérifier matin, midi et soir.</p>
        {onGo && <button type="button" className="mat-lien" onClick={() => onGo('livementor')}>Ouvrir LiveMentor →</button>}</div>
    </div>
  </details>
}

// Chiffre d'affaires à l'instant T (demande d'Amely, 11 déc. 2026) :
// sous l'agenda, une carte pleine largeur avec le CA HT du mois en cours
// et de l'année en cours, plus un petit graphique en barres par mois de
// l'année (mois courant en évidence). Source : les factures émises déjà
// chargées dans le dashboard (entries, entité personnelle d'Amely — jamais
// Blackthorn), montant HT = baseCents, comme l'onglet Pilotage. Aucun
// chiffre inventé : pas de facture = état honnête. L'objectif 200 000 €
// est celui de 2027, il n'est pas affiché comme jauge de l'année en cours.
// Ajout du même jour : « facturé / à facturer sur le mois ». Le facturé est
// le CA du mois ; l'à-facturer vient uniquement des données du QG, comme le
// bloc « À facturer » des fiches clientes : échéances pas encore facturées
// (datées ce mois-ci ou en retard), devis signés sans échéancier ni facture,
// et le mois LiveMentor terminé en attente de facturation. Rien d'identifié
// = phrase honnête, aucun montant estimé.
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
function aFacturerCeMois(crm, entries, today) {
  const mois = today.slice(0, 7)
  const finMois = mois + '-31'
  const nomClient = id => tableau(crm.clients).find(c => c.id === id)?.nom || ''
  const items = []
  for (const e of tableau(crm.echeances)) {
    if (e.factureId || !e.date || e.date > finMois || !(e.montantCents > 0)) continue
    items.push({ id: 'ech:' + e.id, qui: nomClient(e.clientId), quoi: e.label || 'Échéance',
      date: e.date, retard: e.date < today, montantCents: e.montantCents })
  }
  for (const d of tableau(crm.devis)) {
    if (d.statut !== 'signe') continue
    if (tableau(crm.echeances).some(e => e.devisId === d.id)) continue
    const dejaFacture = Object.entries(crm.liens || {}).some(([id, l]) =>
      l.clientId === d.clientId && tableau(entries).some(i => i.id === id && i.kind === 'invoice'))
    if (dejaFacture || !(devisBase(d) > 0)) continue
    items.push({ id: 'dev:' + d.id, qui: nomClient(d.clientId),
      quoi: 'Devis ' + (d.numero || '') + ' signé, sans échéancier ni facture',
      date: d.signeLe || d.date || '', retard: false, montantCents: devisBase(d) })
  }
  const lmf = crm.livementor?.aFacturer
  if (lmf && lmf.mois < mois && lmf.montantCents > 0) {
    const moisLong = new Date(lmf.mois + '-15T12:00:00').toLocaleDateString('fr-FR', { month: 'long' })
    const moisSuivant = new Date(Date.parse(lmf.mois + '-01T12:00:00Z') + 32 * 864e5).toISOString().slice(0, 7)
    const dejaFacture = tableau(entries).some(e => e.kind === 'invoice' &&
      (e.entity || 'independent') === 'independent' &&
      (e.source === 'livementor' || /livementor/i.test(e.label || '')) &&
      (String(e.date || '').slice(0, 7) === moisSuivant ||
        new RegExp(moisLong + '\\s+' + lmf.mois.slice(0, 4), 'i').test(e.label || '')))
    if (!dejaFacture) items.push({ id: 'lm:' + lmf.mois, qui: 'LiveMentor',
      quoi: 'Mentorat de ' + moisLong + ' ' + lmf.mois.slice(0, 4),
      date: '', retard: false, montantCents: lmf.montantCents })
  }
  return items.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))
}
function ChiffreAffaires({ entries, crm, today, onGo }) {
  const annee = today.slice(0, 4)
  const moisCourant = Number(today.slice(5, 7)) - 1
  const mensuel = Array(12).fill(0)
  const nbMensuel = Array(12).fill(0)
  for (const e of tableau(entries)) {
    if (e.kind !== 'invoice' || (e.entity || 'independent') !== 'independent') continue
    if (!String(e.date || '').startsWith(annee)) continue
    const m = Number(e.date.slice(5, 7)) - 1
    if (m >= 0 && m < 12) { mensuel[m] += baseCents(e) || 0; nbMensuel[m] += 1 }
  }
  const caMois = mensuel[moisCourant]
  const caAnnee = mensuel.reduce((s, v) => s + v, 0)
  const max = Math.max(...mensuel)
  const nomMois = new Date(today + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'long' })
  const aFacturer = aFacturerCeMois(crm || {}, entries, today)
  const totalAFacturer = aFacturer.reduce((s, i) => s + i.montantCents, 0)
  const nbAnnee = nbMensuel.reduce((s, v) => s + v, 0)
  return <Carte icone="📈" titre="Ton chiffre d’affaires"
    sousTitre={'Facturé HT · ' + nomMois + ' ' + annee + ' et année ' + annee}
    className="mat-ca-carte">
    <div className="mat-ca-totaux">
      <div className="mat-ca-total">
        <span>Facturé en {nomMois}</span>
        <strong>{money(caMois)}</strong>
        <small>{nbMensuel[moisCourant]
          ? nbMensuel[moisCourant] + ' facture' + (nbMensuel[moisCourant] > 1 ? 's' : '') + ' émise' + (nbMensuel[moisCourant] > 1 ? 's' : '') + ' ce mois-ci'
          : 'Pas encore de facture ce mois-ci'}</small>
      </div>
      <div className="mat-ca-total">
        <span>À facturer en {nomMois}</span>
        <strong>{money(totalAFacturer)}</strong>
        <small>{aFacturer.length
          ? aFacturer.length + ' montant' + (aFacturer.length > 1 ? 's' : '') + ' en attente de facture'
          : 'Rien à facturer d’identifié ce mois-ci'}</small>
      </div>
      <div className="mat-ca-total">
        <span>Depuis le 1er janvier {annee}</span>
        <strong>{money(caAnnee)}</strong>
        <small>{nbAnnee} facture{nbAnnee > 1 ? 's' : ''} émise{nbAnnee > 1 ? 's' : ''} cette année</small>
      </div>
    </div>
    {aFacturer.length > 0 && <div className="mat-ca-afacturer">
      <p>À facturer, d’après ton QG (échéances et devis signés pas encore facturés) :</p>
      <ul>
        {aFacturer.map(i => <li key={i.id}>
          <span>{[i.qui, i.quoi].filter(Boolean).join(' · ')}
            {i.date && <small>{i.retard ? ' · prévu le ' + jourCourt(i.date) + ', en retard' : ' · le ' + jourCourt(i.date)}</small>}</span>
          <b>{money(i.montantCents)}</b>
        </li>)}
      </ul>
    </div>}
    {caAnnee > 0
      ? <div className="mat-ca-graph" role="img"
          aria-label={'Chiffre d’affaires HT par mois en ' + annee + ' : ' +
            mensuel.map((v, i) => MOIS_COURTS[i] + ' ' + money(v)).join(', ')}>
          {mensuel.map((v, i) => <div key={i}
            className={'mat-ca-col' + (i === moisCourant ? ' courant' : '') + (i > moisCourant ? ' futur' : '')}
            title={MOIS_COURTS[i] + ' ' + annee + ' : ' + money(v) + ' HT'}>
            <span className="mat-ca-valeur">{v > 0 ? money(v) : ''}</span>
            <span className="mat-ca-barre" style={{ height: (max ? Math.max(v / max * 100, v > 0 ? 4 : 0) : 0) + '%' }} />
            <span className="mat-ca-mois">{MOIS_COURTS[i]}</span>
          </div>)}
        </div>
      : <p className="mat-vide">Pas encore de facture émise en {annee}. Dès qu’une facture part, ton chiffre apparaît ici, mois par mois.</p>}
    {onGo && <button type="button" className="mat-lien" onClick={() => onGo('pilotage')}>Voir le détail dans Pilotage →</button>}
  </Carte>
}

export default function GestoriaAccueil({ entries = [], crm = {}, saveCrm, canSave, onGo }) {
  const today = todayInSpain()
  // Vue courante : dashboard, ou fiche pleine largeur mails / tâches.
  // Les deux cartes-chiffres restent toujours visibles côte à côte sur le
  // dashboard (les tâches du jour ne doivent jamais disparaître derrière
  // un détail mails déplié).
  const [vue, setVue] = useState('dashboard')
  const nbValider = propositionsAValider(crm).length
  const nbTaches = useMemo(() => tableau(crm.taches).filter(t => !fait(t) && creeApresReset(t) && dateDe(t) && dateDe(t) <= today).length + nbValider, [crm, today, nbValider])
  return <main className="mat">
    <header className="mat-hero">
      <p className="mat-date">{dateLisible(today)}</p>
      <h1>{salut()} Amely ☀️</h1>
      <p className="mat-sous">{nbTaches
        ? nbTaches + ' tâche' + (nbTaches > 1 ? 's' : '') + ' aujourd’hui'
          + (nbValider ? ', dont ' + nbValider + ' à valider' : '') + '. On y va en douceur.'
        : 'Tout est à jour. Belle journée à toi.'}</p>
      <p className="mat-version">Version {versionQG()} · touche le logo « Le QG » en haut pour forcer la mise à jour</p>
    </header>
    {vue === 'mails'
      ? <Mails crm={crm} saveCrm={saveCrm} canSave={canSave} fiche
          onRetour={() => setVue('dashboard')} />
      : vue === 'taches'
        ? <Taches crm={crm} saveCrm={saveCrm} canSave={canSave} today={today} fiche
            onRetour={() => setVue('dashboard')} />
        : <>
            <div className="mat-cartes">
              <Mails crm={crm} saveCrm={saveCrm} canSave={canSave}
                onOuvrir={() => setVue('mails')} />
              <Taches crm={crm} saveCrm={saveCrm} canSave={canSave} today={today}
                onOuvrir={() => setVue('taches')} />
            </div>
            <TroisActivites crm={crm} today={today} onGo={onGo} />
            <Agenda crm={crm} today={today} onGo={onGo} />
            <ChiffreAffaires entries={entries} crm={crm} today={today} onGo={onGo} />
            <SuiviReplie crm={crm} today={today} onGo={onGo} />
          </>}
  </main>
}
