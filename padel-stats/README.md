# Padel Stats by Coach Putra (v1)

A live point-tagging app for padel coaches on iPad. Tag the **last shot of every point**: a tap on a player is a **winner**, a long press (hold) is an **unforced error**. Then say what the shot was and where it went (required, so every point is complete). The app keeps the score, shows each player's **plus-minus** (winners minus unforced errors) live, and builds a history for every player.

It is an installable web app (PWA): add it to the iPad Home Screen and it opens full screen and keeps working offline. Every tag is saved on the iPad first and synced to Supabase when there is internet.

## Live

- **App:** https://padel-stats-seven.vercel.app. On the iPad: open it in Safari, tap Share, then **Add to Home Screen**.
- **Database:** Supabase project `lbdrmemfzipyjkcovpqp` (US East), with all three migrations, the demo data (2 teams, 4 players, 4 fully described matches) and 3 test logins: `admin.test@example.com`, `coach.test@example.com` and `player.test@example.com` (linked to Andi). Their passwords are not in this repository.

## What is in it

| Screen | What it does |
|---|---|
| Matches | All matches with colour tags for type, category and level; filters by type, category, level and player; CSV export |
| New match | Two teams (a team can play itself, e.g. in training) and left/right players (a player can be on court only once), type, category, level 1-7 on a slider (the description follows it), source, tagger, format (type, then a one-tap preset, or "Change the rules"), deuce rule; optional details under "More details" |
| Servers | Pick server 1 only; server 3 is their partner. Server 2 is asked when the other team serves for the first time; the tiebreak rotation is automatic |
| Tagging | Serving order 1-4, then three score boxes (sets, game, time and live win chance); 4 player cards (Team A on top, "Swap ends" flips it). Tap = winner: shot, first-bounce quadrant, confirm. Hold = unforced error: shot, miss direction, court spot, confirm. The next point is locked until the last one is described. Court places are seen by the player who hit the last shot (net at the bottom of their half). Pop-ups for deuces, deciding, break, set and match points; the finish flag lights up after match point. Live stats, undo (with confirm), redo, history, fix a point, change server / format / deuce rule |
| Match page | Home (score, player cards with an MVP badge, per-player table), Stats (team stats FIP style: Team A left, Team B right, Overall / Set 1-3; player x shot; heatmaps of winners and misses), Performance evolution (Overall / Set 1-3: running plus-minus, set-by-set bars, momentum strip with 3+ error alerts, win chance), History. WhatsApp report picture for coaches |
| Player | Plus-minus per set with a 5-set moving average, goals with progress, personal bests, match history, shots, CSV export |
| Roster | Teams (with an optional roster limit and a roster check) and players; for admins, **Logins and roles** (who can sign in, their role, and which player a player login belongs to) |
| Guide | How to tag; winner, forced error or unforced error; tips for grey areas; every shot; court places; deuce rules; stats words; the level scale |
| Settings | Sync status, device data, install help; demo data and role preview in device-only mode |

Formats (a recipe of rules, see `src/lib/formats.ts` and DECISIONS 72):
- **Best of 3:** full sets (tiebreak at 6-6), with a super tiebreak to 10 instead of a third set, or short sets to 4 (tiebreak at 4-4) plus a super tiebreak.
- **One set / race:** race to 4, 6, 8 or 9 games; race to 4 with a tiebreak to 5 (sudden death at 4-4) or to 7 at 3-3; race to 6 with a tiebreak at 5-5; one set with a tiebreak at 6-6; pro set to 8 with a tiebreak at 8-8.
- **Tiebreak only:** a super tiebreak to 10, or a tiebreak to 7.
- **Americano / Mexicano:** 16, 21, 24 or 32 points, every point counts, the serve moves every 4 points (or 1, 2, 6); a tie is a draw.
- **Timed:** 45, 60, 90 or 120 minutes of normal games; a pop-up says when time is up; the team with more games wins (equal = draw).
- **Change the rules:** games per set, win by 2 or a race, where the tiebreak starts, its length, and sudden death or win by 2 for every tiebreak and super tiebreak.

