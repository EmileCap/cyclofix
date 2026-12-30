// Lit la configuration (.env) et refuse de démarrer si elle est incomplète.
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export const RACINE = fileURLToPath(new URL('..', import.meta.url));

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });

function obligatoire(nom) {
  const valeur = process.env[nom]?.trim();
  if (!valeur) {
    console.error(`Configuration incomplète : ${nom} manque dans le fichier .env (voir le README).`);
    process.exit(1);
  }
  return valeur;
}

export const config = {
  databaseUrl: obligatoire('DATABASE_URL'),
  sessionSecret: obligatoire('SESSION_SECRET'),
  cleComptoir: obligatoire('CLE_COMPTOIR'),
  port: Number(process.env.PORT) || 3000,
  https: process.env.HTTPS === 'true',
};

const secretsParDefaut = [config.sessionSecret, config.cleComptoir].some((s) => s.startsWith('a-remplacer'));
if (secretsParDefaut) {
  if (config.https) {
    console.error('Les secrets d\'exemple sont interdits en ligne : changez SESSION_SECRET et CLE_COMPTOIR.');
    process.exit(1);
  }
  console.warn('Attention : .env contient encore les secrets d\'exemple. À changer avant la mise en ligne.');
}
