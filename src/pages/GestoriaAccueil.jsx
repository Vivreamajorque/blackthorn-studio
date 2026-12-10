import React, { useEffect, useMemo, useState } from 'react'
import { todayInSpain } from '../lib/gestoria-calendar.mjs'
import { DOMAINES, RESET_RELANCES_LE, creeApresReset, dateDe, domaineDe, titreDe } from '../lib/gestoria-reset.mjs'
import './gestoria-accueil.css'

// Dashboard du QG d'Amely — refonte du 10 décembre 2026.
// Vrai agenda temporel du jour + suivi client + état honnête des mails.
// Aucune ancienne relance purgée n'est réintroduite : la sélection des données
// du dashboard propre (reset) est conservée telle quelle.
// Gmail et Proton ne sont pas branchés au QG : aucun compteur simulé.

const tableau = (v) => (Array.isArray(v) ? v : [])
const fait = (i) => i?.fait || i?.termine || i?.statut === 'fait' || i?.statut === 'termine'
const HEURE_PX = 54

const heureDe = (i) => {
  const brut = String(i?.heure || i?.debut || i?.start || '')
  const m = brut.match(/(\d{1,2})[:h](\d{2})/)
  return m ? m[1].padStart(2, '0') + ':' + m[2] : ''
}
const dateLisible = (iso) =>
  iso ? new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Sans date'

function minutesTexte(texte) {
  const trouvees = []
  const motif = /(\d{1,2})\s*(?:h|:)\s*(\d{2})?/g
  let m
  while ((m = motif.exec(String(texte || '').toLowerCase())) !== null) {
    const h = Number(m[1])
    const min = Number(m[2] || 0)
    if (h <= 23 && min < 60) trouvees.push(h * 60 + min)
  }
  return trouvees
}

function momentTexte(texte) {
  const t = String(texte || '').toLowerCase()
  if (t.includes('matin')) return { debut: 9 * 60, label: 'Matin' }
  if (t.includes('midi')) return { debut: 13 * 60, label: 'Midi' }
  if (t.includes('soir')) return { debut: 19 * 60, label: 'Soir' }
  return null
}

const heureLisible = (minutes) => {
  const h = Math.floor(minutes / 60)
  const min = minutes % 60
  return min ? h + ' h ' + String(min).padStart(2, '0') : h + ' h'
}

const metaDomaine = (cle) => {
  const d = DOMAINES[cle] || DOMAINES.clients
  return { label: d.label, couleur: d.couleur, fond: d.fond }
}

function metaEvenement(ev) {
  const titre = String(ev?.title || '').toLowerCase()
  if (/pause|bloqu|perso|sport|médecin|medecin/.test(titre)) return { label: 'Personnel', couleur: '#8a7a5c', fond: '#f1ead9' }
  if (ev?.type === 'client') return metaDomaine('clients')
  if (ev?.type === 'prospection') return metaDomaine('developper')
  if (ev?.type === 'compta') return metaDomaine('compta')
  if (ev?.type === 'livementor') return { label: 'LiveMentor', couleur: DOMAINES.communication.couleur, fond: DOMAINES.communication.fond }
  return metaDomaine(domaineDe({ titre: ev?.title }))
}

// Un bloc d'agenda : { id, titre, debut, fin, heureLabel, meta, genre, journeeEntiere }
function blocDepuisItem(item, genre, domaineForce) {
  const titre = titreDe(item)
  const meta = metaDomaine(domaineForce || domaineDe(item))
  const heures = minutesTexte(heureDe(item) + ' ' + titre)
  const moment = heures.length ? null : momentTexte(titre)
  if (!heures.length && !moment) return { id: genre + '-' + (item?.id || titre), titre, journeeEntiere: true, meta, genre }
  const debut = heures.length ? heures[0] : moment.debut
  const finBrute = minutesTexte(String(item?.fin || item?.end || item?.heureFin || ''))[0]
  let fin = finBrute && finBrute > debut ? finBrute : heures.length > 1 && heures[1] > debut ? heures[1] : debut + (moment ? 30 : 60)
  if (fin <= debut) fin = debut + 60
  return {
    id: genre + '-' + (item?.id || titre) + '-' + debut,
    titre,
    debut,
    fin,
    heureLabel: moment ? moment.label : heureLisible(debut) + ' – ' + heureLisible(fin),
    meta,
    genre,
  }
}