Deuce rules: advantage, star point (deciding point at the 3rd deuce), silver point (deciding point at the 2nd deuce), golden point. Deuce, deciding, break and set points are flagged as pressure points.

Levels (the 4 players' average Playtomic level, rounded): 1 Beginner, 2 Lower intermediate, 3 Intermediate, 4 Upper intermediate, 5 Advanced, 6 Competition, 7 Professional.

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
2. Open **SQL Editor** and run every file in `supabase/migrations/`, in name order: `20261218000000_init.sql` creates the tables, the role helpers and every row level security rule; `20261218000001_hardening.sql` moves the helpers out of reach of the web API, makes the rules faster and adds indexes (from Supabase's security and performance advisors); `20261219000000_phase3.sql` moves levels to the 1-7 scale, stores court places from the hitter's view, adds player goals and team roster limits, and checks that the four players on court are different people. Optional: run `supabase/seed.sql` for the demo teams, players and 4 matches.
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
- An admin opens **Roster → Logins and roles** (at the bottom of Roster) to make someone a **coach** or **admin**, and links a player account to its player. A linked player sees only their own stats: their player row, their own points and the matches they played. This is enforced by row level security on the server, not just hidden in the app.

| Role | Can do |
|---|---|
| Admin | Everything, including roles and deleting any match |
| Coach | Create matches and tag them; edit the roster, team limits and player goals; read every match; edit only matches they tag; make WhatsApp reports |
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

## Look (Court turf)

All colours live in `src/theme.ts` (see DECISIONS 71). Change a colour there, then run `npm run icons` to redraw the app icons and `npm run check:colors` to confirm contrast.

## Tests and checks

```bash
npm test          # 103 unit tests: scoring engine, RLS and the Phase 3 migration on real Postgres (PGlite), offline sync, stats, CSV, servers, pop-ups, win chance, team stats, goals
npm run build     # type check and production build
npm run e2e       # 39 browser checks on iPad (landscape, portrait, iPad mini both ways) and phone screens, device-only build (needs Playwright with Chromium), incl. WCAG AA contrast (axe-core) on 13 screens
npm run check:colors  # Court turf rules: no navy, hex colours only in src/theme.ts, every theme text pair ≥ 4.5:1
```

Live checks against your real Supabase project, with real logins (9 checks: the 3 roles, the airplane test with 20 fully described points and a lost server reply, what a player can see, opening offline after the login token expired, signing out offline). Build with your project's settings first; set `E2E_URL` to test the deployed site instead of a local preview:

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
- `tests/phase3.test.ts`: server 1 first and server 2 later, pop-up labels (deuces, golden/silver/star, break, set and match points), win chance, team stats that mirror each other, error runs, required details, goals and personal bests.
- `tests/migration.test.ts`: runs the Phase 3 migration on old data and checks the level mapping and the court-place conversion.
- `tests/formats.test.ts`: every format: races with a tiebreak (sudden death and win by 2), one set, pro set, short sets, sudden-death super tiebreak, tiebreak-only (serve order), Americano (serve turns, draw), timed (games become the result on finish), win chance for each.
- `tests/formats-migration.test.ts`: the database accepts exactly the format codes the app writes, and keeps old matches.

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
  src/lib/teamStats.ts   team stats (service and return points, holds, breaks, pressure points)
  src/lib/winprob.ts     live win chance
  src/lib/goals.ts       player goals and personal bests
  src/lib/report.ts      WhatsApp report picture
  src/lib/catalog.ts     shots and the shot guide, court places, levels, colours
  src/lib/csv.ts         CSV export
  src/pages/             screens
  src/components/        tagging widgets, charts, UI pieces
  supabase/migrations/   schema and row level security
  supabase/seed.sql      demo data (no accounts or passwords)
  tests/                 unit, RLS and sync tests
  scripts/               seed generator, icon generator, browser checks
```

Decisions and assumptions made along the way are in [DECISIONS.md](DECISIONS.md).
