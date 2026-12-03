CREATE TABLE shared_sessions (
  token_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE INDEX shared_sessions_expiry ON shared_sessions(expires_at);
CREATE TABLE shared_login_attempts (
  client_hash TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX shared_login_expiry ON shared_login_attempts(expires_at);
