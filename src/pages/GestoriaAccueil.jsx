import React, { useMemo } from 'react'
import { todayInSpain } from '../lib/gestoria-calendar.mjs'
import { DOMAINES, RESET_RELANCES_LE, creeApresReset, dateDe, domaineDe, titreDe } from '../lib/gestoria-reset.mjs'
import './gestoria-accueil.css'

// Dashboard propre (reset du 10 décembre 2026).
// Aucune ancienne relance, proposition d'agent ou file automatique n'est lue ici :
// seules les entrées datées créées après le reset (ou données factuelles du jour :
// agenda, échéances compta) s'affichent. Les données métier restent intactes.
const tableau = (v) => (Array.isArray(v) ? v : [])
const fait = (i) => i?.fait || i?.termine || i?.statut === 'fait' || i?.statut === 'termine'
const heureDe = (i) => {
  const brut = String(i?.heure || i?.debut || i?.start || '')
  const m = brut.match(/(\d{1,2})[:h](\d{2})/)
  return m ? m[1].padStart(2, '0') + ':' + m[2] : ''
}
const dateLisible = (iso) =>
  iso ? new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Sans date'

function Etiquette({ domaine }) {
  const d = DOMAINES[domaine] || DOMAINES.clients
  return (
    <span style={{ background: d.fond, color: d.couleur, borderRadius: 999, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>
      {d.label}
    </span>
  )
}

function Ligne({ item, domaine }) {
  const date = dateDe(item)
  const heure = heureDe(item)
  return (
    <li style={{ display: 'flex', gap: 10, alignItems: 'baseline', padding: '8px 0', borderBottom: '1px solid #eee5d5' }}>
      <span style={{ minWidth: 92, fontSize: 12, color: '#6b6252' }}>{dateLisible(date)}{heure ? ' · ' + heure : ''}</span>
      <span style={{ flex: 1 }}>{titreDe(item)}{item?.clientNom ? ' — ' + item.clientNom : ''}</span>
      <Etiquette domaine={domaine || domaineDe(item)} />
    </li>
  )
}

function Section({ titre, children, vide }) {
  return (
    <section style={{ background: '#fffdf8', border: '1px solid #e7dcc4', borderRadius: 16, padding: 18 }}>
      <h2 style={{ margin: '0 0 10px', fontSize: 18 }}>{titre}</h2>
      {children || <p style={{ margin: 0, color: '#6b6252' }}>{vide}</p>}
    </section>
  )
}

function Liste({ items, domaine }) {
  if (!items.length) return null
  return <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{items.map((i, n) => <Ligne key={i.id || n} item={i} domaine={domaine} />)}</ul>
}

const TYPES_MAIL = [
  ['client', 'Client'], ['admin', 'Admin'], ['compta', 'Compta'], ['communication', 'Communication'], ['autre', 'Autre'],
]
const typeMail = (m) => {
  const brut = String(m?.type || m?.categorie || m?.domaine || '').toLowerCase()
  if (brut.includes('client')) return 'client'
  if (brut.includes('admin')) return 'admin'
  if (brut.includes('compta') || brut.includes('factur')) return 'compta'
  if (brut.includes('commun')) return 'communication'
  return 'autre'
}

function Mails({ titre, mails, connecte }) {
  const parType = TYPES_MAIL.map(([cle, label]) => [label, mails.filter((m) => typeMail(m) === cle)])
  return (
    <Section titre={titre}>
      {!connecte ? (
        <p style={{ margin: 0, color: '#6b6252' }}>À connecter : aucun mail n'est encore alimenté ici, aucun chiffre inventé.</p>
      ) : (
        <>
          <p style={{ margin: '0 0 8px', fontWeight: 700 }}>Vous avez {mails.length} email{mails.length > 1 ? 's' : ''} à traiter</p>
          {parType.filter(([, l]) => l.length).map(([label, l]) => (
            <div key={label}>
              <h3 style={{ margin: '10px 0 2px', fontSize: 13 }}>{label} · {l.length}</h3>
              <Liste items={l} domaine="communication" />
            </div>
          ))}
        </>
      )}
    </Section>
  )
}

export default function GestoriaAccueil({ crm = {}, onGo }) {
  const today = todayInSpain()
  const donnees = useMemo(() => {
    const projets = tableau(crm.projets)
    const nomClient = (id) => tableau(crm.clients).find((c) => c.id === id)?.nom || ''
    const taches = tableau(crm.taches).filter((t) => !fait(t) && creeApresReset(t) && dateDe(t) === today)
    const etapes = projets.flatMap((p) =>
      tableau(p.etapes).filter((e) => !fait(e) && creeApresReset(e) && dateDe(e) === today)
        .map((e) => ({ ...e, clientNom: nomClient(p.clientId), domaine: 'clients' })))
    const agendaBrut = [
      ...tableau(crm.rendezVous), ...tableau(crm.evenements), ...tableau(crm.agenda),
      ...projets.flatMap((p) => [...tableau(p.visios), ...tableau(p.sessions)].map((v) => ({ ...v, clientNom: nomClient(p.clientId) }))),
    ]
    const agenda = agendaBrut.filter((i) => dateDe(i) === today)
      .sort((a, b) => heureDe(a).localeCompare(heureDe(b)))
    const compta = [...tableau(crm.echeances), ...tableau(crm.echeancesCompta)]
      .filter((i) => !fait(i) && dateDe(i) && dateDe(i) >= today)
      .sort((a, b) => dateDe(a).localeCompare(dateDe(b))).slice(0, 8)
    const mails = [...tableau(crm.mails), ...tableau(crm.emails), ...tableau(crm.courriels)]
      .filter((m) => !m.lu && !m.traite && dateDe(m))
    const deSource = (nom) => mails.filter((m) => String(m.source || m.boite || m.compte || '').toLowerCase().includes(nom))
    const livementorVisios = agenda.filter((i) => JSON.stringify(i).toLowerCase().includes('livementor'))
    return { taches, etapes, agenda, compta, gmail: deSource('gmail'), proton: deSource('proton'), livementorVisios }
  }, [crm, today])
  const sessions = [...donnees.etapes, ...donnees.taches.filter((t) => domaineDe(t) === 'clients')]
  const notes = donnees.taches.filter((t) => domaineDe(t) !== 'clients')
  const rythme = ['matin', 'midi', 'soir'].map((moment) => ({
    id: 'lm-' + moment, titre: 'Vérifier la messagerie LiveMentor (' + moment + ')', date: today, domaine: 'communication',
  }))
  const blocsJour = [...donnees.agenda, ...sessions, ...notes, ...rythme]
    .sort((a, b) => (heureDe(a) || '99').localeCompare(heureDe(b) || '99'))
  return (
    <main style={{ maxWidth: 980, margin: '0 auto', padding: 24, display: 'grid', gap: 16 }}>
      <header>
        <h1 style={{ margin: 0 }}>Bonjour Amely</h1>
        <p style={{ color: '#6b6252' }}>{dateLisible(today)} · Dashboard reparti au propre le {dateLisible(RESET_RELANCES_LE)} : mails, agenda du jour, suivi client, compta, LiveMentor. Rien d'autre.</p>
      </header>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16 }}>
        <Mails titre="Mails Gmail" mails={donnees.gmail} connecte={donnees.gmail.length > 0} />
        <Mails titre="Mails Proton" mails={donnees.proton} connecte={donnees.proton.length > 0} />
      </div>
      <Section titre="Agenda du jour" vide="Rien de daté aujourd'hui.">
        <Liste items={blocsJour} />
      </Section>
      <Section titre="Suivi client — sessions de travail du jour" vide="Aucune session de travail cliente datée aujourd'hui.">
        <Liste items={sessions} domaine="clients" />
      </Section>
      <Section titre="Notes, tâches et rappels du jour" vide="Aucune note datée aujourd'hui. Les notes données à Muse apparaîtront ici le jour même.">
        <Liste items={notes} />
      </Section>
      <Section titre="Compta — prochaines échéances" vide="Aucune échéance compta datée à venir dans les données du QG.">
        <Liste items={donnees.compta} domaine="compta" />
      </Section>
      <Section titre="LiveMentor — matin, midi et soir">
        <Liste items={[...rythme, ...donnees.livementorVisios]} domaine="communication" />
      </Section>
      {onGo ? <p style={{ margin: 0 }}><button type="button" onClick={() => onGo('agenda')}>Ouvrir l'agenda complet</button></p> : null}
    </main>
  )
}
