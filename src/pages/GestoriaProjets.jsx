import React, { useState } from 'react'
import { uid } from '../lib/gestoria-crm'
import { formatDate, todayInSpain } from '../lib/gestoria-calendar.mjs'
import './gestoria-clients.css'
import './gestoria-projets.css'

const ETATS = [['idee', 'Idée'], ['en_test', 'En test'], ['termine', 'Terminé']]
const etatLabel = etat => ETATS.find(([k]) => k === etat)?.[1] || 'Idée'
const ordreEtat = { en_test: 0, idee: 1, termine: 2 }
const PHASES = [['a_faire', 'À faire'], ['en_cours', 'En cours'], ['fait', 'Fait'], ['bloque', 'Bloqué']]
// Où on en est, en une ligne : phase en cours, sinon la prochaine pas faite.
function resumePhases(p) {
  const ph = p.phases || []
  if (!ph.length) return ''
  const faits = ph.filter(x => x.etat === 'fait').length
  const actuelle = ph.find(x => x.etat === 'en_cours') || ph.find(x => x.etat !== 'fait')
  return faits + '/' + ph.length + (actuelle ? ' · ' + (actuelle.etat === 'en_cours' ? 'En cours : ' : 'Prochaine : ') + actuelle.titre : ' · toutes faites')
}
// Une seule phase en cours : en mettre une en cours remet l'autre à faire.
const avecPhase = (phases, i, etat) => phases.map((x, j) =>
  j === i ? { ...x, etat } : (etat === 'en_cours' && x.etat === 'en_cours' ? { ...x, etat: 'a_faire' } : x))

// Une personne = Amely, ou une cliente précise. C'est cette clé qui
// garantit un seul test vivant par personne.
const personneOf = p => p.proprietaireType === 'cliente'
  ? 'cliente:' + (p.clientId || p.proprietaireNom || '')
  : 'amely'

const vide = () => ({
  id: '', proprietaireType: 'amely', clientId: '', proprietaireNom: 'Amely',
  titre: '', reve: '', etat: 'idee', specialiste: '', specialisteAngle: '',
  hypothese: '', analyse: '', plusPetitTest: '', reussiSi: '', coutTemps: '',
  coutArgent: '', dateDecision: '', decisionQuand: '', phases: [], preuves: [], verdict: '',
  creeLe: '', majLe: '',
})

function nomProprietaire(p, clients) {
  if (p.proprietaireType !== 'cliente') return p.proprietaireNom || 'Amely'
  return p.proprietaireNom || clients.find(c => c.id === p.clientId)?.nom || 'Cliente'
}

function decisionCourte(p) {
  if (p.dateDecision) return 'Décision le ' + formatDate(p.dateDecision)
  if (p.decisionQuand) return 'Décision : ' + p.decisionQuand
  return 'Décision pas encore calée'
}

// Le test déjà vivant de la même personne, s'il y en a un autre.
function testVivant(labo, projet) {
  return labo.find(p => p.id !== projet.id && p.etat === 'en_test' && personneOf(p) === personneOf(projet))
}

function blocageTest(labo, projet, clients) {
  const autre = testVivant(labo, projet)
  if (!autre) return ''
  const qui = projet.proprietaireType === 'cliente' ? nomProprietaire(projet, clients) : 'Toi'
  return qui + (projet.proprietaireType === 'cliente' ? ' a' : ' as') +
    ' déjà un test en cours : « ' + (autre.titre || 'sans titre') +
    ' ». Un seul test vivant par personne, pour y voir clair. Termine celui-là, ou remets-le en idée, et celui-ci pourra passer en test.'
}

function Champ({ titre, children }) {
  return <div className="labo-champ"><h4>{titre}</h4>{children}</div>
}

function Texte({ valeur, vide: texteVide = 'Pas encore défini.' }) {
  return valeur?.trim()
    ? <p className="labo-texte">{valeur}</p>
    : <p className="labo-pas-encore">{texteVide}</p>
}

