# Handoff: padelwithvitto

Updated 25 Dec 2026 (Guide 07 published, see "Log 25 Dec 2026").

## Goal
- Keep the padelwithvitto sites (landing, Padel 101, Why a padel shot breaks, Road to Pro, Guide 3) correct and live.
- Next content: Padel 101 phases 3-4, and a Guide 4.

## Done (all live on main)
- Back link "← padelwithvitto" on padel-101, shot-breaks and road-to-pro.
- "Last updated 16 Nov 2026" on every page: a visible <time> element plus an article:modified_time meta tag. Change both when a page changes.
- Guide 3 complete at people-lose-it/index.html ("Nobody wins padel. People lose it."): chapters 00-06, flip-the-set tool, six-line recap, three next-match actions, "The case against this guide", data disclosure.
- Charting template downloads: people-lose-it/downloads/padel-set-charting-template.xlsx and .pdf (v1.0).
- Landing page: two cards per row, Guide 03 card in the Signature navy look, Road to Pro card in white and orange, dashed "Guide 04 · Coming next." placeholder.
- Road to Pro: Valentine's wording made neutral (story chapter, day-counter caption, partner guide), 15 kg line added to the story, "Everything else later." on its own line. Top navigation is the ORIGINAL version (the boxed version was tried and reverted at Vitto's request). Stylesheet link is style.css?v=8; bump the number whenever style.css changes.
- Source sheet: Padel Benchmark Lab, Reverse stress test tab, section D rows 51-56 added.

