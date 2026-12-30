// npm test : vérifie les demandes de Nora sur un vrai serveur et une vraie base.
// Les comptes créés ici finissent par @test.invalid et sont effacés à la fin.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { config } from '../src/config.js';
import { pool } from '../src/db.js';

const MDP = 'pedalier-42';
const NOUVEAU = 'derailleur-7';
const DOMAINE = `${randomUUID()}.test.invalid`;
let serveur;
let base;

before(async () => {
  serveur = app.listen(0);
  await new Promise((ok) => serveur.once('listening', ok));
  base = `http://localhost:${serveur.address().port}`;
});

after(async () => {
  await pool.query(
    `DELETE FROM sessions WHERE sess ->> 'clientId' IN (SELECT id::text FROM clients WHERE email LIKE $1)`,
    [`%@${DOMAINE}`],
  );
  await pool.query('DELETE FROM clients WHERE email LIKE $1', [`%@${DOMAINE}`]);
  serveur.closeAllConnections();
  serveur.close();
  await pool.end();
});

/** Un navigateur minimal : il garde son cookie et ne suit pas les redirections. */
function navigateur(cookie = '') {
  async function aller(chemin, champs, entetes = {}) {
    const reponse = await fetch(base + chemin, {
      method: champs ? 'POST' : 'GET',
      body: champs && new URLSearchParams(champs),
      headers: { cookie: moi.cookie, ...entetes },
      redirect: 'manual',
    });
    for (const ligne of reponse.headers.getSetCookie()) moi.cookie = ligne.split(';')[0];
    return {
      statut: reponse.status,
      vers: reponse.headers.get('location'),
      cookies: reponse.headers.getSetCookie(),
      page: (await reponse.text()).replaceAll('&#39;', "'"),
    };
  }
  const moi = { cookie, aller };
  return moi;
}

const adresse = (nom) => `${nom}@${DOMAINE}`;
const fiche = (email, plus = {}) => ({
  prenom: 'Paul', nom: 'Martin', email, motDePasse: MDP, confirmation: MDP, ...plus,
});

async function inscrire(nom) {
  const nav = navigateur();
  const reponse = await nav.aller('/inscription', fiche(adresse(nom)));
  assert.equal(reponse.vers, '/compte');
  return nav;
}

async function connecter(nom, motDePasse = MDP) {
  const nav = navigateur();
  const reponse = await nav.aller('/connexion', { email: adresse(nom), motDePasse });
  return { nav, reponse };
}