function blocDepuisEvenement(ev) {
  const titre = ev?.title || 'Sans titre'
  const meta = metaEvenement(ev)
  const debut = ev?.allDay ? undefined : minutesTexte(String(ev?.start || '').slice(11, 16))[0]
  if (debut === undefined) return { id: 'agenda-' + (ev?.id || titre), titre, journeeEntiere: true, meta, genre: 'Agenda' }
  let fin = minutesTexte(String(ev?.end || '').slice(11, 16))[0]
  if (fin === undefined || fin <= debut) fin = debut + 60
  return {
    id: 'agenda-' + (ev?.id || titre) + '-' + debut,
    titre,
    debut,
    fin,
    heureLabel: heureLisible(debut) + ' – ' + heureLisible(fin),
    meta,
    genre: ev?.lieu ? 'Agenda · ' + ev.lieu : 'Agenda',
  }
}

// Répartit les blocs qui se chevauchent en colonnes côte à côte.
function placerBlocs(blocs) {
  const tries = [...blocs].sort((a, b) => a.debut - b.debut || b.fin - a.fin)
  const places = []
  let cluster = []
  let finCluster = -1
  const fermer = () => {
    const lanes = Math.max(1, ...cluster.map((b) => b.lane + 1))
    cluster.forEach((b) => places.push({ ...b, lanes }))
    cluster = []
    finCluster = -1
  }
  tries.forEach((bloc) => {
    if (cluster.length && bloc.debut >= finCluster) fermer()
    const occupees = new Set(cluster.filter((b) => b.fin > bloc.debut).map((b) => b.lane))
    let lane = 0
    while (occupees.has(lane)) lane += 1
    cluster.push({ ...bloc, lane })
    finCluster = Math.max(finCluster, bloc.fin)
  })
  if (cluster.length) fermer()
  return places
}

function Etiquette({ meta }) {
  return (
    <span className="qg-chip" style={{ background: meta.fond, color: meta.couleur }}>
      <span className="qg-dot" style={{ background: meta.couleur }} />
      {meta.label}
    </span>
  )
}

function Section({ titre, sousTitre, vide, children }) {
  const estVide = !children || (Array.isArray(children) && children.length === 0)
  return (
    <section className="qg-card">
      <div className="qg-card-head">
        <h2>{titre}</h2>
        {sousTitre ? <p>{sousTitre}</p> : null}
      </div>
      {estVide ? <p className="qg-vide">{vide}</p> : children}
    </section>
  )
}

