import React, { useState } from 'react'
import { appliquerProposition, refuserProposition, TYPE_LABEL } from '../lib/gestoria-propositions.mjs'
import { PROPOSITIONS_DEPUIS } from '../lib/gestoria-reset.mjs'

// File « À valider » : les propositions déposées par Muse / les agents.
// Rien n'est publié tant qu'Amely ne valide pas ; elle peut modifier le texte
// avant de valider. Les propositions d'avant le reset du 10 décembre 2026
// restent dans les données mais ne sont pas réaffichées.
export function propositionsAValider(crm, clientId) {
  return (crm?.propositions || [])
    .filter(p => p.statut === 'a_valider' && String(p.creeLe || '') >= PROPOSITIONS_DEPUIS)
    .filter(p => !clientId || p.clientId === clientId)
    .sort((a, b) => String(b.creeLe).localeCompare(String(a.creeLe)))
}

const apercu = p => {
  const x = p.payload || {}
  if (x.texte) return x.texte
  if (x.actions?.length) return x.actions.map(a => '• ' + a.label).join('\n')
  if (x.plan?.length) return x.plan.map(e => '• ' + [e.periode, e.titre].filter(Boolean).join(' — ')).join('\n')
  if (x.dates?.length) return x.dates.map(d => '• ' + d.replace('T', ' à ')).join('\n')
  return ''
}

export function Proposition({ p, crm, saveCrm, canSave, prefixeTitre = '' }) {
  const [edit, setEdit] = useState(null)
  const [erreur, setErreur] = useState('')
  const client = (crm.clients || []).find(c => c.id === p.clientId)
  const projet = (crm.projets || []).find(x => x.id === p.projetId)
  const editable = ['compte_rendu', 'message_client', 'reponse_question'].includes(p.type)
  const valider = () => {
    try {
      const edits = edit === null ? {} : { texte: edit }
      saveCrm(d => appliquerProposition(d, p.id, edits), 'Validé et publié dans l’espace de ' + (client?.nom || 'la cliente') + '.')
    } catch (e) { setErreur(e.message) }
  }
  const refuser = () => saveCrm(d => refuserProposition(d, p.id), 'Proposition écartée, rien n’a été publié.')
  return <li style={{ border: '1px solid #e7dcc4', borderRadius: 12, padding: 12, background: '#fffdf8', listStyle: 'none' }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'baseline' }}>
      <strong>{prefixeTitre + (p.titre || TYPE_LABEL[p.type] || p.type)}</strong>
      <span style={{ color: '#6b6252', fontSize: 13 }}>{[TYPE_LABEL[p.type], client?.nom, projet?.nom].filter(Boolean).join(' · ')}</span>
    </div>
    {edit === null
      ? apercu(p) && <p style={{ whiteSpace: 'pre-line', margin: '8px 0', color: '#3d362a' }}>{apercu(p)}</p>
      : <textarea aria-label="Texte à publier" rows={8} value={edit} onChange={e => setEdit(e.target.value)}
          style={{ width: '100%', margin: '8px 0', boxSizing: 'border-box' }} />}
    {erreur && <p role="alert" style={{ color: '#a33' }}>{erreur}</p>}
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      <button type="button" disabled={!canSave} onClick={valider}
        style={{ background: '#103c42', color: '#fff', border: 0, borderRadius: 999, padding: '8px 16px', fontWeight: 700, cursor: 'pointer' }}>
        Valider et publier</button>
      {editable && <button type="button" disabled={!canSave} onClick={() => setEdit(edit === null ? (p.payload?.texte || '') : null)}>
        {edit === null ? 'Modifier avant de valider' : 'Annuler la modification'}</button>}
      <button type="button" disabled={!canSave} onClick={refuser}>Écarter</button>
    </div>
  </li>
}

export default function AValider({ crm, saveCrm, canSave, clientId }) {
  const liste = propositionsAValider(crm, clientId)
  if (!liste.length) return null
  return <section aria-label="À valider" style={{ margin: '14px 0' }}>
    <h2 style={{ margin: '0 0 8px', fontSize: 18 }}>À valider ({liste.length})</h2>
    <p style={{ margin: '0 0 10px', color: '#6b6252' }}>Déposé par Muse, pas encore publié. Valide pour publier dans l’espace de la cliente, modifie le texte avant si besoin, ou écarte.</p>
    <ul style={{ margin: 0, padding: 0, display: 'grid', gap: 10 }}>
      {liste.map(p => <Proposition key={p.id} p={p} crm={crm} saveCrm={saveCrm} canSave={canSave} />)}
    </ul>
  </section>
}
