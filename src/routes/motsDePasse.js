// Changer son mot de passe (connecté) et mot de passe oublié (avec un code).
import { setTimeout as attendre } from 'node:timers/promises';
import { Router } from 'express';
import { limiterEssais, parIpEtClient, parIpEtEmail } from '../middlewares/securite.js';
import { exigerConnexion, ouvrirSession } from '../middlewares/session.js';
import { changerMotDePasse, creerCode, lireEmpreinte, utiliserCode } from '../modeles/motsDePasse.js';
import { hacher, verifier } from '../outils/motDePasse.js';
import {
  erreurConfirmation, erreurEmail, erreurMotDePasse, garderErreurs, lire, normaliserEmail,
} from '../outils/validation.js';

export const routesMotsDePasse = Router();

// Durée minimale des réponses, pour que le temps ne trahisse pas l'existence d'un compte.
const DUREE_MIN_DEMANDE = 300;
const DUREE_MIN_CODE = 800;

function controlerNouveau(req) {
  const nouveau = lire(req, 'nouveau');
  return {
    nouveau: erreurMotDePasse(nouveau),
    confirmation: erreurConfirmation(nouveau, lire(req, 'confirmation')),
  };
}

// --- Changer son mot de passe ---

function afficherChangement(res, { statut = 200, erreurs = {} } = {}) {
  res.status(statut).render('mot-de-passe', { titre: 'Changer mon mot de passe', erreurs });
}

routesMotsDePasse.get('/compte/mot-de-passe', exigerConnexion, (req, res) => afficherChangement(res));

routesMotsDePasse.post(
  '/compte/mot-de-passe',
  exigerConnexion,
  limiterEssais({ max: 10, cle: parIpEtClient }),
  async (req, res) => {
    const { id } = res.locals.client;
    const actuelJuste = await verifier(lire(req, 'actuel'), await lireEmpreinte(id));
    const erreurs = garderErreurs({
      actuel: actuelJuste ? null : 'Le mot de passe actuel est incorrect.',
      ...controlerNouveau(req),
    });
    if (Object.keys(erreurs).length) return afficherChangement(res, { statut: 400, erreurs });

    // Toutes les connexions sont fermées, puis celle de cet appareil est rouverte.
    const fin = req.session.cookie.expires;
    await changerMotDePasse(id, await hacher(lire(req, 'nouveau')));
    await ouvrirSession(req, id, fin);
    res.redirect('/compte?info=mot-de-passe-change');
  },
);

// --- Mot de passe oublié, étape 1 : demander un code ---

function afficherDemande(res, { statut = 200, email = '', erreur = null } = {}) {
  res.status(statut).render('oubli-demande', { titre: 'Mot de passe oublié', email, erreur });
}

function afficherCode(res, { statut = 200, email = '', code = '', info = null, erreur = null, erreurs = {} } = {}) {
  res.status(statut).render('oubli-code', { titre: 'Taper le code', email, code, info, erreur, erreurs });
}

routesMotsDePasse.get('/mot-de-passe-oublie', (req, res) => afficherDemande(res));

routesMotsDePasse.post(
  '/mot-de-passe-oublie',
  limiterEssais({ max: 10, cle: parIpEtEmail, echecsSeulement: false }),
  async (req, res) => {
    const email = normaliserEmail(lire(req, 'email'));
    const erreur = erreurEmail(email);
    if (erreur) return afficherDemande(res, { statut: 400, email, erreur });

    await Promise.all([creerCode(email), attendre(DUREE_MIN_DEMANDE)]);
    afficherCode(res, {
      email,
      info: 'Si un compte existe avec cet email, un code a été créé. Appelez-nous au 03 84 00 00 00.',
    });
  },
);

// --- Mot de passe oublié, étape 2 : taper le code et le nouveau mot de passe ---

routesMotsDePasse.get('/mot-de-passe-oublie/code', (req, res) => afficherCode(res));

routesMotsDePasse.post(
  '/mot-de-passe-oublie/code',
  limiterEssais({ max: 20, cle: parIpEtEmail }),
  async (req, res) => {
    const email = normaliserEmail(lire(req, 'email'));
    const code = lire(req, 'code').replace(/\s/g, '');
    const erreurs = garderErreurs({
      email: erreurEmail(email),
      code: /^[0-9]{6}$/.test(code) ? null : 'Le code a 6 chiffres.',
      ...controlerNouveau(req),
    });
    if (Object.keys(erreurs).length) return afficherCode(res, { statut: 400, email, code, erreurs });

    const essayer = async () => utiliserCode(email, code, await hacher(lire(req, 'nouveau')));
    const [reussi] = await Promise.all([essayer(), attendre(DUREE_MIN_CODE)]);
    if (!reussi) {
      return afficherCode(res, {
        statut: 400, email, erreur: 'Ce code n\'est pas valable. Vérifiez-le, ou demandez-en un nouveau.',
      });
    }
    res.redirect('/connexion?info=mot-de-passe-change');
  },
);
