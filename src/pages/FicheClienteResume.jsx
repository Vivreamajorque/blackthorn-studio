import React, { useState } from 'react'
import { todayInSpain } from '../lib/gestoria-calendar.mjs'
import { indexEtapeEnCours, statutEtape } from '../lib/gestoria-etapes.mjs'

// Fiche cliente allégée (11 décembre 2026) : les étapes du devis en cartes
// de travail — une carte par étape (titre, période, statut, ce que fait
// Amely, ce que fait la cliente, actions en cours). L'étape en cours est
// ouverte et en évidence, les autres repliées. Rien d'autre en haut :
// l'argent, les messages et le détail vivent plus bas, repliés.

const tableau = v => (Array.isArray(v) ? v : [])
const STATUT = {
  faite: ['Faite ✓', '#2f6b4f', '#dcf0e4'],
  en_cours: ['En cours', '#103c42', '#9fd3c7'],
  a_venir: ['À venir', '#6b6252', '#f1ead9'],
}

function ActionsEtape({ projet, actions, canSave, onToggle }) {
  if (!actions.length) return null
  const ligne = a => <li key={a.id} style={{ listStyle: 'none' }}>
    <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: a.pour === 'amely' ? 'pointer' : 'default' }}>
      <input type="checkbox" checked={a.fait} disabled={!canSave || a.pour !== 'amely'}
        onChange={() => onToggle(projet, a)} style={{ width: 18, height: 18, accentColor: '#2e7d72', flex: 'none' }} />
      <span style={a.fait ? { textDecoration: 'line-through', color: '#6b6252' } : undefined}>
        {a.label}{a.detail && !a.fait ? <small style={{ display: 'block', color: '#6b6252' }}>{a.detail}</small> : null}
      </span>
    </label>
  </li>
  const mine = actions.filter(a => a.pour === 'amely')
  const theirs = actions.filter(a => a.pour !== 'amely')
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 14, marginTop: 10 }}>
    {mine.length > 0 && <div><h4 style={{ margin: '0 0 6px' }}>Ton côté</h4>
      <ul style={{ margin: 0, padding: 0, display: 'grid', gap: 6 }}>{mine.map(ligne)}</ul></div>}
    {theirs.length > 0 && <div><h4 style={{ margin: '0 0 6px' }}>Son côté</h4>
      <ul style={{ margin: 0, padding: 0, display: 'grid', gap: 6 }}>{theirs.map(ligne)}</ul></div>}
  </div>
}

function CarteEtape({ projet, etape, index, statut, actions, canSave, onToggle, onEtapeEnCours }) {
  const [ouvert, setOuvert] = useState(statut === 'en_cours')
  const [label, couleur, fond] = STATUT[statut]
  const enCours = statut === 'en_cours'
  return <article style={{
    border: enCours ? '2px solid #9fd3c7' : '1px solid #e7dcc4', borderRadius: 16,
    padding: enCours ? 18 : 14, background: enCours ? '#ddefea' : '#fffdf8', color: '#103c42',
    opacity: statut === 'a_venir' ? 0.85 : 1,
    boxShadow: enCours ? '0 10px 26px rgba(46,125,114,.16)' : 'none',
  }}>
    <header style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      <span aria-hidden="true" style={{
        width: 34, height: 34, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center',
        fontWeight: 800, background: enCours ? '#9fd3c7' : fond, color: enCours ? '#103c42' : couleur,
      }}>{statut === 'faite' ? '✓' : index + 1}</span>
      <div style={{ flex: 1, minWidth: 180 }}>
        <strong style={{ fontSize: enCours ? 18 : 16 }}>{etape.titre || 'Étape ' + (index + 1)}</strong>
        {etape.periode && <div style={{ color: '#6b6252', fontSize: 14 }}>{etape.periode}</div>}
      </div>
      <span style={{ background: fond, color: couleur, borderRadius: 999, padding: '3px 12px', fontWeight: 700, fontSize: 13 }}>{label}</span>
      {!enCours && <button type="button" onClick={() => setOuvert(o => !o)} aria-expanded={ouvert}
        style={{ background: 'none', border: 0, color: '#2e7d72', fontWeight: 700, cursor: 'pointer' }}>
        {ouvert ? 'Replier' : 'Voir'}</button>}
    </header>
    {(enCours || ouvert) && <div>
      {etape.amely && <p style={{ margin: '10px 0 0' }}><strong>Tu fais :</strong> {etape.amely}</p>}
      {etape.client && <p style={{ margin: '6px 0 0' }}><strong>Elle fait :</strong> {etape.client}</p>}
      <ActionsEtape projet={projet} actions={actions} canSave={canSave} onToggle={onToggle} />
      {!enCours && onEtapeEnCours && <button type="button" disabled={!canSave} onClick={() => onEtapeEnCours(projet, etape)}
        style={{ marginTop: 12, background: 'none', border: '1px solid #2e7d72', color: '#2e7d72', borderRadius: 999, padding: '6px 14px', fontWeight: 700, cursor: 'pointer' }}>
        C’est l’étape en cours</button>}
    </div>}
  </article>
}

export default function FicheClienteResume({ client = {}, projects = [], canSave, onToggleAction, onEtapeEnCours }) {
  const today = todayInSpain()
  const projets = tableau(projects).filter(p => p.statut !== 'livre')
  const avecPlan = projets.filter(p => tableau(p.plan).length)
  if (!avecPlan.length) return null
  return <div style={{ display: 'grid', gap: 16, margin: '14px 0' }}>
    {avecPlan.map(p => {
      const enCours = indexEtapeEnCours(p, today)
      const actions = tableau(p.actions)
      // Actions rattachées à une étape par leur groupe ; les autres, ouvertes,
      // vivent dans la carte de l'étape en cours (c'est là qu'on travaille).
      const actionsDe = (etape, i) => actions.filter(a =>
        a.groupe ? a.groupe === etape.titre || a.groupe === String(i + 1)
          : i === enCours && !a.fait)
      const visio = [...tableau(p.creneaux).filter(c => c.reserve).map(c => c.date), p.prochainRdv]
        .filter(d => d && d.slice(0, 10) >= today).sort()[0]
      return <section key={p.id} aria-label={'Étapes de travail · ' + p.nom}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'baseline', marginBottom: 10 }}>
          <h2 style={{ margin: 0, fontSize: 19 }}>Étapes de travail</h2>
          <span style={{ color: '#6b6252' }}>{p.nom}
            {visio ? ' · prochaine visio le ' + new Date(visio.slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + (visio.length > 10 ? ' à ' + visio.slice(11, 16).replace(':', ' h ') : '') : ''}</span>
        </div>
        <div style={{ display: 'grid', gap: 10 }}>
          {p.plan.map((etape, i) => <CarteEtape key={etape.id || i} projet={p} etape={etape} index={i}
            statut={statutEtape(i, enCours)} actions={actionsDe(etape, i)}
            canSave={canSave} onToggle={onToggleAction} onEtapeEnCours={onEtapeEnCours} />)}
        </div>
      </section>
    })}
  </div>
}
