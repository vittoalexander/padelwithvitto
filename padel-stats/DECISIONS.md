# Decisions and assumptions

Where the brief left something open, I made the simplest sensible choice and wrote it down here.

## Scoring

1. **Race to N** = the first team to win N games wins the match. No tiebreak and no need to win by two (8-7 ends a race to 8). It counts as one set.
2. **Tiebreak at 6-6** in full sets: first to 7 points, win by two. **Super tiebreak** (third set of "best of 3 + super TB"): first to 10, win by two. Both count as one game for the server rotation.
3. **Deuce rules** as "the deciding point comes at deuce number N": advantage = never, star point = 3rd deuce, silver point = 2nd deuce, golden point = 1st deuce.
4. **Pressure points** (`is_pressure`): every point played at deuce (which includes golden, silver and star deciding points), every break point and every set point (so match points too). A tiebreak point counts when it is a set point. (Changed in Phase 3: break and set points were added, as pro match stats count them.)
5. **Score text** uses an en dash ("6–4") so Google Sheets does not turn "6-4" into a date. A lost tiebreak shows its points in brackets: "7–6(5)". A super tiebreak shows as "[10–5]".
6. The score is never stored as running state. It is replayed from the point list every time, so undo, redo, deleting a point and fixing a point can never leave the score out of step. Changing the format or deuce rule mid-match re-scores all points with the new rule (treated as a correction).
7. Once the match is won, extra taps are refused with a message. Undo or the settings can reopen it.

## Serving

8. **Server 1 first, server 2 later.** Server 1 (any player) is picked before the first point; server 3 = their partner. Server 2 is asked when the other team serves for the first time (game 2), only from that team, because a coach often does not know it at the start; the game cannot start until it is answered. Server 4 = partner of server 2. Then the order repeats, across sets too. (Changed in Phase 3: both were picked at the start.)
9. **Tiebreaks**: the player whose turn it is serves the first point, then each player serves two points in rotation order. After a tiebreak the rotation simply continues (a tiebreak counts as one game).
10. **Changing the server mid-match** (tap a server chip or use settings) applies from the start of the current game and keeps the team alternation. "Re-pick servers 1 and 2" restarts the rotation from game 1 and clears later changes.
11. Server 1 cannot be skipped: the tagging screen asks for it before the first point, so every point has a server. (Changed in Phase 3: servers could be skipped.)

## Tagging screen

12. **Every point is fully described before the next one.** Winner: tap, shot, first-bounce quadrant, confirm (4 taps). Unforced error: hold, shot, miss direction, court spot, confirm (5 taps). Until then the player boxes are locked: a tap shows what is missing and shakes the steps panel. "‹ Back" goes one step back; undo removes the point. (Changed in Phase 3 at Vitto's request: the details were optional and the brief's check was "one tap per point".)
13. **Hold** = 0.45 seconds. A finger that moves more than 16 px cancels (so scrolling never tags). On a laptop a right-click is also an error, and keys 1-4 tag a winner for boxes 1-4, Shift+1-4 an error, Ctrl/Cmd+Z undo (with confirm), Ctrl/Cmd+Shift+Z redo.
14. **Winner first-bounce quadrant**: the opponents' half split into four (net side left/right, back left/right), seen by the player who hit the winner. Required; like the court diagram, every tap asks to confirm.
15. **Court diagram** for misses, per half: back glass 1-5, side glass 1-2 on both sides (1 is next to the back wall), fence on both sides, net left/right, out of court. That is 14 spots per half, 28 in all. **Seen by the player who hit the last shot**: the opponents' half at the top, the net in the middle, the hitter's own half at the bottom; left and right are the hitter's. Spots that fit the chosen miss direction are highlighted; the others stay tappable. Stored as `opp:back-2` or `own:net-left`. (Changed in Phase 3: places were stored per team, `A:back-4`, as seen on the screen. Old codes are converted in the app and by the Phase 3 migration: on the opponents' half left and right swap and back glass n becomes 6 - n.)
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
34. Charts follow the team colours (originally Navy Pro; Court turf since decision 71): Team A turf green, Team B gold. Gold on white is a little below 3:1 contrast, so lines are 2 px, both lines carry direct end labels with the team name and value, and every chart has a table view.

## Going live (Supabase and Vercel)