function Liste({ items, domaine }) {
  if (!items.length) return null
  return (
    <ul className="qg-liste">
      {items.map((item, i) => {
        const meta = metaDomaine(domaine || domaineDe(item))
        const heure = heureDe(item) || (momentTexte(titreDe(item)) || {}).label || ''
        return (
          <li key={item?.id || titreDe(item) + '-' + i}>
            <span className="qg-liste-barre" style={{ background: meta.couleur }} />
            <span className="qg-liste-texte">
              <strong>{titreDe(item)}</strong>
              {item?.clientNom ? <small>{item.clientNom}</small> : null}
            </span>
            <Etiquette meta={meta} />
            <span className="qg-quand">
              {dateLisible(dateDe(item))}
              {heure ? ' · ' + heure : ''}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function Mails({ nom, donnees, note }) {
  const connecte = donnees.total > 0
  return (
    <div className="qg-mail">
      <div className="qg-mail-head">
        <span className="qg-mail-icone" aria-hidden="true">✉</span>
        <strong>{nom}</strong>
        <span className={connecte ? 'qg-badge qg-badge-ok' : 'qg-badge'}>{connecte ? 'Alimenté dans le QG' : 'Non branché au QG'}</span>
      </div>
      {connecte ? (
        <p className="qg-mail-note">
          {donnees.total} mail(s) dans les données du QG
          {Object.entries(donnees.parType).map(([type, n]) => ' · ' + type + ' : ' + n).join('')}
        </p>
      ) : (
        <p className="qg-mail-note">{note}</p>
      )}
    </div>
  )
}

export default function GestoriaAccueil({ crm = {}, onGo }) {
  const [evenementsAgenda, setEvenementsAgenda] = useState(null)
  const [agendaEnErreur, setAgendaEnErreur] = useState(false)
  const [maintenant, setMaintenant] = useState(() => new Date())

  useEffect(() => {
    const minuteur = setInterval(() => setMaintenant(new Date()), 60000)
    return () => clearInterval(minuteur)
  }, [])

  const donnees = useMemo(() => {
    const today = todayInSpain()
    const taches = tableau(crm.taches).filter((t) => !fait(t) && dateDe(t) === today && creeApresReset(t))
    const etapes = tableau(crm.projets).flatMap((p) =>
      tableau(p?.etapes)
        .filter((e) => !fait(e) && dateDe(e) === today)
        .map((e) => ({ ...e, clientNom: p?.clientNom || p?.nomClient || p?.client || '', domaine: e.domaine || 'clients' })),
    )
    const agenda = [
      ...tableau(crm.rendezVous),
      ...tableau(crm.evenements),
      ...tableau(crm.agenda),
      ...tableau(crm.projets).flatMap((p) => tableau(p?.visios || p?.sessions)),
    ].filter((i) => dateDe(i) === today)
    const compta = [...tableau(crm.taches), ...tableau(crm.echeances), ...tableau(crm.deadlines)]
      .filter((i) => !fait(i) && domaineDe(i) === 'compta' && dateDe(i) >= today && creeApresReset(i))
      .sort((a, b) => dateDe(a).localeCompare(dateDe(b)))
      .slice(0, 8)
    const parSource = (source) => {
      const mails = tableau(crm.mails || crm.emails).filter((m) => String(m?.source || m?.compte || '').toLowerCase().includes(source))
      const parType = {}
      mails.forEach((m) => {
        const type = m?.type || m?.categorie || 'autre'
        parType[type] = (parType[type] || 0) + 1
      })
      return { total: mails.length, parType }
    }
    const sessions = [...etapes, ...taches.filter((t) => domaineDe(t) === 'clients')]
    const notes = taches.filter((t) => domaineDe(t) !== 'clients')
    const rythme = [
      { id: 'lm-matin', titre: 'Vérifier la messagerie LiveMentor (matin)', date: today, domaine: 'communication' },
      { id: 'lm-midi', titre: 'Vérifier la messagerie LiveMentor (midi)', date: today, domaine: 'communication' },
      { id: 'lm-soir', titre: 'Vérifier la messagerie LiveMentor (soir)', date: today, domaine: 'communication' },
    ]
    const livementorVisios = agenda.filter((i) => titreDe(i).toLowerCase().includes('livementor'))
    return { today, agenda, sessions, notes, rythme, compta, livementorVisios, gmail: parSource('gmail'), proton: parSource('proton') }
  }, [crm])

  useEffect(() => {
    let annule = false
    const jour = donnees.today
    fetch('/api/gestoria-agenda?from=' + jour + '&to=' + jour)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('agenda'))))
      .then((data) => {
        if (!annule) setEvenementsAgenda(tableau(data?.events))
      })
      .catch(() => {
        if (!annule) {
          setEvenementsAgenda([])
          setAgendaEnErreur(true)
        }
      })
    return () => {
      annule = true
    }
  }, [donnees.today])

  const { blocsJournee, blocsHoraires, heureDebut, heureFin } = useMemo(() => {
    const depuisAgenda = tableau(evenementsAgenda)
      .slice()
      .sort((a, b) => (a?.type === 'google' ? 1 : 0) - (b?.type === 'google' ? 1 : 0))
      .map(blocDepuisEvenement)
    const tous = [
      ...depuisAgenda,
      ...donnees.agenda.map((item) => blocDepuisItem(item, 'Agenda')),
      ...donnees.sessions.map((item) => blocDepuisItem(item, 'Session de travail', 'clients')),
      ...donnees.notes.map((item) => blocDepuisItem(item, 'Tâche / rappel daté')),
      ...donnees.rythme.map((item) => blocDepuisItem(item, 'LiveMentor', 'communication')),
    ]
    const vus = new Set()
    const uniques = tous.filter((bloc) => {
      const cle = bloc.titre.toLowerCase().replace(/\s+/g, ' ').trim() + '|' + (bloc.debut ?? 'journee')
      if (vus.has(cle)) return false
      vus.add(cle)
      return true
    })
    const horaires = uniques.filter((b) => !b.journeeEntiere)
    const debut = horaires.length ? Math.min(8, Math.floor(Math.min(...horaires.map((b) => b.debut)) / 60)) : 8
    const fin = horaires.length ? Math.max(20, Math.ceil(Math.max(...horaires.map((b) => b.fin)) / 60)) : 20
    return {
      blocsJournee: uniques.filter((b) => b.journeeEntiere),
      blocsHoraires: placerBlocs(horaires),
      heureDebut: Math.max(6, debut),
      heureFin: Math.min(23, fin),
    }
  }, [donnees, evenementsAgenda])

  const minutesMaintenant = maintenant.getHours() * 60 + maintenant.getMinutes()
  const montrerMaintenant = minutesMaintenant >= heureDebut * 60 && minutesMaintenant <= heureFin * 60
  const heures = Array.from({ length: heureFin - heureDebut + 1 }, (_, i) => heureDebut + i)
  const totalBlocs = blocsJournee.length + blocsHoraires.length

  return (
    <main className="qg-home">
      <header className="qg-hero">
        <div>
          <p className="qg-hero-date">{dateLisible(donnees.today)}</p>
          <h1>Bonjour Amely</h1>
          <p className="qg-hero-sous">
            Ta journée en un coup d'œil : l'agenda, les sessions clientes et ce qui demande ton attention. Dashboard reparti au propre le{' '}
            {dateLisible(RESET_RELANCES_LE)}.
          </p>
        </div>
        <div className="qg-hero-chiffres">
          <div><strong>{totalBlocs}</strong><span>blocs aujourd'hui</span></div>
          <div><strong>{donnees.sessions.length}</strong><span>sessions de travail</span></div>
          <div><strong>{donnees.notes.length}</strong><span>notes / rappels datés</span></div>
          <div><strong>{donnees.compta.length}</strong><span>échéances compta</span></div>
        </div>
      </header>

      <div className="qg-legende" aria-label="Domaines">
        {Object.values(DOMAINES).map((d) => (
          <Etiquette key={d.label} meta={{ label: d.label, couleur: d.couleur, fond: d.fond }} />
        ))}
      </div>

      <div className="qg-grille">
        <section className="qg-card qg-agenda">
          <div className="qg-card-head qg-agenda-head">
            <div>
              <h2>Agenda du jour</h2>
              <p>Sessions, visios, tâches et rappels datés, à leur heure.</p>
            </div>
            {onGo ? (
              <button type="button" className="qg-bouton" onClick={() => onGo('agenda')}>
                Ouvrir l'agenda complet
              </button>
            ) : null}
          </div>

          {evenementsAgenda === null ? <p className="qg-info">Chargement de l'agenda…</p> : null}
          {agendaEnErreur ? (
            <p className="qg-info">L'agenda externe est momentanément indisponible — les sessions et tâches datées du QG restent affichées ci-dessous.</p>
          ) : null}

          {blocsJournee.length ? (
            <div className="qg-journee-entiere">
              <span className="qg-journee-titre">Journée entière / sans heure précisée</span>
              <div className="qg-journee-blocs">
                {blocsJournee.map((bloc) => (
                  <span key={bloc.id} className="qg-journee-bloc" style={{ background: bloc.meta.fond, borderColor: bloc.meta.couleur }}>
                    <strong>{bloc.titre}</strong>
                    <small>{bloc.meta.label} · {bloc.genre}</small>
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <div className="qg-timeline" style={{ height: (heureFin - heureDebut) * HEURE_PX }}>
            {heures.map((h) => (
              <div key={h} className="qg-heure" style={{ top: (h - heureDebut) * HEURE_PX }}>
                <span>{h} h</span>
              </div>
            ))}
            <div className="qg-timeline-zone">
              {blocsHoraires.map((bloc) => (
                <article
                  key={bloc.id}
                  className="qg-bloc"
                  style={{
                    top: ((bloc.debut - heureDebut * 60) / 60) * HEURE_PX,
                    height: Math.max(34, ((bloc.fin - bloc.debut) / 60) * HEURE_PX - 4),
                    left: 'calc(' + (bloc.lane / bloc.lanes) * 100 + '% + 3px)',
                    width: 'calc(' + 100 / bloc.lanes + '% - 6px)',
                    background: bloc.meta.fond,
                    borderLeftColor: bloc.meta.couleur,
                  }}
                >
                  <strong>{bloc.titre}</strong>
                  <small>{bloc.heureLabel} · {bloc.meta.label} · {bloc.genre}</small>
                </article>
              ))}
              {montrerMaintenant ? (
                <div className="qg-maintenant" style={{ top: ((minutesMaintenant - heureDebut * 60) / 60) * HEURE_PX }}>
                  <span>Maintenant · {heureLisible(minutesMaintenant)}</span>
                </div>
              ) : null}
              {!blocsHoraires.length && evenementsAgenda !== null ? <p className="qg-vide qg-timeline-vide">Aucun bloc horaire aujourd'hui.</p> : null}
            </div>
          </div>
        </section>

        <div className="qg-colonne">
          <Section titre="Suivi client" sousTitre="Sessions de travail à avoir aujourd'hui" vide="Aucune session de travail cliente datée aujourd'hui.">
            <Liste items={donnees.sessions} domaine="clients" />
          </Section>

          <Section
            titre="Notes, tâches et rappels"
            sousTitre="Datés du jour"
            vide="Aucune note datée aujourd'hui. Les notes données à Muse avec une date apparaîtront ici."
          >
            <Liste items={donnees.notes} />
          </Section>

          <Section titre="Compta" sousTitre="Prochaines échéances" vide="Aucune échéance compta datée à venir dans les données du QG.">
            <Liste items={donnees.compta} domaine="compta" />
          </Section>

          <Section titre="LiveMentor" sousTitre="Matin, midi et soir">
            <div className="qg-rythme">
              {donnees.rythme.map((item) => (
                <div key={item.id} className="qg-rythme-carte">
                  <span>{(momentTexte(item.titre) || {}).label}</span>
                  <strong>{item.titre}</strong>
                </div>
              ))}
            </div>
            <Liste items={donnees.livementorVisios} domaine="communication" />
          </Section>

          <Section titre="Messagerie" sousTitre="État réel de branchement au QG">
            <Mails
              nom="Gmail"
              donnees={donnees.gmail}
              note="Gmail est connecté à Muse, mais aucun e-mail n'alimente encore ce dashboard. Aucun compteur n'est affiché tant que le branchement au QG n'est pas fait."
            />
            <Mails nom="Proton" donnees={donnees.proton} note="Proton n'est pas branché au QG : aucun e-mail Proton n'alimente ce dashboard." />
          </Section>
        </div>
      </div>
    </main>
  )
}
