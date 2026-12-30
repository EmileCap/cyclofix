// Protections communes à toutes les pages.
import helmet from 'helmet';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { config } from '../config.js';
import { lire, normaliserEmail } from '../outils/validation.js';

export const entetes = helmet({
  strictTransportSecurity: config.https,
  contentSecurityPolicy: {
    directives: { upgradeInsecureRequests: config.https ? [] : null },
  },
});

/** Après une déconnexion, le bouton « Précédent » ne doit pas réafficher le compte. */
export function sansCache(req, res, next) {
  res.set('Cache-Control', 'no-store');
  next();
}

/** Refuse les formulaires envoyés depuis un autre site (en plus du cookie SameSite). */
export function memeSite(req, res, next) {
  const origine = req.get('Sec-Fetch-Site');
  const lecture = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (lecture || !origine || ['same-origin', 'none'].includes(origine)) return next();
  next(Object.assign(new Error('Requête venue d\'un autre site'), { status: 403 }));
}

const parIp = (req) => ipKeyGenerator(req.ip);
export const parIpEtEmail = (req) => `${parIp(req)} ${normaliserEmail(lire(req, 'email'))}`;
export const parIpEtClient = (req, res) => `${parIp(req)} ${res.locals.client.id}`;

/** Limite le nombre d'essais par quart d'heure, contre ceux qui devinent au hasard. */
export function limiterEssais({ max, cle = parIp, echecsSeulement = true }) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: max,
    keyGenerator: cle,
    skipSuccessfulRequests: echecsSeulement,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => next(Object.assign(new Error('Trop d\'essais'), { status: 429 })),
  });
}
