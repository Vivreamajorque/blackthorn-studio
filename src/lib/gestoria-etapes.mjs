// Étapes de travail d'un projet (plan du devis) : dates lues dans la période
// en texte libre (« 8 au 14 décembre », « 22 décembre au 4 janvier »,
// « avant le 11 janvier »…), étape en cours déduite de la date du jour.
// Sans date lisible, on retombe sur le champ « etape » du projet.

const MOIS = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 }
const plat = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const iso = (a, m, j) => a + '-' + String(m).padStart(2, '0') + '-' + String(j).padStart(2, '0')
const plusJours = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10)

// Dates {jour, mois} citées dans un texte, dans l'ordre.
function datesCitees(texte) {
  const t = plat(texte)
  const trouvees = []
  const motif = /(\d{1,2})(?:er)?\s*(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)?/g
  let m
  while ((m = motif.exec(t)) !== null) {
    const jour = Number(m[1])
    if (jour < 1 || jour > 31) continue
    // Un nombre sans mois n'est une date que s'il est suivi de « au » + une date complète.
    if (!m[2] && !/^\s*au\s+\d/.test(t.slice(motif.lastIndex))) continue
    trouvees.push({ jour, mois: m[2] ? MOIS[m[2]] : null })
  }
  // « 8 au 14 décembre » : le premier jour prend le mois du second.
  for (let i = 0; i < trouvees.length; i++) if (!trouvees[i].mois) trouvees[i].mois = trouvees[i + 1]?.mois || null
  return trouvees.filter(d => d.mois)
}

// Plage {debut, fin} d'une étape, années choisies au plus près du jour de référence.
export function plageEtape(etape, today) {
  const brut = String(etape?.periode || '')
  const isoDates = brut.match(/\d{4}-\d{2}-\d{2}/g)
  if (isoDates?.length) return { debut: isoDates[0], fin: isoDates[1] || isoDates[0] }
  const citees = datesCitees(brut)
  if (!citees.length) return { debut: '', fin: '' }
  const annee = Number(today.slice(0, 4))
  const avant = /avant le/.test(plat(brut)) && citees.length === 1
  let meilleur = null
  for (const a of [annee - 1, annee, annee + 1]) {
    const debut = avant ? '' : iso(a, citees[0].mois, citees[0].jour)
    let finA = a
    const derniere = citees[citees.length - 1]
    if (!avant && derniere.mois < citees[0].mois) finA = a + 1 // « 22 décembre au 4 janvier »
    const fin = iso(finA, derniere.mois, derniere.jour)
    const ref = debut || fin
    const ecart = Math.abs(Date.parse(ref) - Date.parse(today))
    if (!meilleur || ecart < meilleur.ecart) meilleur = { debut, fin, ecart }
  }
  return { debut: meilleur.debut, fin: meilleur.fin }
}

// Plages complétées en chaîne : une étape sans début commence après la précédente.
export function plagesPlan(plan, today) {
  const plages = (plan || []).map(e => plageEtape(e, today))
  for (let i = 0; i < plages.length; i++) {
    if (!plages[i].debut && plages[i].fin) plages[i].debut = i > 0 && plages[i - 1].fin ? plusJours(plages[i - 1].fin, 1) : ''
    if (!plages[i].fin && plages[i].debut) plages[i].fin = plages[i + 1]?.debut ? plusJours(plages[i + 1].debut, -1) : ''
  }
  return plages
}

// Index de l'étape en cours : celle dont la plage contient aujourd'hui,
// sinon la prochaine à venir, sinon celle nommée dans projet.etape, sinon 0.
export function indexEtapeEnCours(projet, today) {
  const plan = projet?.plan || []
  if (!plan.length) return -1
  const plages = plagesPlan(plan, today)
  const dedans = plages.findIndex(p => p.debut && p.fin && p.debut <= today && today <= p.fin)
  if (dedans >= 0) return dedans
  const aVenir = plages.findIndex(p => p.debut && p.debut > today)
  const toutesPassees = plages.every(p => !p.fin || p.fin < today) && plages.some(p => p.fin)
  if (toutesPassees) return plan.length - 1
  if (aVenir > 0) return aVenir - 1
  const nommee = plan.findIndex(e => e.titre && projet.etape && plat(e.titre).trim() === plat(projet.etape).trim())
  return nommee >= 0 ? nommee : 0
}

// Statut d'affichage d'une étape : 'faite' | 'en_cours' | 'a_venir'.
export function statutEtape(index, indexEnCours) {
  return index < indexEnCours ? 'faite' : index === indexEnCours ? 'en_cours' : 'a_venir'
}
