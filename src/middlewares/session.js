// Les connexions en cours : gardées dans PostgreSQL, elles survivent à un redémarrage.
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { config } from '../config.js';
import { pool } from '../db.js';
import { trouverClient } from '../modeles/clients.js';

const DUREE = 2 * 60 * 60 * 1000; // deux heures
const NOM_COOKIE = 'cyclofix.sid';
const optionsCookie = { httpOnly: true, sameSite: 'lax', secure: config.https, path: '/' };

const PgStore = connectPgSimple(session);

export const sessions = session({
  name: NOM_COOKIE,
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false, // pas de cookie tant qu'on n'est pas connecté
  cookie: { ...optionsCookie, maxAge: DUREE },
  store: new PgStore({
    pool,
    tableName: 'sessions',
    // Naviguer ne prolonge pas la connexion : elle finit 2 h après, quoi qu'il arrive.
    disableTouch: true,
  }),
});

/** Met le client connecté dans res.locals.client : les routes et les vues le lisent là. */
export async function chargerClient(req, res, next) {
  res.locals.client = req.session.clientId ? await trouverClient(req.session.clientId) : null;
  next();
}

/** Réserve une page aux clients connectés, et retient la page demandée. */
export function exigerConnexion(req, res, next) {
  if (res.locals.client) return next();
  res.redirect(`/connexion?suite=${encodeURIComponent(req.originalUrl)}`);
}

/** Pages inutiles quand on est déjà connecté (connexion, inscription). */
export function exigerVisiteur(req, res, next) {
  if (!res.locals.client) return next();
  res.redirect('/compte');
}

/**
 * Connecte le client avec un numéro de session tout neuf.
 * « fin » garde l'heure de fin d'une connexion déjà commencée.
 */
export async function ouvrirSession(req, clientId, fin = null) {
  await new Promise((ok, echec) => req.session.regenerate((e) => (e ? echec(e) : ok())));
  req.session.clientId = clientId;
  if (fin) req.session.cookie.expires = fin;
  await new Promise((ok, echec) => req.session.save((e) => (e ? echec(e) : ok())));
}

/** Efface la connexion dans la base : un cookie recopié ne sert plus à rien. */
export async function fermerSession(req, res) {
  await new Promise((ok, echec) => req.session.destroy((e) => (e ? echec(e) : ok())));
  res.clearCookie(NOM_COOKIE, optionsCookie);
}
