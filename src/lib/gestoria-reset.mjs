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

export function domaineDe(item, defaut = 'clients') {
  const brut = String(item?.domaine || item?.categorie || item?.type || '').toLowerCase();
  if (brut.includes('compta') || brut.includes('factur') || brut.includes('fiscal')) return 'compta';
  if (brut.includes('develop') || brut.includes('dévelop') || brut.includes('produit')) return 'developper';
  if (brut.includes('commun') || brut.includes('mail') || brut.includes('contenu')) return 'communication';
  if (brut.includes('perso') || brut.includes('personnel') || brut.includes('famille') || brut.includes('maison')) return 'perso';
  if (brut.includes('client')) return 'clients';
  // Sans domaine explicite (événements d'agenda notamment), on lit le titre :
  // un événement personnel/familial est Perso, pas Clients par défaut
  // (ex. « Cadeaux d'anniversaire de Lenny » à 14 h 30, retour d'Amely).
  const titre = String(item?.titre || item?.title || item?.label || item?.sujet || item?.nom || '').toLowerCase();
  if (/cadeau|anniversaire|lenny|école|ecole|famille|perso|maison|enfant|fille|fils|mari|maman|papa|médecin|medecin|dentiste|pharmacie|courses|ménage|menage/.test(titre)) return 'perso';
  if (/facture|tva|impôt|impot|compta|banque|prélèvement|prelevement/.test(titre)) return 'compta';
  return DOMAINES[defaut] ? defaut : 'clients';
}

export function titreDe(item) {
  return item?.titre || item?.title || item?.label || item?.description || item?.objet || item?.modele || item?.type || item?.nom || item?.libelle || item?.texte || item?.sujet || 'Sans titre';
}
