# Project memory

## Product intent & audience

- Color-prediction / crash-style betting app ("Win Go" 30s/1m/3m/5m rounds + "Jet/Aviator" crash game) with real-money deposits.
- Admin manages deposits and game outcomes; players deposit via QR and submit receipt screenshots for manual review.

## Brand personality & voice

- Not yet established; assistant responses so far are plain, instructional, and reassurance-oriented.

## Visual design & UX direction

- Admin panel at `/admin` (same preview URL as game, appended `/admin`) with sidebar tabs: Overview, Deposit QR, Receipts, Next rounds, plus per-game settings pages (Jet settings).
- Deposit QR tab supports upload, preview, remove, drag-and-drop, and paste.
- Receipts tab lists submitted deposit screenshots with amount/player name; each can be reviewed or rejected.
- Overview page shows a warning banner when forced results are queued.
- Admin sign-in uses a private key; a one-click sign-in link is saved in `open.txt` (URL ends in `/admin#<code>`). Key itself stays out of chat; reference file locations only.

## Decisions, constraints & rationale

- Round results draw lazily (only when a player requests history/results or settles), so forced results queue until the round actually draws, then auto-clear.
- Win Go forced result = exact number 0–9; Jet forced result = crash multiplier (e.g. 2.50).
- Jet crash-range setting defines min/max for normal random flights; forced rounds override the range.
- Stored settings merge with defaults on read so existing settings survive new fields (migration-safe).
- Invalid entries and past-round forced results are rejected server-side.
- All admin changes are recorded in an audit log.
- Round numbers derive from the clock; after a server restart the numbering moves on, so previously queued rounds become past and are rejected ("round missed / already finished" messages).
- "Site mismatch. Restart the updated server." appears when an open admin page was loaded from an older app copy than the one now running (e.g. after workspace restore regenerating key/database files); fix is refreshing the preview and re-signing in via `open.txt`.
- Verified end-to-end: forced Win Go number and Jet crash multiplier both take effect through the real game path; test data cleaned up afterward.
- Admin site confirmed serving correctly at `/admin` on the same preview URL rather than a separate address.

## Open questions & assumptions

- Assume single admin operator; no role system beyond the key gate.
- Bet/settlement logic for players (odds, payouts) not yet inspected in detail.
- Deposit flow is manual receipt review; no automated payment verification assumed.
- Whether forced results should also apply retroactively or to multiple future rounds (currently one-shot only).
- Preview server can stop/be unavailable after workspace restore; if all actions fail, first check whether the port is actually serving before debugging app logic.
- User frustration is high ("not even a single time it works"); may need step-by-step restart/refresh guidance rather than app changes.