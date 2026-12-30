-- Les codes « mot de passe oublié ».
-- Une seule ligne par client : demander un nouveau code remplace l'ancien.
CREATE TABLE IF NOT EXISTS codes_oubli (
  client_id INTEGER PRIMARY KEY REFERENCES clients (id) ON DELETE CASCADE,
  code      CHAR(6) NOT NULL,
  expire_le TIMESTAMPTZ NOT NULL,
  essais    INTEGER NOT NULL DEFAULT 0   -- nombre de codes faux déjà tapés
);
