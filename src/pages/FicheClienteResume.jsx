import React from 'react'
import { creeApresReset, dateDe, titreDe } from '../lib/gestoria-reset.mjs'
import { todayInSpain } from '../lib/gestoria-calendar.mjs'

// Fiche cliente rangée (Vanessa, Nisha, toutes les clientes) — reset 10 déc. 2026.
// Aucune ancienne relance automatique ; tout est daté ; rien n'est inventé :
// les sections sans donnée dans le QG affichent un état honnête.
const tableau = (v) => (Array.isArray(v) ? v : [])
const fait = (i) => i?.fait || i?.termine || i?.statut === 'fait' || i?.statut === 'termine' || i?.statut === 'valide'
const dateLisible = (iso) => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
const heureDe = (i) => { const m = String(i?.heure || i?.debut || i?.start || '').match(/(\d{1,2})[:h](\d{2})/); return m ? ' à ' + m[1].padStart(2, '0') + ' h ' + m[2] : '' }

function Bloc({ titre, children, vide }) {
  return <section style={{ border: '1px solid #e7dcc4', borderRadius: 14, padding: 14, background: '#fffdf8' }}>
    <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>{titre}</h3>
    {children || <p style={{ margin: 0, color: '#6b6252' }}>{vide}</p>}
  </section>
}
function Liste({ items, suffixe }) {
  if (!items.length) return null
  return <ul style={{ margin: 0, paddingLeft: 18 }}>{items.map((i, n) => <li key={i.id || n}>{dateLisible(dateDe(i))}{heureDe(i)} — {titreDe(i)}{suffixe ? suffixe(i) : ''}</li>)}</ul>
}

export default function FicheClienteResume({ client = {}, projects = [], messages = [] }) {
  const today = todayInSpain()
  const projets = tableau(projects)
  const etapes = projets.flatMap((p) => tableau(p.etapes))
  const etapeActuelle = etapes.find((e) => !fait(e))
  const sessions = projets.flatMap((p) => [...tableau(p.sessions), ...tableau(p.visios)])
    .filter((s) => dateDe(s)).sort((a, b) => dateDe(a).localeCompare(dateDe(b)))
  const passees = sessions.filter((s) => dateDe(s) < today)
  const aVenir = sessions.filter((s) => dateDe(s) >= today)
  const actions = projets.flatMap((p) => [...tableau(p.actions), ...tableau(p.taches)])
    .filter((a) => !fait(a) && dateDe(a) && creeApresReset(a))
    .sort((a, b) => dateDe(a).localeCompare(dateDe(b)))
  const pourAmely = actions.filter((a) => !String(a.qui || a.responsable || '').toLowerCase().includes('client'))
  const pourCliente = actions.filter((a) => String(a.qui || a.responsable || '').toLowerCase().includes('client'))
  const envoyes = projets.flatMap((p) => [...tableau(p.livrables), ...tableau(p.documentsPartages)])
    .filter((d) => dateDe(d)).sort((a, b) => dateDe(b).localeCompare(dateDe(a)))
  const recus = tableau(messages).filter((m) => dateDe(m) || m.date || m.creeLe)
  const nonLus = tableau(messages).filter((m) => !m.lu && !m.vu && !m.classe).length
  const prochaine = aVenir[0]
  const derniere = passees[passees.length - 1]
  return <div style={{ display: 'grid', gap: 12, margin: '14px 0' }}>
    <Bloc titre="Où on en est">
      <p style={{ margin: 0 }}>
        Étape actuelle : {etapeActuelle ? titreDe(etapeActuelle) : 'à préciser dans le projet'}<br />
        Dernière session : {derniere ? dateLisible(dateDe(derniere)) + heureDe(derniere) + ' — ' + titreDe(derniere) : 'aucune session datée enregistrée'}<br />
        Prochaine session : {prochaine ? dateLisible(dateDe(prochaine)) + heureDe(prochaine) + ' — ' + titreDe(prochaine) : 'aucune session datée à venir'}<br />
        <strong>Prochaine action : {pourAmely[0] ? dateLisible(dateDe(pourAmely[0])) + ' — ' + titreDe(pourAmely[0]) : prochaine ? 'préparer la session du ' + dateLisible(dateDe(prochaine)) : 'à décider avec Muse, puis la dater ici'}</strong>
      </p>
    </Bloc>
    <Bloc titre="À faire — Amely (daté)" vide="Rien de daté après le reset. Les anciennes relances ne sont plus affichées."><Liste items={pourAmely} /></Bloc>
    <Bloc titre={'À faire — ' + (client.nom || 'cliente') + ' (daté)'} vide="Rien de daté attendu de la cliente."><Liste items={pourCliente} /></Bloc>
    <Bloc titre="Sessions de travail" vide="Aucune session datée dans le QG.">
      {sessions.length ? <><p style={{ margin: '0 0 4px', fontWeight: 700 }}>À venir</p><Liste items={aVenir} suffixe={(s) => s.decisions ? ' · Décisions : ' + s.decisions : ''} />
      <p style={{ margin: '8px 0 4px', fontWeight: 700 }}>Passées</p><Liste items={passees} suffixe={(s) => (s.decisions ? ' · Décisions : ' + s.decisions : '') + (s.reste ? ' · Reste : ' + s.reste : '')} /></> : null}
    </Bloc>
    <Bloc titre="Envoyé / reçu" vide="Aucun livrable partagé daté dans le QG (un envoi hors QG n'apparaît pas ici tant qu'il n'y est pas déposé).">
      {envoyes.length || recus.length ? <>
        <Liste items={envoyes} suffixe={(d) => ' · ' + (d.etat || d.statut || 'envoyé')} />
        <p style={{ margin: '8px 0 0', color: '#6b6252' }}>Reçus de la cliente : {recus.length} élément(s) daté(s) · non classés : {nonLus}. Classe-les ci-dessous (bouton Vu) pour faire retomber le compteur à zéro.</p>
      </> : null}
    </Bloc>
    <Bloc titre="Analyse en continu">
      <p style={{ margin: 0, color: '#6b6252' }}>{client.analyse || client.synthese || 'Synthèse à alimenter par Muse à partir des conversations et des envois : aucune analyse automatique branchée pour le moment, aucun contenu inventé. L’historique détaillé reste ci-dessous, replié/secondaire.'}</p>
    </Bloc>
  </div>
}
