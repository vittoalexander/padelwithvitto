# Decisions and assumptions

Where the brief left something open, I made the simplest sensible choice and wrote it down here.

## Scoring

1. **Race to N** = the first team to win N games wins the match. No tiebreak and no need to win by two (8-7 ends a race to 8). It counts as one set.
2. **Tiebreak at 6-6** in full sets: first to 7 points, win by two. **Super tiebreak** (third set of "best of 3 + super TB"): first to 10, win by two. Both count as one game for the server rotation.
3. **Deuce rules** as "the deciding point comes at deuce number N": advantage = never, star point = 3rd deuce, silver point = 2nd deuce, golden point = 1st deuce.
4. **Pressure points** (`is_pressure`): every point played at deuce, which includes golden, silver and star deciding points. Tiebreak points are not flagged.
5. **Score text** uses an en dash ("6–4") so Google Sheets does not turn "6-4" into a date. A lost tiebreak shows its points in brackets: "7–6(5)". A super tiebreak shows as "[10–5]".
6. The score is never stored as running state. It is replayed from the point list every time, so undo, redo, deleting a point and fixing a point can never leave the score out of step. Changing the format or deuce rule mid-match re-scores all points with the new rule (treated as a correction).
7. Once the match is won, extra taps are refused with a message. Undo or the settings can reopen it.

## Serving

8. Server 1 can be any player; server 2 is picked from the other team. Server 3 = partner of server 1, server 4 = partner of server 2, then the order repeats, across sets too.
9. **Tiebreaks**: the player whose turn it is serves the first point, then each player serves two points in rotation order. After a tiebreak the rotation simply continues (a tiebreak counts as one game).
10. **Changing the server mid-match** (tap a server chip or use settings) applies from the start of the current game and keeps the team alternation. "Re-pick servers 1 and 2" restarts the rotation from game 1 and clears later changes.
11. Servers can be skipped at setup ("Skip, pick later"); points are still tagged, with no server stored until servers are picked.

## Tagging screen

12. **The tap or hold logs the point immediately.** Shot, first bounce, miss direction and court spot are optional follow-ups in the side panel and never block the next point: tapping the next player just starts the next point. This is what makes "one tap per point" possible.
13. **Hold** = 0.45 seconds. A finger that moves more than 16 px cancels (so scrolling never tags). On a laptop a right-click is also an error, and keys 1-4 tag a winner for boxes 1-4, Shift+1-4 an error, Ctrl/Cmd+Z undo (with confirm), Ctrl/Cmd+Shift+Z redo.
14. **Winner first-bounce quadrant**: the opponent's half split into four (net side left/right, back left/right). Like the court diagram, every tap asks to confirm.
15. **Court diagram** for misses, per half: back glass 1-5, side glass 1-2 on both sides (1 is next to the back wall), fence on both sides, net left/right, out of court. That is 14 spots per half, 28 in all. Left and right are as seen on the screen.
16. Redo is cleared as soon as a new point is tagged (standard undo/redo behaviour). Undo always asks to confirm; redo does not.
17. A coach can tag only matches they created (the tagger); an admin can tag any match. Other staff see the tagging screen as view-only.
18. The match clock starts when servers are picked (or the first tag). The set clock starts at the last point of the previous set.

## Data and security

19. **Role** lives in `profiles.role` and new sign-ups are always `player` (the sign-up trigger only trusts `app_metadata`, which users cannot set). Only an admin can change a role; a database trigger enforces it. An admin cannot change their own role in the app, so there is always one admin.
20. **A player** reads only: their own player row, their own points, the matches they played in, and the team names of those matches. They do not see partners' or opponents' points. Match pages say so.
21. Coaches see all profiles (for tagger names); players see only their own.
22. Anonymous visitors get no access at all (grants revoked from `anon`).
23. Points use the client UUID as primary key, so sync upserts are idempotent. Derived columns (seq, set, game, server, scores, pressure) are recomputed on the device before saving.
24. Deleting a match deletes its points (on delete cascade). An undo or delete on one device reaches other devices on their next sync: when a match row changes, the device re-checks which of its points still exist.
25. The seed has no auth users or passwords. Test accounts are created separately and never committed.
26. Signing in as a different user on the same iPad, signing out, or the first sign-in on a device clears the local copy (shared iPad privacy).

## Stats

27. **Plus-minus** = winners minus unforced errors, per player; a team's plus-minus is the sum of its two players.
28. **5-set moving average**: the standard simple moving average of the last 5 sets the player played, oldest first. It is blank until the 5th set. A race and a super tiebreak each count as one set.
29. **Serving / Returning** filter on the Stats tab: "serving" means the tagged player's team served that point.

