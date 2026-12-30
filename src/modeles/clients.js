// Requêtes sur la table clients.
import { pool } from '../db.js';

const EMAIL_DEJA_PRIS = '23505';

/** Crée un compte. Rend son id, ou null si l'email a déjà un compte. */
export async function creerClient({ prenom, nom, email, empreinte }) {
  try {
    const { rows } = await pool.query(
      `INSERT INTO clients (prenom, nom, email, mot_de_passe_hash)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [prenom, nom, email, empreinte],
    );
    return rows[0].id;
  } catch (erreur) {
    if (erreur.code === EMAIL_DEJA_PRIS) return null;
    throw erreur;
  }
}

/** Ce qu'il faut pour vérifier une connexion. */
export async function trouverIdentifiants(email) {
  const { rows } = await pool.query(
    'SELECT id, mot_de_passe_hash AS empreinte FROM clients WHERE email = $1',
    [email],
  );
  return rows[0] ?? null;
}

/** Ce que les pages affichent : l'empreinte du mot de passe n'en fait pas partie. */
export async function trouverClient(id) {
  const { rows } = await pool.query(
    'SELECT id, prenom, nom, email, cree_le AS "creeLe" FROM clients WHERE id = $1',
    [id],
  );
  return rows[0] ?? null;
}
