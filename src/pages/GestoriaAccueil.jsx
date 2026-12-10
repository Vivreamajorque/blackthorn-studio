import React, { useEffect, useMemo, useState } from 'react'
import { money, baseCents, clientPotential, uid, useLivementor } from '../lib/gestoria-crm'
import { todayInSpain } from '../lib/gestoria-calendar.mjs'
import { QUADRANTS, AGENTS, matrice, dateCourte, lienDe, propositionsAValider, fermerRepresentationsLiees } from '../lib/gestoria-matrice.mjs'
import { appliquerProposition, refuserProposition, TYPE_LABEL } from '../lib/gestoria-propositions.mjs'
import { sessionsDuJour, duree, blocsDeLAgenda, destinations } from '../lib/gestoria-sessions.mjs'
import '@fontsource-variable/bricolage-grotesque'
import './gestoria-accueil.css'
import './gestoria-journee.css'
import Alfred from '../components/Alfred'

const DAY = 864e5
const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10)
const hello = () => { const h = new Date().getHours(); return h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir' }
const ago = iso => {
  if (!iso) return ''
  const n = Math.round((Date.parse(todayInSpain()) - Date.parse(iso.slice(0, 10))) / DAY)
  return (n === 0 ? 'aujourd’hui' : n === 1 ? 'hier' : 'le ' + dateCourte(iso)) + (iso.length > 10 ? ' à ' + iso.slice(11, 16) : '')
}
const dayLabel = (d, today) => d === today ? 'Aujourd’hui' : d === addDays(today, 1) ? 'Demain' : new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' })
const SRC = { livementor: 'LiveMentor', malt: 'Malt', client: 'Client', autre: 'Autre' }

// Actions communes à l'accueil et à la page Équipe.
function useActions(crm, saveCrm, today) {
  const saveAlfred = (fn, msg) => saveCrm(d => ({ ...d, alfred: fn(d.alfred || {}) }), msg)
  return {
    give: (texte, fichier) => saveAlfred(a => ({ ...a, inbox: [...(a.inbox || []), { id: uid('inb'), date: new Date().toISOString().slice(0, 16), texte, traite: false, ...(fichier && { fichier }) }] }), fichier ? 'Document confié à Alfred, il le range à son prochain passage.' : 'Confié à Alfred.'),
    // Ranger ailleurs (un client ou un pilier) : la correction est gardée, et Alfred l'apprend.
    ranger: (item, k, nom) => saveCrm(d => {
      const DOM = { compta: 'compta', developper: 'commercial', communication: 'communication', divers: 'perso' }
      const regle = '« ' + String(item.titre || item.sujet || '').slice(0, 80) + ' » va dans ' + nom
      const al = d.alfred || {}
      return { ...d,
        taches: (d.taches || []).map(t => t.id !== item.id ? t : k.startsWith('c:') ? { ...t, clientId: k.slice(2), domaine: 'clients' } : { ...t, clientId: '', domaine: DOM[k] }),
        alfred: { ...al, ranges: { ...al.ranges, [item.id]: k },
          profil: [...(al.profil || []).filter(p => p.texte !== regle), { id: uid('apr'), texte: 'Amely a rangé ' + regle, le: today }].slice(-80) } }
    }, 'Rangé dans ' + nom + '. Alfred s’en souviendra.'),
    move: (item, q) => item.quadrant === q ? null : item.auto
      ? saveAlfred(a => ({ ...a, deplaces: { ...a.deplaces, [item.id]: q } }))
      : saveCrm(d => ({ ...d, taches: d.taches.map(t => t.id === item.id ? { ...t, quadrant: q } : t) })),
    done: item => saveCrm(d => {
      const al = d.alfred || {}; const msgId = item.auto && String(item.id).startsWith('auto:msg:') ? String(item.id).slice(9) : ''; return { ...d,
      alfred: item.auto ? { ...al, ecartes: { ...al.ecartes, [item.id]: today } } : al,         messages: msgId ? { ...d.messages, items: (d.messages?.items || []).map(m => m.id === msgId ? { ...m, vu: true } : m) } : d.messages,         propositions: fermerRepresentationsLiees(d, item.titre || item.sujet || '', today).propositions, taches: fermerRepresentationsLiees({ ...d, taches: item.auto ? d.taches : (d.taches || []).map(t => t.id === item.id ? { ...t, fait: true, faitLe: today } : t) }, item.titre || item.sujet || '', today).taches }     }, item.auto ? 'C’est noté.' : 'Bravo, c’est fait.'),
    // Repousser à demain : une tâche passe à demain (rien n'est coché), un élément automatique se cache jusqu'à demain.
    repousser: item => {
      const demain = addDays(today, 1)
      return item.auto
        ? saveAlfred(a => ({ ...a, reportes: { ...Object.fromEntries(Object.entries(a.reportes || {}).filter(([, v]) => v > today)), [item.id]: demain } }), 'Repoussé à demain.')
        : saveCrm(d => ({ ...d, taches: d.taches.map(t => t.id === item.id ? { ...t, echeance: demain, quadrant: t.quadrant === 'faire' ? 'planifier' : t.quadrant } : t) }), 'Repoussé à demain.')
    },
    // Annotation : reste affichée sous l'élément, et part dans la boîte d'Alfred ; il la traite à son prochain passage.
    annoter: (item, texte) => saveCrm(d => {
      const a = d.alfred || {}
      const inbox = [...(a.inbox || []), { id: uid('inb'), date: new Date().toISOString().slice(0, 16),
        texte: 'Note d’Amely sur « ' + String(item.titre || '').slice(0, 150) + ' » : ' + texte, traite: false, sur: { id: String(item.id), titre: String(item.titre || '').slice(0, 200) } }]
      return item.auto
        ? { ...d, alfred: { ...a, inbox, notes: { ...a.notes, [item.id]: texte } } }
        : { ...d, alfred: { ...a, inbox }, taches: (d.taches || []).map(t => t.id === item.id ? { ...t, note: texte } : t) }
    }, 'Note enregistrée.'),
    // Modifier : une tâche est mise à jour ; un élément automatique devient une tâche modifiable (et l'automatique est écarté).
    modifier: (item, v) => saveCrm(d => item.auto
      ? { ...d, alfred: { ...(d.alfred || {}), ecartes: { ...d.alfred?.ecartes, [item.id]: today } },
          taches: [...(d.taches || []), { id: uid('tac'), titre: v.titre, detail: v.detail, echeance: v.echeance, clientId: v.clientId, quadrant: item.quadrant, domaine: v.clientId ? 'clients' : (item.domaine || ''), source: 'moi', creeLe: today, note: item.note || '' }] }
      : { ...d, taches: (d.taches || []).map(t => t.id === item.id ? { ...t, titre: v.titre, detail: v.detail, echeance: v.echeance, clientId: v.clientId, ...(v.clientId && v.clientId !== t.clientId && { domaine: 'clients' }) } : t) },
    'Modifié.'),
    crm,
    add: (titre, q, echeance = '', domaine = '') => saveCrm(d => ({ ...d, taches: [...(d.taches || []), { id: uid('tac'), titre, quadrant: q, source: 'moi', creeLe: today, echeance, domaine }] })),
  }
}

// Le ruban de la journée : 7 h → 21 h, les rendez-vous posés à leur heure, et l'heure qu'il est.
function DayRibbon({ events, today }) {
  const START = 7, END = 21
  const pos = t => Math.min(100, Math.max(0, ((Number(t.slice(11, 13)) + Number(t.slice(14, 16)) / 60) - START) / (END - START) * 100))
  const timed = events.filter(e => !e.allDay)
  const allDay = events.filter(e => e.allDay)
  const now = new Date(); const h = now.getHours() + now.getMinutes() / 60
  const nowPct = (h - START) / (END - START) * 100
  return <div className="mj-ribbon" aria-label="Ta journée">
    {allDay.length > 0 && <div className="mj-allday">{allDay.map(e => <span key={e.id} className={'mj-chip t-' + e.type}>{e.title}</span>)}</div>}
    {timed.length === 0 && <p className="mj-free">Aucun rendez-vous aujourd’hui</p>}
    <div className="mj-track">
      {Array.from({ length: END - START + 1 }, (_, k) => START + k).map(hh =>
        <span key={hh} className="mj-tick" style={{ left: ((hh - START) / (END - START) * 100) + '%' }}>{hh % 2 === 1 ? hh + ' h' : ''}</span>)}
      {nowPct >= 0 && nowPct <= 100 && <span className="mj-now" style={{ left: nowPct + '%' }} title="Maintenant" />}
      {timed.map((e, k) => <span key={e.id} className={'mj-ev t-' + e.type + (k % 2 ? ' low' : '')} style={{ left: pos(e.start) + '%' }} title={e.start.slice(11, 16) + ' · ' + e.title}>
        <b>{e.start.slice(11, 16)}</b> {e.title}</span>)}
    </div>
  </div>
}

function Item({ i, canSave, act, onGo, cibles, ici, onDone, onLater, compact }) {
  const agent = i.agent && AGENTS.find(a => a.id === i.agent)?.nom
  const by = i.source && i.source !== 'moi' && AGENTS.find(a => a.id === i.source)?.nom
  const [note, setNote] = useState(null)
  const [edit, setEdit] = useState(null)
  const [plein, setPlein] = useState(false)
  // Mode compact (Ma journée) : une ligne = le titre ; un toucher déplie les détails et les boutons.
  const [ouvert, setOuvert] = useState(!compact)
  const replie = compact && !ouvert
  const aller = () => i.lien ? window.open(i.lien, '_blank', 'noopener') : i.go && onGo(i.go, i.clientId || lien?.clientId)
  const crm = act.crm
  const lien = crm ? lienDe(i, crm) : null
  const envoyer = () => { const t = String(note || '').trim(); if (t) act.annoter(i, t).then(ok => ok !== false && setNote(null)) }
  const ouvrirEdit = () => setEdit(edit ? null : { titre: i.titre || '', detail: i.auto ? (i.detail || '') : (i.detailBrut ?? ''), echeance: i.auto ? '' : (i.echeance || ''), clientId: i.clientId || lien?.clientId || '' })
  const enregistrer = () => { if (edit.titre.trim()) act.modifier(i, { ...edit, titre: edit.titre.trim() }).then(ok => ok !== false && setEdit(null)) }
  return <li className={'mj-item q-' + i.quadrant + (compact ? ' mj-compact' + (ouvert ? ' ouvert' : '') : '')}>
    <button className="acc-check" title={i.auto ? 'C’est fait / écarter' : 'Marquer comme fait'} disabled={!canSave} onClick={() => onDone ? onDone() : act.done(i)} aria-label={'Fait : ' + i.titre} />
    <div className="acc-item" onClick={() => compact ? setOuvert(!ouvert) : aller()} role={compact || i.go || i.lien ? 'button' : undefined} aria-expanded={compact ? ouvert : undefined}>
      {lien && <span className="mj-lien">{lien.client}{lien.projet ? ' · ' + lien.projet : ''}</span>}
      <strong>{i.titre}</strong>{badgesDe(i, crm)}
      {!replie && (i.detail || agent || by) && <small className={'acc-detail' + (plein ? '' : ' court')}>{[i.detail, agent && '→ ' + agent, by && 'préparé par ' + by].filter(Boolean).join(' · ')}</small>}
      {!replie && String(i.detail || '').length > 140 && <button type="button" className="mj-suite" onClick={e => { e.stopPropagation(); setPlein(!plein) }}>{plein ? 'Réduire' : 'Lire la suite'}</button>}
      {i.note && <small className="mj-annot">{replie ? 'Note' : 'Ta note : ' + i.note}</small>}
    </div>
    {replie && <span className="mj-chev" aria-hidden="true">›</span>}
    {!replie && i.facturer && <button className="mj-facturer" disabled={!canSave} onClick={() => onGo('clients', i.clientId, i.facturer)}>Facturer</button>}
    {replie ? null : cibles ? <select aria-label={'Ranger ailleurs : ' + i.titre} value="" disabled={!canSave} onChange={e => { const c = cibles.find(x => x.k === e.target.value); if (c) act.ranger(i, c.k, c.nom) }}>
      <option value="">Ranger ailleurs…</option>{cibles.filter(c => c.k !== ici).map(c => <option key={c.k} value={c.k}>{c.nom}</option>)}</select>
      : <select aria-label="Déplacer" value={i.quadrant} disabled={!canSave} onChange={e => act.move(i, e.target.value)}>
      {QUADRANTS.map(x => <option key={x.id} value={x.id}>{x.titre}</option>)}</select>}
    {!replie && <div className="mj-acts">
      <button type="button" disabled={!canSave} onClick={() => onDone ? onDone() : act.done(i)}>C’est fait</button>
      <button type="button" disabled={!canSave} onClick={() => onLater ? onLater() : act.repousser(i)}>Demain</button>
      <button type="button" disabled={!canSave} aria-expanded={!!edit} onClick={ouvrirEdit}>Modifier</button>
      <button type="button" disabled={!canSave} aria-expanded={note !== null} onClick={() => setNote(note === null ? (i.note || '') : null)}>Note pour Alfred</button>
      {compact && (i.go || i.lien) && <button type="button" onClick={aller}>Ouvrir</button>}
    </div>}
    {edit && <form className="mj-note mj-edit" onSubmit={e => { e.preventDefault(); enregistrer() }}>
      <label>Titre<input autoFocus value={edit.titre} onChange={e => setEdit({ ...edit, titre: e.target.value })} /></label>
      <label>Détails<textarea rows={3} value={edit.detail} onChange={e => setEdit({ ...edit, detail: e.target.value })} /></label>
      <div className="mj-edit-row">
        <label>Pour le<input type="date" value={edit.echeance} onChange={e => setEdit({ ...edit, echeance: e.target.value })} /></label>
        <label>Client<select value={edit.clientId} onChange={e => setEdit({ ...edit, clientId: e.target.value })}>
          <option value="">Aucun</option>{(crm?.clients || []).filter(c => c.statut !== 'archive' || c.id === edit.clientId).map(c => <option key={c.id} value={c.id}>{c.nom}</option>)}</select></label>
      </div>
      <div><button type="button" onClick={() => setEdit(null)}>Annuler</button><button className="on" disabled={!canSave || !edit.titre.trim()}>Enregistrer</button></div>
    </form>}
    {note !== null && <form className="mj-note" onSubmit={e => { e.preventDefault(); envoyer() }}>
      <textarea autoFocus rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="Ex. : attendre la réponse de Nisha, ou à faire avant vendredi" aria-label={'Note pour Alfred sur : ' + i.titre} />
      <div><button type="button" onClick={() => setNote(null)}>Annuler</button><button className="on" disabled={!canSave || !String(note).trim()}>Envoyer à Alfred</button></div>
    </form>}
  </li>
}

// Le tableau de bord en cartes : une carte par domaine, avec le mot d'Alfred et ce qu'il y a à faire.
export const CARTES = [
  { id: 'clients', nom: 'Clients', couleur: '#2e7d72', agents: ['clients'], go: 'clients', page: 'Ouvrir mes clients' },
  { id: 'atelier', nom: 'Atelier', couleur: '#103c42', agents: ['atelier'], go: 'clients', page: 'Ouvrir les projets' },
  { id: 'messages', nom: 'Messages', couleur: '#24527a', agents: ['courrier', 'plateformes'], go: null },
  { id: 'compta', nom: 'Compta', couleur: '#b5651d', agents: ['compta'], go: 'finance', page: 'Ouvrir la compta' },
  { id: 'developper', nom: 'Développer', couleur: '#7a4bb0', agents: ['commercial', 'communication'], go: 'prospection', page: 'Ouvrir Développer' },
  { id: 'livementor', nom: 'LiveMentor', couleur: '#c0457a', agents: ['plateformes'], go: 'livementor', page: 'Ouvrir LiveMentor' },
  { id: 'perso', nom: 'Perso et divers', couleur: '#6b7a3a', agents: [], go: null },
]
const plat = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
// Mots qui désignent un client ou un de ses projets (noms, prénoms, mots du nom des projets).
export function motsClients(crm) {
  const mots = new Set()
  const vide = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'pour', 'mon', 'ma', 'mes', 'via', 'outil', 'projet', 'suivi', 'premiere', 'formation', 'base', 'espace', 'parents', 'communication', 'marketing', 'france', 'locale', 'activation', 'ressources', 'unifiee', 'livementor'])
  const ajoute = t => plat(t).split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !vide.has(w)).forEach(w => mots.add(w))
  for (const c of crm?.clients || []) { ajoute(c.nom); ajoute(String(c.contact || '').split(/[ ,]/)[0]) }
  for (const p of crm?.projets || []) if (['en_cours', 'a_demarrer'].includes(p.statut)) ajoute(String(p.nom).split(/[—(-]/)[0])
  return mots
}
export const carteOf = (i, mots) => {
  if (String(i.id).startsWith('auto:atelier')) return 'atelier'
  const d = i.domaine
  if (d === 'commercial' || d === 'communication') return 'developper'
  if (['clients', 'compta', 'messages', 'livementor', 'atelier'].includes(d)) return d
  if (mots && mots.size) {
    const t = plat(i.titre + ' ' + (i.detail || '').slice(0, 120)).split(/[^a-z0-9]+/)
    if (t.includes('livementor')) return 'livementor'
    if (t.some(w => mots.has(w))) return 'clients'
  }
  return 'perso'
}

