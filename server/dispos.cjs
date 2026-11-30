// Créneaux de visio proposés aux clientes : uniquement là où l'agenda d'Amely est libre,
// 7 jours sur 7, entre 9 h et 21 h (heure de Majorque) : c'est son agenda Google qui décide de ce qui est libre.
const { qgEvents, fetchSource, dayAdd, localStamp } = require('./agenda.cjs')

const PLAGES = [['09:00', '21:00']]
const JOURS = [0, 1, 2, 3, 4, 5, 6] // du lundi au dimanche
const PAS = 30, MARGE = 15, JOURS_MAX = 14
// Un bloc « Clients » posé dans l'agenda est justement fait pour les visios : il ne bloque pas la réservation.
const BLOC_CLIENTS = /^(?:bloc\s*[:·-]?\s*)?clients?\b/i
const BLOQUE_JOURNEE = /vacance|cong[ée]|off\b|absen|f[ée]ri[ée]|repos/i

const minutes = hm => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5))
const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')
const weekday = d => new Date(d + 'T12:00:00Z').getUTCDay()

// busy : [{ start, end, allDay, title }] en heure de Majorque. maintenant : 'AAAA-MM-JJTHH:MM'.
function creneauxLibres({ busy, maintenant, duree = 60, jours = JOURS_MAX }) {
  const today = maintenant.slice(0, 10)
  const limite = new Date(Date.parse(maintenant + ':00Z') + 24 * 3600e3).toISOString().slice(0, 16) // au moins 24 h à l'avance
  const out = []
  for (let k = 1; k <= jours; k++) {
    const d = dayAdd(today, k)
    if (!JOURS.includes(weekday(d))) continue
    if (busy.some(e => e.allDay && e.start.slice(0, 10) <= d && (e.end || e.start).slice(0, 10) >= d && BLOQUE_JOURNEE.test(e.title || ''))) continue
    const occupes = busy.filter(e => !e.allDay && e.start.slice(0, 10) === d && !BLOC_CLIENTS.test(String(e.title || '').trim())).map(e => {
      const s = minutes(e.start.slice(11, 16))
      const f = e.end && e.end.slice(0, 10) === d ? minutes(e.end.slice(11, 16)) : e.end && e.end.slice(0, 10) > d ? 24 * 60 : s + 60
      return [s - MARGE, f + MARGE]
    })
    for (const [a, b] of PLAGES) {
      for (let m = minutes(a); m + duree <= minutes(b); m += PAS) {
        const start = d + 'T' + hhmm(m)
        if (start < limite) continue
        if (occupes.some(([s, f]) => m < f && m + duree > s)) continue
        out.push(start)
      }
    }
  }
  return out
}

// Tout ce qui occupe l'agenda d'Amely : agendas Google, rendez-vous importés, rendez-vous des projets du QG.
async function agendaOccupe(crm, from, to) {
  const busy = qgEvents(crm, [], from, to).filter(e => !e.allDay)
  for (const e of crm.agenda?.importes || []) if (e.debut.slice(0, 10) <= to && (e.fin || e.debut).slice(0, 10) >= from)
    busy.push({ start: e.debut, end: e.fin, allDay: e.journee, title: e.titre })
  const lus = await Promise.all((crm.agenda?.sources || []).map(s => fetchSource(s, from, to).catch(() => null)))
  if (lus.some(l => l === null)) throw Object.assign(new Error('Agenda illisible'), { agendaKo: true })
  for (const l of lus) busy.push(...l)
  return busy
}

async function disponibilites(crm, duree, now = new Date()) {
  const maintenant = localStamp(now)
  const from = maintenant.slice(0, 10), to = dayAdd(from, JOURS_MAX + 1)
  return creneauxLibres({ busy: await agendaOccupe(crm, from, to), maintenant, duree })
}

module.exports = { creneauxLibres, agendaOccupe, disponibilites, PLAGES }
