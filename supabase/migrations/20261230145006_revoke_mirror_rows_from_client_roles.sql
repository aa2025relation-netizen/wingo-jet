/*
# Lock down mirror_rows against anon/authenticated access

1. Purpose
   The security posture report showed the default-granted anon and
   authenticated roles hold table-wide CRUD privileges on `mirror_rows`. RLS
   is enabled and there are no policies, so those roles currently see zero
   rows — but the grants should not exist at all because nothing in the app
   ever talks to this table from a browser. Only the game server, which uses
   the service role key server-side, may touch it.

2. Changes
   - Revoke all privileges on `mirror_rows` from `anon` and `authenticated`.

3. Security
   - Defense in depth: RLS (no policies) plus explicit revocation means the
     mirrored data — deposit QR, receipt screenshots, balances — is
     unreachable through the Data API by any browser-held key.
*/

REVOKE ALL ON mirror_rows FROM anon, authenticated;