function Cartes({ m, crm, saveCrm, canSave, act, onGo, msgs, projets, today }) {
  const [open, setOpen] = useState(null)
  const al = crm.alfred || {}
  const [tout, setTout] = useState(false)
  const mots = motsClients(crm)
  const cards = CARTES.map(c => {
    const mine = i => c.id !== 'messages' && carteOf(i, mots) === c.id // les messages ont leur propre liste
    const now = m.faire.filter(mine)
    const next = [...m.planifier, ...m.deleguer].filter(mine)
    const later = m.plus_tard.filter(mine)
    const ag = c.agents.map(a => crm.agents?.[a]).filter(Boolean)
    const mot = al.cartes?.[c.id] || ag.map(g => g.attente).filter(Boolean)[0] || ag.map(g => g.resume).filter(Boolean)[0] || ''
    const count = c.id === 'messages' ? msgs.length : now.length + next.length
    const wait = ag.map(g => g.attente).filter(Boolean)[0] || ''
    return { ...c, now, next, later, mot, count, wait, urgent: c.id === 'messages' ? msgs.filter(x => x.source === 'client').length : now.length }
  })
  const ordre = [...cards].sort((a, b) => (b.urgent - a.urgent) || (b.count - a.count) || ((b.wait ? 1 : 0) - (a.wait ? 1 : 0)))
  const actifs = ordre.filter(c => c.urgent || c.wait || c.id === 'messages' && c.count)
  const montres = tout ? ordre : (actifs.length ? actifs : ordre.filter(c => c.count)).slice(0, 3)
  const caches = ordre.length - montres.length
  const card = cards.find(c => c.id === open)
  useEffect(() => {
    if (!open) return
    const k = e => { if (e.key === 'Escape') setOpen(null) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [open])
  const cibles = destinations(crm)
  const effacer = x => saveCrm(d => ({ ...d, messages: { ...d.messages, items: (d.messages?.items || []).map(y => y.id === x.id ? { ...y, vu: true } : y) } }), 'Message effacé.')
  return <>
    <section className="cx-grid" aria-label="Tes domaines">
      {montres.map(c => <button key={c.id} className={'cx-card' + (c.count || c.wait ? '' : ' calme') + (c.urgent ? ' chaud' : '')} style={{ '--c': c.couleur }} onClick={() => setOpen(c.id)}>
        <span className="cx-top"><span className="cx-pastille" aria-hidden="true">{c.nom[0]}</span>
          <span className="cx-count">{c.count ? c.count + (c.id === 'messages' ? ' non lu' + (c.count > 1 ? 's' : '') : ' à faire') : c.wait ? 't’attend' : '✓'}</span></span>
        <strong>{c.nom}</strong>
        <span className="cx-mot">{c.count ? (c.mot || (c.now[0] || c.next[0] || {}).titre || (c.id === 'messages' && msgs[0] ? msgs[0].de + ' · ' + msgs[0].sujet : '')) : c.wait ? c.wait : 'Rien à faire ici. Tranquille.'}</span>
      </button>)}
    </section>
    {(caches > 0 || tout) && <button className="cx-plus" onClick={() => setTout(v => !v)}>{tout ? 'Ne garder que l’essentiel' : 'Voir les ' + caches + ' autres domaines'}</button>}

    {card && <div className="cx-veil" onClick={e => { if (e.target === e.currentTarget) setOpen(null) }}>
      <section className="cx-panel" role="dialog" aria-modal="true" aria-label={card.nom} style={{ '--c': card.couleur }}>
        <header><span className="cx-pastille" aria-hidden="true">{card.nom[0]}</span><h2>{card.nom}</h2>
          <button className="cx-close" onClick={() => setOpen(null)} aria-label="Fermer">×</button></header>
        <div className="cx-alfred"><Alfred size={44} /><p>{card.mot || card.wait || (card.count ? 'Voici ce qui t’attend ici. Commence par le premier.' : 'Rien à faire ici pour l’instant. Je te préviens dès que ça bouge.')}</p></div>

        {card.id === 'messages' && (msgs.length === 0 ? <p className="acc-empty">Tout est lu.</p> :
          <ul className="cx-msgs">{msgs.map(x => <li key={x.id}>
            <div><span className={'acc-src s-' + x.source}>{SRC[x.source]}</span> <strong>{x.sujet}</strong>
              <small>{x.de}{x.date ? ' · ' + ago(x.date) : ''}</small>
              {x.apercu && <p>{x.apercu}</p>}</div>
            <div className="cx-msg-act">{x.lien && <a href={x.lien} target="_blank" rel="noreferrer">Ouvrir</a>}
              <button disabled={!canSave} onClick={() => effacer(x)}>Effacer</button></div>
          </li>)}</ul>)}

        {card.now.length > 0 && <><h3>Maintenant</h3><ul className="mj-list">{card.now.map(i => <Item key={i.id} i={i} canSave={canSave} act={act} onGo={onGo} />)}</ul></>}
        {card.next.length > 0 && <><h3>Ensuite</h3><ul className="mj-list">{card.next.map(i => <Item key={i.id} i={i} canSave={canSave} act={act} onGo={onGo} />)}</ul></>}
        {card.later.length > 0 && <details className="mj-more"><summary>Plus tard ({card.later.length})</summary>
          <ul className="mj-list">{card.later.map(i => <Item key={i.id} i={i} canSave={canSave} act={act} onGo={onGo} />)}</ul></details>}

        {card.id === 'clients' && projets.length > 0 && <><h3>Mes projets</h3>
          <ul className="mj-projects">{projets.map(({ p, c, a, pct }) => <li key={p.id} onClick={() => { setOpen(null); onGo('clients', c.id) }} role="button">
            <div className="mgc-between"><strong>{c.nom}</strong>{pct !== null && <small>{pct} %</small>}</div><small>{p.nom}</small>
            {pct !== null && <i className="acc-meter"><i style={{ width: pct + '%' }} /></i>}
            {a && <small className="mj-next">Prochaine action : {a.label}</small>}</li>)}</ul></>}

        <AjoutCarte carte={card.id} canSave={canSave} act={act} today={today} />
        {card.go && <button className="cx-go" onClick={() => { setOpen(null); onGo(card.go) }}>{card.page}</button>}
      </section>
    </div>}
  </>
}

const DOMAINE = { clients: 'clients', atelier: 'atelier', messages: 'messages', compta: 'compta', developper: 'commercial', livementor: 'livementor', perso: 'perso' }
function AjoutCarte({ carte, canSave, act, today }) {
  const [t, setT] = useState('')
  const ok = () => { const x = t.trim(); if (x) act.add(x, 'faire', today, DOMAINE[carte]).then(r => r !== false && setT('')) }
  return <div className="acc-add cx-add"><input placeholder="Ajouter une tâche ici" value={t} onChange={e => setT(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') ok() }} />
    <button disabled={!canSave || !t.trim()} onClick={ok}>OK</button></div>
}

// ---------- Ma journée : des sessions de travail, une par client ou par sujet ----------
// ---------- Ma journée : MES blocs (c'est Amely qui les fixe), remplis par Alfred ----------
const PILIER_NOM = { clients: 'Clients', compta: 'Compta', developper: 'Développer', communication: 'Communication', perso: 'Perso' }
const JOURS_COURTS = ['D', 'L', 'M', 'M', 'J', 'V', 'S']
const JOURS_ORDRE = [1, 2, 3, 4, 5, 6, 0]
const pilierDe = s => s.k.startsWith('c:') ? 'clients' : s.k === 'divers' ? 'perso' : s.k
const PROPOSITION = [
  { jours: [1, 2, 3, 4, 5], debut: '09:00', fin: '11:30', pilier: 'clients' },
  { jours: [1, 2, 3, 4, 5], debut: '11:30', fin: '12:30', pilier: 'developper' },
  { jours: [1, 3, 5], debut: '12:30', fin: '13:30', pilier: 'communication' },
  { jours: [2, 4], debut: '12:30', fin: '13:30', pilier: 'compta' },
  { jours: [1, 2, 3, 4, 5], debut: '16:00', fin: '18:00', pilier: 'clients' },
  { jours: [1, 2, 3, 4, 5], debut: '18:00', fin: '19:00', pilier: 'perso' },
]
function MaJournee({ sessions, crm, saveCrm, canSave, act, onGo, today, todayEvents, majLe, sauf }) {
  const [edit, setEdit] = useState(false)
  const blocs = crm.organisation?.blocs || []
  const jour = new Date(today + 'T12:00:00Z').getUTCDay()
  // Les blocs posés à la main dans le QG passent en premier (ceux du jour précis, puis la semaine type) ;
  // les blocs de Google Agenda ne servent que les jours sans bloc à la main.
  const google = blocsDeLAgenda(todayEvents)
  const mains = blocs.filter(b => b.date ? b.date === today : b.jours.includes(jour))
  const duJour = (mains.length ? mains : google).sort((a, b) => a.debut.localeCompare(b.debut))
  // Un bloc lié à un client ne prend que la session de ce client.
  const dansBloc = (b, x) => b.clientId ? x.k === 'c:' + b.clientId : pilierDe(x) === b.pilier && !duJour.some(o => o.clientId && x.k === 'c:' + o.clientId)
  const sansBloc = sessions.filter(x => !duJour.some(b => dansBloc(b, x)))
  const cocher = (b, a) => saveCrm(d => ({ ...d, organisation: { ...d.organisation, blocs: (d.organisation?.blocs || []).map(y => y.id !== b.id ? y : { ...y, actions: y.actions.map(z => z.id === a.id ? { ...z, fait: !z.fait } : z) }) } }))
  const minutesBloc = b => (Number(b.fin.slice(0, 2)) * 60 + Number(b.fin.slice(3, 5))) - (Number(b.debut.slice(0, 2)) * 60 + Number(b.debut.slice(3, 5)))
  const nomClient = id => (crm.clients || []).find(c => c.id === id)?.nom || ''
  const rdv = todayEvents.filter(e => !e.allDay && !google.some(g => g.id === 'g-' + e.id))
  const cibles = destinations(crm)
  // Une seule liste : les blocs du jour dans l'ordre des heures ; sans bloc, la journée rangée par pilier.
  const sections = duJour.length
    ? [...duJour.map(b => ({ id: b.id, bloc: b, pilier: b.pilier, titre: PILIER_NOM[b.pilier] + (b.clientId && nomClient(b.clientId) ? ' · ' + nomClient(b.clientId) : ''), dedans: sessions.filter(x => dansBloc(b, x)) })),
      ...(sansBloc.length ? [{ id: 'sans', pilier: 'perso', titre: 'Pas dans un bloc aujourd’hui', dedans: sansBloc }] : [])]
    : Object.keys(PILIER_NOM).map(k => ({ id: k, pilier: k, titre: PILIER_NOM[k], dedans: sessions.filter(x => pilierDe(x) === k) })).filter(x => x.dedans.length)
  const plusTard = sessions.flatMap(x => x.ensuite)
  const ligne = i => <Item key={i.id} i={i} canSave={canSave} act={act} onGo={onGo} cibles={cibles} compact />
  return <>
    <div className="j-section-head"><h2>Ma journée</h2>
      <small>{majLe ? 'Remplie par Alfred ' + ago(majLe) + ' · ' : ''}<button className="mgc-link" onClick={() => setEdit(true)}>{blocs.length ? 'Mes blocs' : 'Poser mes blocs'}</button></small></div>
    {sections.length === 0 ? <p className="se-vide">Rien à faire aujourd’hui. Tout est à jour.</p> :
      <ol className="bl-list">{sections.map((sec, n) => {
        const b = sec.bloc
        const actions = b?.actions || []
        const items = sec.dedans.flatMap(x => x.maintenant).filter(i => i.id !== sauf) // la tâche « À faire en premier » n'est pas répétée
        const autres = sec.dedans.filter(x => x.valider.length || x.messages.length).map(x => ({ ...x, maintenant: [], ensuite: [], minutes: x.valider.length * 3 + x.messages.length * 3,
          duree: duree(x.valider.length * 3 + x.messages.length * 3), premier: '',
          resume: [x.valider.length && x.valider.length + ' à valider', x.messages.length && x.messages.length + ' message' + (x.messages.length > 1 ? 's' : '')].filter(Boolean).join(' · ') }))
        const estime = actions.filter(a => !a.fait).reduce((t, a) => t + (a.minutes || 0), 0) + items.length * 15
        const pendant = b ? rdv.filter(e => e.start.slice(11, 16) < b.fin && (e.end || e.start).slice(11, 16) > b.debut) : []
        return <li key={sec.id} className={'bl bl-' + sec.pilier}><details open={n === 0 || undefined}>
          <summary className="bl-head">
            {b && <span className="bl-heure">{b.debut.replace(':', ' h ')} – {b.fin.replace(':', ' h ')}</span>}
            <strong>{sec.titre}</strong>
            {estime > 0 && <small className={'bl-temps' + (b && estime > minutesBloc(b) ? ' trop' : '')}>{duree(estime)}{b ? ' sur ' + duree(minutesBloc(b)).replace('~', '') : ''}</small>}
            <span className="bl-nb">{items.length + actions.filter(a => !a.fait).length || ''}</span>
            {b?.google && <small className="bl-g">depuis ton agenda</small>}
          </summary>
          {pendant.map(e => <p key={e.id} className="bl-rdv">{e.start.slice(11, 16)} · {e.title}</p>)}
          {actions.length > 0 && <ul className="bl-actions">{actions.map(a => <li key={a.id} className={a.fait ? 'fait' : ''}>
            <label><input type="checkbox" checked={a.fait} disabled={!canSave} onChange={() => cocher(b, a)} /> {a.texte}</label>
            {a.minutes > 0 && <small>{duree(a.minutes).replace('~', '')}</small>}</li>)}</ul>}
          {items.length > 0 && <ul className="mj-list">{items.map(ligne)}</ul>}
          {autres.length > 0 && <div className="bl-autres"><Sessions sessions={autres} crm={crm} saveCrm={saveCrm} canSave={canSave} act={act} onGo={onGo} /></div>}
          {!actions.length && !items.length && !autres.length && <p className="bl-rien">Rien en attente : avance ce qui compte pour toi.</p>}
        </details></li>
      })}</ol>}
    {plusTard.length > 0 && <details className="bl-sans"><summary>Plus tard ({plusTard.length})</summary><ul className="mj-list">{plusTard.map(ligne)}</ul></details>}
    {edit && <BlocsEditor blocs={blocs} clients={(crm.clients || []).filter(c => c.statut !== 'archive')} today={today} canSave={canSave} onClose={() => setEdit(false)}
      onSave={liste => saveCrm(d => ({ ...d, organisation: { ...d.organisation, blocs: liste } }), 'Tes blocs sont enregistrés.').then(ok => ok && setEdit(false))} />}
  </>
}

function BlocsEditor({ blocs, clients, today, canSave, onClose, onSave }) {
  // Les blocs d'un jour passé ne sont plus montrés (ils sont retirés à l'enregistrement).
  const [liste, setListe] = useState(() => blocs.filter(b => !b.date || b.date >= today).map(b => ({ ...b, actions: b.actions || [] })))
  const upd = (i, k, v) => setListe(l => l.map((b, j) => j === i ? { ...b, [k]: v } : b))
  const toggleJour = (i, j) => setListe(l => l.map((b, n) => n !== i ? b : { ...b, jours: b.jours.includes(j) ? b.jours.filter(x => x !== j) : [...b.jours, j] }))
  const updAction = (i, k, key, v) => setListe(l => l.map((b, n) => n !== i ? b : { ...b, actions: b.actions.map((a, m) => m === k ? { ...a, [key]: v } : a) }))
  const minutes = b => (Number(b.fin.slice(0, 2)) * 60 + Number(b.fin.slice(3, 5))) - (Number(b.debut.slice(0, 2)) * 60 + Number(b.debut.slice(3, 5)))
  const erreurs = liste.map(b => !b.date && !b.jours.length ? 'Choisis au moins un jour, ou une date.' : !(b.debut < b.fin) ? 'L’heure de fin doit être après le début.' : '')
  const nouveau = date => ({ id: uid('blc'), jours: date ? [] : [1, 2, 3, 4, 5], date: date || '', debut: '09:00', fin: '10:00', pilier: 'clients', clientId: '', actions: [] })
  useEffect(() => { const k = e => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  return <div className="cx-veil" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <section className="cx-panel bl-edit" role="dialog" aria-modal="true" aria-label="Mes blocs de travail">
      <header><h2>Mes blocs de travail<small>Un bloc revient chaque semaine les jours cochés, ou une seule fois à une date. Ajoute le client et les actions à mener avec leur temps estimé.</small></h2>
        <button className="cx-close" onClick={onClose} aria-label="Fermer">×</button></header>
      {liste.length === 0 && <p>Pars de zéro, ou d’une proposition calée sur ton rythme (9 h – 13 h 30 puis 16 h – 19 h), que tu ajustes ensuite.
        <button className="mgc-link" onClick={() => setListe(PROPOSITION.map(b => ({ ...b, id: uid('blc'), date: '', clientId: '', actions: [] })))}> Partir de la proposition</button></p>}
      <ul className="bl-rows">{liste.map((b, i) => {
        const estime = b.actions.reduce((t, a) => t + (Number(a.minutes) || 0), 0)
        return <li key={b.id}>
        <div className="bl-ligne">
          <select aria-label="Quand" value={b.date ? 'date' : 'semaine'} onChange={e => setListe(l => l.map((x, j) => j !== i ? x : e.target.value === 'date' ? { ...x, date: today, jours: [] } : { ...x, date: '', jours: [1, 2, 3, 4, 5] }))}>
            <option value="semaine">Chaque semaine</option><option value="date">Un seul jour</option></select>
          {b.date ? <input type="date" aria-label="Date" min={today} value={b.date} onChange={e => upd(i, 'date', e.target.value)} />
            : <div className="bl-jours" role="group" aria-label="Jours">{JOURS_ORDRE.map(j => <button key={j} type="button" aria-pressed={b.jours.includes(j)} className={b.jours.includes(j) ? 'on' : ''} onClick={() => toggleJour(i, j)}>{JOURS_COURTS[j]}</button>)}</div>}
          <button type="button" className="bl-del" onClick={() => setListe(l => l.filter((_, j) => j !== i))} aria-label="Retirer ce bloc">×</button>
        </div>
        <div className="bl-ligne">
          <label className="j-sr" htmlFor={'bd' + i}>Début</label><input id={'bd' + i} type="time" step="900" value={b.debut} onChange={e => upd(i, 'debut', e.target.value)} />
          <span aria-hidden="true">→</span>
          <label className="j-sr" htmlFor={'bf' + i}>Fin</label><input id={'bf' + i} type="time" step="900" value={b.fin} onChange={e => upd(i, 'fin', e.target.value)} />
          <label className="j-sr" htmlFor={'bp' + i}>Pilier</label><select id={'bp' + i} value={b.pilier} onChange={e => setListe(l => l.map((x, j) => j !== i ? x : { ...x, pilier: e.target.value, clientId: e.target.value === 'clients' ? x.clientId : '' }))}>{Object.entries(PILIER_NOM).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          {b.pilier === 'clients' && <><label className="j-sr" htmlFor={'bc' + i}>Client</label><select id={'bc' + i} value={b.clientId || ''} onChange={e => upd(i, 'clientId', e.target.value)}>
            <option value="">Tous les clients</option>{clients.map(c => <option key={c.id} value={c.id}>{c.nom}</option>)}</select></>}
        </div>
        <div className="bl-acts-edit">
          {b.actions.map((a, k) => <div key={a.id} className="bl-ligne">
            <input className="bl-act-txt" aria-label="Action à mener" placeholder="Action à mener" value={a.texte} onChange={e => updAction(i, k, 'texte', e.target.value)} />
            <select aria-label="Temps estimé" value={a.minutes || 0} onChange={e => updAction(i, k, 'minutes', Number(e.target.value))}>
              {[0, 15, 30, 45, 60, 90, 120, 180].map(n => <option key={n} value={n}>{n ? duree(n).replace('~', '') : 'Temps ?'}</option>)}</select>
            <button type="button" className="bl-del" onClick={() => setListe(l => l.map((x, j) => j !== i ? x : { ...x, actions: x.actions.filter((_, m) => m !== k) }))} aria-label="Retirer cette action">×</button>
          </div>)}
          <button type="button" className="mgc-link" onClick={() => setListe(l => l.map((x, j) => j !== i ? x : { ...x, actions: [...x.actions, { id: uid('bla'), texte: '', minutes: 30, fait: false }] }))}>+ Action à mener</button>
          {estime > 0 && <small className={'bl-estime' + (estime > minutes(b) ? ' trop' : '')}>Temps estimé : {duree(estime).replace('~', '')} sur {minutes(b) > 0 ? duree(minutes(b)).replace('~', '') : '?'}</small>}
        </div>
        {erreurs[i] && <small className="j-piece-err">{erreurs[i]}</small>}
      </li>})}</ul>
      <button type="button" className="mgc-link" onClick={() => setListe(l => [...l, nouveau(today)])}>+ Bloc pour un jour précis</button>
      {' · '}<button type="button" className="mgc-link" onClick={() => setListe(l => [...l, nouveau('')])}>+ Bloc chaque semaine</button>
      <div className="bl-foot"><button className="j-btn-on" disabled={!canSave || erreurs.some(Boolean)} onClick={() => onSave(liste.map(b => ({ ...b, actions: b.actions.filter(a => a.texte.trim()) })))}>Enregistrer mes blocs</button></div>
    </section>
  </div>
}

function Sessions({ sessions, crm, saveCrm, canSave, act, onGo }) {
  const [open, setOpen] = useState(null)
  const s = sessions.find(x => x.k === open)
  useEffect(() => {
    if (!open) return
    const k = e => { if (e.key === 'Escape') setOpen(null) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [open])
  useEffect(() => { if (open && !s) setOpen(null) }, [open, s])
  const effacer = x => saveCrm(d => ({ ...d, messages: { ...d.messages, items: (d.messages?.items || []).map(y => y.id === x.id ? { ...y, vu: true } : y) } }), 'Message rangé.')
  const cibles = destinations(crm)
  if (!sessions.length) return <p className="se-vide">Aucune session aujourd’hui. Tout est à jour : avance ce qui compte pour toi.</p>
  return <>
    <ul className="se-list">{sessions.map(x => <li key={x.k}>
      <button className="se-card" style={{ '--c': x.couleur }} onClick={() => setOpen(x.k)}>
        <span className="se-pastille" aria-hidden="true">{x.lettre}</span>
        <span className="se-txt">
          <span className="se-ligne"><strong>{x.nom}</strong><span className="se-duree">{x.minutes ? x.duree : ''}</span></span>
          <span className="se-resume">{x.resume}</span>
          {x.premier && <span className="se-premier">{x.premier}</span>}
        </span>
        <span className="se-chev" aria-hidden="true">›</span>
      </button>
    </li>)}</ul>

    {s && <div className="cx-veil" onClick={e => { if (e.target === e.currentTarget) setOpen(null) }}>
      <section className="cx-panel se-panel" role="dialog" aria-modal="true" aria-label={'Session ' + s.nom} style={{ '--c': s.couleur }}>
        <header><span className="cx-pastille" aria-hidden="true">{s.lettre}</span><h2>{s.nom}<small>Session · {s.duree}</small></h2>
          <button className="cx-close" onClick={() => setOpen(null)} aria-label="Fermer">×</button></header>
        {s.rdv.length > 0 && <p className="se-rdv">Rendez-vous aujourd’hui : {s.rdv.map(e => e.start.slice(11, 16) + ' · ' + e.title).join(' ; ')}</p>}
        {s.valider.length > 0 && <AValider crm={crm} saveCrm={saveCrm} canSave={canSave} ids={s.valider.map(p => p.id)} />}
        {s.maintenant.length > 0 && <><h3>À faire maintenant</h3><ul className="mj-list">{s.maintenant.map(i => <Item key={i.id} i={i} canSave={canSave} act={act} cibles={cibles} ici={s.k} onGo={g => { setOpen(null); onGo(g, i.clientId) }} />)}</ul></>}
        {s.messages.length > 0 && <><h3>Messages</h3><ul className="cx-msgs">{s.messages.map(x => <li key={x.id}>
          <div><span className={'acc-src s-' + x.source}>{SRC[x.source]}</span> <strong>{x.sujet}</strong>
            <small>{x.de}{x.date ? ' · ' + ago(x.date) : ''}</small>{x.apercu && <p>{x.apercu}</p>}</div>
          <div className="cx-msg-act">{x.lien && <a href={x.lien} target="_blank" rel="noreferrer">Ouvrir</a>}
            <select aria-label={'Mettre ailleurs : ' + x.sujet} value="" disabled={!canSave} onChange={e => { const c = cibles.find(y => y.k === e.target.value); if (c) act.ranger({ ...x, titre: x.de + ' · ' + x.sujet }, c.k, c.nom) }}>
              <option value="">Mettre ailleurs…</option>{cibles.filter(c => c.k !== s.k).map(c => <option key={c.k} value={c.k}>{c.nom}</option>)}</select>
            <button disabled={!canSave} onClick={() => effacer(x)}>Traité</button></div></li>)}</ul></>}
        {s.ensuite.length > 0 && <details className="mj-more"><summary>Plus tard ({s.ensuite.length})</summary>
          <ul className="mj-list">{s.ensuite.map(i => <Item key={i.id} i={i} canSave={canSave} act={act} cibles={cibles} ici={s.k} onGo={g => { setOpen(null); onGo(g, i.clientId) }} />)}</ul></details>}
        {s.go && <button className="cx-go" onClick={() => { setOpen(null); onGo(s.go, s.client?.id) }}>{s.page}</button>}
      </section>
    </div>}
  </>
}

export default function GestoriaAccueil({ entries, crm, saveCrm, canSave, onGo }) {
  const today = todayInSpain()
  const year = Number(today.slice(0, 4))
  const lmStore = useLivementor()
  const [note, setNote] = useState('')
  const [newTask, setNewTask] = useState('')
  const [events, setEvents] = useState(null)
  const act = useActions(crm, saveCrm, today)

  // L'agenda se recharge quand on revient dans l'appli (téléphone, iPad) et toutes les 10 minutes.
  // En cas d'échec, on garde ce qu'on avait et on le dit, au lieu d'afficher « aucun rendez-vous ».
  const [agendaKo, setAgendaKo] = useState(false)
  const [agendaTick, setAgendaTick] = useState(0)
  useEffect(() => {
    const again = () => { if (document.visibilityState !== 'hidden') setAgendaTick(t => t + 1) }
    document.addEventListener('visibilitychange', again)
    window.addEventListener('focus', again)
    const timer = setInterval(again, 10 * 60000)
    return () => { document.removeEventListener('visibilitychange', again); window.removeEventListener('focus', again); clearInterval(timer) }
  }, [])
  useEffect(() => {
    let stop = false
    const load = (essai = 0) => fetch(`/api/gestoria-agenda?from=${today}&to=${addDays(today, 8)}`, { cache: 'no-store' })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(d => { if (!stop) { setEvents(d.events || []); setAgendaKo(false) } })
      .catch(() => { if (stop) return; if (essai < 2) setTimeout(() => load(essai + 1), 2500); else { setAgendaKo(true); setEvents(e => e || []) } })
    load()
    return () => { stop = true }
  }, [today, agendaTick])

  const m = useMemo(() => matrice({ entries, crm, today, lm: lmStore.loadState === 'ready' ? lmStore.data : null }), [entries, crm, today, lmStore.data, lmStore.loadState])
  const mine = entries.filter(e => (e.entity || 'independent') === 'independent' && e.kind === 'invoice')
  const billed = mine.filter(e => e.date.startsWith(today.slice(0, 7))).reduce((s, e) => s + baseCents(e), 0)
  const moisNom = new Date(today + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'long' })
  const due = mine.filter(e => e.payment !== 'paid').reduce((s, e) => s + e.amountCents, 0)
  const coming = crm.clients.map(c => clientPotential(entries, crm, c)).reduce((s, p) => s + p.rest + p.enCours, 0)
  const goal = crm.objectifs?.[2027] ?? 20000000
  const billed2027 = mine.filter(e => e.date.startsWith('2027')).reduce((s, e) => s + baseCents(e), 0)
  const msgs = (crm.messages?.items || []).filter(x => !x.vu).sort((a, b) => b.date.localeCompare(a.date))
  const al = crm.alfred || {}
  const inbox = (al.inbox || []).filter(x => !x.traite)

  // Aujourd'hui : rendez-vous du jour + urgent. À prévoir : les 7 jours suivants, rendez-vous et tout ce qui a une date.
  const evs = (events || []).slice().sort((a, b) => a.start.localeCompare(b.start))
  const todayEvents = evs.filter(e => e.start.slice(0, 10) === today)
  const urgent = m.faire
  const projets = crm.projets.filter(p => ['en_cours', 'a_demarrer'].includes(p.statut)).map(p => {
    const c = crm.clients.find(x => x.id === p.clientId)
    const a = p.actions.find(x => x.pour === 'amely' && !x.fait)
    const done = p.actions.filter(x => x.fait).length
    return c && c.statut !== 'archive' ? { p, c, a, pct: p.actions.length ? Math.round(done / p.actions.length * 100) : null } : null
  }).filter(Boolean).sort((x, y) => Number(!x.a) - Number(!y.a))
  const upcoming = {}
  for (const e of evs.filter(e => e.start.slice(0, 10) > today)) (upcoming[e.start.slice(0, 10)] ||= []).push({ kind: 'ev', e })
  const inWeek = i => i.echeance && i.echeance > today && i.echeance <= addDays(today, 7)
  for (const i of [...m.planifier, ...m.deleguer]) if (inWeek(i)) (upcoming[i.echeance] ||= []).push({ kind: 'item', i })
  const upcomingDays = Object.keys(upcoming).sort()
  const later = [...m.planifier, ...m.deleguer].filter(i => !inWeek(i))
  // Si la priorité d'Alfred a été cochée (tâche ou action faite), on passe à la suivante sans attendre son prochain passage.
  const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
  const same = (a, b) => { const x = norm(a), y = norm(b); return !!x && !!y && (x === y || (y.length > 8 && x.includes(y)) || (x.length > 8 && y.includes(x))) }
  const faits = [...(crm.taches || []).filter(t => t.fait).map(t => t.titre), ...crm.projets.flatMap(p => p.actions.filter(a => a.fait).map(a => a.label))]
  const prioFaites = (al.prioFaites || []).map(p => p.texte)
  const reportees = (al.prioReportees || []).filter(p => p.au > today).map(p => p.texte)
  const estFait = t => faits.some(f => same(f, t)) || prioFaites.some(f => same(f, t))
  const estReportee = t => reportees.some(f => same(f, t))
  const libre = t => !estFait(t) && !estReportee(t)
  const suivante = urgent.find(i => libre(i.titre))?.titre || ''
  const priorite = al.priorite && libre(al.priorite) ? al.priorite : suivante

  const [piece, setPiece] = useState(null)
  const [pieceErr, setPieceErr] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const joindre = file => {
    setPieceErr('')
    if (!file) return
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return setPieceErr('Un PDF ou une image (capture, photo).')
    if (file.size > 3 * 1024 * 1024) return setPieceErr('3 Mo maximum. Pour une photo, envoie-la en taille réduite.')
    setPiece(file)
  }
  const give = async () => {
    const t = note.trim()
    if (!t && !piece) return
    let fichier
    if (piece) {
      setEnvoi(true)
      try {
        const base64 = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = ko; r.readAsDataURL(piece) })
        const nom = piece.name && piece.name !== 'image.png' ? piece.name : 'capture-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.' + piece.type.split('/')[1]
        const res = await fetch('/api/gestoria-file', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nom, mime: piece.type, base64 }) })
        const a = await res.json()
        if (!res.ok) throw new Error(a.error)
        fichier = { id: a.id, nom: a.name, mime: a.mime }
      } catch (er) { setPieceErr(er.message || 'Envoi impossible, réessaie.'); setEnvoi(false); return }
      setEnvoi(false)
    }
    const ok = await act.give(t, fichier)
    if (ok !== false) { setNote(''); setPiece(null) }
  }
  const addToday = () => { const t = newTask.trim(); if (t) act.add(t, 'faire', today).then(ok => ok && setNewTask('')) }

  const prioItem = !priorite ? null : [...m.faire, ...m.planifier, ...m.deleguer].find(i => same(i.titre, priorite))
  // « C'est fait » : on note la priorité comme faite (elle disparaît tout de suite) et on coche la tâche ou l'élément lié, en un seul enregistrement.
  const prioDone = () => saveCrm(d => {
    const a = d.alfred || {}
    const alfred = { ...a, prioFaites: [...(a.prioFaites || []), { texte: priorite, le: today }].slice(-500) }; if (prioItem?.auto) alfred.ecartes = { ...a.ecartes, [prioItem.id]: today }; const msgId = prioItem?.auto && String(prioItem.id).startsWith('auto:msg:') ? String(prioItem.id).slice(9) : ''; const messages = msgId ? { ...d.messages, items: (d.messages?.items || []).map(m => m.id === msgId ? { ...m, vu: true } : m) } : d.messages
    const taches = prioItem && !prioItem.auto ? (d.taches || []).map(t => t.id === prioItem.id ? { ...t, fait: true, faitLe: today } : t) : d.taches
    return { ...d, alfred, messages, taches }
  }, 'Bravo, c’est fait.')
  // « Repousser à demain » : la priorité sort de l'encart jusqu'à demain ; une tâche à faire aujourd'hui passe à demain (rien n'est coché).
  const prioReport = () => saveCrm(d => {
    const a = d.alfred || {}
    const demain = addDays(today, 1)
    const alfred = { ...a, prioReportees: [...(a.prioReportees || []).filter(p => p.au > today), { texte: priorite, le: today, au: demain }].slice(-500) }; if (prioItem?.auto) alfred.reportes = { ...a.reportes, [prioItem.id]: demain }
    const taches = prioItem && !prioItem.auto ? (d.taches || []).map(t => t.id === prioItem.id && (!t.echeance || t.echeance <= today) ? { ...t, echeance: demain } : t) : d.taches
    return { ...d, alfred, taches }
  }, 'Repoussé à demain.')
  const nowHM = new Date().toTimeString().slice(0, 5)
  const weekItems = upcomingDays.flatMap(d => upcoming[d].map(x => ({ d, x })))
  const avant2027 = year < 2027
  const goalMois = Math.round(goal / 12)
  const pct = Math.min(100, Math.round((avant2027 ? billed / goalMois : billed2027 / goal) * 100))

  const sessions = sessionsDuJour({ m, crm, msgs, todayEvents, today })
  const nbValider = propositionsAValider(crm, today).length

  return <><FileAccueilV2 p={{ crm, saveCrm, canSave, onGo, act, m, msgs, today, todayEvents, events, agendaKo, setAgendaTick, priorite, prioItem, prioDone, prioReport, sessions, projets, al, inbox, note, setNote, piece, setPiece, pieceErr, envoi, give, joindre, billed, moisNom, due, pct, avant2027, weekItems, upcomingDays, upcoming, nowHM, newTask, setNewTask, addToday }} />{false && <div className="j">
    <header className="j-top">
      <div className="j-hello">
        <p className="j-date">{(d => d[0].toUpperCase() + d.slice(1))(new Date(today + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
        <h1>{hello()} Amely</h1>
        <p className="j-sous">{(n => n ? n + ' chose' + (n > 1 ? 's' : '') + ' à faire aujourd’hui' + (nbValider ? ' · ' + nbValider + ' à valider' : '') : 'Tout est à jour.')(sessions.reduce((t, x) => t + x.maintenant.length, 0))}</p>
      </div>
      <button className="j-chiffres" onClick={() => onGo('pilotage')} title="Voir le pilotage">
        <span>{money(billed)} facturés en {moisNom}</span>
        {due > 0 && <span className="warn">{money(due)} à encaisser</span>}
        <span>{avant2027 ? 'Rythme 2027' : 'Objectif 2027'} : {pct} %</span>
      </button>
    </header>

    <div className="j-layout">
      <div className="j-main">
        <form className="j-alfred j-vide" onSubmit={e => { e.preventDefault(); give() }}
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); joindre(e.dataTransfer.files?.[0]) }}>
          <Alfred size={40} title="Alfred, ton majordome" />
          <label className="j-sr" htmlFor="j-give">Vide ta tête</label>
          <input id="j-give" placeholder="Vide ta tête : une idée, une tâche, un truc perso, une capture…" value={note} onChange={e => setNote(e.target.value)}
            onPaste={e => { const f = [...(e.clipboardData?.files || [])][0]; if (f) { e.preventDefault(); joindre(f) } }} />
          <label className="j-joindre" title="Joindre un document ou une capture">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l9-9a3.7 3.7 0 0 1 5.2 5.2l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.3-8.3" /></svg>
            <span className="j-sr">Joindre un document ou une capture</span>
            <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => { joindre(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          <button disabled={!canSave || envoi || (!note.trim() && !piece)}>{envoi ? 'Envoi…' : 'Donner à Alfred'}</button>
          {piece && <span className="j-piece">{piece.name || 'Capture'} <button type="button" onClick={() => setPiece(null)} aria-label="Retirer le document">×</button></span>}
          {pieceErr && <small className="j-piece-err">{pieceErr}</small>}
          {inbox.length > 0 && <small>{inbox.length} en cours de classement par Alfred</small>}
        </form>

        {priorite && <section className="j-premier">
          <div className="j-section-head"><h2>À faire en premier</h2></div>
          <ul className="mj-list">
            <Item i={prioItem || { id: 'prio:' + priorite.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').slice(0, 80), titre: priorite, quadrant: 'faire', auto: true }} canSave={canSave} act={act} onGo={onGo} onDone={prioDone} onLater={prioReport} compact />
          </ul>
        </section>}

        <MaJournee sessions={sessions} crm={crm} saveCrm={saveCrm} canSave={canSave} act={act} onGo={onGo} today={today} todayEvents={todayEvents} majLe={al.majLe} sauf={priorite ? prioItem?.id : undefined} />

        <details className="j-tout">
          <summary>Voir tout : domaines, rapport d’Alfred, choses sans date</summary>
          <Cartes m={m} crm={crm} saveCrm={saveCrm} canSave={canSave} act={act} onGo={onGo} msgs={msgs} projets={projets} today={today} />
          {al.brief && <p className="j-brief-plat">{al.brief}</p>}
          {al.rapport && <ul className="j-rapport-plat">{al.rapport.split('\n').filter(l => l.trim()).map((l, k) => { const [t, ...r] = l.split(' : '); return <li key={k}>{r.length ? <><b>{t.replace(/^[-•]\s*/, '')}</b> {r.join(' : ')}</> : l}</li> })}</ul>}
        </details>
      </div>

      <aside className="j-side">
        <section className="j-panel">
          <header><h2>Aujourd’hui</h2><button onClick={() => onGo('agenda')}>Agenda</button></header>
          {agendaKo && <p className="acc-empty j-agenda-ko">Ton agenda ne répond pas pour l’instant. <button type="button" onClick={() => setAgendaTick(t => t + 1)}>Réessayer</button></p>}
          {events === null ? <p className="acc-empty">Chargement de ton agenda…</p> : agendaKo && todayEvents.length === 0 ? null : todayEvents.length === 0 ? <p className="acc-empty">Aucun rendez-vous. Journée libre pour avancer.</p> :
            <ol className="j-tl">{todayEvents.map((e, k) => {
              const passe = !e.allDay && (e.end || e.start).slice(11, 16) < nowHM
              const showNow = !e.allDay && !passe && (k === 0 || (todayEvents[k - 1].allDay || (todayEvents[k - 1].end || todayEvents[k - 1].start).slice(11, 16) < nowHM))
              return <React.Fragment key={e.id}>
                {showNow && <li className="j-now" aria-label="Maintenant"><span>{nowHM}</span></li>}
                <li className={'t-' + e.type + (passe ? ' passe' : '')}>
                  <span className="j-h">{e.allDay ? 'Journée' : e.start.slice(11, 16)}</span>
                  <span className="j-ev"><strong>{e.title}</strong>{e.lieu && !/^https?:/.test(e.lieu) && <small>{e.lieu}</small>}
                    {e.apprenantId && <button type="button" className="j-prepa" onClick={() => onGo('livementor', e.apprenantId)}>Fiche prépa</button>}</span>
                </li></React.Fragment>
            })}</ol>}
        </section>

        <details className="j-panel j-semaine">
          <summary><h2>Cette semaine</h2><small>{weekItems.length}</small></summary>
          {weekItems.length === 0 ? <p className="acc-empty">Rien de daté cette semaine.</p> :
            <ul className="j-week">{upcomingDays.map(d => <li key={d}>
              <span className="j-day">{(t => t[0].toUpperCase() + t.slice(1))(dayLabel(d, today))}</span>
              <ul>{upcoming[d].map((x, k) => <li key={k} className={x.kind === 'ev' ? 't-' + x.e.type : 't-task'}>
                <span className="j-h">{x.kind === 'ev' ? (x.e.allDay ? 'Journée' : x.e.start.slice(11, 16)) : 'Tâche'}</span>
                <span>{x.kind === 'ev' ? x.e.title : x.i.titre}</span></li>)}</ul>
            </li>)}</ul>}
          {later.length + m.plus_tard.length > 0 && <details className="mj-more">
            <summary>{later.length + m.plus_tard.length} autre{later.length + m.plus_tard.length > 1 ? 's' : ''} chose{later.length + m.plus_tard.length > 1 ? 's' : ''} sans date</summary>
            <ul className="mj-list">{[...later, ...m.plus_tard].map(i => <Item key={i.id} i={i} canSave={canSave} act={act} onGo={onGo} />)}</ul>
          </details>}
        </details>
      </aside></div></div>}</>
}

// Pictogrammes simples, un par agent.
const ICONES = {
  courrier: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  clients: <><circle cx="9" cy="8" r="3.2" /><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" /><path d="M16 4.8a3 3 0 0 1 0 6" /><path d="M18 13.8c1.9.7 3 2.6 3 5.2" /></>,
  commercial: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" /></>,
  communication: <><path d="M4 10v4h3l6 4V6L7 10H4z" /><path d="M16.5 9a4 4 0 0 1 0 6" /><path d="M19 6.5a7.5 7.5 0 0 1 0 11" /></>,
  compta: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></>,
  plateformes: <><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5" /></>,
  atelier: <><path d="M14.5 5.5a4 4 0 0 0-5 5L4 16l4 4 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-3-3z" /></>,
}
function Icone({ id }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONES[id] || <circle cx="12" cy="12" r="8" />}</svg>
}

// ---------- À valider : les actions prêtes des agents ----------
const TEXTE = ['reponse_question', 'compte_rendu', 'message_client']
function Apercu({ p }) {
  const x = p.payload || {}
  if (p.type === 'creneaux') return <ul className="av-list">{(x.dates || []).map(d => <li key={d}>{x.titre} · {d.replace('T', ' à ')}</li>)}</ul>
  if (p.type === 'actions') return <ul className="av-list">{(x.actions || []).map((a, i) => <li key={i}><strong>{a.pour === 'amely' ? 'Toi' : 'Client'} :</strong> {a.label}</li>)}</ul>
  if (p.type === 'etapes') return <ol className="av-list">{(x.plan || []).map((e, i) => <li key={i}><strong>{e.periode ? e.periode + ' · ' : ''}{e.titre}</strong>{e.client ? ' · client : ' + e.client : ''}</li>)}</ol>
  return null
}
function AValider({ crm, saveCrm, canSave, ids, sansTitre }) {
  const [edit, setEdit] = useState({})
  const liste = (crm.propositions || []).filter(p => p.statut === 'a_valider' && (!ids || ids.includes(p.id)))
  if (!liste.length) return null
  const nomAgent = id => AGENTS.find(a => a.id === id)?.nom || 'Un agent'
  const valider = p => saveCrm(d => appliquerProposition(d, p.id, edit[p.id] != null ? { texte: edit[p.id] } : {}), 'Validé et publié dans l’espace du client.')
  const refuser = p => saveCrm(d => refuserProposition(d, p.id), 'Écarté.')
  return <section className="av" aria-label="À valider">
    {!sansTitre && <h3>À valider <span className="av-n">{liste.length}</span></h3>}
    <ul>{liste.map(p => {
      const projet = crm.projets.find(x => x.id === p.projetId)
      const client = crm.clients.find(x => x.id === p.clientId)
      const q = p.type === 'reponse_question' && projet?.questions.find(x => x.id === p.payload.questionId)
      return <li key={p.id} className="av-item">
        <p className="av-meta">{TYPE_LABEL[p.type]} · préparé par {nomAgent(p.agent)}</p>
        <strong className="av-titre">{p.titre}</strong>
        {q && <blockquote className="av-q">« {q.texte} »</blockquote>}
        {TEXTE.includes(p.type) ? <textarea aria-label={'Texte : ' + p.titre} rows={Math.min(10, Math.max(3, String(edit[p.id] ?? p.payload.texte ?? '').split('\n').length + 1))}
          value={edit[p.id] ?? p.payload.texte ?? ''} onChange={e => setEdit(v => ({ ...v, [p.id]: e.target.value }))} /> : <Apercu p={p} />}
        {projet && !projet.visibleClient && <p className="av-warn">L’espace de ce projet n’est pas encore visible par le client : il le verra quand tu l’auras rendu visible.</p>}
        <div className="av-btns">
          <button className="av-ok" disabled={!canSave} onClick={() => valider(p)}>Valider et publier</button>
          <button className="av-no" disabled={!canSave} onClick={() => refuser(p)}>Écarter</button>
        </div>
      </li>
    })}</ul>
  </section>
}

// Page Équipe : Alfred, sa boîte, et l'état de chaque agent.
export function GestoriaEquipe({ crm, saveCrm, canSave }) {
  const al = crm.alfred || {}
  const inbox = (al.inbox || []).slice().reverse()
  const state = id => {
    const g = crm.agents?.[id]
    if (id === 'alfred') return { on: !!(g?.majLe || al.majLe), last: g?.majLe || al.majLe, resume: g?.resume || (al.priorite ? 'Priorité du jour : ' + al.priorite : 'Premier passage à 9 h'), attente: g?.attente }
    if (id === 'courrier') {
      const n = (crm.messages?.items || []).filter(x => !x.vu).length
      return { on: !!crm.messages?.majLe, last: crm.messages?.majLe, resume: g?.resume || (crm.messages?.majLe ? (n ? n + ' message' + (n > 1 ? 's' : '') + ' non lu' + (n > 1 ? 's' : '') : 'Tout est lu') : 'Premier relevé bientôt'), attente: g?.attente }
    }
    if (id === 'plateformes') {
      const last = crm.livementor?.releve?.date
      return { on: !!last, last, resume: g?.resume || (crm.livementor?.releve ? (crm.livementor.releve.montantCents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }) + ' HT ce mois · ' + crm.livementor.releve.actifs + ' apprenants actifs' : 'Relevés programmés'), attente: g?.attente }
    }
    return { on: !!g?.majLe, last: g?.majLe, resume: g?.resume || (id === 'courrier' ? 'Démarre quand ta boîte pro existe' : 'Premier passage programmé'), attente: g?.attente }
  }
  const SCHEDULE = { alfred: '8 h 07 · 13 h 07 · 19 h 07, juste après l’équipe', compta: 'Matin et soir', plateformes: 'Chaque matin', clients: 'Matin, midi et soir', commercial: 'Chaque matin', communication: 'Chaque matin', courrier: 'Matin, midi et soir', atelier: 'La nuit, et toutes les heures en journée si tu lui demandes' }
  const COULEUR = { alfred: '#103c42', clients: '#2e7d72', commercial: '#7a4bb0', communication: '#7a4bb0', compta: '#b5651d', plateformes: '#c0457a', courrier: '#24527a', atelier: '#103c42' }
  const chef = AGENTS.find(a => a.id === 'alfred')
  const s0 = state('alfred')
  const autres = AGENTS.filter(a => a.id !== 'alfred')
  const attendent = autres.filter(a => state(a.id).attente)
  const aClasser = inbox.filter(x => !x.traite)
  return <div className="eq">
    <header className="eq-top">
      <div><h1>Ton équipe</h1><p>Matin, midi et soir, l’équipe passe d’abord, puis Alfred rassemble tout et te fait le point. Ils préparent, tu valides : personne n’envoie, ne publie ni ne touche à ta compta sans toi.</p></div>
      {attendent.length > 0 && <span className="eq-pill">{attendent.length} attend{attendent.length > 1 ? 'ent' : ''} quelque chose de toi</span>}
    </header>

    <section className="eq-chef">
      <Alfred size={72} title="Alfred, ton majordome" />
      <div className="eq-chef-txt">
        <div className="eq-line"><strong>{chef.nom}</strong><span className={'eq-st' + (s0.on ? ' on' : '')}>{s0.on ? 'Actif' : 'Bientôt'}</span></div>
        <small>{chef.role} · {SCHEDULE.alfred}</small>
        <p>{s0.resume}</p>
        {s0.attente && <p className="eq-wait">Attend de toi : {s0.attente}</p>}
        <small>{s0.last ? 'Dernier passage ' + ago(s0.last) : ''}</small>
      </div>
      <div className="eq-chef-inbox"><strong>{aClasser.length}</strong><small>à classer dans sa boîte</small></div>
    </section>

    {attendent.length > 0 && <section className="eq-todo">
      <h2>À toi de jouer</h2>
      <ul>{attendent.map(a => <li key={a.id} style={{ '--c': COULEUR[a.id] || '#2e7d72' }}>
        <span className="eq-ic" aria-hidden="true"><Icone id={a.id} /></span>
        <div><strong>{a.nom}</strong><p>{state(a.id).attente}</p></div>
      </li>)}</ul>
    </section>}

    <section className="eq-list">
      <h2>L’équipe</h2>
      <ul>{autres.map(a => {
        const s = state(a.id)
        return <li key={a.id} style={{ '--c': COULEUR[a.id] || '#2e7d72' }}>
          <details>
            <summary>
              <span className="eq-ic" aria-hidden="true"><Icone id={a.id} /></span>
              <span className="eq-head">
                <span className="eq-name"><strong>{a.nom}</strong>{s.attente && <span className="eq-flag">pour toi</span>}</span>
                <span className="eq-meta"><span className={'eq-dot2' + (s.on ? ' on' : '')} aria-hidden="true" />{s.last ? 'Passé ' + ago(s.last) : (s.on ? 'Actif' : 'Bientôt')}</span>
                <span className="eq-res">{s.resume}</span>
              </span>
              <svg className="eq-chev" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
            </summary>
            <div className="eq-more">
              <p><span>Son rôle</span>{a.mission}</p>
              <p><span>Quand il passe</span>{SCHEDULE[a.id]}</p>
            </div>
          </details>
        </li>
      })}</ul>
    </section>

    <section className="eq-box">
      <header><h2>Ce qu’Alfred a appris de toi</h2><small>{(al.profil || []).length ? 'Retire ce qui est faux, il en tiendra compte.' : 'Il apprend à chaque passage.'}</small></header>
      {(al.profil || []).length === 0 ? <p className="acc-empty">Rien pour l’instant. Au fil de ce que tu lui confies, il notera tes habitudes et ta façon de ranger.</p> :
        <ul>{(al.profil || []).slice().reverse().map(x => <li key={x.id}>
          <span className="eq-dot" aria-hidden="true" />
          <div><p>{x.texte}</p>{x.le && <small>appris le {dateCourte(x.le)}</small>}</div>
          <button disabled={!canSave} onClick={() => saveCrm(d => ({ ...d, alfred: { ...d.alfred, profil: (d.alfred?.profil || []).filter(y => y.id !== x.id) } }), 'Retiré.')}>Retirer</button>
        </li>)}</ul>}
    </section>

    <section className="eq-box">
      <header><h2>La boîte d’Alfred</h2><small>{aClasser.length ? aClasser.length + ' à classer' : 'Tout est classé'}</small></header>
      {inbox.length === 0 ? <p className="acc-empty">Vide. Confie-lui quelque chose depuis « Ma journée ».</p> :
        <ul>{inbox.slice(0, 30).map(x => <li key={x.id} className={x.traite ? 'done' : ''}>
          <span className="eq-dot" aria-hidden="true" />
          <div><p>{x.texte}{x.fichier && <> {x.texte ? '· ' : ''}<a href={'/api/gestoria-file?id=' + x.fichier.id + '&name=' + encodeURIComponent(x.fichier.nom)} target="_blank" rel="noopener noreferrer">{x.fichier.nom} ↗</a></>}</p><small>{ago(x.date)}{x.traite ? ' · classé' + (x.resultat ? ' : ' + x.resultat : '') : ' · en attente'}</small></div>
          {!x.traite && <button disabled={!canSave} onClick={() => saveCrm(d => ({ ...d, alfred: { ...d.alfred, inbox: d.alfred.inbox.filter(y => y.id !== x.id) } }), 'Retiré.')}>Retirer</button>}
        </li>)}</ul>}
    </section>
  </div>
}

// ---------- Nouvel accueil : une seule file ----------
// À décider (5 max) → À faire maintenant (7 max) → Aujourd’hui → En attente → Plus tard → Terminé récemment.
// Chaque élément n’apparaît que dans une section : déduplication par identifiant stable,
// les messages clients et les propositions sont retirés des autres sections.
function normTitre(x) {
  return String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

// Importance et urgence lisibles séparément, domaine en étiquette (jamais de fausse échéance).
function badgesDe(i, crm) {
  const today = todayInSpain()
  const carte = CARTES.find(c => c.id === carteOf(i, crm ? motsClients(crm) : null))
  const important = i.quadrant === 'faire' || i.quadrant === 'planifier'
  const urgent = i.quadrant === 'faire' || i.quadrant === 'deleguer' || !!(i.echeance && i.echeance <= today)
  const ech = !i.echeance ? '' : i.echeance < today ? 'Échéance dépassée · ' + dateCourte(i.echeance)
    : i.echeance === today ? 'Pour aujourd’hui' : i.echeance === addDays(today, 1) ? 'Pour demain' : 'Pour le ' + dateCourte(i.echeance)
  return <span className="mj-badges">
    {carte && <span className="mj-badge domaine" style={{ '--c': carte.couleur }}>{carte.nom}</span>}
    <span className={'mj-badge' + (important ? ' important' : '')}>{important ? 'Important' : 'Moins important'}</span>
    <span className={'mj-badge' + (urgent ? ' urgent' : '')}>{urgent ? 'Urgent' : 'Pas urgent'}</span>
    {ech && <span className="mj-badge">{ech}</span>}
  </span>
}

function SectionFile({ titre, aide, replie, nb, children }) {
  if (replie) return <details className="j-file"><summary><h2>{titre}</h2>{nb != null && <small>{nb}</small>}</summary>
    <div className="j-file-body">{children}</div></details>
  return <section className="j-file"><div className="j-section-head"><h2>{titre}</h2>{aide && <small>{aide}</small>}</div>{children}</section>
}

function ListeMessages({ msgs, canSave, saveCrm }) {
  const effacer = x => saveCrm(d => ({ ...d, messages: { ...d.messages, items: (d.messages?.items || []).map(y => y.id === x.id ? { ...y, vu: true } : y) } }), 'Message traité.')
  return <ul className="cx-msgs">{msgs.map(x => <li key={x.id}>
    <div><span className={'acc-src s-' + x.source}>{SRC[x.source] || x.source}</span> <strong>{x.sujet}</strong>
      <small>{x.de}{x.date ? ' · ' + ago(x.date) : ''}</small>{x.apercu && <p>{x.apercu}</p>}</div>
    <div className="cx-msg-act">{x.lien && <a href={x.lien} target="_blank" rel="noreferrer">Ouvrir</a>}
      <button disabled={!canSave} onClick={() => effacer(x)}>Traité</button></div>
  </li>)}</ul>
}
function FileAccueil({ p }) {
  const { crm, saveCrm, canSave, onGo, act, m, msgs, today, todayEvents, events, agendaKo, setAgendaTick,
    priorite, prioItem, prioDone, prioReport, sessions, projets, al, inbox, note, setNote, piece, setPiece,
    pieceErr, envoi, give, joindre, billed, moisNom, due, pct, avant2027, weekItems, upcomingDays, upcoming,
    nowHM, newTask, setNewTask, addToday } = p
  const [filtre, setFiltre] = useState('tous')
  const mots = motsClients(crm)
  const vus = new Set()
  const garder = liste => liste.filter(i => { const k = String(i.id); if (vus.has(k)) return false; vus.add(k); return true })

  // 1. À décider : propositions à valider, puis messages clients non lus (les plus anciens d’abord).
  const propositions = propositionsAValider(crm, today).slice()
    .sort((a, b) => String(a.creeLe || a.date || '').localeCompare(String(b.creeLe || b.date || '')) || String(a.titre).localeCompare(String(b.titre)))
  // Les éléments agrégés « à valider » de la matrice doublent ces propositions : hors de la file.
  ;[...m.faire, ...m.planifier, ...m.deleguer, ...m.plus_tard].forEach(i => { if (String(i.id).startsWith('auto:valider:')) vus.add(String(i.id)) })
  const msgsDecider = msgs.filter(x => x.source === 'client').slice().sort((a, b) => String(a.date).localeCompare(String(b.date)))
  msgsDecider.forEach(x => vus.add('auto:msg:' + x.id))
  const propsVisibles = propositions.slice(0, 5)
  const msgsVisibles = msgsDecider.slice(0, Math.max(0, 5 - propsVisibles.length))
  const propsCachees = propositions.slice(propsVisibles.length)
  const msgsCaches = msgsDecider.slice(msgsVisibles.length)
  const nbDecisionsCachees = propsCachees.length + msgsCaches.length

  // 2. À faire maintenant : tri global urgence, échéance, ancienneté. La priorité d’Alfred passe en tête.
  const poids = { faire: 0, deleguer: 1, planifier: 2, plus_tard: 3 }
  const tri = (a, b) => (poids[a.quadrant] - poids[b.quadrant])
    || String(a.echeance || '9999').localeCompare(String(b.echeance || '9999'))
    || String(a.creeLe || '9999').localeCompare(String(b.creeLe || '9999'))
    || String(a.titre).localeCompare(String(b.titre))
  const bientot = addDays(today, 2)
  let candidats = [...m.faire, ...m.planifier.filter(i => i.echeance && i.echeance <= bientot)]
  if (prioItem && !candidats.some(i => i.id === prioItem.id)) candidats = [prioItem, ...candidats]
  candidats = garder(candidats.slice().sort(tri))
  if (prioItem) candidats = [candidats.find(i => i.id === prioItem.id), ...candidats.filter(i => i.id !== prioItem.id)].filter(Boolean)
  const prioSynthetique = priorite && !prioItem
    ? { id: 'prio:' + priorite.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').slice(0, 80), titre: priorite, quadrant: 'faire', auto: true } : null
  if (prioSynthetique && !vus.has(prioSynthetique.id)) { vus.add(prioSynthetique.id); candidats = [prioSynthetique, ...candidats] }

  // 4. En attente (délégué) et 5. Plus tard : tout le reste, sans doublon avec les sections ouvertes.
  const enAttente = garder(m.deleguer.slice().sort(tri))
  const plusTard = garder([...m.planifier, ...m.plus_tard].slice().sort(tri))

  // Les domaines filtrent la file, ils ne créent pas de files concurrentes.
  const domaines = CARTES.filter(c => candidats.some(i => carteOf(i, mots) === c.id))
  const fileFiltree = filtre === 'tous' ? candidats : candidats.filter(i => carteOf(i, mots) === filtre)
  const aFaireVisibles = fileFiltree.slice(0, 7)
  const aFaireCaches = fileFiltree.slice(7)

  // 6. Terminé récemment : preuve que « C’est fait » a été enregistré (14 derniers jours).
  const depuis = addDays(today, -14)
  const faitsTaches = (crm.taches || []).filter(t => t.fait && t.faitLe && t.faitLe >= depuis)
    .map(t => ({ id: 't:' + t.id, titre: t.titre, le: t.faitLe }))
  const titresFaits = new Set(faitsTaches.map(x => normTitre(x.titre)))
  const faitsPrio = (al.prioFaites || []).filter(x => x.le && x.le >= depuis && !titresFaits.has(normTitre(x.texte)))
    .map((x, k) => ({ id: 'p:' + k + ':' + x.le, titre: x.texte, le: x.le }))
  const termines = [...faitsTaches, ...faitsPrio].sort((a, b) => String(b.le).localeCompare(String(a.le))).slice(0, 15)

  const estPrio = i => !!((prioItem && i.id === prioItem.id) || (prioSynthetique && i.id === prioSynthetique.id))
  const ligne = i => <Item key={i.id} i={i} canSave={canSave} act={act} onGo={onGo} compact
    onDone={estPrio(i) ? prioDone : undefined} onLater={estPrio(i) ? prioReport : undefined} />
  return <div className="j">
    <header className="j-top"><div className="j-hello">
      <p className="j-date">{(d => d[0].toUpperCase() + d.slice(1))(new Date(today + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
      <h1>{hello()} Amely</h1>
      <p className="j-sous">Une seule file : décide, fais, puis souffle.</p>
    </div></header>

    <div className="j-layout"><div className="j-main">
      <form className="j-alfred j-vide" onSubmit={e => { e.preventDefault(); give() }}
        onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); joindre(e.dataTransfer.files?.[0]) }}>
        <Alfred size={40} title="Alfred, ton majordome" />
        <label className="j-sr" htmlFor="j-give">Vide ta tête</label>
        <input id="j-give" placeholder="Vide ta tête : une idée, une tâche, un truc perso, une capture…" value={note} onChange={e => setNote(e.target.value)}
          onPaste={e => { const f = [...(e.clipboardData?.files || [])][0]; if (f) { e.preventDefault(); joindre(f) } }} />
        <label className="j-joindre" title="Joindre un document ou une capture">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l9-9a3.7 3.7 0 0 1 5.2 5.2l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.3-8.3" /></svg>
          <span className="j-sr">Joindre un document ou une capture</span>
          <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => { joindre(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        <button disabled={!canSave || envoi || (!note.trim() && !piece)}>{envoi ? 'Envoi…' : 'Donner à Alfred'}</button>
        {piece && <span className="j-piece">{piece.name || 'Capture'} <button type="button" onClick={() => setPiece(null)} aria-label="Retirer le document">×</button></span>}
        {pieceErr && <small className="j-piece-err">{pieceErr}</small>}
        {inbox.length > 0 && <small>{inbox.length} en cours de classement par Alfred</small>}
      </form>

      <SectionFile titre="À décider" aide="Ce qui attend ta réponse ou ta validation">
        {propsVisibles.length === 0 && msgsVisibles.length === 0 && nbDecisionsCachees === 0
          ? <p className="acc-empty">Rien à décider pour l’instant.</p> : <>
          {propsVisibles.length > 0 && <AValider crm={crm} saveCrm={saveCrm} canSave={canSave} ids={propsVisibles.map(x => x.id)} sansTitre />}
          {msgsVisibles.length > 0 && <ListeMessages msgs={msgsVisibles} canSave={canSave} saveCrm={saveCrm} />}
          {nbDecisionsCachees > 0 && <details className="mj-more"><summary>Voir les {nbDecisionsCachees} autres décisions</summary>
            {propsCachees.length > 0 && <AValider crm={crm} saveCrm={saveCrm} canSave={canSave} ids={propsCachees.map(x => x.id)} sansTitre />}
            {msgsCaches.length > 0 && <ListeMessages msgs={msgsCaches} canSave={canSave} saveCrm={saveCrm} />}
          </details>}
        </>}
      </SectionFile>

      <SectionFile titre="À faire maintenant" aide="Commence par le premier">
        {domaines.length > 1 && <div className="j-filtres" role="group" aria-label="Filtrer par domaine">
          <button type="button" className={filtre === 'tous' ? 'on' : ''} aria-pressed={filtre === 'tous'} onClick={() => setFiltre('tous')}>Tous</button>
          {domaines.map(c => <button key={c.id} type="button" className={filtre === c.id ? 'on' : ''} aria-pressed={filtre === c.id}
            onClick={() => setFiltre(filtre === c.id ? 'tous' : c.id)}>{c.nom} · {candidats.filter(i => carteOf(i, mots) === c.id).length}</button>)}
        </div>}
        {aFaireVisibles.length === 0 ? <p className="acc-empty">{filtre === 'tous' ? 'Rien à faire maintenant. Tout est à jour.' : 'Rien à faire maintenant dans ce domaine.'}</p>
          : <ul className="mj-list">{aFaireVisibles.map(ligne)}</ul>}
        {aFaireCaches.length > 0 && <details className="mj-more"><summary>Et {aFaireCaches.length} autres, ensuite</summary>
          <ul className="mj-list">{aFaireCaches.map(ligne)}</ul></details>}
        <form className="acc-add" onSubmit={e => { e.preventDefault(); addToday() }}>
          <input placeholder="Ajouter une tâche à faire maintenant" value={newTask} onChange={e => setNewTask(e.target.value)} aria-label="Nouvelle tâche" />
          <button disabled={!canSave || !newTask.trim()}>Ajouter</button>
        </form>
      </SectionFile>
      <section className="j-file"><div className="j-section-head"><h2>Aujourd’hui</h2>
        <button type="button" className="mgc-link j-agenda-lien" onClick={() => onGo('agenda')}>Ouvrir l’agenda</button></div>
        {agendaKo && <p className="acc-empty j-agenda-ko">Ton agenda ne répond pas pour l’instant. <button type="button" onClick={() => setAgendaTick(t => t + 1)}>Réessayer</button></p>}
        {events === null ? <p className="acc-empty">Chargement de ton agenda…</p>
          : agendaKo && todayEvents.length === 0 ? null
          : todayEvents.length === 0 ? <p className="acc-empty">Aucun rendez-vous. Journée libre pour avancer.</p>
          : <ol className="j-tl">{todayEvents.map((e, k) => {
              const passe = !e.allDay && (e.end || e.start).slice(11, 16) < nowHM
              const showNow = !e.allDay && !passe && (k === 0 || (todayEvents[k - 1].allDay || (todayEvents[k - 1].end || todayEvents[k - 1].start).slice(11, 16) < nowHM))
              return <React.Fragment key={e.id}>
                {showNow && <li className="j-now" aria-label="Maintenant"><span>{nowHM}</span></li>}
                <li className={'t-' + e.type + (passe ? ' passe' : '')}>
                  <span className="j-h">{e.allDay ? 'Journée' : e.start.slice(11, 16)}</span>
                  <span className="j-ev"><strong>{e.title}</strong>{e.lieu && !/^https?:/.test(e.lieu) && <small>{e.lieu}</small>}
                    {e.apprenantId && <button type="button" className="j-prepa" onClick={() => onGo('livementor', e.apprenantId)}>Fiche prépa</button>}</span>
                </li></React.Fragment>
            })}</ol>}
      </section>

      <SectionFile titre="En attente" replie nb={enAttente.length + inbox.length}>
        {enAttente.length === 0 && inbox.length === 0 ? <p className="acc-empty">Rien en attente.</p> : <>
          {inbox.length > 0 && <ul className="j-fait">{inbox.map(x => <li key={x.id}><span aria-hidden="true">…</span>
            <span>{x.texte || 'Document confié à Alfred'}</span><small>chez Alfred · {ago(x.date)}</small></li>)}</ul>}
          {enAttente.length > 0 && <ul className="mj-list">{enAttente.map(ligne)}</ul>}
        </>}
      </SectionFile>

      <SectionFile titre="Plus tard" replie nb={plusTard.length}>
        {plusTard.length === 0 ? <p className="acc-empty">Rien pour plus tard.</p>
          : <ul className="mj-list">{plusTard.map(ligne)}</ul>}
      </SectionFile>

      <SectionFile titre="Terminé récemment" replie nb={termines.length}>
        {termines.length === 0
          ? <p className="acc-empty">Rien de terminé ces deux dernières semaines. Quand tu cliques « C’est fait », ça apparaîtra ici.</p>
          : <ul className="j-fait">{termines.map(x => <li key={x.id}><span className="ok" aria-hidden="true">✓</span>
              <span>{x.titre}</span><small>fait {ago(x.le)}</small></li>)}</ul>}
      </SectionFile>

      <details className="j-tout">
        <summary>Hors de la file : domaines, blocs, semaine, rapport d’Alfred, chiffres</summary>
        <button className="j-chiffres" onClick={() => onGo('pilotage')} title="Voir le pilotage">
          <span>{money(billed)} facturés en {moisNom}</span>
          {due > 0 && <span className="warn">{money(due)} à encaisser</span>}
          <span>{avant2027 ? 'Rythme 2027' : 'Objectif 2027'} : {pct} %</span>
        </button>
        <MaJournee sessions={sessions} crm={crm} saveCrm={saveCrm} canSave={canSave} act={act} onGo={onGo} today={today} todayEvents={todayEvents} majLe={al.majLe} sauf={priorite ? prioItem?.id : undefined} />
        <Cartes m={m} crm={crm} saveCrm={saveCrm} canSave={canSave} act={act} onGo={onGo} msgs={msgs} projets={projets} today={today} />
        <details className="j-panel j-semaine">
          <summary><h2>Cette semaine</h2><small>{weekItems.length}</small></summary>
          {weekItems.length === 0 ? <p className="acc-empty">Rien de daté cette semaine.</p> :
            <ul className="j-week">{upcomingDays.map(d => <li key={d}>
              <span className="j-day">{(t => t[0].toUpperCase() + t.slice(1))(dayLabel(d, today))}</span>
              <ul>{upcoming[d].map((x, k) => <li key={k} className={x.kind === 'ev' ? 't-' + x.e.type : 't-task'}>
                <span className="j-h">{x.kind === 'ev' ? (x.e.allDay ? 'Journée' : x.e.start.slice(11, 16)) : 'Tâche'}</span>
                <span>{x.kind === 'ev' ? x.e.title : x.i.titre}</span></li>)}</ul>
            </li>)}</ul>}
        </details>
        {al.brief && <p className="j-brief-plat">{al.brief}</p>}
        {al.rapport && <ul className="j-rapport-plat">{al.rapport.split('\n').filter(l => l.trim()).map((l, k) => { const [t, ...r] = l.split(' : '); return <li key={k}>{r.length ? <><b>{t.replace(/^[-•]\s*/, '')}</b> {r.join(' : ')}</> : l}</li> })}</ul>}
      </details>
    </div></div>
  </div>
}

// ---------- Accueil V2 : « Commence par ça », une seule première action ----------
// Choix du premier élément, uniquement à partir de données réelles, dans cet ordre :
// 1. la priorité du jour d’Alfred si elle existe ;
// 2. sinon la tâche urgente/importante dont l’échéance est dépassée ou aujourd’hui (plus ancienne d’abord) ;
// 3. sinon la décision bloquante la plus ancienne (proposition à valider, puis message client) ;
// 4. sinon la première tâche à faire maintenant.
// La suite immédiate (« Ensuite », 3 max) suit le même ordre ; tout le reste est replié.
function FileAccueilV2({ p }) {
  const { crm, saveCrm, canSave, onGo, act, m, msgs, today, todayEvents, events, agendaKo, setAgendaTick,
    priorite, prioItem, prioDone, prioReport, sessions, projets, al, inbox, note, setNote, piece, setPiece,
    pieceErr, envoi, give, joindre, billed, moisNom, due, pct, avant2027, weekItems, upcomingDays, upcoming,
    nowHM, newTask, setNewTask, addToday } = p
  const [filtre, setFiltre] = useState('tous')
  const mots = motsClients(crm)
  const vus = new Set()
  const garder = liste => liste.filter(i => { const k = String(i.id); if (vus.has(k)) return false; vus.add(k); return true })

  const propositions = propositionsAValider(crm, today).slice()
    .sort((a, b) => String(a.creeLe || a.date || '').localeCompare(String(b.creeLe || b.date || '')) || String(a.titre).localeCompare(String(b.titre)))
  ;[...m.faire, ...m.planifier, ...m.deleguer, ...m.plus_tard].forEach(i => { if (String(i.id).startsWith('auto:valider:')) vus.add(String(i.id)) })
  const msgsDecider = msgs.filter(x => x.source === 'client').slice().sort((a, b) => String(a.date).localeCompare(String(b.date)))
  msgsDecider.forEach(x => vus.add('auto:msg:' + x.id))

  const poids = { faire: 0, deleguer: 1, planifier: 2, plus_tard: 3 }
  const tri = (a, b) => (poids[a.quadrant] - poids[b.quadrant])
    || String(a.echeance || '9999').localeCompare(String(b.echeance || '9999'))
    || String(a.creeLe || '9999').localeCompare(String(b.creeLe || '9999'))
    || String(a.titre).localeCompare(String(b.titre))
  const bientot = addDays(today, 2)
  let candidats = [...m.faire, ...m.planifier.filter(i => i.echeance && i.echeance <= bientot)]
  if (prioItem && !candidats.some(i => i.id === prioItem.id)) candidats = [prioItem, ...candidats]
  candidats = garder(candidats.slice().sort(tri))
  const prioSynthetique = priorite && !prioItem
    ? { id: 'prio:' + priorite.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').slice(0, 80), titre: priorite, quadrant: 'faire', auto: true } : null
  if (prioSynthetique && !vus.has(prioSynthetique.id)) { vus.add(prioSynthetique.id); candidats = [prioSynthetique, ...candidats] }
  const enAttente = garder(m.deleguer.slice().sort(tri))
  const plusTard = garder([...m.planifier, ...m.plus_tard].slice().sort(tri))

  // Ordre unique de la file : échéances dues, décisions bloquantes, autres tâches ; priorité d’Alfred en tête.
  const entreeTache = i => ({ type: 'tache', id: 't:' + i.id, item: i })
  const dues = candidats.filter(i => i.echeance && i.echeance <= today)
  const autresTaches = candidats.filter(i => !(i.echeance && i.echeance <= today))
  const decisions = [...propositions.map(x => ({ type: 'proposition', id: 'p:' + x.id, prop: x })),
    ...msgsDecider.map(x => ({ type: 'message', id: 'm:' + x.id, msg: x }))]
  let ordre = [...dues.map(entreeTache), ...decisions, ...autresTaches.map(entreeTache)]
  const idPrio = prioItem ? 't:' + prioItem.id : prioSynthetique ? 't:' + prioSynthetique.id : null
  if (idPrio) ordre = [ordre.find(e => e.id === idPrio), ...ordre.filter(e => e.id !== idPrio)].filter(Boolean)
  const premier = ordre[0] || null
  const ensuite = ordre.slice(1, 4)
  const dejaVus = new Set(ordre.slice(0, 4).map(e => e.id))
  const propsRestantes = propositions.filter(x => !dejaVus.has('p:' + x.id))
  const msgsRestants = msgsDecider.filter(x => !dejaVus.has('m:' + x.id))
  const tachesRestantes = candidats.filter(i => !dejaVus.has('t:' + i.id))

  const raison = e => {
    if (!e) return ''
    if (idPrio && e.id === idPrio) return 'C’est la priorité qu’Alfred a mise en tête pour aujourd’hui.'
    if (e.type === 'proposition') {
      const d = e.prop.creeLe || e.prop.date
      return 'Décision bloquante : elle attend ta validation' + (d ? ' depuis le ' + dateCourte(String(d).slice(0, 10)) : '') + '.'
    }
    if (e.type === 'message') return 'Un client attend ta réponse' + (e.msg.date ? ' depuis ' + ago(e.msg.date) : '') + '.'
    const i = e.item
    if (i.echeance && i.echeance < today) return 'Échéance dépassée depuis le ' + dateCourte(i.echeance) + ', et c’est urgent et important.'
    if (i.echeance === today) return 'À faire pour aujourd’hui, et c’est urgent et important.'
    if (i.echeance) return 'Urgent et important, pour le ' + dateCourte(i.echeance) + '.'
    return 'Urgent et important : c’est le premier de la file.'
  }

  // Événement imminent réel : dans l’heure qui vient, ou en cours.
  const enMinutes = hm => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5))
  const imminent = todayEvents.find(e => !e.allDay && e.start.slice(0, 10) === today
    && enMinutes(e.start.slice(11, 16)) - enMinutes(nowHM) >= 0 && enMinutes(e.start.slice(11, 16)) - enMinutes(nowHM) <= 60
    && enMinutes((e.end || e.start).slice(11, 16)) > enMinutes(nowHM))

  const domaines = CARTES.filter(c => tachesRestantes.some(i => carteOf(i, mots) === c.id))
  const fileFiltree = filtre === 'tous' ? tachesRestantes : tachesRestantes.filter(i => carteOf(i, mots) === filtre)
  const aFaireVisibles = fileFiltree.slice(0, 7)
  const aFaireCaches = fileFiltree.slice(7)

  const depuis = addDays(today, -14)
  const faitsTaches = (crm.taches || []).filter(t => t.fait && t.faitLe && t.faitLe >= depuis)
    .map(t => ({ id: 't:' + t.id, titre: t.titre, le: t.faitLe }))
  const titresFaits = new Set(faitsTaches.map(x => normTitre(x.titre)))
  const faitsPrio = (al.prioFaites || []).filter(x => x.le && x.le >= depuis && !titresFaits.has(normTitre(x.texte)))
    .map((x, k) => ({ id: 'p:' + k + ':' + x.le, titre: x.texte, le: x.le }))
  const termines = [...faitsTaches, ...faitsPrio].sort((a, b) => String(b.le).localeCompare(String(a.le))).slice(0, 15)

  const estPrio = i => !!((prioItem && i.id === prioItem.id) || (prioSynthetique && i.id === prioSynthetique.id))
  const ligne = i => <Item key={i.id} i={i} canSave={canSave} act={act} onGo={onGo} compact
    onDone={estPrio(i) ? prioDone : undefined} onLater={estPrio(i) ? prioReport : undefined} />
  const rendreEntree = e => e.type === 'tache' ? <ul className="mj-list">{ligne(e.item)}</ul>
    : e.type === 'proposition' ? <AValider crm={crm} saveCrm={saveCrm} canSave={canSave} ids={[e.prop.id]} sansTitre />
    : <ListeMessages msgs={[e.msg]} canSave={canSave} saveCrm={saveCrm} />

  const agendaContenu = <>
    {agendaKo && <p className="acc-empty j-agenda-ko">Ton agenda ne répond pas pour l’instant. <button type="button" onClick={() => setAgendaTick(t => t + 1)}>Réessayer</button></p>}
    {events === null ? <p className="acc-empty">Chargement de ton agenda…</p>
      : agendaKo && todayEvents.length === 0 ? null
      : todayEvents.length === 0 ? <p className="acc-empty">Aucun rendez-vous. Journée libre pour avancer.</p>
      : <ol className="j-tl">{todayEvents.map((e, k) => {
          const passe = !e.allDay && (e.end || e.start).slice(11, 16) < nowHM
          const showNow = !e.allDay && !passe && (k === 0 || (todayEvents[k - 1].allDay || (todayEvents[k - 1].end || todayEvents[k - 1].start).slice(11, 16) < nowHM))
          return <React.Fragment key={e.id}>
            {showNow && <li className="j-now" aria-label="Maintenant"><span>{nowHM}</span></li>}
            <li className={'t-' + e.type + (passe ? ' passe' : '')}>
              <span className="j-h">{e.allDay ? 'Journée' : e.start.slice(11, 16)}</span>
              <span className="j-ev"><strong>{e.title}</strong>{e.lieu && !/^https?:/.test(e.lieu) && <small>{e.lieu}</small>}
                {e.apprenantId && <button type="button" className="j-prepa" onClick={() => onGo('livementor', e.apprenantId)}>Fiche prépa</button>}</span>
            </li></React.Fragment>
        })}</ol>}
  </>

  return <div className="j">
    <header className="j-top"><div className="j-hello">
      <p className="j-date">{(d => d[0].toUpperCase() + d.slice(1))(new Date(today + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
      <h1>{hello()} Amely</h1>
      <p className="j-sous">Commence par la première carte, le reste peut attendre.</p>
    </div></header>

    <div className="j-layout"><div className="j-main">
      <section className="j-file j-commence">
        <h2>{premier ? 'Commence par ça' : 'Rien à commencer pour le moment'}</h2>
        
        {premier ? <><p className="j-raison">{raison(premier)}</p>{rendreEntree(premier)}</>
          : <p className="j-raison">Aucune décision ni tâche ouverte ne t’attend. Tout est à jour.</p>}
      </section>

      {ensuite.length > 0 && <SectionFile titre="Ensuite" aide="Dans cet ordre">
        {ensuite.map((e, k) => <div key={e.id} className="j-ensuite-item"><span className="j-num" aria-hidden="true">{k + 2}</span>{rendreEntree(e)}</div>)}
      </SectionFile>}

      <form className="j-alfred j-vide" onSubmit={e => { e.preventDefault(); give() }}
        onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); joindre(e.dataTransfer.files?.[0]) }}>
        <Alfred size={40} title="Alfred, ton majordome" />
        <label className="j-sr" htmlFor="j-give">Vide ta tête</label>
        <input id="j-give" placeholder="Vide ta tête : une idée, une tâche, un truc perso, une capture…" value={note} onChange={e => setNote(e.target.value)}
          onPaste={e => { const f = [...(e.clipboardData?.files || [])][0]; if (f) { e.preventDefault(); joindre(f) } }} />
        <label className="j-joindre" title="Joindre un document ou une capture">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l9-9a3.7 3.7 0 0 1 5.2 5.2l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.3-8.3" /></svg>
          <span className="j-sr">Joindre un document ou une capture</span>
          <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => { joindre(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        <button disabled={!canSave || envoi || (!note.trim() && !piece)}>{envoi ? 'Envoi…' : 'Donner à Alfred'}</button>
        {piece && <span className="j-piece">{piece.name || 'Capture'} <button type="button" onClick={() => setPiece(null)} aria-label="Retirer le document">×</button></span>}
        {pieceErr && <small className="j-piece-err">{pieceErr}</small>}
        {inbox.length > 0 && <small>{inbox.length} en cours de classement par Alfred</small>}
      </form>

      <SectionFile titre="À décider" replie nb={propsRestantes.length + msgsRestants.length}>
        {propsRestantes.length === 0 && msgsRestants.length === 0
          ? <p className="acc-empty">Rien d’autre à décider.</p> : <>
          {propsRestantes.length > 0 && <AValider crm={crm} saveCrm={saveCrm} canSave={canSave} ids={propsRestantes.map(x => x.id)} sansTitre />}
          {msgsRestants.length > 0 && <ListeMessages msgs={msgsRestants} canSave={canSave} saveCrm={saveCrm} />}
        </>}
      </SectionFile>

      <SectionFile titre="À faire maintenant" replie nb={tachesRestantes.length}>
        {domaines.length > 1 && <div className="j-filtres" role="group" aria-label="Filtrer par domaine">
          <button type="button" className={filtre === 'tous' ? 'on' : ''} aria-pressed={filtre === 'tous'} onClick={() => setFiltre('tous')}>Tous</button>
          {domaines.map(c => <button key={c.id} type="button" className={filtre === c.id ? 'on' : ''} aria-pressed={filtre === c.id}
            onClick={() => setFiltre(filtre === c.id ? 'tous' : c.id)}>{c.nom} · {tachesRestantes.filter(i => carteOf(i, mots) === c.id).length}</button>)}
        </div>}
        {aFaireVisibles.length === 0 ? <p className="acc-empty">{filtre === 'tous' ? 'Rien d’autre à faire maintenant.' : 'Rien d’autre à faire maintenant dans ce domaine.'}</p>
          : <ul className="mj-list">{aFaireVisibles.map(ligne)}</ul>}
        {aFaireCaches.length > 0 && <details className="mj-more"><summary>Et {aFaireCaches.length} autres, ensuite</summary>
          <ul className="mj-list">{aFaireCaches.map(ligne)}</ul></details>}
        <form className="acc-add" onSubmit={e => { e.preventDefault(); addToday() }}>
          <input placeholder="Ajouter une tâche à faire maintenant" value={newTask} onChange={e => setNewTask(e.target.value)} aria-label="Nouvelle tâche" />
          <button disabled={!canSave || !newTask.trim()}>Ajouter</button>
        </form>
      </SectionFile>

      {imminent ? <section className="j-file"><div className="j-section-head"><h2>Aujourd’hui</h2>
        <button type="button" className="mgc-link j-agenda-lien" onClick={() => onGo('agenda')}>Ouvrir l’agenda</button></div>{agendaContenu}</section>
      : <SectionFile titre="Aujourd’hui" replie nb={todayEvents.length}>
        <button type="button" className="mgc-link" onClick={() => onGo('agenda')}>Ouvrir l’agenda</button>{agendaContenu}
      </SectionFile>}

      <SectionFile titre="En attente" replie nb={enAttente.length + inbox.length}>
        {enAttente.length === 0 && inbox.length === 0 ? <p className="acc-empty">Rien en attente.</p> : <>
          {inbox.length > 0 && <ul className="j-fait">{inbox.map(x => <li key={x.id}><span aria-hidden="true">…</span>
            <span>{x.texte || 'Document confié à Alfred'}</span><small>chez Alfred · {ago(x.date)}</small></li>)}</ul>}
          {enAttente.length > 0 && <ul className="mj-list">{enAttente.map(ligne)}</ul>}
        </>}
      </SectionFile>

      <SectionFile titre="Plus tard" replie nb={plusTard.length}>
        {plusTard.length === 0 ? <p className="acc-empty">Rien pour plus tard.</p>
          : <ul className="mj-list">{plusTard.map(ligne)}</ul>}
      </SectionFile>

      <SectionFile titre="Terminé récemment" replie nb={termines.length}>
        {termines.length === 0
          ? <p className="acc-empty">Rien de terminé ces deux dernières semaines. Quand tu cliques « C’est fait », ça apparaîtra ici.</p>
          : <ul className="j-fait">{termines.map(x => <li key={x.id}><span className="ok" aria-hidden="true">✓</span>
              <span>{x.titre}</span><small>fait {ago(x.le)}</small></li>)}</ul>}
      </SectionFile>

      <details className="j-tout">
        <summary>Hors de la file : domaines, blocs, semaine, rapport d’Alfred, chiffres</summary>
        <button className="j-chiffres" onClick={() => onGo('pilotage')} title="Voir le pilotage">
          <span>{money(billed)} facturés en {moisNom}</span>
          {due > 0 && <span className="warn">{money(due)} à encaisser</span>}
          <span>{avant2027 ? 'Rythme 2027' : 'Objectif 2027'} : {pct} %</span>
        </button>
        <MaJournee sessions={sessions} crm={crm} saveCrm={saveCrm} canSave={canSave} act={act} onGo={onGo} today={today} todayEvents={todayEvents} majLe={al.majLe} sauf={priorite ? prioItem?.id : undefined} />
        <Cartes m={m} crm={crm} saveCrm={saveCrm} canSave={canSave} act={act} onGo={onGo} msgs={msgs} projets={projets} today={today} />
        <details className="j-panel j-semaine">
          <summary><h2>Cette semaine</h2><small>{weekItems.length}</small></summary>
          {weekItems.length === 0 ? <p className="acc-empty">Rien de daté cette semaine.</p> :
            <ul className="j-week">{upcomingDays.map(d => <li key={d}>
              <span className="j-day">{(t => t[0].toUpperCase() + t.slice(1))(dayLabel(d, today))}</span>
              <ul>{upcoming[d].map((x, k) => <li key={k} className={x.kind === 'ev' ? 't-' + x.e.type : 't-task'}>
                <span className="j-h">{x.kind === 'ev' ? (x.e.allDay ? 'Journée' : x.e.start.slice(11, 16)) : 'Tâche'}</span>
                <span>{x.kind === 'ev' ? x.e.title : x.i.titre}</span></li>)}</ul>
            </li>)}</ul>}
        </details>
        {al.brief && <p className="j-brief-plat">{al.brief}</p>}
        {al.rapport && <ul className="j-rapport-plat">{al.rapport.split('\n').filter(l => l.trim()).map((l, k) => { const [t, ...r] = l.split(' : '); return <li key={k}>{r.length ? <><b>{t.replace(/^[-•]\s*/, '')}</b> {r.join(' : ')}</> : l}</li> })}</ul>}
      </details>
    </div></div>
  </div>
}
