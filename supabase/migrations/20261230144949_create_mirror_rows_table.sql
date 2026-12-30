/*
# Mirror storage for the game server backup

1. Purpose
   The game server (a custom Node server hosted externally) keeps its working
   data in SQLite. To survive hosting restarts on a free plan without a
   persistent disk, it mirrors every data table into Supabase and restores
   from here at boot.

2. Changes
   - New table `mirror_rows`: one row per mirrored database row.
     - `tbl` (text): source table name.
     - `rid` (bigint): source rowid.
     - `data` (jsonb): the full row contents, including deposit receipt
       screenshots and the deposit QR image (stored as base64 text).
   - Dropped the five placeholder `game_*` tables created minutes ago in
     `create_game_mirror_tables`; they were empty and are replaced by this
     generic mirror (nothing references them).

3. Security
   - RLS is ENABLED with no public policies, so anon/authenticated roles can
     read nothing through the Data API — deposit screenshots stay private.
   - Only `service_role` (used by the game server, server-side) is granted
     SELECT/INSERT/UPDATE/DELETE.
*/

DROP TABLE IF EXISTS game_users;
DROP TABLE IF EXISTS game_deposit_image;
DROP TABLE IF EXISTS game_wallet_proofs;
DROP TABLE IF EXISTS game_plays;
DROP TABLE IF EXISTS game_sessions;

CREATE TABLE IF NOT EXISTS mirror_rows(
  tbl TEXT NOT NULL,
  rid BIGINT NOT NULL,
  data JSONB NOT NULL,
  PRIMARY KEY(tbl, rid)
);

ALTER TABLE mirror_rows ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON mirror_rows TO service_role;