async function lireCode(nom, cle = config.cleComptoir) {
  const reponse = await fetch(`${base}/api/comptoir/code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Cle-Comptoir': cle },
    body: JSON.stringify({ email: adresse(nom) }),
  });
  return { statut: reponse.status, ...(await reponse.json()) };
}

const essayerCode = (nom, code, nouveau = NOUVEAU) => navigateur().aller('/mot-de-passe-oublie/code', {
  email: adresse(nom), code, nouveau, confirmation: nouveau,
});
const codeFaux = (code) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

test('inscription : connecté tout de suite, son espace montre ses informations', async () => {
  const nav = await inscrire('inscription');
  const { statut, page } = await nav.aller('/compte');
  assert.equal(statut, 200);
  assert.match(page, /Paul Martin/);
  assert.ok(page.includes(adresse('inscription')));
  assert.match(page, new RegExp(String(new Date().getFullYear())));
  assert.match(page, /Se déconnecter/);
});

test('inscription : les erreurs sont dites, les champs gardés, pas le mot de passe', async () => {
  const { statut, page } = await navigateur().aller('/inscription', fiche('pas-un-email', {
    motDePasse: 'court-secret', confirmation: 'autre',
  }));
  assert.equal(statut, 400);
  assert.match(page, /value="Paul"/);
  assert.match(page, /value="pas-un-email"/);
  assert.match(page, /au moins un chiffre/);
  assert.match(page, /ne sont pas identiques/);
  assert.doesNotMatch(page, /court-secret/);
});

test('inscription : même email avec des majuscules, refusé', async () => {
  await inscrire('doublon');
  const { statut, page } = await navigateur().aller('/inscription', fiche(adresse('DOUBLON')));
  assert.equal(statut, 409);
  assert.match(page, /Un compte existe déjà avec cet email\./);
});

test('le mot de passe est haché dans la base', async () => {
  await inscrire('hache');
  const { rows } = await pool.query('SELECT * FROM clients WHERE email = $1', [adresse('hache')]);
  assert.match(rows[0].mot_de_passe_hash, /^\$2[aby]\$12\$/);
  assert.doesNotMatch(JSON.stringify(rows[0]), new RegExp(MDP));
});

test('connexion : majuscules acceptées, même réponse si le compte existe ou non', async () => {
  await inscrire('connexion');
  assert.equal((await connecter('Connexion')).reponse.vers, '/compte');

  const chronometrer = async (nom) => {
    const debut = performance.now();
    const { reponse } = await connecter(nom, 'mauvais-mdp-1');
    return { reponse, duree: performance.now() - debut };
  };
  const connu = await chronometrer('connexion');
  const inconnu = await chronometrer('personne');
  assert.equal(connu.reponse.statut, 401);
  assert.match(connu.reponse.page, /Email ou mot de passe incorrect\./);
  assert.equal(
    connu.reponse.page.replace(adresse('connexion'), ''),
    inconnu.reponse.page.replace(adresse('personne'), ''),
  );
  assert.equal(inconnu.reponse.statut, 401);
  assert.ok(inconnu.duree > connu.duree / 3, `${inconnu.duree} ms contre ${connu.duree} ms`);
});

test('page protégée : on passe par la connexion puis on arrive où on voulait', async () => {
  await inscrire('suite');
  const nav = navigateur();
  const { vers } = await nav.aller('/compte/mot-de-passe');
  assert.equal(vers, '/connexion?suite=%2Fcompte%2Fmot-de-passe');
  assert.match((await nav.aller(vers)).page, /name="suite" value="\/compte\/mot-de-passe"/);
  const reponse = await nav.aller('/connexion', {
    email: adresse('suite'), motDePasse: MDP, suite: '/compte/mot-de-passe',
  });
  assert.equal(reponse.vers, '/compte/mot-de-passe');
});

test('la page suivante ne peut pas être un autre site', async () => {
  await inscrire('ailleurs');
  for (const suite of ['https://pirate.fr', '//pirate.fr', '/\\pirate.fr', '/.//pirate.fr', '/\t/pirate.fr']) {
    const { vers } = await navigateur().aller('/connexion', { email: adresse('ailleurs'), motDePasse: MDP, suite });
    assert.equal(vers, '/compte', suite);
  }
});

test('la connexion dure deux heures, même si on navigue', async () => {
  const nav = await inscrire('duree');
  const lireFin = async () => (await pool.query(
    `SELECT s.sid, s.expire FROM sessions s JOIN clients c ON c.id::text = s.sess ->> 'clientId' WHERE c.email = $1`,
    [adresse('duree')],
  )).rows[0];
  const { sid, expire } = await lireFin();
  assert.ok(Math.abs(expire - Date.now() - 2 * 3600 * 1000) < 10_000);
  await new Promise((ok) => setTimeout(ok, 1100));
  assert.equal((await nav.aller('/compte')).statut, 200);
  assert.deepEqual((await lireFin()).expire, expire);
  await pool.query(`UPDATE sessions SET expire = now() - interval '1 second' WHERE sid = $1`, [sid]);
  assert.match((await nav.aller('/compte')).vers, /^\/connexion/);
});

test('déconnexion : un cookie recopié ne sert plus', async () => {
  const nav = await inscrire('deconnexion');
  const copie = navigateur(nav.cookie);
  assert.equal((await copie.aller('/compte')).statut, 200);
  const { vers } = await nav.aller('/deconnexion', {});
  assert.match((await nav.aller(vers)).page, /Vous êtes déconnecté/);
  assert.match((await copie.aller('/compte')).vers, /^\/connexion/);
});

test('le cookie est illisible par le navigateur et les pages ne sont pas gardées', async () => {
  const { cookies } = await navigateur().aller('/inscription', fiche(adresse('cookie')));
  assert.match(cookies[0], /HttpOnly/);
  assert.match(cookies[0], /SameSite=Lax/);
  assert.equal((await fetch(base)).headers.get('cache-control'), 'no-store');
});

test('un formulaire venu d\'un autre site est refusé', async () => {
  const { statut } = await navigateur().aller('/deconnexion', {}, { 'Sec-Fetch-Site': 'cross-site' });
  assert.equal(statut, 403);
});

test('changer son mot de passe : cet appareil reste connecté, les autres non', async () => {
  const ordinateur = await inscrire('changement');
  const { nav: telephone } = await connecter('changement');
  assert.equal((await telephone.aller('/compte')).statut, 200);
  assert.equal((await ordinateur.aller('/compte')).statut, 200);

  const changer = (actuel, nouveau) => ordinateur.aller('/compte/mot-de-passe', { actuel, nouveau, confirmation: nouveau });
  assert.match((await changer('faux-mdp-123', NOUVEAU)).page, /mot de passe actuel est incorrect/);
  assert.equal((await changer(MDP, 'court1')).statut, 400);
  assert.equal((await telephone.aller('/compte')).statut, 200);

  assert.match((await changer(MDP, NOUVEAU)).vers, /^\/compte/);
  assert.equal((await ordinateur.aller('/compte')).statut, 200);
  assert.match((await telephone.aller('/compte')).vers, /^\/connexion/);
  assert.equal((await connecter('changement', MDP)).reponse.statut, 401);
  assert.equal((await connecter('changement', NOUVEAU)).reponse.statut, 302);
});

test('oubli : même page si le compte existe ou non', async () => {
  await inscrire('oubli');
  const demander = (nom) => navigateur().aller('/mot-de-passe-oublie', { email: adresse(nom) });
  const connu = await demander('oubli');
  const inconnu = await demander('fantome');
  assert.match(connu.page, /Si un compte existe avec cet email, un code a été créé\. Appelez-nous au 03 84 00 00 00\./);
  assert.equal(connu.page.replace(adresse('oubli'), ''), inconnu.page.replace(adresse('fantome'), ''));
});

test('oubli : le code change le mot de passe, une seule fois, et ferme les connexions', async () => {
  const nav = await inscrire('code');
  await navigateur().aller('/mot-de-passe-oublie', { email: adresse('CODE') });
  const { code, expireLe } = await lireCode('code');
  assert.match(code, /^\d{6}$/);
  assert.ok(Math.abs(new Date(expireLe) - Date.now() - 15 * 60 * 1000) < 10_000);

  const { vers } = await essayerCode('code', code);
  assert.match((await navigateur().aller(vers)).page, /Mot de passe changé, connectez-vous\./);
  assert.match((await nav.aller('/compte')).vers, /^\/connexion/);
  assert.equal((await connecter('code', NOUVEAU)).reponse.statut, 302);
  assert.equal((await essayerCode('code', code)).statut, 400);
});

test('oubli : code faux, remplacé ou expiré, même refus', async () => {
  await inscrire('refus');
  const demander = () => navigateur().aller('/mot-de-passe-oublie', { email: adresse('refus') });
  await demander();
  const ancien = (await lireCode('refus')).code;
  const faux = await essayerCode('refus', codeFaux(ancien));

  let recent;
  do { await demander(); recent = (await lireCode('refus')).code; } while (recent === ancien);
  const remplace = await essayerCode('refus', ancien);

  await pool.query(
    `UPDATE codes_oubli SET expire_le = now() - interval '1 second'
     WHERE client_id = (SELECT id FROM clients WHERE email = $1)`, [adresse('refus')],
  );
  const expire = await essayerCode('refus', recent);
  for (const reponse of [faux, remplace, expire]) {
    assert.equal(reponse.statut, 400);
    assert.match(reponse.page, /Ce code n'est pas valable/);
    assert.equal(reponse.page, faux.page);
  }
  assert.equal((await lireCode('refus')).statut, 404);
});

test('oubli : après 5 codes faux, même le bon est refusé', async () => {
  await inscrire('force');
  await navigateur().aller('/mot-de-passe-oublie', { email: adresse('force') });
  const { code } = await lireCode('force');
  await Promise.all(Array.from({ length: 5 }, () => essayerCode('force', codeFaux(code))));
  assert.equal((await essayerCode('force', code)).statut, 400);
});

test('outil de Karim : refusé sans la bonne clé', async () => {
  assert.equal((await lireCode('code', 'mauvaise')).statut, 401);
  assert.equal((await lireCode('code', '')).statut, 401);
});

test('trop de mots de passe faux : il faut attendre, compte connu ou non', async () => {
  await inscrire('limite');
  for (const nom of ['limite', 'limite-inconnu']) {
    const statuts = [];
    for (let i = 0; i < 11; i += 1) statuts.push((await connecter(nom, 'mauvais-mdp-1')).reponse.statut);
    assert.deepEqual(statuts, [...Array(10).fill(401), 429]);
  }
});

test('la documentation décrit toutes les adresses du serveur', async () => {
  const { openapi } = await import('../src/docs/openapi.js');
  const { routesComptes } = await import('../src/routes/comptes.js');
  const { routesMotsDePasse } = await import('../src/routes/motsDePasse.js');
  const { routesComptoir } = await import('../src/routes/comptoir.js');
  for (const { stack } of [routesComptes, routesMotsDePasse, routesComptoir]) {
    for (const { route } of stack) {
      for (const methode of Object.keys(route.methods)) {
        assert.ok(openapi.paths[route.path]?.[methode], `${methode} ${route.path} manque dans openapi.js`);
      }
    }
  }
  assert.equal((await navigateur().aller('/api-docs/')).statut, 200);
});

test('page inconnue ou demande bizarre : une erreur propre', async () => {
  assert.equal((await navigateur().aller('/nulle-part')).statut, 404);
  assert.equal((await navigateur().aller('/connexion', { email: 'a\0b', motDePasse: '\0' })).statut, 401);
  assert.equal((await fetch(`${base}/inscription`, { method: 'POST' })).status, 400);
});
