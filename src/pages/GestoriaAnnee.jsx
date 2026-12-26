import React, { useState } from 'react'
import { ACTIVITES, ANNEE, MOIS, basculer, moisCourant, objectifsDuMois, semainesDuMois } from '../lib/gestoria-annee.mjs'
import { todayInSpain } from '../lib/gestoria-calendar.mjs'
import './gestoria-annee.css'

// Mon année 2027 : Range Ton Biz, Vivre à Majorque et LiveMentor, à égalité.
// Chaque activité a 4 objectifs par mois. Vivre à Majorque a en plus une enquête par semaine.

const jour = iso => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
const compte = liste => liste.filter(x => x.fait).length

function Jauge({ faits, total }) {
  return <div className="an-jauge" role="img" aria-label={faits + ' sur ' + total}><span style={{ width: (total ? faits / total * 100 : 0) + '%' }} /></div>
}

function Case({ coche, onChange, disabled, children }) {
  return <label className={'an-case' + (coche ? ' fait' : '')}><input type="checkbox" checked={coche} disabled={disabled} onChange={onChange} /><span>{children}</span></label>
}

export function TroisActivites({ crm, today, onGo }) {
  const mois = moisCourant(today)
  return <section className="an-trois" aria-label={'Mes objectifs de ' + MOIS[mois - 1].toLowerCase()}>
    <h2>Mes objectifs de {MOIS[mois - 1].toLowerCase()}</h2>
    <div>{ACTIVITES.map(a => {
      const objectifs = objectifsDuMois(crm.annee, a.id, mois)
      const suivant = objectifs.find(o => !o.fait)
      return <button key={a.id} type="button" onClick={() => onGo(a.id)}>
        <span className="an-ligne"><strong>{a.nom}</strong><b>{compte(objectifs)}/{objectifs.length}</b></span>
        <Jauge faits={compte(objectifs)} total={objectifs.length} />
        <small>{suivant ? suivant.texte : 'Tout est fait ce mois-ci.'}</small>
      </button>
    })}</div>
  </section>
}

function Objectifs({ activite, mois, annee, changer, canSave }) {
  const [edition, setEdition] = useState(null)
  const liste = objectifsDuMois(annee, activite, mois)
  async function enregistrer(event) {
    event.preventDefault()
    const textes = Object.fromEntries(liste.map(o => [o.id, edition[o.id]]))
    if (await changer(a => ({ ...a, textes: { ...a.textes, ...textes } }), 'Objectifs enregistrés.')) setEdition(null)
  }
  return <section className="an-carte">
    <div className="an-ligne"><h2>Mes 4 objectifs</h2><b>{compte(liste)}/{liste.length}</b></div>
    <Jauge faits={compte(liste)} total={liste.length} />
    {edition ? <form className="an-form" onSubmit={enregistrer}>
      {liste.map((o, i) => <label key={o.id}>Objectif {i + 1}<input maxLength={200} value={edition[o.id]} onChange={e => setEdition({ ...edition, [o.id]: e.target.value })} /></label>)}
      <div className="an-actions"><button className="mgc-primary" disabled={!canSave}>Enregistrer</button><button type="button" onClick={() => setEdition(null)}>Annuler</button></div>
    </form> : <>
      {liste.map(o => <Case key={o.id} coche={o.fait} disabled={!canSave} onChange={() => changer(a => basculer(a, o.id))}>{o.texte}</Case>)}
      <button type="button" className="an-lien" onClick={() => setEdition(Object.fromEntries(liste.map(o => [o.id, o.texte])))}>Changer mes objectifs</button>
    </>}
  </section>
}