function ChoixProprietaire({ valeur, clients, projet, onChange }) {
  const connu = valeur === 'amely' || clients.some(c => c.id === valeur)
  return <select value={valeur} onChange={e => onChange(e.target.value)}>
    <option value="amely">Moi</option>
    {!connu && projet && <option value={valeur}>{nomProprietaire(projet, clients)}</option>}
    {clients.map(c => <option key={c.id} value={c.id}>{c.nom}</option>)}
  </select>
}

const appliquerProprietaire = (p, choix, clients) => choix === 'amely'
  ? { ...p, proprietaireType: 'amely', clientId: '', proprietaireNom: 'Amely' }
  : { ...p, proprietaireType: 'cliente', clientId: choix,
      proprietaireNom: clients.find(c => c.id === choix)?.nom || p.proprietaireNom || '' }

function EditionProjet({ projet, clients, labo, saving, onSave, onClose }) {
  const [p, setP] = useState({ ...vide(), ...projet, phases: (projet.phases || []).map(x => ({ ...x })), preuves: (projet.preuves || []).map(x => ({ ...x })) })
  const [blocage, setBlocage] = useState('')
  const f = k => ({ value: p[k] || '', onChange: e => setP({ ...p, [k]: e.target.value }) })
  const setPreuve = (i, k, v) => setP({ ...p, preuves: p.preuves.map((x, j) => j === i ? { ...x, [k]: v } : x) })
  const setPhase = (i, k, v) => setP({ ...p, phases: k === 'etat' ? avecPhase(p.phases, i, v) : p.phases.map((x, j) => j === i ? { ...x, [k]: v } : x) })

  function enregistrer() {
    // Déplacer une carte en test vers une autre personne ne doit pas
    // créer un deuxième test vivant pour elle.
    if (p.etat === 'en_test') {
      const raison = blocageTest(labo, p, clients)
      if (raison) { setBlocage(raison); return }
    }
    onSave({ ...p, titre: p.titre.trim(),
      phases: p.phases.filter(x => x.titre?.trim()), preuves: p.preuves.filter(x => x.date || x.texte?.trim()) })
  }

  return <div className="mgc-form labo-edition">
    <div className="mgc-cols">
      <label>Titre<input autoFocus {...f('titre')} /></label>
      <label>Pour qui<ChoixProprietaire projet={p} clients={clients}
        valeur={p.proprietaireType === 'cliente' ? p.clientId : 'amely'}
        onChange={choix => { setBlocage(''); setP(appliquerProprietaire(p, choix, clients)) }} /></label>
    </div>
    <label>Le rêve<textarea {...f('reve')} /></label>
    <div className="mgc-cols">
      <label>Le spécialiste<input placeholder="Qui regarde ce projet, et de quel métier" {...f('specialiste')} /></label>
      <label>Son angle<input placeholder="Ce qu’il regarde en premier" {...f('specialisteAngle')} /></label>
    </div>
    <label>L’hypothèse<textarea {...f('hypothese')} /></label>
    <label>L’analyse du spécialiste<textarea {...f('analyse')} /></label>
    <label>Le plus petit test<textarea {...f('plusPetitTest')} /></label>
    <label>Réussi si<textarea {...f('reussiSi')} /></label>
    <div className="mgc-cols">
      <label>Coût en temps<input {...f('coutTemps')} /></label>
      <label>Coût en argent<input {...f('coutArgent')} /></label>
    </div>
    <div className="mgc-cols">
      <label>Date de décision<input type="date" {...f('dateDecision')} /></label>
      <label>Ou quand, en mots<input placeholder="Au retour du restaurateur, en mars" {...f('decisionQuand')} /></label>
    </div>
    <div className="labo-preuves-edition">
      <span className="labo-label">Les phases de test, dans l’ordre</span>
      {p.phases.map((phase, i) => <div key={i} className="labo-preuve-ligne">
        <input aria-label="Titre de la phase" value={phase.titre || ''} onChange={e => setPhase(i, 'titre', e.target.value)} />
        <select aria-label="État de la phase" value={phase.etat || 'a_faire'} onChange={e => setPhase(i, 'etat', e.target.value)}>
          {PHASES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <input aria-label="Détail de la phase" placeholder="Une ligne" value={phase.detail || ''} onChange={e => setPhase(i, 'detail', e.target.value)} />
        <button type="button" aria-label="Retirer cette phase" onClick={() => setP({ ...p, phases: p.phases.filter((_, j) => j !== i) })}>Retirer</button>
      </div>)}
      <button type="button" className="labo-ghost"
        onClick={() => setP({ ...p, phases: [...p.phases, { titre: '', etat: 'a_faire', detail: '', preuve: '' }] })}>+ Une phase</button>
    </div>
    <div className="labo-preuves-edition">
      <span className="labo-label">Les preuves</span>
      {p.preuves.map((preuve, i) => <div key={i} className="labo-preuve-ligne">
        <input type="date" aria-label="Date de la preuve" value={preuve.date || ''}
          onChange={e => setPreuve(i, 'date', e.target.value)} />
        <input aria-label="La preuve" value={preuve.texte || ''}
          onChange={e => setPreuve(i, 'texte', e.target.value)} />
        <button type="button" aria-label="Retirer cette preuve"
          onClick={() => setP({ ...p, preuves: p.preuves.filter((_, j) => j !== i) })}>Retirer</button>
      </div>)}
      <button type="button" className="labo-ghost"
        onClick={() => setP({ ...p, preuves: [...p.preuves, { date: todayInSpain(), texte: '' }] })}>+ Une preuve</button>
    </div>
    <label>Le verdict<textarea {...f('verdict')} /></label>
    {blocage && <p className="labo-blocage" role="status">{blocage}</p>}
    <div className="labo-actions">
      <button type="button" className="mgc-primary" disabled={saving || !p.titre.trim()} onClick={enregistrer}>Enregistrer</button>
      <button type="button" className="labo-ghost" disabled={saving} onClick={onClose}>Annuler</button>
    </div>
  </div>
}

function CarteProjet({ projet, clients, labo, ouverte, onToggle, canSave, saving, onSave }) {
  const [edition, setEdition] = useState(false)
  const [blocage, setBlocage] = useState('')
  const p = { ...vide(), ...projet }

  function changerEtat(etat) {
    if (etat === 'en_test') {
      const raison = blocageTest(labo, p, clients)
      if (raison) { setBlocage(raison); return }
    }
    setBlocage('')
    onSave({ ...p, etat }, 'État du projet enregistré.')
  }

  return <article className={'labo-carte labo-' + (p.etat || 'idee')}>
    <button type="button" className="labo-tete" aria-expanded={ouverte} onClick={onToggle}>
      <span className="labo-tete-texte">
        <strong>{p.titre || 'Sans titre'}</strong>
        <span>{nomProprietaire(p, clients)} · {decisionCourte(p)}</span>
        {resumePhases(p) && <span className="labo-avancement">{resumePhases(p)}</span>}
      </span>
      <span className="labo-etat">{etatLabel(p.etat)}</span>
      <span className="labo-chevron" aria-hidden="true">{ouverte ? '▴' : '▾'}</span>
    </button>
    {ouverte && <div className="labo-corps">
      {edition
        ? <EditionProjet projet={p} clients={clients} labo={labo} saving={saving}
            onClose={() => setEdition(false)}
            onSave={draft => onSave(draft, 'Projet enregistré.').then(ok => ok && setEdition(false))} />
        : <>
          <div className="labo-actions">
            <label className="labo-etat-choix">État
              <select value={p.etat || 'idee'} disabled={!canSave} onChange={e => changerEtat(e.target.value)}>
                {ETATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select></label>
            <button type="button" className="labo-ghost" disabled={!canSave} onClick={() => setEdition(true)}>Modifier</button>
          </div>
          {blocage && <p className="labo-blocage" role="status">{blocage}</p>}
          {(p.phases || []).length > 0 && <Champ titre="Les phases de test">
            <ol className="labo-phases">{p.phases.map((phase, i) => <li key={i} className={'labo-phase labo-phase-' + (phase.etat || 'a_faire')}>
              <span className="labo-phase-marque" aria-hidden="true">{phase.etat === 'fait' ? '✓' : phase.etat === 'en_cours' ? '●' : phase.etat === 'bloque' ? '◐' : '○'}</span>
              <span className="labo-phase-texte"><strong>{phase.titre}</strong>
                {phase.detail && <span>{phase.detail}</span>}
                {phase.preuve && <span className="labo-phase-preuve">Fini quand : {phase.preuve}</span>}</span>
              <select aria-label={'État : ' + phase.titre} value={phase.etat || 'a_faire'} disabled={!canSave}
                onChange={e => onSave({ ...p, phases: avecPhase(p.phases, i, e.target.value) }, 'Phase enregistrée.')}>
                {PHASES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </li>)}</ol>
          </Champ>}
          <Champ titre="Le rêve"><Texte valeur={p.reve} /></Champ>
          <Champ titre="Le spécialiste">
            {p.specialiste?.trim() || p.specialisteAngle?.trim()
              ? <>{p.specialiste?.trim() && <p className="labo-texte"><strong>{p.specialiste}</strong></p>}
                  {p.specialisteAngle?.trim() && <p className="labo-texte">{p.specialisteAngle}</p>}</>
              : <p className="labo-pas-encore">Pas encore défini.</p>}
          </Champ>
          <Champ titre="L’hypothèse"><Texte valeur={p.hypothese} /></Champ>
          <Champ titre="L’analyse du spécialiste">
            <Texte valeur={p.analyse} vide="Pas encore d’analyse. Demande-la à Muse, sous l’angle du spécialiste." />
          </Champ>
          <Champ titre="Le plus petit test"><Texte valeur={p.plusPetitTest} /></Champ>
          <Champ titre="Réussi si"><Texte valeur={p.reussiSi} /></Champ>
          <div className="labo-deux">
            <Champ titre="Coût en temps"><Texte valeur={p.coutTemps} /></Champ>
            <Champ titre="Coût en argent"><Texte valeur={p.coutArgent} /></Champ>
          </div>
          <Champ titre="La décision">
            {p.dateDecision || p.decisionQuand
              ? <p className="labo-texte">{[p.dateDecision && 'Le ' + formatDate(p.dateDecision), p.decisionQuand].filter(Boolean).join(' · ')}</p>
              : <p className="labo-pas-encore">Pas encore calée.</p>}
          </Champ>
          <Champ titre="Les preuves">
            {(p.preuves || []).length
              ? <ul className="labo-preuves">{p.preuves.map((preuve, i) => <li key={i}>
                  {preuve.date && <span>{formatDate(preuve.date)}</span>}{preuve.texte}</li>)}</ul>
              : <p className="labo-pas-encore">Rien pour le moment.</p>}
          </Champ>
          <Champ titre="Le verdict"><Texte valeur={p.verdict} vide="Pas encore tranché." /></Champ>
        </>}
    </div>}
  </article>
}

function NouvelleIdee({ clients, saving, onSave, onClose }) {
  const [p, setP] = useState(vide())
  return <section className="labo-nouvelle">
    <h3>Une idée</h3>
    <div className="mgc-form">
      <label>Titre<input autoFocus value={p.titre} onChange={e => setP({ ...p, titre: e.target.value })} /></label>
      <label>Pour qui<ChoixProprietaire clients={clients}
        valeur={p.proprietaireType === 'cliente' ? p.clientId : 'amely'}
        onChange={choix => setP(appliquerProprietaire(p, choix, clients))} /></label>
      <label>Le rêve<textarea value={p.reve} onChange={e => setP({ ...p, reve: e.target.value })} /></label>
      <p className="labo-pas-encore">C’est tout pour l’instant. Le spécialiste, le test et le reste se définissent ensuite, dans la carte.</p>
      <div className="labo-actions">
        <button type="button" className="mgc-primary" disabled={saving || !p.titre.trim()}
          onClick={() => onSave({ ...p, titre: p.titre.trim() })}>Garder cette idée</button>
        <button type="button" className="labo-ghost" disabled={saving} onClick={onClose}>Annuler</button>
      </div>
    </div>
  </section>
}

export default function GestoriaProjets({ crm, saveCrm, canSave, saving }) {
  const labo = crm.labo || []
  const clients = [...(crm.clients || [])].sort((a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr'))
  const [ouverte, setOuverte] = useState(null)
  const [nouvelle, setNouvelle] = useState(false)

  // Même patron d’écriture que la prospection : saveCrm reçoit la
  // fonction qui transforme le crm à jour, labo absent toléré.
  const enregistrer = (projet, msg) => saveCrm(data => {
    const actuel = data.labo || []
    const maintenant = new Date().toISOString()
    const complet = { ...projet, majLe: maintenant, creeLe: projet.creeLe || maintenant }
    return { ...data, labo: actuel.some(x => x.id === projet.id)
      ? actuel.map(x => x.id === projet.id ? complet : x)
      : [complet, ...actuel] }
  }, msg)

  function creer(draft) {
    const projet = { ...draft, id: uid('labo') }
    enregistrer(projet, 'Idée gardée.').then(ok => {
      if (ok) { setNouvelle(false); setOuverte(projet.id) }
    })
  }

  const tries = [...labo].sort((a, b) =>
    (ordreEtat[a.etat] ?? 1) - (ordreEtat[b.etat] ?? 1) ||
    (a.titre || '').localeCompare(b.titre || '', 'fr'))
  const miens = tries.filter(p => p.proprietaireType !== 'cliente')
  const parCliente = new Map()
  for (const p of tries.filter(p => p.proprietaireType === 'cliente')) {
    const cle = personneOf(p)
    if (!parCliente.has(cle)) parCliente.set(cle, { cle, nom: nomProprietaire(p, clients), projets: [] })
    parCliente.get(cle).projets.push(p)
  }
  const groupesClientes = [...parCliente.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))

  const carte = p => <CarteProjet key={p.id} projet={p} clients={clients} labo={labo}
    ouverte={ouverte === p.id} canSave={canSave} saving={saving} onSave={enregistrer}
    onToggle={() => setOuverte(ouverte === p.id ? null : p.id)} />

  return <div className="labo">
    <div className="mgc-between">
      <div><h1 style={{ margin: '.1em 0' }}>Projets</h1>
        <p className="mgc-muted" style={{ margin: 0 }}>Tes idées et celles de tes clientes, chacune dans son labo : un spécialiste, un plus petit test, une décision.</p></div>
      {!nouvelle && <button type="button" className="mgc-primary" disabled={!canSave} onClick={() => setNouvelle(true)}>+ Une idée</button>}
    </div>
    <p className="labo-note">Le spécialiste est défini ici, sur chaque projet. Le QG n’a pas d’IA intégrée : c’est Muse qui produit l’analyse sous cet angle quand tu le lui demandes.</p>
    {nouvelle && <NouvelleIdee clients={clients} saving={saving} onSave={creer} onClose={() => setNouvelle(false)} />}
    <section className="labo-groupe">
      <h2>Mes projets</h2>
      {miens.length ? miens.map(carte) : <p className="labo-vide">Aucun projet pour le moment.</p>}
    </section>
    <section className="labo-groupe">
      <h2>Projets de mes clientes</h2>
      {groupesClientes.length
        ? groupesClientes.map(groupe => <div key={groupe.cle} className="labo-cliente">
            <h3>{groupe.nom}</h3>
            {groupe.projets.map(carte)}
          </div>)
        : <p className="labo-vide">Aucun projet de cliente pour le moment.</p>}
    </section>
  </div>
}
