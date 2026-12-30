// Point d'entrée : npm start
import { app } from './app.js';
import { config } from './config.js';

app.listen(config.port, (erreur) => {
  if (erreur) {
    console.error(`Impossible de démarrer sur le port ${config.port} :`, erreur.message);
    process.exit(1);
  }
  console.log(`Cyclo'Fix est lancé : http://localhost:${config.port}`);
});
