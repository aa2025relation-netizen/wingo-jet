/*
# Cloud mirror tables for the Win Go / Jet game server

1. Purpose
   The game server runs on a free hosting plan without a persistent disk, so its
   local SQLite file is wiped on every restart. These tables hold the durable
   copy of the data that must survive: player accounts and balances, the
   deposit QR image, deposit receipts (screenshots + amounts), bet records and
   login sessions. The server pushes changes here and restores from here at boot.

2. New Tables
   - `game_users`: mirrored player accounts (id, username, salt, password hash,
     coin balance, enabled flag).
   - `game_deposit_image`: the single deposit QR image row (id fixed at 1).
   - `game_wallet_proofs`: deposit receipts submitted by players (amount,
     screenshot, review status, timestamps).
   - `game_plays`: bet entries (game, round, choice, stake, payout).
   - `game_sessions`: login session tokens with creation time.

3. Security
   - Row Level Security is ENABLED on every table with NO public policies, so
     the anon/authenticated roles can read nothing through the Data API.
   - The game server connects with the service role key (server-side only),
     which bypasses RLS; explicit grants on all five tables give it the
     SELECT/INSERT/UPDATE/DELETE privileges the mirror needs.

4. Notes
   - Tables mirror the SQLite schema: hashes stored as hex text, timestamps as
     epoch integers. All statements are idempotent for safe re-runs.
*/

CREATE TABLE IF NOT EXISTS game_users(
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE,
  salt TEXT,
  hash TEXT,
  coins INTEGER,
  enabled INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS game_deposit_image(
  id INTEGER PRIMARY KEY CHECK(id=1),
  image TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS game_wallet_proofs(
  id INTEGER PRIMARY KEY,
  uid INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  image TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',
  created BIGINT NOT NULL,
  reviewed BIGINT
);
CREATE TABLE IF NOT EXISTS game_plays(
  id INTEGER PRIMARY KEY,
  uid INTEGER,
  game TEXT,
  issue BIGINT,
  choice TEXT,
  stake INTEGER,
  payout INTEGER
);
CREATE TABLE IF NOT EXISTS game_sessions(
  token TEXT PRIMARY KEY,
  uid INTEGER NOT NULL,
  created BIGINT NOT NULL
);

ALTER TABLE game_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_deposit_image ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_wallet_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_plays ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_sessions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON game_users TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON game_deposit_image TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON game_wallet_proofs TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON game_plays TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON game_sessions TO service_role;
