# Project memory

## Product intent & audience

- Color-prediction / crash-style betting app ("Win Go" 30s/1m/3m/5m rounds + "Jet/Aviator" crash game) with deposits.
- Admin manages deposits and game outcomes; players deposit via QR and submit receipt screenshots for manual review.
- User needs a shareable public URL so clients and players can test — the in-session preview URL is not accessible to outsiders.

## Brand personality & voice

- Not yet established; responses plain, step-by-step, reassurance-oriented; user frustration high (corrections acknowledged directly).

## Visual design & UX direction

- Admin panel at `/admin`, built in `console.html`, same preview URL as the game. Sidebar tabs: Overview, Deposit QR, Receipts, Next rounds, plus per-game settings pages (Jet settings).
- Deposit QR tab supports upload, preview, remove, drag-and-drop, and paste.
- Receipts tab lists submitted deposit screenshots with amount/player name; each can be reviewed or rejected.
- Overview page shows a warning banner when forced results are queued.
- Admin sign-in uses a private key; a one-click sign-in link is saved in `open.txt` (URL ends in `/admin#<code>`). Never state the key itself in chat; reference file locations only.
- Confirmation pattern: after a successful save, show success message only after the in-place list refresh completes so it isn't wiped.

## Decisions, constraints & rationale

- Round results draw lazily (only when history/results are requested or rounds settle), so forced results queue until the round actually draws, then auto-clear.
- Win Go forced result = exact number 0–9; Jet forced result = crash multiplier (e.g. 2.50).
- Jet crash-range setting defines min/max for normal random flights; forced rounds override the range.
- Round numbers derive from the clock (Jet every 24s, Win Go every 30s+); stale round numbers were a recurring bug. Mitigations shipped: Next rounds tab auto-ticks every second and silently jumps to the next round at click time on rollover.
- Fixed save-flow bug: server replies echo the site, saves show "Saved to Project players" and refresh the list in place.
- Next rounds game picker remembers last selection instead of resetting to Win Go 30s.
- Server rejects results for already-drawn rounds with explicit errors ("Round already drawing or finished" / "Pick a later flight").
- Stored settings merge with defaults on read so existing settings survive new fields (migration-safe).
- Invalid entries and past-round forced results rejected server-side; all admin changes recorded in an audit log.
- "Site mismatch. Restart the updated server." means the admin page was loaded from an older app copy; fix is refreshing the preview and re-signing in via `open.txt`.
- Verified end-to-end: forced Win Go number and Jet crash multiplier both take effect through the real game path; test data cleaned up afterward.
- **Publishing is NOT possible for this app as built**: Bolt Publish supports only static apps or Next.js; this is a custom Node server (game logic, admin, local database) with no build output. A fake static build would publish a hollow site — rejected as unacceptable for a money app.
- **Decision in progress: migrate to Next.js + server functions + Supabase** (Supabase already connected to the project) so Publish works and a public test URL exists. Staged plan agreed/committed: (1) accounts & wallets, (2) Win Go, (3) Jet, (4) admin panel — keeping a working version available at each stage. Migration touches all game rounds, wallets, deposits/receipts, and admin machinery; UI/behavior should stay identical.
- During testing, everything stays virtual coins with "simulated" labels — no real payments, per project rules.

## Open questions & assumptions

- Assume single admin operator; no role system beyond the key gate.
- Bet/settlement logic for players (odds, payouts) not yet inspected in detail; must be understood before migrating game logic.
- Deposit flow is manual receipt review; no automated payment verification assumed.
- Whether forced results should apply retroactively or to multiple future rounds (currently one-shot only).
- Preview server can stop/be unavailable after workspace restore; if admin actions fail, first check whether the port is actually serving before debugging app logic.
- Migration status: not yet started; confirm stage 1 kickoff and carry over all admin/game behavior parity (same look, same forced-result flow, same audit log) to the new stack.