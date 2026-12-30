// Lecture et contrôle de ce que les visiteurs envoient.

/** Lit un champ du formulaire. Rend toujours une chaîne, même si le champ manque. */
export function lire(req, champ) {
  const valeur = req.body?.[champ];
  // PostgreSQL refuse le caractère nul dans un texte.
  return typeof valeur === 'string' ? valeur.replaceAll('\0', '') : '';
}

/** Paul.Martin@... et paul.martin@... sont le même compte. */
export function normaliserEmail(email) {
  return email.trim().toLowerCase();
}

export function erreurNom(valeur, libelle) {
  if (!valeur) return `${libelle} est obligatoire.`;
  if (valeur.length > 100) return `${libelle} est trop long (100 caractères au plus).`;
  return null;
}

export function erreurEmail(email) {
  if (!email) return 'L\'email est obligatoire.';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Cet email n\'est pas valide (exemple : paul.martin@exemple.fr).';
  }
  return null;
}

/** Les mêmes règles à l'inscription, au changement et à l'oubli du mot de passe. */
export function erreurMotDePasse(motDePasse) {
  if (!motDePasse) return 'Le mot de passe est obligatoire.';
  if ([...motDePasse].length < 10) return 'Le mot de passe doit avoir au moins 10 caractères.';
  if (!/[0-9]/.test(motDePasse)) return 'Le mot de passe doit contenir au moins un chiffre.';
  // bcrypt ignore ce qui dépasse 72 octets : mieux vaut refuser que tronquer en silence.
  if (Buffer.byteLength(motDePasse) > 72) return 'Le mot de passe est trop long (72 caractères au plus).';
  return null;
}

export function erreurConfirmation(motDePasse, confirmation) {
  return motDePasse === confirmation ? null : 'Les deux mots de passe ne sont pas identiques.';
}

/** Garde seulement les champs qui ont une erreur. */
export function garderErreurs(erreurs) {
  return Object.fromEntries(Object.entries(erreurs).filter(([, message]) => message));
}

/** N'accepte qu'une page de ce site : jamais une adresse vers un autre site. */
export function pageInterne(adresse) {
  if (typeof adresse !== 'string' || !adresse.startsWith('/')) return null;
  const base = 'http://cyclofix.invalid';
  if (!URL.canParse(adresse, base)) return null;
  const url = new URL(adresse, base);
  if (url.origin !== base || url.pathname.startsWith('//')) return null;
  return url.pathname + url.search;
}
