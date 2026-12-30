// Accès à PostgreSQL. Toutes les requêtes passent leurs valeurs en paramètres ($1, $2...).
import pg from 'pg';
import { config } from './config.js';

export const pool = new pg.Pool({ connectionString: config.databaseUrl });

// Une connexion inactive coupée (redémarrage de la base) ne doit pas arrêter le site.
pool.on('error', (erreur) => console.error('Base de données :', erreur.message));

/** Exécute plusieurs requêtes : soit toutes réussissent, soit aucune n'est gardée. */
export async function transaction(travail) {
  const connexion = await pool.connect();
  try {
    await connexion.query('BEGIN');
    const resultat = await travail(connexion);
    await connexion.query('COMMIT');
    return resultat;
  } catch (erreur) {
    await connexion.query('ROLLBACK').catch(() => {});
    throw erreur;
  } finally {
    connexion.release();
  }
}
