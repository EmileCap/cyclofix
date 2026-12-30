// Changement de mot de passe et codes « mot de passe oublié ».
import { randomInt } from 'node:crypto';
import { pool, transaction } from '../db.js';

const ESSAIS_MAX = 5; // après 5 codes faux, il faut en redemander un

/** Change le mot de passe, annule le code en cours et ferme toutes les connexions du client. */
async function remplacer(connexion, clientId, empreinte) {
  await connexion.query('DELETE FROM codes_oubli WHERE client_id = $1', [clientId]);
  await connexion.query('UPDATE clients SET mot_de_passe_hash = $2 WHERE id = $1', [clientId, empreinte]);
  await connexion.query(`DELETE FROM sessions WHERE sess ->> 'clientId' = $1`, [String(clientId)]);
}

export function changerMotDePasse(clientId, empreinte) {
  return transaction((connexion) => remplacer(connexion, clientId, empreinte));
}

export async function lireEmpreinte(clientId) {
  const { rows } = await pool.query('SELECT mot_de_passe_hash FROM clients WHERE id = $1', [clientId]);
  return rows[0]?.mot_de_passe_hash;
}

/** Fabrique un code valable 15 minutes. Ne fait rien si l'email n'a pas de compte. */
export async function creerCode(email) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await pool.query(
    `INSERT INTO codes_oubli (client_id, code, expire_le)
     SELECT id, $2, now() + interval '15 minutes' FROM clients WHERE email = $1
     ON CONFLICT (client_id) DO UPDATE
       SET code = EXCLUDED.code, expire_le = EXCLUDED.expire_le, essais = 0`,
    [email, code],
  );
}

/** Pour Karim : le code encore utilisable de ce client, ou null. */
export async function lireCode(email) {
  const { rows } = await pool.query(
    `SELECT o.code, o.expire_le AS "expireLe"
     FROM codes_oubli o JOIN clients c ON c.id = o.client_id
     WHERE c.email = $1 AND o.expire_le > now() AND o.essais < $2`,
    [email, ESSAIS_MAX],
  );
  return rows[0] ?? null;
}

/** Change le mot de passe si le code est bon. Rend true ou false, sans dire pourquoi. */
export function utiliserCode(email, code, empreinte) {
  return transaction(async (connexion) => {
    // FOR UPDATE : deux essais envoyés en même temps passent l'un après l'autre.
    const { rows } = await connexion.query(
      `SELECT o.client_id AS "clientId", o.code
       FROM codes_oubli o JOIN clients c ON c.id = o.client_id
       WHERE c.email = $1 AND o.expire_le > now() AND o.essais < $2
       FOR UPDATE OF o`,
      [email, ESSAIS_MAX],
    );
    const attendu = rows[0];
    if (!attendu) return false;
    if (attendu.code !== code) {
      await connexion.query('UPDATE codes_oubli SET essais = essais + 1 WHERE client_id = $1', [attendu.clientId]);
      return false;
    }
    await remplacer(connexion, attendu.clientId, empreinte); // efface aussi le code
    return true;
  });
}