function Semaine({ s, changer, canSave }) {
  const [edition, setEdition] = useState(null)
  const champ = k => ({ value: edition[k], onChange: e => setEdition({ ...edition, [k]: e.target.value }) })
  async function enregistrer(event) {
    event.preventDefault()
    if (await changer(a => ({ ...a, semaines: { ...a.semaines, [s.date]: edition } }), 'Semaine enregistrée.')) setEdition(null)
  }
  return <article className="an-carte">
    <p className="an-date">Semaine du {jour(s.date)}</p>
    {edition ? <form className="an-form" onSubmit={enregistrer}>
      <label>Enquête<input autoFocus maxLength={200} {...champ('sujet')} /></label>
      <label>Titre pour Google<input maxLength={200} {...champ('titre')} /></label>
      <label>Mes notes et mes sources<textarea rows={5} maxLength={3000} {...champ('notes')} /></label>
      <div className="an-actions"><button className="mgc-primary" disabled={!canSave}>Enregistrer</button><button type="button" onClick={() => setEdition(null)}>Annuler</button></div>
    </form> : <>
      <h3>{s.sujet}</h3>
      {!s.repos && <dl><dt>Où</dt><dd>{s.lieu}</dd><dt>À photographier</dt><dd>{s.terrain}</dd>{s.titre && <><dt>Titre Google</dt><dd>{s.titre}</dd></>}</dl>}
      {s.notes && <p className="an-notes">{s.notes}</p>}
      <div className="an-ligne an-avance"><span>Publié et terminé</span><b>{compte(s.etapes)}/{s.etapes.length}</b></div>
      <Jauge faits={compte(s.etapes)} total={s.etapes.length} />
      {s.etapes.map(e => <Case key={e.id} coche={e.fait} disabled={!canSave} onChange={() => changer(a => basculer(a, s.date + '-' + e.id))}>{e.label}</Case>)}
      <button type="button" className="an-lien" onClick={() => setEdition({ sujet: s.sujet, titre: s.titre, notes: s.notes })}>Modifier ou ajouter mes notes</button>
    </>}
  </article>
}

export default function GestoriaAnnee({ activite, vue, crm, saveCrm, canSave, onGo }) {
  const [mois, setMois] = useState(() => moisCourant(todayInSpain()))
  const annee = crm.annee || {}
  const changer = (update, message = 'C’est noté.') => saveCrm(data => ({ ...data, annee: update(data.annee || {}) }), message)
  const nom = ACTIVITES.find(a => a.id === activite).nom

  if (vue === 'annee') return <div className="an">
    <header><h1>Plan éditorial {ANNEE}</h1><p>Une enquête par semaine. Touche un mois pour le travailler.</p></header>
    {MOIS.map((m, i) => {
      const semaines = semainesDuMois(annee, i + 1)
      return <section key={m} className="an-carte an-mois">
        <button type="button" onClick={() => { setMois(i + 1); onGo('vam') }}><h2>{m}</h2><span>Ouvrir ce mois</span></button>
        <ul>{semaines.map(s => <li key={s.date}><time dateTime={s.date}>{jour(s.date)}</time><span>{s.sujet}</span><b>{compte(s.etapes)}/{s.etapes.length}</b></li>)}</ul>
      </section>
    })}
  </div>

  return <div className="an">
    <header className="an-tete"><h1>{nom}</h1>
      <div className="an-choix">
        <button type="button" aria-label="Mois précédent" disabled={mois === 1} onClick={() => setMois(mois - 1)}>‹</button>
        <select aria-label="Mois" value={mois} onChange={e => setMois(Number(e.target.value))}>{MOIS.map((m, i) => <option key={m} value={i + 1}>{m} {ANNEE}</option>)}</select>
        <button type="button" aria-label="Mois suivant" disabled={mois === 12} onClick={() => setMois(mois + 1)}>›</button>
      </div></header>
    <Objectifs key={activite + mois} activite={activite} mois={mois} annee={annee} changer={changer} canSave={canSave} />
    {activite === 'vam' && <><h2 className="an-titre">Mes enquêtes du mois</h2>
      <div className="an-grille">{semainesDuMois(annee, mois).map(s => <Semaine key={s.date} s={s} changer={changer} canSave={canSave} />)}</div></>}
  </div>
}
