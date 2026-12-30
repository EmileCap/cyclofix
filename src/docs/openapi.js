// Description de toutes les adresses du serveur, affichée par Swagger sur /api-docs.

const page = (description) => ({ description, content: { 'text/html': { schema: { type: 'string' } } } });
const redirection = (description) => ({
  description,
  headers: { Location: { description: 'Page suivante', schema: { type: 'string' } } },
});
const json = (description, schema) => ({ description, content: { 'application/json': { schema } } });
const formulaire = (properties, required = Object.keys(properties)) => ({
  required: true,
  content: { 'application/x-www-form-urlencoded': { schema: { type: 'object', required, properties } } },
});

const texte = (example, description) => ({ type: 'string', example, description });
const email = { type: 'string', format: 'email', example: 'paul.martin@example.com', description: 'Majuscules ou minuscules : c\'est le même compte.' };
const secret = (description) => ({ type: 'string', format: 'password', description });
const nouveau = { type: 'string', format: 'password', minLength: 10, description: 'Au moins 10 caractères, dont au moins un chiffre.' };

const Erreur = { type: 'object', properties: { erreur: { type: 'string' } } };
const tropEssais = page('Trop d\'essais : attendre 15 minutes.');
const autreSite = page('Formulaire envoyé depuis un autre site : refusé.');
const connecte = [{ cookieConnexion: [] }];
const versConnexion = redirection('Pas connecté : vers `/connexion?suite=...`, qui ramène ensuite à la page demandée.');
const siDejaConnecte = redirection('Déjà connecté : vers `/compte`.');

