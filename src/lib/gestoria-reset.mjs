// Reset demandé par Amely le 10 décembre 2026 : repartir au propre de zéro.
// Les anciennes relances/propositions restent dans les données métier,
// mais ne sont plus affichées ni régénérées automatiquement.
export const RESET_RELANCES_LE = '2026-12-10';
// File « À valider » : seules les propositions déposées après le reset
// (10 décembre 2026, mi-journée) sont affichées ; les anciennes restent
// dans les données sans revenir à l'écran.
export const PROPOSITIONS_DEPUIS = '2026-12-10T12:03';
export const GENERATION_AUTOMATIQUE_RELANCES = false;

export const DOMAINES = {
  clients: { label: 'Clients', couleur: '#7c5c2e', fond: '#f3e8d2' },
  developper: { label: 'Développer', couleur: '#315c7a', fond: '#ddebf3' },
  compta: { label: 'Compta', couleur: '#6b3f6e', fond: '#efdff0' },
  communication: { label: 'Communication', couleur: '#2f6b4f', fond: '#dcf0e4' },
  perso: { label: '🏡 Perso', couleur: '#5a6b35', fond: '#e9efd8' },
};

export function dateISO(valeur) {
  if (!valeur) return '';
  const texte = String(valeur);
  const trouve = texte.match(/\d{4}-\d{2}-\d{2}/);
  return trouve ? trouve[0] : '';
}

export function dateDe(item) {
  return dateISO(item?.echeance || item?.date || item?.jour || item?.debut || item?.start || item?.quand);
}

export function creeApresReset(item) {
  const cree = dateISO(item?.creeLe || item?.createdAt || item?.ajouteLe || item?.dateCreation);
  const source = String(item?.source || item?.origine || '').toLowerCase();
  if (source.includes('Muse') || source.includes('amely') || source.includes('manuel')) return true;
  return Boolean(cree && cree >= RESET_RELANCES_LE);
}

// Classification par titre (événements d'agenda sans domaine explicite,
// exemples d'Amely le 11 décembre 2026) : cadeaux d'anniversaire, Lenny,
// « look perso » → Perso ; bloc « Développer » → Développer ; visio /
// compte-rendu Nisha, Guillaume (apprenant LiveMentor) → Clients ;
// payer Lowi → Compta ; Instagram / Reel → Communication.
// Un domaine explicite garde la priorité, sauf titre familial/perso évident.
const sansAccents = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const TITRE_PERSO = /cadeau|anniversaire|lenny|ecole|famille|perso|maison|enfant|fille|fils|mari|maman|papa|medecin|dentiste|pharmacie|courses|menage|bloque perso/;
const TITRE_COMPTA = /payer|paiement|facture|lowi|tva|impot|compta|banque|prelevement|echeance|declaration/;
const TITRE_DEVELOPPER = /developp|developpement|produit|offre|landing|page de vente|questionnaire/;
const TITRE_COMMUNICATION = /instagram|reel|communication|contenu|publication|publier|newsletter|reseaux/;
const TITRE_CLIENTS = /nisha|vanessa|miriam|guillaume|nicolas|sonia|emilie|audrey|diego|magali|severine|elodie|benjamin|stuart|meriel|laetitia|maeva|livementor|visio|compte[- ]rendu|cliente|client|session de travail/;

export function domaineDe(item, defaut = 'clients') {
  const titre = sansAccents(String(item?.titre || item?.title || item?.label || item?.sujet || item?.nom || '').toLowerCase());
  if (TITRE_PERSO.test(titre)) return 'perso';
  const brut = sansAccents(String(item?.domaine || item?.categorie || item?.type || '').toLowerCase());
  if (brut.includes('compta') || brut.includes('factur') || brut.includes('fiscal')) return 'compta';
  if (brut.includes('develop') || brut.includes('produit')) return 'developper';
  if (brut.includes('commun') || brut.includes('mail') || brut.includes('contenu')) return 'communication';
  if (brut.includes('perso') || brut.includes('personnel') || brut.includes('famille') || brut.includes('maison')) return 'perso';
  if (brut.includes('client')) return 'clients';
  if (TITRE_COMPTA.test(titre)) return 'compta';
  if (TITRE_DEVELOPPER.test(titre)) return 'developper';
  if (TITRE_COMMUNICATION.test(titre)) return 'communication';
  if (TITRE_CLIENTS.test(titre)) return 'clients';
  return DOMAINES[defaut] ? defaut : 'clients';
}

export function titreDe(item) {
  return item?.titre || item?.title || item?.label || item?.description || item?.objet || item?.modele || item?.type || item?.nom || item?.libelle || item?.texte || item?.sujet || 'Sans titre';
}
