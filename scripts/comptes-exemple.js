// npm run db:seed : crée les deux comptes d'exemple du README (ou remet leur mot de passe).
import { config } from '../src/config.js';
import { pool } from '../src/db.js';
import { hacher } from '../src/outils/motDePasse.js';

const COMPTES = [
  { prenom: 'Paul', nom: 'Martin', email: 'paul.martin@example.com', motDePasse: 'velo-rouge-2026' },
  { prenom: 'Léa', nom: 'Dubois', email: 'lea.dubois@example.com', motDePasse: 'guidon-bleu-90' },
];

if (config.https) {
  console.error('Refusé : ces mots de passe sont publics, ils n\'ont rien à faire en ligne.');
  process.exit(1);
}

try {
  for (const { prenom, nom, email, motDePasse } of COMPTES) {
    await pool.query(
      `INSERT INTO clients (prenom, nom, email, mot_de_passe_hash) VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET mot_de_passe_hash = EXCLUDED.mot_de_passe_hash`,
      [prenom, nom, email, await hacher(motDePasse)],
    );
    console.log(`Compte d'exemple prêt : ${email}`);
  }
} catch (erreur) {
  console.error('Impossible de créer les comptes d\'exemple :', erreur.message || erreur.code);
  console.error('Avez-vous lancé « npm run db:init » ?');
  process.exitCode = 1;
} finally {
  await pool.end();
}