## PadelHQ (live at /padelhq/ since 17 Nov 2026)
- What it is: calendar and live scores for open-level padel in Indonesia. padelhq/: index.html, style.css, config.js, events.js, app.js (calendar), live.js (scoreboards), providers.js (score adapters), api/ (score API), og.png, favicon.svg. Lives only in this repo, so publish.sh leaves it alone. No build step. Bump the ?v= numbers in index.html (and the import in live.js) when a script or the stylesheet changes.
- Tournament list: Google Sheet "PadelHQ Events" (id 1xUILyClgipeGOEVEWOLCm000M0gOBawmiSwXOFHrbYg), tab Events, table from B5, shared as anyone-with-link viewer. The page reads it as CSV (config.js -> sheetCsvUrl). If it fails or takes over 6 s the page uses the last copy it saw, then events.js. Tab Guide explains each column. Dates can be typed as 19 Nov 2026, 2026-11-19 or 19/11/2026.
- Calendar: month grid (Monday first, Indonesia time), "On now / Next up" strip, event cards (only real buttons, Add to Google Calendar), "Dates to be confirmed" list.
- Scoreboards: each event has a scoring platform (Scoring provider) and that platform's id (Scoring ID). A board shows from 2 days before the start until 1 day after the end.
  - PBPI: live matches from pbpi.or.id/api/tournament-live?tournamentId=N (the feed PBPI's own page polls every 15 s) and the order of play from /api/order-of-play-date-options/N and /api/order-of-play/N/<date>. PBPI does not allow other sites' pages to read these from a browser, so PBPI only works through the score API. Sirkuit Nasional Bali = 46, Youth = 48, Medan 2026 = 43 (finished, good for testing).
  - Alfred for Padel: public tRPC endpoints. Works from the browser too, so it is live even without the API (30 s refresh instead of 15 s).
  - Incourta, Recourt, SkorPad, PadelScore.id: link-out only. Incourta's robots.txt disallows its data endpoints and Recourt's disallows Anthropic agents, so neither was read. Ask them for access before adding adapters.
  - Instagram shows a login wall to the cloud session, so captions cannot be read. "SkorApp" could not be matched to a public web score page.
- Score API: padelhq/api/worker.js, live at https://padelhq-scores.vittoalexander13.workers.dev (config.js -> apiBase). Routes /v1/live and /v1/schedule. 12 s memory for live, 30 s for the order of play, last good answer for 15 min if a platform is down, browser access limited to vittoalexander.github.io and localhost.
- How it deploys: Cloudflare is connected to this GitHub repo (Workers Builds) and runs "npx wrangler deploy" at the repo root on every push to main. wrangler.jsonc at the root points it at padelhq/api/worker.js. Do not delete that file: without it Cloudflare uploads the whole repo as a website instead. No API token is needed (the one saved in the cloud environment is invalid and unused).
- Verified on 17 Nov: PBPI answers requests from Cloudflare, the short memory works on workers.dev, Alfred's large answers are fine. Free plan allows 100,000 requests a day (about 550 viewer-hours of live watching).
- Not yet seen with a real match in progress: PBPI's live fields (points, server) and Alfred's in-progress set were taken from each platform's page code. Check on the first live day (19 Nov for PBPI, 21 Nov for Alfred).
- Testing: node --test padelhq/api/test.mjs (14 checks). node padelhq/api/dev-server.mjs, then http://localhost:8788/?api=http://localhost:8787 plus &demo=1, &scores=pbpi:43 or &today=2026-11-19. ?builtin=1 skips the sheet.
- Cloud environment "padelwithvitto" allows the provider sites, pbpi.or.id, instagram.com, docs.google.com and vittoalexander.github.io.
- Design: charcoal #0D1012, ball green #C8F53C (Tier 1, live, main action), tosca #2FD6C3 (secondary), amber #FFB454 (deadlines, unconfirmed). Barlow Condensed headings, Barlow body, DM Mono labels and scores.
- Indonesian Padel League (IPL 2026, presented by bale): match weeks 7-15, the moved week 4 (3-5 Jan 2027, clubs and venues not yet known to us) and the play-offs are in the sheet as calendar rows (22 rows, names start with "IPL"). Source: instagram.com/p/Dd0jhzJE9m7 (screenshots from Vitto). Each week has 2 venues; the home club hosts 3 visiting clubs on 3 days, 10:00-21:00. Line-ups are submitted on match day. Scoring partner is SKOR (no public web score page found yet, so no live scores).
  - Points, men: win 2-0 or 2-1 = 3, lose 1-2 = 1, lose 0-3 (as printed; means losing without winning a set) = 0. Women: win = 3, loss = 0.
  - Standings 17 Nov, men (M W L Pts): Rosiade 7 6 1 19; Dewa United 9 4 5 16; Aubry 5 5 0 15; ASC 8 4 4 15; Yasika 7 4 3 14; Blacksteel 7 3 4 10; AAS 3 2 1 6; Exodia 6 1 5 5; Onic 5 1 4 4; Belio Midnight Borneo 3 0 3 3.
  - Standings 17 Nov, women: Blacksteel 7 7 0 21; Dewa United 9 7 2 21; Rosiade 7 5 2 15; Aubry 5 4 1 12; ASC 7 3 4 9; Yasika 6 2 4 6; Belio Midnight Borneo 3 1 2 3; AAS 3 0 3 0; Onic 5 0 5 0; Exodia 6 0 6 0.
  - On the page: an IPL section with both standings tables and the next 4 match days from the sheet. Standings = the last posted league table in padelhq/ipl.js (updatedDate) plus rows on the sheet's Results tab dated after it, scored in app.js (men: win 3, lose by one 1, else 0; women: win 3, lose 0). Sort: points, wins, fewer losses. When the league posts a new table, copy it into ipl.js and move updatedDate.
  - Landing page: wide PadelHQ card under the guides (index.html, a.hq styles), showing the top 3 of each table from padelhq/ipl.js (the posted table, not the sheet results).
  - Not built yet: results filled in automatically from live scores (SKOR has no public feed found).
- IPL live data (since 17 Nov): SKOR (the league's scoring partner) has a public JSON API at event.skorapp.id/api: events/ipl (event id), games?event_id= (IPL - Men 322974, IPL - Women 328687), games/<id>/squad-battle-leaderboard (official table: battle_points = league points), matches?event_id=&limit=100&offset= (every fixture of the season, 360; unplayed ones are also "ongoing" with no sets, so live = has a score), livescores?event_id= (embeddable boards per venue at event.skorapp.id/board/ipl-1 and -2). No browser access from other sites, so it goes through the Worker: /v1/league?provider=skor&id=ipl (60 s memory). PadelHQ shows these tables and the latest 6 ties; padelhq/ipl.js and the Results tab are now only a fallback if SKOR or the API is down. The landing page top 3 uses the same feed.
- Which events to list (Vitto, 17 Nov): PBPI-tiered events first, then events that say they give national ranking points, then others. Only events with a Silver category or higher (Silver Open, Gold, Men's/Women's Open). Leave out events whose top category is Bronze or below, or whose levels are unknown. A name with "Open" in it is not enough. Same rule is on the sheet's Guide tab.
- IPL fixtures: the league site lists every week by day, home v away and venue at https://www.indonesianpadelleague.com/indonesian-padel-league/jadwal (Firebase single-page app: open it in a browser and pick each week from the "Pekan" menu). It still shows week 4 on 25-27 Oct; the official announcement moved it to 3-5 Jan 2027. Its results and live scores link out to SKOR.
- Event search sources: PBPI tournaments page, Incourta /events (allowed by its robots.txt; event pages list categories), Alfred upcoming (tRPC tournamentPublic.upcoming), balipadeltournaments.com, PADELGIGS. Do not read pbpisurabaya.id or recourt.id: their robots.txt disallow AI agents.
- Matches tab (21 Nov): Sirkuit Nasional Bali 2026 (PBPI 46) got no data on pbpi.or.id at all: live feed, order of play, draws, results and the page's own stream slots are all empty (the code and the API are fine; Medan 43 still reads). The order of play went out only on PBPI Bali's Instagram, which the cloud session cannot read (login wall), and pbpibali.org and youtube.com are blocked from the cloud environment. Fix: a "Matches" tab on the PadelHQ Events sheet (Event = the event's Name from the Events tab, Date, Time, Court, Category, Round, Team 1, Team 2, Score, Status, YouTube), read by padelhq/sheet.js through config.js -> matchesCsvUrl, once a minute. When the platform has nothing for an event (or is down), the board's Live and Order of play tabs use these rows and say they were typed in by hand. A row with only Event, Court and YouTube is a court stream: every match on that court gets a Watch button, including PBPI's own matches. Guide tab section E explains the columns. Tests: 14 checks.
- PBPI court streams, automatic (11 Dec, live on main): each PBPI tournament page carries a "streams" list (court, day, YouTube link). The API reads it at /v1/streams?provider=pbpi&id=46 (remembered 5 min; a number is matched to its page through the tournaments list, remembered 1 h). The page asks every 5 min and gives every court a "Court stream" button and every match on it a Watch button. Streams typed on the sheet's Matches tab still win. Only court, day and link are passed on (the raw entries also hold venue staff emails and phone numbers). /api/courts-live is still empty everywhere, so it is not used. Checked on Medan (43): 19 streams, 26 Watch buttons on 27 Sep, no console errors.
- Scoring ID can be the page link (11 Dec, live on main): paste https://www.pbpi.or.id/en/tournaments/<name> or https://www.alfredforpadel.com/tournament/<name>/... instead of the number. The page turns it into the id, the API looks up PBPI's number from the page, and the pasted link also becomes the event's Scores link if that column is empty. Numbers still work.
- Tests: 18 checks (4 new: link ids, page reading without contact details, number or link, /v1/streams route).
- Prize must be a real number too (found 11 Dec, run 2): Prize (Rp) is read as a number column, so a prize typed as text ("Rp 500,000,000" stored as text) comes through EMPTY. Write the number (500000000) with the number format "Rp "#,##0. Grand Premier's prize was hidden on the site this way until 11 Dec.
- Sheet dates must be real dates (bug found 11 Dec): the CSV feed treats Start date, End date and Registration deadline as date columns. A date stored as text, or as a bare number, comes through EMPTY and the event drops into "Dates to be confirmed". Through the Sheets API, write a date number plus the number format d mmm yyyy (DATE type); typed by hand, keep the column's d mmm yyyy format. Rows 52-59 were fixed on 11 Dec. Check with the CSV link in config.js -> sheetCsvUrl.
- Other follow-ups: tournament pages with draws; add one line to the sheet's Guide tab that Scoring ID also takes the page link; after merging, open /v1/streams?provider=pbpi&id=43 on workers.dev once to confirm it runs on Cloudflare.

## Tournament search (11 Dec 2026)
- Vitto's order of importance: PBPI national ranking points, then close to Jakarta, then prize money (Tier 1), then strong fields, then (nice to have) foreign players must pair with a local. New on 11 Dec: Vitto wants to know whether each event has a Gold category.
- In the sheet for the next 6 months (to 11 Jun 2027), 10 rows:
  - Dated: Padel GP500 (12-13 Dec, Noble Padel PIK, top level Silver), Grand Premier (21-24 Jan, Graha Padel Club Surabaya, Rp 500,000,000, organiser says national ranking points, Men's/Women's Open), Pantheon Padel Series (23-24 Jan, Bandung, top stage Silver to Lower Gold), Aloy Padel Cup 2 (12-14 Feb, Bandung, BORDERLINE: top category "Bronze and Above"), Level Cup 2027 (2-4 Apr, Reserve Octo Arena Surabaya, categories still unread), FIP Beyond B3 Indonesia (12-18 Apr, city TBC, BORDERLINE: FIP's amateur tour, no prize money).
  - No dates yet: Sirkuit Indonesia Open 2027 (PBPI Tier 1; the 2026 series opened in Feb in North Jakarta), Piala Pangkoarmada TNI, X3 Padel Sunter tournament, Padel Pro Series 3 Master.
  - Just outside the window: FIP Bronze Indonesia IV (9-15 Aug 2027).
- Left out: Ardor Grand Opening (15-17 Jan) and Forty Padel Party (30-31 Jan), both Grandeur Sports on Incourta with levels unknown; Indonesia World Padel Show (30 Jan 2027, an exhibition); Bandung beginner and club events on Alfred.
- Vitto decides on deleting the two borderline rows after checking for a Gold category. Do not delete them without him.
- Gold check done 11 Dec (run 2), see the log below. Result: no Gold category at Aloy Padel Cup 2 (top is "Bronze and Above") and none listed for FIP Beyond B3, so both rows are still borderline and still his call.
- Sites: on 11 Dec Vitto approved adding reclub.co, skorina.id, www.xporty.com, grandeur.incourta.com, padelpro.id, www.padelpro.id, asiapacificpadeltour.com and www.asiapacificpadeltour.com to the padelwithvitto cloud environment. Still blocked: masvo.id, danapadelopen.id. padelfip.com sometimes shows its own bot wall.

## Log 11 Dec 2026, run 2 (unattended)
Sheet "PadelHQ Events", tab Events. Every change (old -> new):
- F12 Padel GP500 Level: "Silver, Bronze, Lower Bronze, Upper Beginner, U-18, Men 85+" -> "Gold: no. Top level Silver (Men Silver, Silver). Also Bronze, Women Bronze, Mix Bronze, Lower Bronze, Upper Beginner, U-18, Men 85+". T12 Notes: added "Gold check 11 Dec 2026: Alfred lists 9 categories; none is Gold or Open."
- F13 Padel Pro Series 3 Master Level: "Open" -> "Gold: not listed yet. Earlier Padel Pro Series stops had a Gold category; this stop's categories are not published". T13 Notes: added where we looked (padelpro.id loads its events only in a browser; the post is on Instagram).
- F37 Grand Premier Level -> "Gold/Open: yes. Men's and Women's Open (no category is called Gold). Also High Silver Men, Silver Men and Women, High and Low Bronze, Beginner (11 categories)". T37 Notes: added the Gold check line. L37 Prize: text "Rp 500,000,000" -> number 500000000 with format "Rp "#,##0 (it was empty on the site).
- F52 Level Cup 2027 Level: "Categories not yet read (...)" -> "Gold/Open: yes. Open Men (top level; no Gold or women's Open category). Also Silver Open, High Bronze Open and Women, Low Bronze Men and Women, Upper Beginner Women, Beginner Men, Rookie Women (9 categories)". L52 Prize: empty -> 400000000 (format "Rp "#,##0). S52 Status: Unconfirmed -> Confirmed. T52 Notes: replaced "page sits on grandeur.incourta.com, which the cloud session cannot open..." with the fees read from the event page (Rp 1,000,000 early bird or 1,200,000 regular for Beginner to Silver, Rp 1,600,000 Open Men, Rp 800,000-900,000 Rookie Women; regular prices end 21 Mar; no ranking points mentioned).
- F53 Pantheon Padel Series Level -> "Gold: partly. Top stage Argolis is Silver to Lower Gold; no full Gold or Open draw. ..." T53 Notes reworded to say the same.
- F54 Piala Pangkoarmada TNI Level: "Open (to be checked)" -> "Gold/Open: not listed (no post or category list found)". T54 Notes: added "nothing on Incourta or Alfred either".
- F55 X3 Padel Sunter Level: same change as F54. T55 Notes: added "nothing on Incourta or Alfred".
- F56 Sirkuit Indonesia Open 2027 Level: "Open: men's and women's doubles" -> "Gold/Open: yes. Open men's and women's doubles (the national circuit's top draws)". T56 Notes: "checked again 11 Dec 2026: its tournament list shows 14 events, all finished".
- F58 FIP Beyond B3 Level -> "Gold/Open: not listed. Amateur draws on FIP's amateur tour; category list not read yet". T58 Notes: added that the FIP page showed a bot check.
- F59 Aloy Padel Cup 2 Level -> "Gold: no Gold category. Top level is Men's and Women's Bronze and Above, which Gold pairs may enter. ...". T59 Notes: added "Gold check 11 Dec 2026: Alfred lists 7 categories; none is Gold or Open."
- No rows added (nothing new met the Silver-and-up rule).
- After the run, Vitto decided (11 Dec): row 59 Aloy Padel Cup 2 deleted (top category "Bronze and Above", below the Silver rule); FIP Beyond B3 kept (now the last row, 58) until its categories can be read. Feed after: 49 rows, 45 dated (the 4 TBC rows have none). New rows now go below row 58, copying row 57's format. IPL rows left as they are (team league, Level already says "Club teams").

Checked and left out (below the Silver-and-up rule):
- Ardor Grand Opening Tournament, 15-17 Jan 2027, ARDOR by Grandeur Sports, Mojokerto (not Surabaya): 6 categories, top is Bronze Open. No Gold. No prize listed. Entry Rp 600,000-800,000.
- Forty Padel Party (soft opening), 30-31 Jan 2027, Forty Padel House, Surabaya: 5 categories, top is Bronze Open. No Gold. Prize pool Rp 34,500,000.
- Alfred upcoming (10 events): only Padel GP500 (Silver), Pantheon (Silver to Lower Gold) and Aloy (Bronze and Above) reach Silver; Infiniti Group Padel Connect (12 Dec, Cikarang) lists only "Men" and "Women", levels unknown; the rest are club or beginner events.

Sources and what worked:
- Worked: incourta.com (list and event pages), grandeur.incourta.com, Alfred tRPC tournamentPublic.upcoming, pbpi.or.id (list shows 14 events, all finished; no 2027 dates), reclub.co (club pages only; no public list of upcoming competitions; the competitions found were past club events below Silver), www.xporty.com (Spanish platform; no Indonesia listing found).
- Blocked (logged, not worked around): skorina.id (Cloudflare "Just a moment" check, 403), asiapacificpadeltour.com and www.asiapacificpadeltour.com (403 from the host), padelfip.com (bot check), padelpro.id (loads; its events list is filled in by the browser, so no Padel Pro Series dates could be read; www.padelpro.id is a parked domain).
- Web search: no 2027 dates for Sirkuit Indonesia Open, Piala Pangkoarmada TNI, X3 Padel Sunter or PPS 3 Master.

Checks:
- CSV feed (sheetCsvUrl): 46 of 50 rows have dates; the 4 without are the TBC rows (PPS 3 Master, Pangkoarmada, X3 Sunter, Sirkuit 2027). Grand Premier and Level Cup prizes now show.
- Browser check with node padelhq/api/dev-server.mjs, http://localhost:8788/?api=http://localhost:8787&today=2026-12-11, 2027-01-20 and 2027-04-01: 0 console errors; "Sat 12 – Sun 13 Dec 2026" shows for Padel GP500; Grand Premier shows Rp 500,000,000 and Level Cup Rp 400,000,000. Server stopped afterwards.
- Event links work: padelhq/#level-cup-2027 jumps to the card (id = the Name made URL-safe).
- node --test padelhq/api/test.mjs: 18 of 18 pass (no code changed).

Drafts (unlinked, noindex):
- drafts/guide-04/index.html "The re-test": chapters 00-06, recap, three actions, case against, about the data, a rate calculator. New finding from the optional re-fit: Guide 3's 1.4 reproduces on its own 23 sets (games-share fit 1.39, 1.34-1.44 leaving one out), but all 39 scored sets give 0.98 (0.92-1.05). As a hurdle 1.4 held: of 15 pairs with more winners and more errors (both batches), the 9 below 1.15 winners per extra error all lost and the 6 at 1.4 or more all won. The guide says both. Volley and overhead chapters not re-tested yet.
- drafts/guide-05/index.html "The 7 Habits of highly effective padel players": chapters 00-08 (one per habit plus intro and Your turn), recap, case against, about the material. Book credited once, not affiliated, no quotes beyond the habit names. Uses only the Tournament Cheat Sheet, the principles in Optimal Padel Schedule, Guide 3 and the PPS lesson.
- drafts/guide-06/outline.md "Peak for tournament day": chapters, claims, sources and PadelHQ links. Note: overlaps with Guide 5 habits 02, 03 and 07.
- Grep of drafts/ for the 17 sets' and Guide 3's player names: none found. No page links to drafts/.

## Log 17 Dec 2026 (guides published)
- Vitto approved publishing Guides 4-6 and putting them on the landing page. Drafts moved: drafts/guide-04 -> re-test/, drafts/guide-05 -> seven-habits/, Guide 6 built from the outline as peak-day/. drafts/ is gone. noindex removed.
- Landing page: the "Coming next" box became the Guide 04 card (Guide 3's navy look); Guide 05 and 06 cards added in a new "Field notes" look for qualitative guides (deep teal #0f2e2c, mint #a7dcc9, saffron yellow #f5c542). Lede and footer date updated; layout unchanged (same 2-column card grid).
- Guide 4 rebuilt with 9 December sets from "Padel Match Charting" (tabs Melero vs Diego Gil S1-2, Mike vs Pol S1-2, Jones/Mario Exodia S1-2, João Pepe X3 R16 S1-2, Patrick/Ariel PPS Master Group R8; 12-15 Dec): now 26 new sets, 1,462 points (664 W, 798 UE, 55%). Set 25 (X3 R16 set 2) has no score and no winner: counts only in point totals. Results: more errors won 7 of 23 error-gap sets; all 7 paid >= 1.4 winners per extra error (new one: +15 W / +6 UE, 2.5); 16 pairs with more W and more UE: 9 below 1.15 lost, 7 at >= 1.4 won; more W & more UE won 7 of 8 (Guide 3: 0 of 8); ties 2, both to more winners (5 of 5 overall); W-E picked 25 of 25; averages new 25 sets winners 15.9 W / 13.6 UE, losers 9.4 / 16.8; December alone 19.1/14.2 vs 12.5/17.2 and fewer errors won 6 of 7 (closer levels). Fit: Guide 3 1.39, new 24 scored 0.90 (0.79-1.00), all 47 1.05 (1.02-1.13).
- Update 17 Dec: Vitto gave set 25's result (X3 R16 set 2: 7-5 win for the first pair, 17 W / 24 UE vs 16 / 13). It breaks the "under 1.15 always loses" floor (rate 0.09; won with 10 fewer charted points). Guide 4 revised: more errors won 8 of 24; at >= 1.4 still 7 of 7 won; under 1.15 9 of 10 lost; more W & more UE won 8 of 9; W-E picked 25 of 26; new 26 averages 15.9/14.0 vs 9.6/16.7; December 18.9/15.3 vs 12.9/16.8, fewer errors won 6 of 8; fit new 25 sets 0.75 (0.65-0.90), all 48 0.97 (0.93-1.05). The score is not written on the sheet tab; only the guide has it.
- Sheet changes: none this run.
- Checks: all four pages 0 page errors at 1280 and 390 px, no overflow (home's league fetch is blocked by CORS only on localhost); name grep over the three guides: none.

## Log 25 Dec 2026, evening (Guide 07 rewritten)
- Vitto found version 1 too casual next to the other guides. The page now uses the same shell as Guides 03 and 04 (hero, stat strip, chapters 00-06, recap, disclosure) and neutral Indonesian: no aku-kamu, no slang, no made-up poster. Keep that tone in later edits. Analogies come from golf, tennis and buying a house.
- Title: "Apakah turnamen ini memberi poin nasional?". The five checks are now switches with a verdict.
- Worked example (array X): Graha Surabaya R16 30, Sirnas qualifying round 2 = 6 (estimate), TAO Batam QF 48, Allegra Malang SF 84 = 168 if all Tier 1; 102 or 58 if Batam and Malang are Tier 2 or 3. The big 168/102/58 figures in chapter 03 and the recap are typed in the HTML: change them if X or the table changes. Tiers of Graha, TAO and Allegra are assumptions; confirm and update.
- Season board (chapter 05): months 2026-2028, drag a card (mouse: whole card; touch: left handle) or tap to edit; scenario chips for one round better or worse and for the tier; undo. Saved in the browser under pbpi-musim-v2. It works by month, not by exact date.
- The section list and storage key in the entry below describe version 1. The points table (array E) is unchanged apart from a new row, Sirnas Jakarta = Tier 1 scale.

## Log 25 Dec 2026 (Guide 07 published)
- Vitto approved building and publishing in one go. New page: poin-pbpi/index.html, "Turnamen ini dapat poin nasional nggak?", in casual Indonesian (aku-kamu) for first-time competitors. One file, no build step, no outside data.
- Sections: 5 checks with a made-up poster, five terms, two wallets (local vs national), points ladder, calculator, compare two events, expiry calendar, season planner (saved only in the viewer's browser, key pbpi-kalkulator-v1), tier changes with a copyable message, sources.
- Landing page: Guide 07 card (Signature navy) takes the full row because it is the seventh card.
- Points table: array E in the page script. A number typed as text ('9') is an estimate and gets the "estimasi" label; null means the round is not used. PBPI has published no table; values come from public profiles on pbpi.skorapp.id read on 25 Dec 2026 and match the totals of nine players.
  - Tier 1 = 240 132 84 48 30 18 12 (winner to round of 64). Tier 2 = half, Tier 3 = one sixth. Sirnas Semarang and Medan = 1.25x, Grand Master Bali = 1.5x, Sirnas Jakarta = 1x. FIP main draw = FIP points x 10.
  - Estimates to confirm with an official: Tier 2 and Tier 3 names, most qualifying values, the 12-month life, 2027 values, APPT = 0.
- When PBPI confirms or changes a value: edit E, remove the quotes from confirmed numbers, change the "Terakhir diperbarui" date and article:modified_time.
- Personal tracker: tabs "PBPI Points" and "PBPI Points Table" in the Vitto Master Padel sheet use the same table. Change both.
- Plan and done-when checks: Claude doc "Guide 07 plan: PBPI points for beginners".
- Still open: test with 5 people (4 of 5 judge a poster correctly in under a minute), official answers from PBPI.

## Left
- Vitto: on the Mac, sync the local source folders so publish.sh does not overwrite the live edits:
    cd ~/padelwithvitto && git pull
    cp padel-101/index.html ../padel-101/index.html
    cp shot-breaks/index.html ../padel-shot-breaks/index.html
    rsync -a road-to-pro/ ../padel-athlete-site/
- Check the live site by eye now and then (cloud sessions can now fetch vittoalexander.github.io too).
- Padel 101 phases 3-4.
- Guides (chosen 11 Dec): Guide 4 = "The re-test" (Guide 3 checked against 17 new sets), Guide 5 = the 7 Habits applied to padel, Guide 6 = peak for tournament day. Drafts go to /drafts/guide-04/ and /drafts/guide-05/ (full pages, unlinked, noindex) and /drafts/guide-06/ (outline) until Vitto rewrites and approves them. The landing page stays as it is.
- Second batch crunched (11 Dec): 17 sets, 20 Nov-4 Dec, Padel Match Charting tabs 1-17 (tabs 18-20 are training or scouting, the rest are Guide 3's sets). The "would break finding 1" check failed: in 16 sets with an error gap, the pair with fewer errors won 10 and the pair with more errors won 6. Each of those 6 out-hit the other pair by at least 1.4 winners per extra error, so Guide 3's 1.4 exchange rate held. Volley and overhead findings (03-04) not re-tested yet.
- Browser calendar check: re-run 11 Dec (run 2) with the weekday format, passed (see log).
- Guide 4: re-test Guide 3's volley and overhead findings with the per-shot rows of the 17 sets.

## Decisions
- Guide 3 design: PadelIQ direction A "Signature" (navy #002941, soft blue #B6DFED, coral #FD6E6E). Coral = errors and key numbers, soft blue = winners. Never white on coral.
- Guide 3 data: Indonesian Padel League, high Silver and up (about 4.0-6.5), 23 scored sets from 10 matches, 16-24 Oct 2026, 1,307 points. Everyone except Vitto anonymised; the website does not name João.
- No "forced error" box: a shot that forces a miss counts as a winner. Counting is set by set.
- Claims are worded "in this sample", never "always".
- Landing page: max two cards per row.
- Usage guard: state phase and size, wait for "go", one phase per run, update this file, commit. Merge to main only when Vitto says so.
- 11 Dec: for unattended runs Vitto pre-approved commit, push, fast-forward main, writes to the PadelHQ Events sheet, and new unlinked draft pages. Still his call: deleting events, the landing page layout, linking drafts from the landing page.

## Files
- Repo: vittoalexander/padelwithvitto. Work on a claude/ branch, fast-forward main to publish. GitHub Pages serves main.
- Guide 3 and the landing page exist only in this repo. Padel 101, shot-breaks and Road to Pro also have local source folders on the Mac (~/padel-101, ~/padel-shot-breaks, ~/padel-athlete-site) that publish.sh copies over the repo.
- Sheets: Padel Benchmark Lab (findings), Padel Match Charting, Vitto's Padel Match Charting.

## Next step
- Decided 11 Dec: Guide 4 keeps 1.4 as the headline line to clear; chapter 05 now says the 1:1 average is just the scoreboard (a winner and an error are one point each), not a finding. Guide 5 = why, Guide 6 = how: Guide 5 trimmed (habit 07 keeps the ideas, not the timed D-Day routine) and points ahead to Guide 6.
- Done 17 Dec: guides published (see log). Old item: read the three drafts (live but unlinked at /drafts/guide-04/, /drafts/guide-05/, /drafts/guide-06/outline.md), answer the open decisions (borderline rows, Guide 4's 1.0 vs 1.4 framing, Guide 5/6 overlap), then rewrite and approve.
- Vitto runs the four sync lines above when he is back on the Mac.