35. **Supabase project**: the account's only project (created the same day, empty) is used, in US East. Singapore would be closer to Jakarta, but sync runs in the background and tagging never waits for it, so the extra ~250 ms per sync does not matter. Moving later means a new project, the migrations and a data copy.
36. **Hardening migration** after Supabase's security and performance advisors: the role helpers live in a `private` schema (the rules use them, the web API cannot call them), every rule wraps `auth.uid()` and the helpers in `(select ...)` so they run once per query instead of once per row, trigger functions cannot be called directly, every function has a fixed `search_path`, and the foreign keys have indexes. The security advisor reports one item: leaked-password protection, which needs Supabase's Pro plan. The performance advisor lists the foreign-key indexes as "unused" (info only) until there is real data; they stay, because without them it warns about unindexed foreign keys instead.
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
48. **Phone layout**: on screens up to 640 px wide the steps open as a sheet from the bottom after each tap or hold and close when the point is described. iPad keeps the panel beside the court (landscape) or below it (portrait). (Changed in Phase 3: the sheet opened only from a "+ Detail" button.)
49. **MVP** on the match page goes to the best plus-minus, then the most winners, then the fewest errors. No badge on a full tie, and none for player logins (they see only their own points).
50. **Performance evolution** has Overall / Set 1 / Set 2 / Set 3 tabs (a set on its own starts at 0) and Pair / Individual lines. The team cards under the chart follow the same view, so "chart = sum of the boxes" holds in every view.
51. **Player colours** by court place, in team families (Court turf since decision 71): Team A left turf #0E5E45, right teal #2E8C9A; Team B left gold #BF9000, right dark gold #7F6000. Checked with a colour-blind palette validator on all pairs (worst separation 16.8, the two golds; passes). Navy is darker than the validator's band, but it is the brand colour. Right-side players get dashed lines, and every line has a label at its end, so colour is never the only clue.

## Phase 3 (Vitto's notes and the Later list)

