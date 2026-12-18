# Padel Stats by Coach Putra (v1)

A live point-tagging app for padel coaches on iPad. Tag the **last shot of every point**: a tap on a player is a **winner**, a long press (hold) is an **unforced error**. The app keeps the score, shows each player's **plus-minus** (winners minus unforced errors) live, and builds a history for every player.

It is an installable web app (PWA): add it to the iPad Home Screen and it opens full screen and keeps working offline. Every tag is saved on the iPad first and synced to Supabase when there is internet.

## Live

- **App:** https://padel-stats-seven.vercel.app. On the iPad: open it in Safari, tap Share, then **Add to Home Screen**.
- **Database:** Supabase project `lbdrmemfzipyjkcovpqp` (US East), with both migrations, the demo data (2 teams, 4 players, 4 matches) and 3 test logins: `admin.test@example.com`, `coach.test@example.com` and `player.test@example.com` (linked to Andi). Their passwords are not in this repository.

## What is in it

| Screen | What it does |
|---|---|
| Matches | All matches, filters by type, category, level and player, CSV export |
| New match | Teams and left/right players, type, category, level, source, tagger, format, deuce rule; optional details under "More details" |
| Servers | Pick server 1 and server 2; servers 3 and 4 and the tiebreak rotation are automatic |
| Tagging | Score card (sets, games, points), who is serving, deuce or deciding-point badge, match and set clocks; serving order 1-4; 4 player cards (Team A on top, "Swap ends" flips it), tap = winner, hold = unforced error, optional shot, first bounce, miss direction and court spot; live stats; undo (with confirm), redo, history, fix a point, change server / format / deuce rule, finish flag. On a phone the shot panel opens with "+ Detail", so tagging stays one tap per point |
| Match page | Home (score, player cards with an MVP badge, per-player table), Stats (player x shot, by set, serving or returning), Performance evolution (whole match or one set, one line per pair or per player), History (fix or delete a point) |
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
2. Open **SQL Editor** and run every file in `supabase/migrations/`, in name order: `20261218000000_init.sql` creates the tables, the role helpers and every row level security rule; `20261218000001_hardening.sql` moves the helpers out of reach of the web API, makes the rules faster and adds indexes (from Supabase's security and performance advisors). Optional: run `supabase/seed.sql` for the demo teams, players and 4 matches.
3. In **Project Settings → API** copy the project URL and the **anon** public key. Never use the `service_role` key in the app.
4. Create `padel-stats/.env.local`:

   ```bash
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

5. Make yourself admin. Add your account in **Authentication → Users → Add user → Create new user** (tick **Auto Confirm User**), then in the SQL Editor:

   ```sql
   update public.profiles set role = 'admin'
   where id = (select id from auth.users where email = 'you@example.com');
   ```

6. In **Authentication → URL Configuration**, set the Site URL to your deployed address (done for the live project).
7. Email sign-up: Supabase's built-in email sends only to members of your Supabase team, at most 2 emails an hour. So **Create account** on the sign-in screen works for other people only once you add your own email sender (**Authentication → Emails → SMTP settings**) or turn off **Confirm email** (**Authentication → Sign In / Providers → Email**). Adding people in the dashboard (step 5) always works.

## Add players and users

- **Players** (people who appear in matches) do not need an account. Add them in **Roster** (+ Player, or "Add an existing player" on a team), or straight from **New match** with "+ Player" and "+ Team".
- **Users** (people who sign in): add them in the Supabase dashboard, **Authentication → Users → Add user → Create new user**, tick **Auto Confirm User**, and give them their password. (Create account on the sign-in screen works too once email sending is set up; see Connect Supabase, step 7.) Every new account starts as a **player**.
- An admin opens **Users** to make someone a **coach** or **admin**, and links a player account to its player. A linked player sees only their own stats: their player row, their own points and the matches they played. This is enforced by row level security on the server, not just hidden in the app.

| Role | Can do |
|---|---|
| Admin | Everything, including roles and deleting any match |
| Coach | Create matches and tag them; edit the roster; read every match; edit only matches they tag |
| Player | Read only their own stats |

## Deploy (Vercel)

The live app is the Vercel project **padel-stats**. It already holds `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (public values; the database is protected by row level security). The first deploys were uploads of the built `dist/` folder. To redeploy automatically on every push:

1. In Vercel, open **padel-stats → Settings → Git** and connect `vittoalexander/padelwithvitto`.
2. In **Settings → Build and Deployment**, set **Root Directory** to `padel-stats`. `padel-stats/vercel.json` sets the Vite build (`npm run build`, output `dist`).
3. Choose the production branch (`main` once this work is merged). Other branches get preview deploys.

For a new project instead: **Add New → Project**, import this repository, Root Directory `padel-stats`, add the two environment variables, deploy.

The build is plain static files with relative paths and hash routing (`#/match/...`), so any static host works (Netlify, Cloudflare Pages, GitHub Pages under a sub-folder).

Install on iPad: open the URL in Safari, tap Share, then **Add to Home Screen**. Sign in once while online; after that tagging works with no internet.

## Offline and sync

- Every change is written to IndexedDB on the device and, in the same transaction, to an outbox queue. Tagging never waits for the network.
- The sync engine pushes the outbox in order whenever the device is online (on reconnect, after each change, and every 20 seconds), then pulls what the user may read.
- Every point has a client-made UUID (`client_uuid`) and every push is an upsert on that key, so a retried push can never create a duplicate.
- The dot in the top bar shows the state: green synced, yellow waiting or syncing, grey offline, red a problem (tap it to retry).
- Signing out clears the device (a shared iPad never shows the last person's data); the app warns first if changes are still waiting. It ends only this iPad's session (not the coach's phone) and works with no signal.
- Opening the app with no signal works even when the 1-hour login token has expired: the app opens with the sign-in saved on the iPad, and Supabase refreshes the token at the next connection, before the first sync.

## Tests and checks

```bash
npm test          # 51 unit tests: scoring engine, RLS on real Postgres (PGlite), offline sync, stats and CSV
npm run build     # type check and production build
npm run e2e       # 21 browser checks on iPad (landscape and portrait) and phone screens, device-only build (needs Playwright with Chromium)
```

Live checks against your real Supabase project, with real logins (9 checks: the 3 roles, the airplane test with a lost server reply, what a player can see, opening offline after the login token expired, signing out offline). Build with your project's settings first; set `E2E_URL` to test the deployed site instead of a local preview:

```bash
export VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co VITE_SUPABASE_ANON_KEY=your-anon-key
npm run build
E2E_ADMIN='admin-email:password' E2E_COACH='coach-email:password' E2E_PLAYER='player-email:password' npm run e2e:live
```

The player login must be linked to Andi (or a player in South Navy, left side). The test removes the matches it creates.

- `tests/engine.test.ts`: advantage, star, silver and golden points; pressure flags; 6-6 tiebreak; super tiebreak to 10; race to 4/6/8/9; set and match end; server rotation for games 1-8, across sets, in tiebreaks and after a change.
- `tests/rls.test.ts`: runs the real migrations on PGlite and signs in as admin, coach, player and anonymous to prove what each can read and write; also checks the helpers are private and sign-up still works after the hardening.
- `tests/sync.test.ts`: airplane mode (20 points offline sync as exactly 20 rows), a lost response does not duplicate, undo/redo/fix offline, changes during a push, pull never overwrites unsent changes, an undo on one device reaches another.
- `tests/stats.test.ts`: seeded data: evolution = sum of player boxes (whole match, one set, per player), stats totals = history counts, MVP rule, 5-set moving average, CSV headers and one row per point.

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
