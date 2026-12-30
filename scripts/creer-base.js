// npm run db:init : crée la base si elle n'existe pas, puis ses tables (dossier sql/).
// On peut le relancer sans risque : rien n'est effacé.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { config, RACINE } from '../src/config.js';

const BASE_INEXISTANTE = '3D000';

async function connecter(url) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}

async function connecterOuCreer() {
  try {
    return await connecter(config.databaseUrl);
  } catch (erreur) {
    if (erreur.code !== BASE_INEXISTANTE) throw erreur;
  }
  const url = new URL(config.databaseUrl);
  const nom = decodeURIComponent(url.pathname.slice(1));
  url.pathname = '/postgres';
  const admin = await connecter(url.href);
  await admin.query(`CREATE DATABASE ${pg.escapeIdentifier(nom)}`);
  await admin.end();
  console.log(`Base « ${nom} » créée.`);
  return connecter(config.databaseUrl);
}

try {
  const client = await connecterOuCreer();
  const dossier = join(RACINE, 'sql');
  for (const fichier of readdirSync(dossier).filter((f) => f.endsWith('.sql')).sort()) {
    await client.query(readFileSync(join(dossier, fichier), 'utf8'));
    console.log(`Tables de ${fichier} : prêtes.`);
  }
  await client.end();
} catch (erreur) {
  console.error('Impossible de préparer la base :', erreur.message || erreur.code);
  console.error('Vérifiez que PostgreSQL est lancé et que DATABASE_URL est juste dans .env.');
  process.exitCode = 1;
}
