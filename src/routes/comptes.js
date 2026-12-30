// Accueil, inscription, connexion, espace client, déconnexion.
import { Router } from 'express';
import { creerClient, trouverIdentifiants } from '../modeles/clients.js';
import { exigerConnexion, exigerVisiteur, fermerSession, ouvrirSession } from '../middlewares/session.js';
import { limiterEssais, parIpEtEmail } from '../middlewares/securite.js';
import { hacher, verifier } from '../outils/motDePasse.js';
import {
  erreurConfirmation, erreurEmail, erreurMotDePasse, erreurNom,
  garderErreurs, lire, normaliserEmail, pageInterne,
} from '../outils/validation.js';

export const routesComptes = Router();

// Messages affichés sur la page de connexion. L'adresse ne contient que leur nom :
// personne ne peut faire afficher son propre texte.
const INFOS = {
  deconnecte: 'Vous êtes déconnecté.',
  'mot-de-passe-change': 'Mot de passe changé, connectez-vous.',
};

routesComptes.get('/', (req, res) => res.render('accueil', { titre: 'Accueil' }));

// --- Inscription ---

function afficherInscription(res, { statut = 200, champs = {}, erreurs = {} } = {}) {
  res.status(statut).render('inscription', { titre: 'Créer un compte', champs, erreurs });
}

routesComptes.get('/inscription', exigerVisiteur, (req, res) => afficherInscription(res));

routesComptes.post('/inscription', limiterEssais({ max: 50 }), exigerVisiteur, async (req, res) => {
  const champs = {
    prenom: lire(req, 'prenom').trim(),
    nom: lire(req, 'nom').trim(),
    email: normaliserEmail(lire(req, 'email')),
  };
  const motDePasse = lire(req, 'motDePasse');
  const erreurs = garderErreurs({
    prenom: erreurNom(champs.prenom, 'Le prénom'),
    nom: erreurNom(champs.nom, 'Le nom'),
    email: erreurEmail(champs.email),
    motDePasse: erreurMotDePasse(motDePasse),
    confirmation: erreurConfirmation(motDePasse, lire(req, 'confirmation')),
  });
  if (Object.keys(erreurs).length) return afficherInscription(res, { statut: 400, champs, erreurs });

  const id = await creerClient({ ...champs, empreinte: await hacher(motDePasse) });
  if (!id) {
    return afficherInscription(res, {
      statut: 409, champs, erreurs: { email: 'Un compte existe déjà avec cet email.' },
    });
  }
  await ouvrirSession(req, id);
  res.redirect('/compte');
});

// --- Connexion ---

function afficherConnexion(res, { statut = 200, info, erreur, email = '', suite } = {}) {
  res.status(statut).render('connexion', {
    titre: 'Se connecter', info, erreur, email, suite: pageInterne(suite) ?? '',
  });
}

routesComptes.get('/connexion', exigerVisiteur, (req, res) => {
  const info = Object.hasOwn(INFOS, req.query.info ?? '') ? INFOS[req.query.info] : null;
  afficherConnexion(res, { info, suite: req.query.suite });
});

routesComptes.post(
  '/connexion',
  limiterEssais({ max: 10, cle: parIpEtEmail }),
  exigerVisiteur,
  async (req, res) => {
    const email = normaliserEmail(lire(req, 'email'));
    const suite = lire(req, 'suite');
    const client = await trouverIdentifiants(email);
    // Toujours appelé, même sans compte : la réponse prend le même temps.
    if (!(await verifier(lire(req, 'motDePasse'), client?.empreinte))) {
      return afficherConnexion(res, {
        statut: 401, erreur: 'Email ou mot de passe incorrect.', email, suite,
      });
    }
    await ouvrirSession(req, client.id);
    res.redirect(pageInterne(suite) ?? '/compte');
  },
);

// --- Espace client et déconnexion ---

routesComptes.get('/compte', exigerConnexion, (req, res) => {
  res.render('compte', { titre: 'Mon compte', succes: req.query.info === 'mot-de-passe-change' });
});

routesComptes.post('/deconnexion', async (req, res) => {
  await fermerSession(req, res);
  res.redirect('/connexion?info=deconnecte');
});
