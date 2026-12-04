# Told Ya So.

Your group chat's takes, on the record. Log a take (yours or a friend's), ride or fade it, let the person confirm or dispute it, and settle it when it hits or misses. Heat rewards being right when the group disagreed.

**Status: version 1.2.** Real-world lines: Polymarket when a market matches the take, otherwise the Ref (Workers AI) reading Google News headlines; re-checked hourly in small batches by a Cloudflare cron. Picks are priced at the line. Avatars (color + icon), crown and On Fire, profiles with rivalries, How it works tab, iPhone Shortcut landing at `/#/share?text=`. Earlier: Groups, members who haven't joined yet, logging takes for someone, confirm/dispute with a group vote, ride/fade, confidence levels, settling, heat and badges, a shareable receipt card (`/r/<take>`), Debates with the Ref (Cloudflare Workers AI, free daily allowance), and Settings with How it works. Group odds don't count the person who said the take.

Coming next: odds that move on their own (markets, stats, nightly news), the Ref's AI verdicts on debates, challenge flags, Take of the Week and the iPhone "Save to Told Ya So" shortcut.

## How it runs
- One Cloudflare Worker (`src/worker.js`) serves the JSON API and receipt pages; the app is plain HTML/CSS/JS in `public/`.
- Data lives in the Cloudflare D1 database `toldyaso` (schema in `migrations/`).
- Sign-in is by device: open the invite link (`/j/<code>`), pick your name, and that phone stays signed in. No passwords.
- Scheduled jobs, when added, run on Cloudflare's scheduler, not GitHub Actions (BuckBase uses those minutes).

## Deploy
Cloudflare dashboard → Workers & Pages → Create → Import a repository → `toldyaso`. Keep the default deploy command (`npx wrangler deploy`). Every push to `main` goes live.

New database changes: add a file to `migrations/`, then run `npx wrangler d1 migrations apply toldyaso --remote`.

## Local
`npm install`, `npx wrangler d1 migrations apply toldyaso --local`, `npm run dev`.
