// Adresse publique des espaces clients (nom de marque, jamais « mi-gestoria »).
export const ESPACE_HOST = 'monespace-rangetonbiz.vercel.app'
// Anciennes adresses : un lien déjà donné à une cliente est renvoyé vers la nouvelle, même code personnel.
export const ANCIENS_HOSTS = ['mi-gestoria-amely.vercel.app']
export const REDIRECTION_ACTIVE = true
export const lienEspace = token => 'https://' + ESPACE_HOST + '/espace/' + token
// Aperçu Amely : même domaine que le QG, pas de redirection vers Vercel/l'hôte externe.
export const lienApercuEspace = token => '/espace/' + token + '?apercu=1'
