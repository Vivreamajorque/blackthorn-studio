// Mon année 2027 : trois activités à égalité, 4 objectifs par mois chacune,
// et le plan éditorial de Vivre à Majorque. Le plan est VIDE au départ : c'est Amely
// qui le construit, mois par mois (26 déc. 2026). Ne jamais y mettre de sujet à sa place.
// Tout ce qu'elle écrit et coche est gardé dans crm.annee.
export const ANNEE = 2027
export const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
export const ACTIVITES = [
  { id: 'rtb', nom: 'Range Ton Biz' },
  { id: 'vam', nom: 'Vivre à Majorque' },
  { id: 'lm', nom: 'LiveMentor' },
]
export const OBJECTIFS = {
 "vam": {
  "01": [
   "Publier 4 enquêtes et en garder 2 d’avance",
   "Retrouver les photos en grande taille, régler l’appareil sur L + RAW",
   "Choisir 20 lieux où j’aimerais faire un reportage",
   "Valider le nouveau site"
  ],
  "02": [
   "Publier 4 enquêtes",
   "Demander 3 devis d’impression et commander des tests papier",
   "Écrire à 5 lieux avec une idée d’histoire précise",
   "Mettre le nouveau site en ligne"
  ],
  "03": [
   "Publier 5 enquêtes",
   "Choisir l’édition n° 1 : la photo la plus partagée",
   "Avoir vendu 2 reportages en tout",
   "Faire le bilan des 12 premières enquêtes"
  ],
  "04": [
   "Publier 4 enquêtes",
   "Ouvrir la boutique avec l’édition n° 1",
   "Vendre 2 reportages et écrire à 5 autres lieux",
   "Relire les titres qui marchent sur Google"
  ],
  "05": [
   "Publier 5 enquêtes",
   "Sortir l’édition n° 2",
   "Vendre 2 reportages et proposer un contrat de 6 mois",
   "Finir le guide Majorque hors saison"
  ],
  "06": [
   "Publier 4 enquêtes",
   "Sortir l’édition n° 3",
   "Vendre 3 reportages et proposer 3 articles à la presse",
   "Faire le bilan des 6 mois"
  ],
  "07": [
   "Publier 4 enquêtes",
   "Sortir l’édition n° 4",
   "Vendre 2 reportages et un deuxième contrat de 6 mois",
   "Mettre le guide enfants en avant"
  ],
  "08": [
   "Publier 4 enquêtes et prendre 1 semaine de vacances",
   "Sortir les éditions n° 5 et 6",
   "Vendre 1 reportage",
   "Préparer les propositions de la rentrée"
  ],
  "09": [
   "Publier 4 enquêtes",
   "Sortir l’édition n° 7 et proposer des cadeaux d’entreprise",
   "Vendre 3 reportages et écrire à 10 lieux",
   "Choisir les 40 meilleures enquêtes pour le livre"
  ],
  "10": [
   "Publier 4 enquêtes",
   "Sortir l’édition n° 8",
   "Vendre 4 reportages et renouveler les contrats",
   "Ouvrir les précommandes du livre"
  ],
  "11": [
   "Publier 5 enquêtes",
   "Sortir l’édition n° 9, spéciale cadeaux",
   "Vendre 4 reportages et 3 articles",
   "Envoyer le livre à l’imprimeur"
  ],
  "12": [
   "Publier 4 enquêtes",
   "Sortir l’édition n° 10",
   "Vendre 2 reportages et les contrats 2028",
   "Livrer le livre"
  ]
 },
 "rtb": {
  "01": [
   "Signer 1 client et terminer avec Vanessa le 11",
   "Publier 4 réels et 4 carrousels",
   "Thème du mois : bien démarrer son année",
   "Garder la visio de la semaine avec Nisha"
  ],
  "02": [
   "Signer 1 à 2 clients",
   "Publier 4 réels et 4 carrousels",
   "Thème du mois : les mails qui débordent",
   "Demander un témoignage à Vanessa"
  ],
  "03": [
   "Signer 1 à 2 clients",
   "Publier 4 réels et 4 carrousels",
   "Thème du mois : la compta sans la boule au ventre",
   "Écrire ma méthode, étape par étape"
  ],
  "04": [
   "Signer 1 à 2 clients",
   "Publier 4 réels et 4 carrousels",
   "Thème du mois : les rendez-vous qui mangent la semaine",
   "Confier une première tâche à un freelance"
  ],
  "05": [
   "Signer 1 à 2 clients",
   "Publier 4 réels et 4 carrousels",
   "Thème du mois : apprendre à dire non",
   "Demander un témoignage à chaque client terminé"
  ],
  "06": [
   "Signer 1 à 2 clients",
   "Publier 4 réels et 4 carrousels",
   "Thème du mois : préparer l’été sans paniquer",
   "Faire le bilan : quels clients m’ont plu ?"
  ],
  "07": [
   "Signer 1 client",
   "Publier 4 réels et 4 carrousels",
   "Thème du mois : travailler moins sans culpabiliser",
   "Prévenir mes clients de mes dates d’août"
  ],
  "08": [
   "Aucun nouveau client, préparer la rentrée",
   "Publier 4 réels et 4 carrousels",
   "Thème du mois : partir en vacances pour de vrai",
   "Écrire les contenus de septembre d’avance"
  ],
  "09": [
   "Signer 1 à 2 clients",
   "Publier 4 réels et 4 carrousels",
   "Thème du mois : la rentrée sans se noyer",
   "Relancer les anciens clients"
  ],
  "10": [
   "Signer 1 à 2 clients",
   "Publier 4 réels et 4 carrousels",
   "Thème du mois : des clients mieux suivis",
   "Revoir mes prix pour 2028"
  ],
  "11": [
   "Signer 1 à 2 clients",
   "Publier 4 réels et 4 carrousels",
   "Thème du mois : déléguer sans tout refaire",
   "Demander 2 recommandations"
  ],
  "12": [
   "Choisir les clients que je garde en 2028",
   "Publier 4 réels et 4 carrousels",
   "Thème du mois : faire son bilan",
   "Préparer janvier 2028"
  ]
 },
 "lm": {
  "01": [
   "Préparer chaque rendez-vous la veille",
   "Mettre les fiches de suivi à jour chaque vendredi",
   "Envoyer la facture du mois précédent",
   "Décider combien d’apprenants j’accepte"
  ],
  "02": [
   "Préparer chaque rendez-vous la veille",
   "Mettre les fiches de suivi à jour chaque vendredi",
   "Envoyer la facture du mois précédent",
   "Créer un document utile à tous mes apprenants"
  ],
  "03": [
   "Préparer chaque rendez-vous la veille",
   "Mettre les fiches de suivi à jour chaque vendredi",
   "Envoyer la facture du mois précédent",
   "Noter les questions qui reviennent souvent"
  ],
  "04": [
   "Préparer chaque rendez-vous la veille",
   "Mettre les fiches de suivi à jour chaque vendredi",
   "Envoyer la facture du mois précédent",
   "Créer un deuxième document réutilisable"
  ],
  "05": [
   "Préparer chaque rendez-vous la veille",
   "Mettre les fiches de suivi à jour chaque vendredi",
   "Envoyer la facture du mois précédent",
   "Vérifier le temps passé par apprenant"
  ],
  "06": [
   "Préparer chaque rendez-vous la veille",
   "Mettre les fiches de suivi à jour chaque vendredi",
   "Envoyer la facture du mois précédent",
   "Demander si le contrat continue après le 17 août"
  ],
  "07": [
   "Préparer chaque rendez-vous la veille",
   "Mettre les fiches de suivi à jour chaque vendredi",
   "Envoyer la facture du mois précédent",
   "Prévenir mes apprenants de mes dates d’août"
  ],
  "08": [
   "Préparer chaque rendez-vous la veille",
   "Mettre les fiches de suivi à jour chaque vendredi",
   "Envoyer la facture du mois précédent",
   "Avoir une réponse écrite sur la suite du contrat"
  ],
  "09": [
   "Préparer chaque rendez-vous la veille",
   "Mettre les fiches de suivi à jour chaque vendredi",
   "Envoyer la facture du mois précédent",
   "Bien accueillir les nouveaux apprenants"
  ],
  "10": [
   "Préparer chaque rendez-vous la veille",
   "Mettre les fiches de suivi à jour chaque vendredi",
   "Envoyer la facture du mois précédent",
   "Récolter 3 réussites d’apprenants"
  ],
  "11": [
   "Préparer chaque rendez-vous la veille",
   "Mettre les fiches de suivi à jour chaque vendredi",
   "Envoyer la facture du mois précédent",
   "Mettre à jour mes documents"
  ],
  "12": [
   "Préparer chaque rendez-vous la veille",
   "Mettre les fiches de suivi à jour chaque vendredi",
   "Envoyer la facture du mois précédent",
   "Faire le bilan et décider pour 2028"
  ]
 }
}
// Les 52 lundis de 2027.
export const SEMAINES = Array.from({ length: 52 }, (_, i) => new Date(Date.UTC(2027, 0, 4 + i * 7)).toISOString().slice(0, 10))

