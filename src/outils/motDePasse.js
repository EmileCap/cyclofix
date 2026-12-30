// Hachage et vérification des mots de passe (bcrypt).
import bcrypt from 'bcryptjs';

const COUT = 12;

// Empreinte d'un mot de passe que personne ne possède : elle sert quand l'email est
// inconnu, pour que la réponse prenne le même temps que pour un vrai compte.
const EMPREINTE_LEURRE = bcrypt.hashSync(crypto.randomUUID(), COUT);

export function hacher(motDePasse) {
  return bcrypt.hash(motDePasse, COUT);
}

export async function verifier(motDePasse, empreinte) {
  const correspond = await bcrypt.compare(motDePasse, empreinte ?? EMPREINTE_LEURRE);
  return correspond && Boolean(empreinte);
}
