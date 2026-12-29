# Project memory

## Product intent & audience

- Color-prediction / crash-style betting app ("Win Go" 30s/1m/3m/5m rounds + "Jet/Aviator" crash game) with deposits.
- Admin manages deposits and game outcomes; players deposit via QR and submit receipt screenshots for manual review.
- User's main goal: a shareable public URL so clients/players can test — the in-session preview URL isn't accessible to outsiders.

## Brand personality & voice

- Not yet established; responses plain, step-by-step, reassurance-oriented; user frustration high (corrections acknowledged directly).

## Visual design & UX direction

- Admin panel at `/admin`; sidebar tabs: Overview, Deposit QR, Receipts, Next rounds, plus per-game settings pages (Jet settings).
- Deposit QR tab supports upload, preview, remove, drag-and-drop, and paste.
- Receipts tab lists submitted deposit screenshots with amount/player name; each can be reviewed or rejected.
- Overview page shows a warning banner when forced results are queued.
- Admin sign-in uses a private key; a one-click sign-in link is saved in `open.txt` (URL ends in `/admin#<code>`). Never state the key itself in chat; reference file locations only.
- Confirmation pattern: after a successful save, show success message only after the in-place list refresh completes so it isn't wiped.

## Decisions, constraints & rationale

- Round results draw lazily (only when results are requested or rounds settle), so forced results queue until the round draws, then auto-clear.
- Win Go forced result = exact number 0–9; Jet forced result = crash multiplier (e.g. 2.50).
- Jet crash-range setting defines min/max for normal flights; forced rounds override the range.
- Round numbers derive from the clock; stale round numbers were a recurring bug. Mitigations shipped: Next rounds tab auto-ticks every second and silently jumps to the next round on rollover at click time.
- Server replies echo the site; saves show "Saved to Project players" and refresh the list in place.
- Next rounds game picker remembers last selection.
- Server rejects results for already-drawn rounds ("Round already drawing or finished" / "Pick a later flight").
- Stored settings merge with defaults on read (migration-safe).
- Invalid entries and past-round forced results rejected server-side; admin changes recorded in audit log.
- "Site mismatch. Restart the updated server." = admin page loaded from an older app copy; fix is refresh + re-sign-in via `open.txt`.
- Verified end-to-end: forced Win Go number and Jet multiplier both work through the real game path; test data cleaned up.
- **Bolt Publish not possible** (custom Node server); deployment pivoted to external hosting (Render/Railway).
- **Deployment state:**
  - Server listens on host-assigned port; `DATA_DIR` env points DB at persistent disk (`/data`).
  - `ADMIN_KEY` env sets the sign-in key; if unset, server generates one readable from logs. Key file isn't in GitHub.
  - `PUBLIC_URL` makes `open.txt` point at the public URL.
  - Host allowlist: `ALLOWED_HOSTS` accepts hostnames or full URLs; unknown hosts → 403; localhost allowed on any port. Render's built-in `RENDER_EXTERNAL_HOSTNAME` (e.g. `wingo-jet.onrender.com`) is now auto-accepted, so no `ALLOWED_HOSTS` needed for the default Render URL — custom domains still require it.
  - A past 403 on the Render URL was caused by empty/mismatched `ALLOWED_HOSTS`; fixed locally, but the running service must redeploy from GitHub to get it.
  - Render free tier sleeps after ~15 idle min (~30s cold start); persistent disk cheap on Railway. Direct (non-GitHub) deploys possible.
- Bolt has no terminal; user must push to GitHub themselves.
- Everything stays virtual coins with "simulated" labels during testing — no real payments.

## Open questions & assumptions

- **Awaiting user:** push latest fix to GitHub so Render redeploys; verify `https://wingo-jet.onrender.com` loads without 403; optionally set `PUBLIC_URL`, `ADMIN_KEY`, disk + `DATA_DIR`.
- Assume single admin operator; no role system beyond the key gate.
- Bet/settlement logic for players (odds, payouts) not yet inspected in detail.
- Deposit flow is manual receipt review; no automated payment verification assumed.
- Whether forced results should apply retroactively or to multiple future rounds (currently one-shot only).
- On external hosting, `open.txt` sign-in pattern must work at the new domain; data persistence depends on chosen plan/disk.