// Avant 2027 on prépare janvier ; après, on reste sur décembre.
export const moisCourant = today => today < ANNEE + '-01-01' ? 1 : today > ANNEE + '-12-31' ? 12 : Number(today.slice(5, 7))
export const cleMois = m => String(m).padStart(2, '0')
export function objectifsDuMois(annee, activite, mois) {
  return OBJECTIFS[activite][cleMois(mois)].map((texte, i) => {
    const id = activite + '-' + cleMois(mois) + '-' + i
    return { id, texte: annee?.textes?.[id] || texte, fait: annee?.faits?.includes(id) || false }
  })
}
export function semainesDuMois(annee, mois) {
  return SEMAINES.filter(d => Number(d.slice(5, 7)) === mois).map(date => {
    const s = annee?.semaines?.[date] || {}
    const semaine = { date, sujet: s.sujet || '', lieu: s.lieu || '', photo: s.photo || '', titre: s.titre || '', notes: s.notes || '', publications: s.publications || [] }
    return { ...semaine, vide: !semaine.sujet && !semaine.lieu && !semaine.photo && !semaine.titre && !semaine.notes && !semaine.publications.length }
  })
}
// Une publication par ligne ; une ligne inchangée garde sa coche.
export function lirePublications(texte, avant = []) {
  const reste = [...avant]
  return texte.split('\n').map(t => t.trim()).filter(Boolean).map(t => {
    const i = reste.findIndex(p => p.texte === t)
    return { texte: t, fait: i >= 0 ? reste.splice(i, 1)[0].fait : false }
  })
}
export const basculer = (annee, id) => {
  const faits = annee?.faits || []
  return { ...annee, faits: faits.includes(id) ? faits.filter(x => x !== id) : [...faits, id] }
}