## Tech

30. **HashRouter** (`#/match/...`) and relative asset paths, so the build runs from any static host or sub-folder with no rewrite rules.
31. **Device-only mode** when no Supabase keys are set: you act as a local admin, data stays on the device, and there is demo data and a role preview. It is for trying the app and for development; the deployed app always uses Supabase.
32. **Vercel** for deploy, as the brief says. (The repository's Cloudflare token in the handoff notes is invalid, and the main site's Cloudflare Worker is untouched.)
33. The app lives in its own folder, `padel-stats/`, so the existing static sites and the Worker in this repository are not affected.
34. Charts follow the Navy Pro colours from the brief: Team A navy, Team B gold. Gold on white is a little below 3:1 contrast, so lines are 2 px, both lines carry direct end labels with the team name and value, and every chart has a table view.

## Going live (Supabase and Vercel)

35. **Supabase project**: the account's only project (created the same day, empty) is used, in US East. Singapore would be closer to Jakarta, but sync runs in the background and tagging never waits for it, so the extra ~250 ms per sync does not matter. Moving later means a new project, the migrations and a data copy.
36. **Hardening migration** after Supabase's security and performance advisors: the role helpers live in a `private` schema (the rules use them, the web API cannot call them), every rule wraps `auth.uid()` and the helpers in `(select ...)` so they run once per query instead of once per row, trigger functions cannot be called directly, every function has a fixed `search_path`, and the foreign keys have indexes. The advisors now report one item: leaked-password protection, which needs Supabase's Pro plan.
37. **Test logins** use `@example.com` addresses (reserved, never real inboxes) and were added straight into the database, confirmed. Their passwords are kept out of git.
38. **Email confirmation stays on.** Supabase's built-in email only reaches the Supabase team's own addresses, so people are added in the dashboard (Add user, Auto Confirm). Turning confirmation off or adding an email sender is the owner's call.
39. **Offline start**: the app opens with the sign-in saved on the iPad instead of waiting for supabase-js, which otherwise retries an expired token for up to a minute before showing the sign-in screen. Only a real sign-out (or a refused refresh token) signs the user out.
40. **Sign-out** ends this device's session only (`scope: 'local'`), clears the iPad at once and does not wait for the server, so it also works with no signal.
41. **Deploy**: the first deploys upload the built `dist/` folder to the Vercel project `padel-stats` (production domain `padel-stats-seven.vercel.app`, chosen by Vercel because `padel-stats` was taken). Connecting the GitHub repository for automatic deploys is a one-time step in Vercel (README).
42. Supabase's Site URL points at the deployed app, so links in sign-in emails open the app instead of localhost.

## Interface v2 (from Coach Putra's app photos)

43. **Score card** with labelled columns (one per finished set, then games, then points), and a status strip under it: who is serving and for which team, the deuce / deciding-point badge, the set, both clocks and the sync dot.
44. **Serving order chips** show each server's team under the name; the current server's number is filled in.
45. **Swap ends** only changes the view: the other team moves to the top of the court, the left player stays on the left (as in the brief), the score card keeps Team A first, and keys 1-4 still mean Team A left/right, Team B left/right. It is remembered per match on that device.
46. **Live stats** on the tagging screen opens the same Stats view as the match page (player, set, serving/returning filters), so a coach can check it at a changeover without leaving.
47. **Player cards** on the tagging screen: a team-coloured band with the name, winner and error counts in green and red capsules next to their bars, and a big plus-minus. Team B's band uses dark text on gold, because white on gold is below the contrast floor.
48. **Phone layout**: the shot panel would cover two players, which breaks "one tap per point", so on screens up to 640 px wide it stays closed and opens as a sheet from the "+ Detail" button for the last point. iPad keeps the panel open beside or below the court.
49. **MVP** on the match page goes to the best plus-minus, then the most winners, then the fewest errors. No badge on a full tie, and none for player logins (they see only their own points).
50. **Performance evolution** has Whole match / Set N tabs (a set on its own starts at 0) and Pair / Individual lines. The team cards under the chart follow the same view, so "chart = sum of the boxes" holds in every view.
51. **Player colours** by court place, in team families: Team A left navy #1F3864, right blue #4F81BD; Team B left gold #BF9000, right dark gold #7F6000. Checked with a colour-blind palette validator on all pairs (worst separation 16.8, the two golds; passes). Navy is darker than the validator's band, but it is the brand colour. Right-side players get dashed lines, and every line has a label at its end, so colour is never the only clue.

