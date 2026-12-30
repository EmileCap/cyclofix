# Cyclo'Fix : espace client

Première étape de l'espace client de l'atelier Cyclo'Fix (Belfort) : **les comptes**. Créer un compte, se connecter, se déconnecter, changer son mot de passe, et retrouver l'accès quand on l'a oublié.

Node.js, Express, EJS (pages fabriquées par le serveur) et PostgreSQL.

## Installer et lancer

### 1. Installer deux logiciels

- **Node.js**, version 22 ou plus : <https://nodejs.org> (bouton « LTS »).
- **PostgreSQL**, version 14 ou plus : <https://www.postgresql.org/download/>. L'installateur Windows ou Mac demande de choisir un mot de passe pour l'utilisateur `postgres` : **notez-le**. Gardez le port `5432`.

### 2. Récupérer le projet

Sur la page GitHub : bouton vert **Code**, puis **Download ZIP**, et décompressez. (Ou `git clone` si vous avez Git.)

Ouvrez un terminal **dans le dossier du projet**, celui qui contient `package.json` (Windows : clic droit dans le dossier, « Ouvrir dans le terminal »). Puis :

```bash
npm install
```

Si Windows PowerShell refuse de lancer `npm`, tapez `npm.cmd` à la place.

### 3. Créer la configuration

```bash
npm run config
```

Cette commande crée le fichier `.env`, avec des secrets tirés au hasard. Ouvrez-le avec un éditeur de texte et corrigez la ligne `DATABASE_URL` : remplacez le deuxième `postgres` par le mot de passe choisi à l'étape 1.

```
DATABASE_URL=postgresql://postgres:VOTRE_MOT_DE_PASSE@localhost:5432/cyclofix
```

Si le mot de passe contient des caractères spéciaux (`@`, `:`, `/`, `#`, `%`...), il faut les encoder (`@` s'écrit `%40`, `#` s'écrit `%23`). Avec PostgreSQL installé par Homebrew ou Postgres.app sur Mac, il n'y a pas de mot de passe et l'utilisateur est votre nom de session : `postgresql://VOTRE_NOM@localhost:5432/cyclofix`.

### 4. Créer la base, ses tables et les comptes d'exemple

```bash
npm run db:init
npm run db:seed
```

`db:init` crée la base `cyclofix` si elle n'existe pas, puis ses tables. On peut le relancer sans rien perdre.

### 5. Lancer

```bash
npm start
```

Le site est sur <http://localhost:3000>, la documentation sur <http://localhost:3000/api-docs>. Pour arrêter : `Ctrl + C`.

## Comptes d'exemple

| Email | Mot de passe |
|---|---|
| `paul.martin@example.com` | `velo-rouge-2026` |
| `lea.dubois@example.com` | `guidon-bleu-90` |

## Configuration (`.env`)

Le modèle est [.env.example](.env.example). Le vrai fichier `.env` n'est jamais envoyé sur GitHub.

| Nom | Rôle |
|---|---|
| `DATABASE_URL` | Adresse de la base PostgreSQL |
| `PORT` | Port du site (3000 par défaut) |
| `SESSION_SECRET` | Signe le cookie de connexion. Le changer déconnecte tout le monde |
| `CLE_COMPTOIR` | La clé de Karim pour lire les codes |
| `HTTPS` | `true` en ligne, derrière le proxy HTTPS de l'hébergeur ; `false` sur son ordinateur |

## Mot de passe oublié : le mode d'emploi de Karim

1. Le client clique sur « Mot de passe oublié », donne son email, et appelle l'atelier.
2. Karim ouvre `/api-docs`, clique sur **Authorize**, colle la clé du comptoir (`CLE_COMPTOIR`) dans `cleComptoir`, puis **Authorize** et **Close**.
3. Il ouvre **POST /api/comptoir/code**, clique sur **Try it out**, tape l'email du client, puis **Execute**.
4. Il lit le code au client, qui le tape sur le site avec son nouveau mot de passe.

## Comment l'application est rangée

```
sql/              les tables, un fichier par sujet, exécutés dans l'ordre par db:init
scripts/          créer la configuration, la base, les comptes d'exemple
src/
  serveur.js      point d'entrée : écoute sur le port
  app.js          assemble protections, sessions et routes, dans l'ordre
  config.js       lit et vérifie .env
  db.js           connexion à PostgreSQL et transactions
  middlewares/    sessions, protections, pages d'erreur
  routes/         ce que fait chaque adresse
  modeles/        les requêtes SQL
  outils/         hachage des mots de passe, contrôle des formulaires
  docs/openapi.js description des adresses, affichée sur /api-docs
views/            les pages EJS ; partials/ contient le menu, le pied et un champ
public/           la feuille de style
tests/            les tests automatiques
```

Trois tables : `clients` (les comptes), `sessions` (les connexions en cours), `codes_oubli` (les codes à 6 chiffres).

**Pour ajouter le suivi des réparations** : une table dans `sql/03-reparations.sql`, ses requêtes dans `src/modeles/`, ses adresses dans `src/routes/` (à brancher dans `src/app.js`, après `chargerClient`), ses pages dans `views/`, et leur description dans `src/docs/openapi.js`. Le middleware `exigerConnexion` protège une page, et `res.locals.client` contient le client connecté.

**Quand les emails arriveront** : envoyer le code dans `creerCode` (`src/modeles/motsDePasse.js`), puis retirer `src/routes/comptoir.js`. Envoyer l'email sans attendre la fin de l'envoi, sinon le temps de réponse révélerait qui est client.

## Tests

```bash
npm test
```

Les tests utilisent la base du fichier `.env` et effacent les comptes qu'ils créent.

## Nos choix

Ce que les deux documents ne disaient pas :

- **EJS**, plus proche du HTML que Handlebars.
- **Mots de passe** : hachés avec bcrypt (coût 12). 72 octets au plus, car bcrypt ignore la suite.
- **Deux heures** comptées depuis la connexion, même si le client continue à naviguer. Changer son mot de passe ne remet pas le compteur à zéro.
- **Sessions dans PostgreSQL** : le navigateur n'a qu'un numéro signé, dans un cookie `HttpOnly` et `SameSite=Lax`. Se déconnecter efface la ligne dans la base : un cookie recopié ne vaut plus rien.
- **Même temps de réponse** : à la connexion, un hachage est calculé même si l'email est inconnu. Pour l'oubli, la réponse a une durée minimale.
- **Le code est lisible dans la base**, car Karim doit pouvoir le lire. Il ne vaut que 15 minutes, une fois, et il est bloqué après 5 erreurs.
- **Limites d'essais** sur 15 minutes : 10 connexions ratées et 10 demandes de code par email et par adresse internet, 30 erreurs pour l'outil de Karim. Elles sont en mémoire : un redémarrage les remet à zéro.
- **Outil de Karim en POST** : l'email du client n'apparaît pas dans l'adresse, donc pas dans les journaux du serveur. S'il n'y a pas de code, la réponse est la même que l'email ait un compte ou non.
- **Page demandée avant la connexion** : seulement une page de ce site, jamais une adresse extérieure.
- **Un mot de passe changé annule** aussi le code en cours.
