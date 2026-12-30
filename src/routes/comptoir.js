// L'outil de Karim : lire le code d'un client au téléphone. Protégé par la clé du comptoir.
import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { config } from '../config.js';
import { limiterEssais } from '../middlewares/securite.js';
import { lireCode } from '../modeles/motsDePasse.js';
import { erreurEmail, lire, normaliserEmail } from '../outils/validation.js';

export const routesComptoir = Router();

const empreinte = (texte) => createHash('sha256').update(texte).digest();
const empreinteCle = empreinte(config.cleComptoir);
const formatHeure = new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short', timeZone: 'Europe/Paris' });

function exigerCle(req, res, next) {
  // Comparaison à durée constante : le temps de réponse n'aide pas à deviner la clé.
  if (timingSafeEqual(empreinte(req.get('X-Cle-Comptoir') ?? ''), empreinteCle)) return next();
  res.status(401).json({ erreur: 'Clé du comptoir absente ou incorrecte.' });
}

// POST et non GET : l'email du client ne se retrouve pas dans l'adresse ni dans les journaux.
routesComptoir.post('/api/comptoir/code', limiterEssais({ max: 30 }), exigerCle, async (req, res) => {
  const email = normaliserEmail(lire(req, 'email'));
  const erreur = erreurEmail(email);
  if (erreur) return res.status(400).json({ erreur });

  const trouve = await lireCode(email);
  if (!trouve) return res.status(404).json({ erreur: 'Aucun code en cours pour cet email.' });
  res.json({ email, ...trouve, heureDeFin: formatHeure.format(trouve.expireLe) });
});
