// Mon année 2027 : trois activités à égalité, 4 objectifs par mois chacune,
// et le plan éditorial de Vivre à Majorque, une enquête par semaine.
// Le plan de départ est ici. Ce qu'Amely coche ou change est gardé dans crm.annee.
export const ANNEE = 2027
export const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
export const ACTIVITES = [
  { id: 'rtb', nom: 'Range Ton Biz' },
  { id: 'vam', nom: 'Vivre à Majorque' },
  { id: 'lm', nom: 'LiveMentor' },
]
export const ETAPES = [
  ['carnet', 'Lundi : le carnet'], ['article', 'Mercredi : l’enquête sur le site'], ['reel', 'Jeudi : le réel'],
  ['lettre', 'Vendredi : la lettre'], ['carrousel', 'Vendredi : le carrousel'], ['plus', ''],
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
   "Publier 5 enquêtes, dont 2 à Prague",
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
   "Publier 4 enquêtes, dont Minorque",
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
   "Publier 4 enquêtes, dont Ibiza",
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
export const SEMAINES = [
 {
  "date": "2027-01-04",
  "sujet": "Pourquoi allume-t-on des feux pour Sant Antoni ?",
  "lieu": "Sa Pobla",
  "terrain": "Les préparatifs et les masques de démons",
  "plus": "Memoria Mallorca : 1re photo avant / après",
  "titre": "Sant Antoni à Majorque : l’histoire des feux et des démons"
 },
 {
  "date": "2027-01-11",
  "sujet": "Pourquoi grimpe-t-on à un pin à Pollença ?",
  "lieu": "Pollença",
  "terrain": "16 et 17 janvier : feux, pin et bénédiction des animaux",
  "plus": "Film YouTube : l’enquête du mois",
  "titre": "Pi de Sant Antoni à Pollença : d’où vient cette tradition ?"
 },
 {
  "date": "2027-01-18",
  "sujet": "Pourquoi Palma fête-t-elle saint Sébastien ?",
  "lieu": "Palma",
  "terrain": "19 et 20 janvier : la nuit de Sant Sebastià",
  "plus": "Tirages : retrouver les fichiers en grande taille",
  "titre": "Sant Sebastià à Palma : l’histoire de la fête"
 },
 {
  "date": "2027-01-25",
  "sujet": "Quel est ce 8 de lumière dans la cathédrale ?",
  "lieu": "Palma",
  "terrain": "2 février au matin : la lumière des rosaces",
  "plus": "Bilan du mois + propositions aux partenaires",
  "titre": "Le 8 de lumière de la cathédrale de Palma expliqué"
 },
 {
  "date": "2027-02-01",
  "sujet": "Que cachent les masques de Sa Rua ?",
  "lieu": "Palma",
  "terrain": "Le carnaval (date à confirmer) et les amandiers en fleur",
  "plus": "Memoria Mallorca",
  "titre": "Sa Rua : l’histoire du carnaval de Palma"
 },
 {
  "date": "2027-02-08",
  "sujet": "Qui est la vieille dame aux sept jambes ?",
  "lieu": "Toute l’île",
  "terrain": "Une Jaia Corema dans une école ou une boutique",
  "plus": "Film YouTube : l’enquête du mois",
  "titre": "Jaia Corema : la vieille dame du carême à Majorque"
 },
 {
  "date": "2027-02-15",
  "sujet": "Qui a planté les amandiers de Majorque ?",
  "lieu": "La plaine",
  "terrain": "Les derniers amandiers en fleur",
  "plus": "Tirages : devis d’impression et tests papier",
  "titre": "Amandiers en fleur à Majorque : leur histoire et où les voir"
 },
 {
  "date": "2027-02-22",
  "sujet": "Que fête-t-on vraiment le 1er mars ?",
  "lieu": "Palma",
  "terrain": "1er mars : le jour des Baléares",
  "plus": "Bilan du mois + propositions aux partenaires",
  "titre": "1er mars à Majorque : l’histoire du jour des Baléares"
 },
 {
  "date": "2027-03-01",
  "sujet": "Qui était l’archiduc tombé amoureux de Majorque ?",
  "lieu": "Valldemossa et Deià",
  "terrain": "Ses maisons et ses chemins",
  "plus": "Memoria Mallorca",
  "titre": "L’archiduc Louis-Salvator à Majorque : sa vie et ses lieux"
 },
 {
  "date": "2027-03-08",
  "sujet": "Pourquoi l’archiduc est-il mort en Bohême ?",
  "lieu": "Prague (dates à fixer)",
  "terrain": "Le château de Brandýs nad Labem",
  "plus": "Film YouTube : l’enquête du mois",
  "titre": "De Majorque à Prague, sur les traces de l’archiduc"
 },
 {
  "date": "2027-03-15",
  "sujet": "Que gardait l’empereur dans son cabinet de curiosités ?",
  "lieu": "Prague (dates à fixer)",
  "terrain": "Le château de Prague et ses détails",
  "plus": "Tirages : la photo la plus partagée devient l’édition n° 1",
  "titre": "Le cabinet de curiosités de Rodolphe II à Prague"
 },
 {
  "date": "2027-03-22",
  "sujet": "Que se passe-t-il à Pollença la nuit du Vendredi saint ?",
  "lieu": "Pollença",
  "terrain": "25 et 26 mars : les processions",
  "plus": "Bilan des 3 mois : 12 enquêtes, 2 reportages payés",
  "titre": "Semaine sainte à Majorque : le Davallament de Pollença"
 },
 {
  "date": "2027-03-29",
  "sujet": "Pourquoi mange-t-on des panades à Pâques ?",
  "lieu": "Toute l’île",
  "terrain": "Des mains qui préparent les panades",
  "plus": "Memoria Mallorca",
  "titre": "Panades de Majorque : l’histoire d’une tradition de Pâques"
 },
 {
  "date": "2027-04-05",
  "sujet": "Qui a construit les talayots ?",
  "lieu": "Artà",
  "terrain": "Les pierres en lumière rasante",
  "plus": "Film YouTube : l’enquête du mois",
  "titre": "Talayots de Majorque : qui les a construits et où les voir"
 },
 {
  "date": "2027-04-12",
  "sujet": "Qui surveillait la mer depuis les tours ?",
  "lieu": "Sa Ràpita",
  "terrain": "Une tour de guet au lever du jour",
  "plus": "Tirages : ouverture de l’édition n° 1",
  "titre": "Les tours de guet de Majorque et les pirates"
 },
 {
  "date": "2027-04-19",
  "sujet": "Pourquoi offre-t-on un livre et une rose ?",
  "lieu": "Palma",
  "terrain": "23 avril : les stands de Sant Jordi",
  "plus": "Bilan du mois + propositions aux partenaires",
  "titre": "Sant Jordi à Majorque : le jour des livres et des roses"
 },
 {
  "date": "2027-04-26",
  "sujet": "D’où vient la pierre dorée de l’île ?",
  "lieu": "Carrières de marès",
  "terrain": "Les parois taillées, l’ombre et la lumière",
  "plus": "Memoria Mallorca",
  "titre": "Le marès : la pierre qui a construit Majorque"
 },
 {
  "date": "2027-05-03",
  "sujet": "Qui étaient Cabrit et Bassa ?",
  "lieu": "Alaró",
  "terrain": "Le château, la porte et le vide",
  "plus": "Film YouTube : l’enquête du mois",
  "titre": "Château d’Alaró : la légende de Cabrit et Bassa"
 },
 {
  "date": "2027-05-10",
  "sujet": "À quoi servaient tous ces moulins ?",
  "lieu": "Campos",
  "terrain": "Les moulins à contre-jour",
  "plus": "Tirages : édition n° 2",
  "titre": "Les moulins de Majorque : à quoi servaient-ils ?"
 },
 {
  "date": "2027-05-17",
  "sujet": "D’où vient le sel d’Es Trenc ?",
  "lieu": "Campos",
  "terrain": "Les salines et les montagnes de sel",
  "plus": "Bilan du mois + propositions aux partenaires",
  "titre": "Salines d’Es Trenc : l’histoire du sel de Majorque"
 },
 {
  "date": "2027-05-24",
  "sujet": "Pourquoi des aigles dansent-ils à Pollença ?",
  "lieu": "Pollença",
  "terrain": "La Fête-Dieu (date à confirmer)",
  "plus": "Memoria Mallorca",
  "titre": "Les Àguiles de Pollença : une danse de la Fête-Dieu"
 },
 {
  "date": "2027-05-31",
  "sujet": "Que cache le tunnel militaire de Porreres ?",
  "lieu": "Porreres",
  "terrain": "L’extérieur, et l’intérieur avec l’accord de la mairie",
  "plus": "Film YouTube : l’enquête du mois",
  "titre": "Le tunnel militaire de Porreres : l’histoire du Puig d’en Femella"
 },
 {
  "date": "2027-06-07",
  "sujet": "Qui a dressé les taules de Minorque ?",
  "lieu": "Minorque",
  "terrain": "Les pierres au lever du jour",
  "plus": "Tirages : édition n° 3",
  "titre": "Les taules de Minorque : que sait-on vraiment ?"
 },
 {
  "date": "2027-06-14",
  "sujet": "Pourquoi des démons courent-ils dans le feu ?",
  "lieu": "Palma",
  "terrain": "Les costumes et les répétitions",
  "plus": "Bilan des 6 mois",
  "titre": "Correfoc à Majorque : l’origine des démons de feu"
 },
 {
  "date": "2027-06-21",
  "sujet": "Qui est Sant Joan Pelós ?",
  "lieu": "Felanitx",
  "terrain": "23 et 24 juin : la nuit de Sant Joan et la danse",
  "plus": "Memoria Mallorca",
  "titre": "Sant Joan Pelós à Felanitx : l’histoire de la danse"
 },
 {
  "date": "2027-06-28",
  "sujet": "Pourquoi promène-t-on saint Pierre en bateau ?",
  "lieu": "Port d’Alcúdia",
  "terrain": "29 juin : Sant Pere (programme à confirmer)",
  "plus": "Film YouTube : l’enquête du mois",
  "titre": "Sant Pere à Majorque : la fête des pêcheurs"
 },
 {
  "date": "2027-07-05",
  "sujet": "Qui étaient les pirates de Majorque ?",
  "lieu": "La côte",
  "terrain": "Une crique, une tour, un horizon",
  "plus": "Tirages : édition n° 4 + le guide enfants en avant",
  "titre": "Pirates et corsaires à Majorque : la vraie histoire"
 },
 {
  "date": "2027-07-12",
  "sujet": "Pourquoi bénit-on la mer ?",
  "lieu": "Port de Pollença",
  "terrain": "16 juillet : les bateaux du Carme",
  "plus": "Bilan du mois + propositions aux partenaires",
  "titre": "Fête du Carme à Majorque : les processions en mer"
 },
 {
  "date": "2027-07-19",
  "sujet": "Pourquoi les cossiers dansent-ils avec un démon ?",
  "lieu": "Algaida",
  "terrain": "Les cossiers, autour du 25 juillet",
  "plus": "Memoria Mallorca",
  "titre": "Les cossiers de Majorque : une danse très ancienne"
 },
 {
  "date": "2027-07-26",
  "sujet": "Que rejoue Pollença chaque 2 août ?",
  "lieu": "Pollença",
  "terrain": "2 août : Maures et chrétiens",
  "plus": "Film YouTube : l’enquête du mois",
  "titre": "Maures et chrétiens à Pollença : l’histoire du 2 août"
 },
 {
  "date": "2027-08-02",
  "sujet": "D’où vient vraiment l’ensaïmada ?",
  "lieu": "Palma",
  "terrain": "Une spirale de pâte, un four, des mains",
  "plus": "Tirages : édition n° 5 + le guide enfants en avant",
  "titre": "Ensaïmada de Majorque : son histoire et ses mystères"
 },
 {
  "date": "2027-08-09",
  "sujet": "Vacances : on republie l’enquête la plus lue",
  "lieu": "Au choix",
  "terrain": "Rien, tu te reposes",
  "plus": "Lettre courte, écrite d’avance",
  "titre": "",
  "repos": true
 },
 {
  "date": "2027-08-16",
  "sujet": "Qui est le démon de Montuïri ?",
  "lieu": "Montuïri",
  "terrain": "23 et 24 août : Sant Bartomeu et les cossiers",
  "plus": "Memoria Mallorca",
  "titre": "Sant Bartomeu à Montuïri : cossiers et démon"
 },
 {
  "date": "2027-08-23",
  "sujet": "Que raconte une vieille porte de village ?",
  "lieu": "Campos",
  "terrain": "Dix portes, dix détails",
  "plus": "Film YouTube : l’enquête du mois",
  "titre": "Portes et façades de Majorque : lire leurs détails"
 },
 {
  "date": "2027-08-30",
  "sujet": "Qui était la Beata ?",
  "lieu": "Santa Margalida",
  "terrain": "5 septembre : la procession",
  "plus": "Tirages : édition n° 6",
  "titre": "La Beata de Santa Margalida : l’histoire de la procession"
 },
 {
  "date": "2027-09-06",
  "sujet": "Que raconte l’ancien quartier juif de Palma ?",
  "lieu": "Palma",
  "terrain": "Les ruelles du Call",
  "plus": "Bilan du mois + préparer le livre",
  "titre": "Le quartier juif de Palma : histoire du Call"
 },
 {
  "date": "2027-09-13",
  "sujet": "Pourquoi se bat-on avec du raisin ?",
  "lieu": "Binissalem",
  "terrain": "Fin septembre : la Festa des Vermar (date à confirmer)",
  "plus": "Memoria Mallorca",
  "titre": "Festa des Vermar à Binissalem : la fête des vendanges"
 },
 {
  "date": "2027-09-20",
  "sujet": "Qui vivait dans les grands domaines ?",
  "lieu": "Une possessió",
  "terrain": "Une cour, un pressoir, une cuisine",
  "plus": "Film YouTube : l’enquête du mois",
  "titre": "Possessions de Majorque : la vie des grands domaines"
 },
 {
  "date": "2027-09-27",
  "sujet": "Que cachent les patios de Palma ?",
  "lieu": "Palma",
  "terrain": "Un patio, un escalier, un puits",
  "plus": "Tirages : édition n° 7 + cadeaux d’entreprise",
  "titre": "Les patios de Palma : histoire et adresses à voir"
 },
 {
  "date": "2027-10-04",
  "sujet": "Qui était Tanit, la déesse d’Ibiza ?",
  "lieu": "Ibiza",
  "terrain": "Les sites puniques, avec autorisation",
  "plus": "Bilan des 9 mois",
  "titre": "Tanit à Ibiza : la déesse derrière la légende"
 },
 {
  "date": "2027-10-11",
  "sujet": "Que vendait-on à la foire ?",
  "lieu": "Campos",
  "terrain": "21 octobre : Sa Fira de Campos",
  "plus": "Memoria Mallorca + annonce du livre",
  "titre": "Sa Fira de Campos : l’histoire de la foire"
 },
 {
  "date": "2027-10-18",
  "sujet": "Pourquoi offre-t-on des beignets aux jeunes filles ?",
  "lieu": "Palma",
  "terrain": "20 octobre : la nuit des Verges",
  "plus": "Film YouTube : l’enquête du mois",
  "titre": "Festa de les Verges à Palma : sérénades et beignets"
 },
 {
  "date": "2027-10-25",
  "sujet": "Pourquoi porte-t-on des chapelets en sucre ?",
  "lieu": "Palma",
  "terrain": "Les vitrines, avant la Toussaint",
  "plus": "Tirages : édition n° 8 + précommande du livre",
  "titre": "Toussaint à Majorque : les rosaris ensucrats"
 },
 {
  "date": "2027-11-01",
  "sujet": "Que racontent les tombes de Campos ?",
  "lieu": "Campos",
  "terrain": "Les noms, les pierres, les symboles",
  "plus": "Bilan du mois + propositions aux partenaires",
  "titre": "Le cimetière de Campos : ce que racontent les tombes"
 },
 {
  "date": "2027-11-08",
  "sujet": "Pourquoi dit-on « le bon jeudi » ?",
  "lieu": "Inca",
  "terrain": "11 novembre : la lumière dans la cathédrale de Palma",
  "plus": "Memoria Mallorca",
  "titre": "Dijous Bo à Inca : l’histoire de la grande foire"
 },
 {
  "date": "2027-11-15",
  "sujet": "Pourquoi Inca fabriquait-elle des chaussures ?",
  "lieu": "Inca",
  "terrain": "18 novembre : le Dijous Bo",
  "plus": "Film YouTube : l’enquête du mois",
  "titre": "Inca, ville du cuir : l’histoire des chaussures de Majorque"
 },
 {
  "date": "2027-11-22",
  "sujet": "D’où viennent les petits siurells blancs ?",
  "lieu": "Marratxí",
  "terrain": "Un atelier, l’argile et les mains",
  "plus": "Tirages : édition n° 9, spéciale cadeaux",
  "titre": "Siurell de Majorque : l’histoire du sifflet d’argile"
 },
 {
  "date": "2027-11-29",
  "sujet": "Pourquoi découpe-t-on des neules à Noël ?",
  "lieu": "Palma",
  "terrain": "Le papier, les ciseaux, une église décorée",
  "plus": "Bilan du mois + dernières ventes de Noël",
  "titre": "Neules de Majorque : la tradition de Noël expliquée"
 },
 {
  "date": "2027-12-06",
  "sujet": "Où se cache le dragon de Na Coca ?",
  "lieu": "Palma",
  "terrain": "Le dragon et les ruelles",
  "plus": "Memoria Mallorca",
  "titre": "Le drac de Na Coca : la légende du dragon de Palma"
 },
 {
  "date": "2027-12-13",
  "sujet": "Que cachent les crèches de Palma ?",
  "lieu": "Palma",
  "terrain": "Les petits personnages, de très près",
  "plus": "Film YouTube : l’enquête du mois",
  "titre": "Crèches de Palma : les détails à chercher"
 },
 {
  "date": "2027-12-20",
  "sujet": "Qui est la Sibylle qui chante la nuit de Noël ?",
  "lieu": "Campos",
  "terrain": "24 décembre : le chant, avec l’accord de la paroisse",
  "plus": "Tirages : édition n° 10",
  "titre": "Chant de la Sibylle à Majorque : histoire et sens"
 },
 {
  "date": "2027-12-27",
  "sujet": "Que commémore l’Estendard ?",
  "lieu": "Palma",
  "terrain": "31 décembre au matin",
  "plus": "Bilan de l’année et plan 2028",
  "titre": "Festa de l’Estendard à Palma : l’histoire du 31 décembre"
 }
]

// Avant 2027 on prépare janvier ; après, on reste sur décembre.
export const moisCourant = today => today < ANNEE + '-01-01' ? 1 : today > ANNEE + '-12-31' ? 12 : Number(today.slice(5, 7))
export const cleMois = m => String(m).padStart(2, '0')
export function objectifsDuMois(annee, activite, mois) {
  return OBJECTIFS[activite][cleMois(mois)].map((texte, i) => {
    const id = activite + '-' + cleMois(mois) + '-' + i
    return { id, texte: annee?.textes?.[id] || texte, fait: annee?.faits?.includes(id) || false }
  })
}
export const etapesDe = s => s.repos ? ETAPES.filter(([k]) => k === 'lettre') : ETAPES
export function semainesDuMois(annee, mois) {
  return SEMAINES.filter(s => Number(s.date.slice(5, 7)) === mois).map(s => {
    const perso = annee?.semaines?.[s.date] || {}
    return { ...s, sujet: perso.sujet || s.sujet, titre: perso.titre || s.titre, notes: perso.notes || '',
      etapes: etapesDe(s).map(([id, label]) => ({ id, label: label || s.plus, fait: annee?.faits?.includes(s.date + '-' + id) || false })) }
  })
}
export const basculer = (annee, id) => {
  const faits = annee?.faits || []
  return { ...annee, faits: faits.includes(id) ? faits.filter(x => x !== id) : [...faits, id] }
}
