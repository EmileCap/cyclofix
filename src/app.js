// Assemble l'application : protections, sessions, routes, erreurs. L'ordre compte.
import { join } from 'node:path';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { config, RACINE } from './config.js';
import { openapi } from './docs/openapi.js';
import { erreurs, introuvable } from './middlewares/erreurs.js';
import { entetes, memeSite, sansCache } from './middlewares/securite.js';
import { chargerClient, sessions } from './middlewares/session.js';
import { routesComptes } from './routes/comptes.js';
import { routesComptoir } from './routes/comptoir.js';
import { routesMotsDePasse } from './routes/motsDePasse.js';

export const app = express();

app.set('view engine', 'ejs');
app.set('views', join(RACINE, 'views'));
if (config.https) app.set('trust proxy', 1);

const formatDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'Europe/Paris' });
app.locals.dateFr = (date) => formatDate.format(date);

app.use(entetes);
app.use(express.static(join(RACINE, 'public')));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: 'Documentation · Cyclo\'Fix' }));

app.use(sansCache, memeSite);
app.use(express.urlencoded({ extended: false, limit: '20kb' }));
app.use('/api', express.json({ limit: '20kb' }));

app.use(routesComptoir); // avec une clé, sans session

app.use(sessions, chargerClient);
app.use(routesComptes);
app.use(routesMotsDePasse);

app.use(introuvable);
app.use(erreurs);
