-- Single-user tracker. The whole client state is one JSON document.
CREATE TABLE IF NOT EXISTS state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS subscriptions (
  endpoint TEXT PRIMARY KEY,
  json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
-- Which scheduled notifications already went out (one row per reminder per day)
CREATE TABLE IF NOT EXISTS sent (
  key TEXT PRIMARY KEY,
  sent_at INTEGER NOT NULL
);
-- Recent notification texts; the service worker reads these after a push arrives
CREATE TABLE IF NOT EXISTS outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  tab TEXT NOT NULL DEFAULT 'today',
  created_at INTEGER NOT NULL
);
-- Forwarded email metadata only. No message bodies are stored.
CREATE TABLE IF NOT EXISTS emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id TEXT UNIQUE,
  from_addr TEXT NOT NULL,
  from_name TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  received_at INTEGER NOT NULL,
  replied_at INTEGER,
  note TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  item TEXT NOT NULL DEFAULT '',
  due TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_emails_open ON emails (replied_at, received_at);
