# Padel Stats by Coach Putra (v1)

A live point-tagging app for padel coaches on iPad. Tag the **last shot of every point**: a tap on a player is a **winner**, a long press (hold) is an **unforced error**. The app keeps the score, shows each player's **plus-minus** (winners minus unforced errors) live, and builds a history for every player.

It is an installable web app (PWA): add it to the iPad Home Screen and it opens full screen and keeps working offline. Every tag is saved on the iPad first and synced to Supabase when there is internet.

## What is in it

| Screen | What it does |
|---|---|
| Matches | All matches, filters by type, category, level and player, CSV export |
| New match | Teams and left/right players, type, category, level, source, tagger, format, deuce rule; optional details under "More details" |
| Servers | Pick server 1 and server 2; servers 3 and 4 and the tiebreak rotation are automatic |
| Tagging | 4 player boxes (Team A on top), tap = winner, hold = unforced error, optional shot, first bounce, miss direction and court spot; undo (with confirm), redo, history, fix a point, change server / format / deuce rule, finish flag |
| Match page | Home (score and per-player summary), Stats (player x shot, serving or returning), Performance evolution (running team plus-minus), History (fix or delete a point) |
| Player | Plus-minus per set with a 5-set moving average, match history, shots, CSV export |
| Roster | Teams and players |
| Users (admin) | Roles and linking a player account to its player |
| Settings | Sync status, device data, install help; demo data and role preview in device-only mode |

Formats: best of 3 full sets (tiebreak at 6-6), best of 3 with a super tiebreak to 10, race to 4/6/8/9 games. Deuce rules: advantage, star point (deciding point at the 3rd deuce), silver point (deciding point at the 2nd deuce), golden point. Deuce and deciding points are flagged as pressure points.

## Run it on your computer

Needs Node 20 or newer.

```bash
cd padel-stats
npm install
npm run dev
```

Open the address it prints. Without a database the app runs in **device-only mode**: you act as an admin, data stays in this browser, and Settings has "Load demo data" (2 teams, 4 players, 4 seeded matches) and a role preview.

## Connect Supabase

1. Create a project at [supabase.com](https://supabase.com) (region: Singapore is closest to Jakarta).
2. Open **SQL Editor** and run `supabase/migrations/20261218000000_init.sql`. This creates the tables, the role helpers and every row level security rule. Optional: run `supabase/seed.sql` for the demo teams, players and 4 matches.
3. In **Project Settings → API** copy the project URL and the **anon** public key. Never use the `service_role` key in the app.
4. Create `padel-stats/.env.local`:

   ```bash
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

5. Make yourself admin. Sign up in the app first (Create account), then in the SQL Editor:

   ```sql
   update public.profiles set role = 'admin'
   where id = (select id from auth.users where email = 'you@example.com');
   ```

6. Optional, for a shared coaching iPad: in **Authentication → Providers → Email**, turn off "Confirm email" if you do not want people to confirm by email before their first sign-in.

## Add players and users

- **Players** (people who appear in matches) do not need an account. Add them in **Roster** (+ Player, or "Add an existing player" on a team), or straight from **New match** with "+ Player" and "+ Team".
- **Users** (people who sign in) create an account on the sign-in screen, or you invite them from the Supabase dashboard (Authentication → Users → Invite). Every new account starts as a **player**.
- An admin opens **Users** to make someone a **coach** or **admin**, and links a player account to its player. A linked player sees only their own stats: their player row, their own points and the matches they played. This is enforced by row level security on the server, not just hidden in the app.

| Role | Can do |
|---|---|
| Admin | Everything, including roles and deleting any match |
| Coach | Create matches and tag them; edit the roster; read every match; edit only matches they tag |
| Player | Read only their own stats |

## Deploy (Vercel)

1. On [vercel.com](https://vercel.com): **Add New → Project**, import this GitHub repository.
2. Set **Root Directory** to `padel-stats`. The framework preset is Vite; build command `npm run build`, output `dist` (also set in `vercel.json`).
3. Add the environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Deploy. Every push to the branch redeploys.

The build is plain static files with relative paths and hash routing (`#/match/...`), so any static host works (Netlify, Cloudflare Pages, GitHub Pages under a sub-folder).

Install on iPad: open the URL in Safari, tap Share, then **Add to Home Screen**. Sign in once while online; after that tagging works with no internet.

## Offline and sync

- Every change is written to IndexedDB on the device and, in the same transaction, to an outbox queue. Tagging never waits for the network.
- The sync engine pushes the outbox in order whenever the device is online (on reconnect, after each change, and every 20 seconds), then pulls what the user may read.
- Every point has a client-made UUID (`client_uuid`) and every push is an upsert on that key, so a retried push can never create a duplicate.
- The dot in the top bar shows the state: green synced, yellow waiting or syncing, grey offline, red a problem (tap it to retry).
- Signing out clears the device (a shared iPad never shows the last person's data); the app warns first if changes are still waiting.

## Tests and checks

```bash
npm test          # 46 unit tests: scoring engine, RLS on real Postgres (PGlite), offline sync, stats and CSV
npm run build     # type check and production build
npm run e2e       # 16 browser checks on an iPad-sized screen (needs Playwright with Chromium)
```

- `tests/engine.test.ts`: advantage, star, silver and golden points; pressure flags; 6-6 tiebreak; super tiebreak to 10; race to 4/6/8/9; set and match end; server rotation for games 1-8, across sets, in tiebreaks and after a change.
- `tests/rls.test.ts`: runs the real migration on PGlite and signs in as admin, coach, player and anonymous to prove what each can read and write.
- `tests/sync.test.ts`: airplane mode (20 points offline sync as exactly 20 rows), a lost response does not duplicate, undo/redo/fix offline, changes during a push, pull never overwrites unsent changes, an undo on one device reaches another.
- `tests/stats.test.ts`: seeded data: evolution = sum of player boxes, stats totals = history counts, 5-set moving average, CSV headers and one row per point.

To regenerate the demo data after changing the engine: `npm run seed` (writes `supabase/seed.sql` and `src/demo/demoData.json`). App icons: `npm run icons`.

## CSV export

One row per point, ready for Google Sheets: Match date, Match, Type, Category, Level, Source, Set, Game, Point, Tagged at, Player, Team, Side, Outcome, Plus-minus, Shot, Miss direction, First bounce, Miss spot, Server, Serve or return, Score before, Score after, Pressure point, Match ID, Point ID. Scores use an en dash (6–4) so Sheets does not read them as dates.

## Project layout

```
padel-stats/
  src/lib/engine.ts      scoring engine (pure functions, replayed from the point list)
  src/lib/sync.ts        outbox, push, pull
  src/lib/repo.ts        every write: IndexedDB + outbox in one transaction
  src/lib/stats.ts       tallies, evolution, shot table, per-set plus-minus and moving average
  src/lib/csv.ts         CSV export
  src/pages/             screens
  src/components/        tagging widgets, charts, UI pieces
  supabase/migrations/   schema and row level security
  supabase/seed.sql      demo data (no accounts or passwords)
  tests/                 unit, RLS and sync tests
  scripts/               seed generator, icon generator, browser checks
```

Decisions and assumptions made along the way are in [DECISIONS.md](DECISIONS.md).