export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'Cyclo\'Fix, espace client',
    version: '1.0.0',
    description: [
      '**Karim, pour lire le code d\'un client :**',
      '1. cliquez sur **Authorize**, collez la clé du comptoir dans `cleComptoir`, puis **Authorize** et **Close** ;',
      '2. ouvrez **POST /api/comptoir/code**, cliquez sur **Try it out**, tapez l\'email du client, puis **Execute** ;',
      '3. le code et son heure de fin s\'affichent sous **Server response**.',
      '',
      'Les autres adresses reçoivent des formulaires et répondent par des pages HTML. Quand elles redirigent (302), « Try it out » suit la redirection et montre la page d\'arrivée (200).',
    ].join('\n'),
  },
  tags: [
    { name: 'Comptoir', description: 'L\'outil de Karim' },
    { name: 'Compte', description: 'Inscription, connexion, espace client' },
    { name: 'Mot de passe', description: 'Changement et oubli' },
  ],
  components: {
    securitySchemes: {
      cleComptoir: { type: 'apiKey', in: 'header', name: 'X-Cle-Comptoir', description: 'La clé du comptoir (CLE_COMPTOIR dans la configuration).' },
      cookieConnexion: { type: 'apiKey', in: 'cookie', name: 'cyclofix.sid', description: 'Posé par le site à la connexion, valable deux heures. Rien à remplir ici : le navigateur l\'envoie tout seul.' },
    },
  },
  paths: {
    '/api/comptoir/code': {
      post: {
        tags: ['Comptoir'],
        summary: 'Lire le code « mot de passe oublié » d\'un client',
        security: [{ cleComptoir: [] }],
        requestBody: {
          required: true,
          content: {
            'application/x-www-form-urlencoded': { schema: { type: 'object', required: ['email'], properties: { email } } },
            'application/json': { schema: { type: 'object', required: ['email'], properties: { email } } },
          },
        },
        responses: {
          200: json('Le code en cours', {
            type: 'object',
            properties: {
              email,
              code: texte('042917', 'Six chiffres, à lire au client'),
              expireLe: { type: 'string', format: 'date-time', description: 'Fin de validité' },
              heureDeFin: texte('14:35', 'La même, à l\'heure de Belfort'),
            },
          }),
          400: json('Email absent ou mal écrit', Erreur),
          401: json('Clé absente ou incorrecte', Erreur),
          404: json('Aucun code utilisable : pas de compte, pas de demande, code expiré, déjà utilisé ou bloqué après 5 erreurs', Erreur),
          429: json('Trop d\'erreurs : attendre 15 minutes', Erreur),
        },
      },
    },
    '/': { get: { tags: ['Compte'], summary: 'Accueil', responses: { 200: page('La page d\'accueil') } } },
    '/inscription': {
      get: { tags: ['Compte'], summary: 'Formulaire d\'inscription', responses: { 200: page('Le formulaire'), 302: siDejaConnecte } },
      post: {
        tags: ['Compte'],
        summary: 'Créer un compte',
        requestBody: formulaire({
          prenom: texte('Paul'), nom: texte('Martin'), email, motDePasse: nouveau, confirmation: secret('Le même mot de passe'),
        }),
        responses: {
          302: redirection('Compte créé et client connecté : vers `/compte`. Le cookie de connexion est posé.'),
          400: page('Le formulaire, avec les erreurs et les champs déjà remplis (sauf les mots de passe)'),
          403: autreSite,
          409: page('« Un compte existe déjà avec cet email. »'),
          429: tropEssais,
        },
      },
    },
    '/connexion': {
      get: {
        tags: ['Compte'],
        summary: 'Formulaire de connexion',
        parameters: [
          { name: 'suite', in: 'query', description: 'Page de ce site à ouvrir après la connexion', schema: { type: 'string' } },
          { name: 'info', in: 'query', description: 'Message à afficher', schema: { type: 'string', enum: ['deconnecte', 'mot-de-passe-change'] } },
        ],
        responses: { 200: page('Le formulaire'), 302: siDejaConnecte },
      },
      post: {
        tags: ['Compte'],
        summary: 'Se connecter',
        requestBody: formulaire({
          email, motDePasse: secret('Le mot de passe'), suite: texte('/compte', 'Page de ce site à ouvrir ensuite (facultatif)'),
        }, ['email', 'motDePasse']),
        responses: {
          302: redirection('Connecté : vers la page demandée, sinon `/compte`. Le cookie de connexion est posé.'),
          401: page('« Email ou mot de passe incorrect. », que l\'email soit connu ou non'),
          403: autreSite,
          429: tropEssais,
        },
      },
    },
    '/compte': {
      get: {
        tags: ['Compte'],
        summary: 'Espace client',
        security: connecte,
        parameters: [{ name: 'info', in: 'query', description: 'Message à afficher', schema: { type: 'string', enum: ['mot-de-passe-change'] } }],
        responses: { 200: page('Prénom, nom, email et date de création du compte'), 302: versConnexion },
      },
    },
    '/deconnexion': {
      post: {
        tags: ['Compte'],
        summary: 'Se déconnecter',
        security: connecte,
        responses: { 302: redirection('La connexion est effacée de la base : vers `/connexion`, « Vous êtes déconnecté. »'), 403: autreSite },
      },
    },
    '/compte/mot-de-passe': {
      get: { tags: ['Mot de passe'], summary: 'Formulaire de changement', security: connecte, responses: { 200: page('Le formulaire'), 302: versConnexion } },
      post: {
        tags: ['Mot de passe'],
        summary: 'Changer son mot de passe',
        description: 'Ferme toutes les autres connexions du client. Celle-ci reste ouverte.',
        security: connecte,
        requestBody: formulaire({ actuel: secret('Le mot de passe actuel'), nouveau, confirmation: secret('Le nouveau, une deuxième fois') }),
        responses: {
          302: redirection('Changé : vers `/compte`. Pas connecté : vers `/connexion`.'),
          400: page('Le formulaire, avec les erreurs'),
          403: autreSite,
          429: tropEssais,
        },
      },
    },
    '/mot-de-passe-oublie': {
      get: { tags: ['Mot de passe'], summary: 'Formulaire de demande de code', responses: { 200: page('Le formulaire') } },
      post: {
        tags: ['Mot de passe'],
        summary: 'Demander un code',
        description: 'Le code a 6 chiffres, vaut 15 minutes et sert une seule fois. Il remplace le précédent.',
        requestBody: formulaire({ email }),
        responses: {
          200: page('« Si un compte existe avec cet email, un code a été créé. », que l\'email soit connu ou non, avec le formulaire du code'),
          400: page('Email absent ou mal écrit'),
          403: autreSite,
          429: tropEssais,
        },
      },
    },
    '/mot-de-passe-oublie/code': {
      get: { tags: ['Mot de passe'], summary: 'Formulaire pour taper le code', responses: { 200: page('Le formulaire') } },
      post: {
        tags: ['Mot de passe'],
        summary: 'Changer son mot de passe avec un code',
        description: 'Ferme toutes les connexions du client. Un code est bloqué après 5 erreurs.',
        requestBody: formulaire({ email, code: texte('042917', 'Le code lu par Karim'), nouveau, confirmation: secret('Le nouveau, une deuxième fois') }),
        responses: {
          302: redirection('Changé : vers `/connexion`, « Mot de passe changé, connectez-vous. »'),
          400: page('Champ mal rempli, ou code refusé (faux, trop vieux ou déjà utilisé, sans dire lequel)'),
          403: autreSite,
          429: tropEssais,
        },
      },
    },
  },
};
