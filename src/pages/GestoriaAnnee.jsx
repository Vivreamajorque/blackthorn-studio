import React, { useState } from 'react'
import { ACTIVITES, ANNEE, MOIS, basculer, lirePublications, moisCourant, objectifsDuMois, semainesDuMois } from '../lib/gestoria-annee.mjs'
import { todayInSpain } from '../lib/gestoria-calendar.mjs'
import './gestoria-annee.css'

// Mon année 2027 : Range Ton Biz, Vivre à Majorque et LiveMentor, à égalité.
// Chaque activité a 4 objectifs par mois. Vivre à Majorque a en plus le plan éditorial, vide au départ : Amely le construit.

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
  const ouvrir = () => setEdition({ sujet: s.sujet, lieu: s.lieu, photo: s.photo, titre: s.titre, notes: s.notes, publications: s.publications.map(p => p.texte).join('\n') })
  const modifier = (f, message) => changer(a => ({ ...a, semaines: { ...a.semaines, [s.date]: { ...a.semaines?.[s.date], ...f(a.semaines?.[s.date] || {}) } } }), message)
  async function enregistrer(event) {
    event.preventDefault()
    if (await modifier(avant => ({ ...edition, publications: lirePublications(edition.publications, avant.publications) }), 'Semaine enregistrée.')) setEdition(null)
  }
  const cocher = i => modifier(avant => ({ publications: (avant.publications || []).map((p, j) => j === i ? { ...p, fait: !p.fait } : p) }))
  return <article className="an-carte">
    <p className="an-date">Semaine du {jour(s.date)}</p>
    {edition ? <form className="an-form" onSubmit={enregistrer}>
      <label>Mon sujet<input autoFocus maxLength={200} {...champ('sujet')} /></label>
      <label>Où<input maxLength={200} {...champ('lieu')} /></label>
      <label>À photographier<input maxLength={300} {...champ('photo')} /></label>
      <label>Titre pour Google<input maxLength={200} {...champ('titre')} /></label>
      <label>Ce que je publie, une ligne par publication<textarea rows={5} {...champ('publications')} /></label>
      <label>Mes notes et mes sources<textarea rows={4} maxLength={3000} {...champ('notes')} /></label>
      <div className="an-actions"><button className="mgc-primary" disabled={!canSave}>Enregistrer</button><button type="button" onClick={() => setEdition(null)}>Annuler</button></div>
    </form> : s.vide ? <button type="button" className="an-remplir" onClick={ouvrir}>Remplir cette semaine</button> : <>
      {s.sujet && <h3>{s.sujet}</h3>}
      <dl>{[['Où', s.lieu], ['À photographier', s.photo], ['Titre Google', s.titre]].map(([k, v]) => v && <React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>
      {s.notes && <p className="an-notes">{s.notes}</p>}
      {s.publications.length > 0 && <>
        <div className="an-ligne an-avance"><span>Publié</span><b>{compte(s.publications)}/{s.publications.length}</b></div>
        <Jauge faits={compte(s.publications)} total={s.publications.length} />
        {s.publications.map((p, i) => <Case key={i} coche={p.fait} disabled={!canSave} onChange={() => cocher(i)}>{p.texte}</Case>)}
      </>}
      <button type="button" className="an-lien" onClick={ouvrir}>Modifier</button>
    </>}
  </article>
}

export default function GestoriaAnnee({ activite, vue, crm, saveCrm, canSave, onGo }) {
  const [mois, setMois] = useState(() => moisCourant(todayInSpain()))
  const annee = crm.annee || {}
  const changer = (update, message = 'C’est noté.') => saveCrm(data => ({ ...data, annee: update(data.annee || {}) }), message)
  const nom = ACTIVITES.find(a => a.id === activite).nom

  if (vue === 'annee') return <div className="an">
    <header><h1>Plan éditorial {ANNEE}</h1><p>Je le construis mois par mois.</p></header>
    {MOIS.map((m, i) => {
      const semaines = semainesDuMois(annee, i + 1)
      return <section key={m} className="an-carte an-mois">
        <button type="button" onClick={() => { setMois(i + 1); onGo('vam') }}><h2>{m}</h2><span>Ouvrir ce mois</span></button>
        <ul>{semaines.map(s => <li key={s.date}><time dateTime={s.date}>{jour(s.date)}</time><span className={s.sujet ? '' : 'an-date'}>{s.sujet || 'À choisir'}</span>{s.publications.length > 0 && <b>{compte(s.publications)}/{s.publications.length}</b>}</li>)}</ul>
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
    {activite === 'vam' && <><h2 className="an-titre">Mes semaines du mois</h2>
      <div className="an-grille">{semainesDuMois(annee, mois).map(s => <Semaine key={s.date} s={s} changer={changer} canSave={canSave} />)}</div></>}
  </div>
}
