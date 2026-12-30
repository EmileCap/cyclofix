// npm run config : fabrique le fichier .env avec des secrets aléatoires.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const exemple = new URL('../.env.example', import.meta.url);
const cible = new URL('../.env', import.meta.url);

if (existsSync(cible)) {
  console.log('Le fichier .env existe déjà : rien n\'a été changé.');
} else {
  const contenu = readFileSync(exemple, 'utf8')
    .replace('a-remplacer-secret-de-session', randomBytes(32).toString('hex'))
    .replace('a-remplacer-cle-du-comptoir', randomBytes(16).toString('hex'));
  writeFileSync(cible, contenu, { mode: 0o600 });
  console.log('Fichier .env créé. Ouvrez-le et vérifiez la ligne DATABASE_URL.');
  console.log('La clé du comptoir (pour Karim) est à la ligne CLE_COMPTOIR.');
}