52. **Levels 1-7 on the Playtomic scale.** The match level is the 4 players' average Playtomic level, rounded (3.6 → 4): 1 Beginner (0-1.4), 2 Lower intermediate (1.5-2.4), 3 Intermediate (2.5-3.4), 4 Upper intermediate (3.5-4.4), 5 Advanced (4.5-5.4), 6 Competition (5.5-6.4), 7 Professional (6.5-7). One scale for every match and every tagger. Old levels moved 1 → 1, 2 → 3, 3 → 5, 4 → 6, 5 → 7.
53. **Colours for type, category and level.** Each has its own fill and text pair with at least 4.5:1 contrast: tournament purple, league teal, social orange, training grey; Pro wine, Open blue, Gold gold, Silver grey, Bronze bronze; levels a light-to-dark blue ramp. The word is always shown, so colour is never the only clue.
54. **"Team" means a squad** (a roster group, like South Gold), not the pair on court. A team can play itself (training: "South Gold vs South Gold"), and each side picks its two players from the roster. A player can be on court only once: once picked, they are greyed out for the other three places, and a database rule checks it for new matches (old rows are not re-checked: `NOT VALID`).
55. **Pop-ups for decisive points**, shown when the last point is fully described, so they never cover a step: 1st/2nd/3rd deuce, golden, silver or star point, break point, set point, match point. They do not block taps and go after 1.8 seconds ("Game, set and match" stays 2.8 seconds). After the last point the finish flag pulses.
56. **A deciding point on serve is also a break point** for the receiving team, because winning it wins the game on return. So a golden point can show "Golden point · Break point South Navy".
57. **Forced errors** are tagged as the winner of the player who forced them, as the brief says (winners and unforced errors only). The Guide explains the line with a one-question test and 10 grey areas (for example, a miss against heavy spin is forced, so it is a winner for the player who hit the spin).
58. **Team stats, FIP style**: Team A on the left, Team B on the right, for Overall and each set: total points won, service and return points won, longest points streak, service games won, break points won and saved, games won, tiebreaks, winners, unforced errors, plus-minus, aces, double faults, return winners and errors, pressure points won, deciding points, points at deuce, set points converted. Stats that need more than the last shot (first-serve percentage, net points, smash success) are left out rather than guessed.
59. **Aces = serve winners; double faults = serve unforced errors** (the server's error with the shot "Serve").
60. **Live win chance**: a Markov model of the rest of the match from each team's serve-point win rate so far, pulled toward 60% (worth 20 points) early on, with the real format, deuce rule and tiebreaks. The two chances always add to 100. In a race format the team that serves first has a small edge at 0-0 (58.6% in a race to 4 between equal teams) because they serve the last game at 3-3; that is real, not a bug. In bo3 it is exactly 50% at 0-0.
61. **Momentum strip**: one cell per point in the team colour of the winner; 3 or more unforced errors in a row by one team are flagged as an alert.
62. **Heatmaps**: winners' first bounce (4 quadrants) and misses (28 places), from the hitter's view, for the chosen period.
63. **Player goals**, set by a coach on the player's page: plus-minus, unforced errors or winners per set (average of the last 5 sets), or plus-minus on pressure points (average of the last 5 matches), with a target and progress. Stored as JSON on the player row: the player reads their own, only staff change them.
64. **Personal bests**: best match plus-minus, most winners in a match, fewest unforced errors in a full match, best set plus-minus, best 5-set average, most matches won in a row.
65. **Guide tab** next to Settings: how to tag, winner vs forced vs unforced error, grey areas, every shot with what makes it a winner or an unforced error, the court places, deuce rules and pop-ups, stats words, the level scale, teams and logins.
66. **The Users tab is merged into Roster.** People who are tagged (players) and people who sign in (logins) were on two tabs, which was confusing. Roster now ends with "Logins and roles" for admins: each login's role and, for a player login, which player it is. The old Users link opens Roster.
67. **Roster limit**: optional per team (2-60 players). The app blocks adding a player to a full team, and a roster check warns when a team is over its limit. The database does not enforce it: a refusal there would stop the whole sync queue on an iPad that added a player offline.
68. **WhatsApp report**: a 1080 × 1350 picture drawn on the device (score, each player's plus-minus, key team stats, the evolution line), shared with the iPad's share sheet or downloaded. Coaches and admins only.
69. **Every step fits on every iPad.** While a point is described the steps panel gets more room, the court diagram rows stretch between a minimum (still tappable) and a maximum to the room there is, and on iPad each shot group is one row. Checked on 6 iPad sizes in both orientations, from the iPad mini (768 × 1024): no scrolling. In portrait the locked player boxes fold into name strips with the plus-minus.
70. **Demo data regenerated** so every point is fully described with hitter's-view places. The live demo matches were replaced; no real matches existed yet.
71. **Court turf look replaces Navy Pro.** Turf green #0E5E45 for headers, primary buttons and active tabs; ball lime #D4F23C for the live and score badges, the serve ball and the focus ring; chalk #F4F7F1 page with white cards; ink #16241D and muted #5B6B62 text. Features, data and Supabase logic are unchanged. Rules:
    - **One source of colour:** `src/theme.ts`. `applyTheme()` writes it as CSS custom properties at start-up; charts, the WhatsApp picture, the logo, the icons (`npm run icons`), the manifest and `theme-color` import it. `styles.css` has no hex values.
    - **Lime is only a fill**, with #1B2A0A text on it. The focus ring is lime outside a turf ring, so it shows on white, chalk and turf.
    - **Data colours are for stats only:** winner #1FA855, error #D64545, neutral #8A958F, as bars, dots, chart lines and heatmap cells. They are too light for text on white (3.1:1 and 4.4:1), so text uses darker shades of the same hue: winner #15703A, error #A82E2E. Heatmap step 4 of the error map is #C23B3B, because neither dark nor white text reaches 4.5:1 on #D64545.
    - **Team colours:** Team A turf, Team B gold (unchanged). Level pills became a turf ramp; the Open category moved from steel blue to teal so no dark blue is left. The demo team called "South Navy" keeps its name (data, not styling).
    - **No faded text:** labels that used opacity now use solid colours, and locked player boxes (while a point is described) turn grey instead of fading, so they stay readable.
    - **Tap targets:** every button on the iPad tagging screen is at least 44 × 44 px (the sync button and the remove-player ✕ grew).
    - **Checked by:** `npm run check:colors` (no navy, hex only in the theme file, every theme text pair ≥ 4.5:1, lime never text) and 3 new `npm run e2e` checks (axe-core colour contrast on 13 screens and states, 44 px targets, theme colours on the tagging screen, scoreboard and stats).
72. **Formats are a recipe, not a fixed list.** A match stores a short code; the six original codes (bo3, bo3_stb, race4/6/8/9) keep their exact meaning, and new codes describe the rules: `s1g4t3x5s` = one set, first to 4 games, tiebreak to 5 at 3-3, sudden death; `s3g4wt4x7-stb10` = best of 3 short sets with a super tiebreak; `tb10`, `p24e4`, `m60`. The database checks the same pattern (migration 20261220000000_formats, applied to the live project). Rules settled:
    - **Race with a tiebreak:** no 2-game lead needed, so the tiebreak can only be at (N-1)-all (race to 4 → 3-3, race to 6 → 5-5); the tiebreak winner wins the set 4-3 or 6-5. A set that needs a 2-game lead can have its tiebreak at (N-1)-all or N-all.
    - **Sudden death or win by 2** is a setting on every tiebreak and super tiebreak. Presets use the usual rule: the tiebreak to 5 (Fast4) is sudden death at 4-4; every other tiebreak is win by 2.
    - **"Race to 6 with a tiebreak at 6-6"** is a normal set (win by 2, tiebreak at 6-6), shown as "One set · TB at 6-6". The plain races (4/6/8/9) still have no tiebreak.
    - **Tiebreak-only match:** starts in the tiebreak; serve order as any tiebreak (one point, then two each).
    - **Americano / Mexicano:** a fixed number of points, every point counts, no games or deuce. The serve moves to the next player (teams alternating) every 4 points by default; the serve turn is the "game" number on each point. A tie (e.g. 12-12 in 24) is a draw. Service-game and break stats stay empty for these matches.
    - **Timed:** normal games with no set limit. The app only reminds (a pop-up and a pulsing flag when time is up); the coach finishes the match, and then the games so far are the result (equal games = a draw). Win chance is hidden, because nobody knows how many games are left.
    - **Draws:** `winner_team` stays null; the scoreboard and match page say "Draw".
73. **Level is a slider** (1-7) in match setup. It starts "not picked" (level is required); the description under it follows the thumb as it slides. Tapping a number under the track also picks it. The dashboard level filter keeps its buttons.
74. **Colour check also catches undefined colour variables** (the restyle left `var(--navy)` on two scores; they now use turf).
