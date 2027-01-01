# Project memory

## Product intent & audience

- Color-prediction / crash-style betting app ("Win Go" 30s/1m/3m/5m rounds + "Jet/Aviator" crash game) with deposits.
- Admin manages deposits and game outcomes; players deposit via QR and submit receipt screenshots for manual review.
- User's main goal: a shareable public URL for clients to test (in-session preview isn't accessible to outsiders).
- Everything stays virtual coins with "simulated" labels — no real payments.

## Brand personality & voice

- Not yet established; responses plain, step-by-step, reassurance-oriented; user writes in Hindi/Hinglish — assistant replies in Hinglish.

## Visual design & UX direction

- Admin panel at `/admin`; sidebar tabs: Overview, Deposit QR, Receipts, Next rounds, plus per-game settings pages (Jet settings).
- Deposit QR tab supports upload, preview, remove, drag-and-drop, paste.
- Receipts tab lists submitted screenshots with amount/player name; review or reject each.
- Overview shows a warning banner when forced results are queued.
- Admin sign-in uses a private key; one-click sign-in link in `open.txt` (URL ends `/admin#<code>`). Never state the key in chat; reference file locations only.
- Confirmation pattern: show success message only after the in-place list refresh completes.
- Login persistence: admin/user sessions stay logged in ~30 days (fixed from repeated-logins complaint).

## Decisions, constraints & rationale

- Round results draw lazily (when requested or rounds settle); forced results queue until the round draws, then auto-clear.
- Win Go forced result = exact number 0–9; Jet forced result = crash multiplier (e.g. 2.50). Jet crash-range setting covers normal flights; forced rounds override it.
- Round numbers derive from the clock; stale-round bug mitigated: Next rounds tab auto-ticks every second and silently jumps to the next round on rollover at click time.
- Server rejects results for already-drawn rounds; invalid entries and past-round forced results rejected server-side; admin changes audited.
- Stored settings merge with defaults on read (migration-safe); saved values override new defaults — changing a default may require re-saving from admin on the deployed server.
- "Site mismatch. Restart the updated server." = old app copy loaded; fix is refresh + re-sign-in via `open.txt`.
- **Welcome bonus default changed to 0** (server default + admin field); if 1000 was saved on deployed server, admin must re-save 0 in Jet settings. Daily wheel bonus is separate ("Daily bonus lowest/highest" = 1 to zero it).
- Verified end-to-end: forced Win Go number and Jet multiplier both work through the real game path.
- **Bolt Publish not possible** (custom Node server); deployed to Render via GitHub. Server listens on host-assigned port; `DATA_DIR` points DB at persistent disk; `ADMIN_KEY` env sets sign-in key (server generates one from logs if unset; key never in GitHub); `PUBLIC_URL` points `open.txt` at public URL.
- Host allowlist: `ALLOWED_HOSTS` (hostnames or URLs); unknown hosts → 403; localhost allowed; Render's built-in hostname auto-accepted. A past 403 was empty/mismatched `ALLOWED_HOSTS`.
- Render free tier sleeps after ~15 idle min (~30s cold start); persistent disk cheap on Railway.
- Bolt has no terminal; user pushes to GitHub themselves.
- **Supabase cloud mirror added** (data copied to Supabase and restored after restarts) to solve data loss on Render restarts; verified locally end-to-end (register → login → QR save → restart → data intact). Requires `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` env on Render (keys must never be pasted in chat).

## Open questions & assumptions

- **Awaiting user:** push latest to GitHub → Manual Deploy on Render; add `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_KEY` env vars; redeploy; confirm log line "Cloud mirror on…".
- Confirm whether Welcome bonus was re-saved as 0 on the deployed server (old saved 1000 persists otherwise); daily wheel zeroing also unconfirmed.
- Optionally set `PUBLIC_URL`, persistent disk + `DATA_DIR`.
- Assume single admin operator; no role system beyond the key gate.
- Player bet/settlement logic (odds, payouts) not yet inspected in detail.
- Deposit flow is manual receipt review; no automated payment verification assumed.
- Whether forced results should apply retroactively or to multiple future rounds (currently one-shot).
- `open.txt` sign-in must work at the hosted domain; persistence now depends on Supabase mirror being configured.