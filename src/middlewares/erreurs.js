// Pages d'erreur. Le détail technique va dans le terminal, jamais à l'écran.
const MESSAGES = {
  403: 'Cette demande a été refusée.',
  404: 'Cette page n\'existe pas.',
  429: 'Trop d\'essais. Attendez 15 minutes avant de recommencer.',
  500: 'Le site a rencontré un problème. Réessayez dans un instant.',
};

function repondre(req, res, statut) {
  const message = MESSAGES[statut] ?? 'Cette demande n\'est pas valide.';
  res.status(statut);
  if (req.path.startsWith('/api/')) return res.json({ erreur: message });
  res.render('erreur', { titre: 'Erreur', message });
}

export function introuvable(req, res) {
  repondre(req, res, 404);
}

// Express reconnaît un gestionnaire d'erreurs à ses quatre paramètres.
export function erreurs(erreur, req, res, next) {
  if (res.headersSent) return next(erreur);
  const statut = erreur.status >= 400 && erreur.status < 500 ? erreur.status : 500;
  if (statut === 500) console.error(erreur);
  repondre(req, res, statut);
}
