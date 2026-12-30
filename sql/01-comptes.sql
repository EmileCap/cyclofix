-- Les comptes clients
CREATE TABLE IF NOT EXISTS clients (
  id                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  prenom            TEXT NOT NULL,
  nom               TEXT NOT NULL,
  email             TEXT NOT NULL UNIQUE,   -- toujours en minuscules
  mot_de_passe_hash TEXT NOT NULL,          -- empreinte bcrypt, jamais le mot de passe
  cree_le           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Les connexions en cours (format demandé par connect-pg-simple)
CREATE TABLE IF NOT EXISTS sessions (
  sid    VARCHAR PRIMARY KEY,
  sess   JSON NOT NULL,
  expire TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expire_idx ON sessions (expire);
CREATE INDEX IF NOT EXISTS sessions_client_idx ON sessions ((sess ->> 'clientId'));
