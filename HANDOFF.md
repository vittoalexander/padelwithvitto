# Handoff: padelwithvitto

Updated 11 Dec 2026.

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
- PBPI court streams, automatic (11 Dec, on branch claude/wonderful-galileo-k9z773, not yet on main): each PBPI tournament page carries a "streams" list (court, day, YouTube link). The API reads it at /v1/streams?provider=pbpi&id=46 (remembered 5 min; a number is matched to its page through the tournaments list, remembered 1 h). The page asks every 5 min and gives every court a "Court stream" button and every match on it a Watch button. Streams typed on the sheet's Matches tab still win. Only court, day and link are passed on (the raw entries also hold venue staff emails and phone numbers). /api/courts-live is still empty everywhere, so it is not used. Checked on Medan (43): 19 streams, 26 Watch buttons on 27 Sep, no console errors.
- Scoring ID can be the page link (11 Dec, same branch): paste https://www.pbpi.or.id/en/tournaments/<name> or https://www.alfredforpadel.com/tournament/<name>/... instead of the number. The page turns it into the id, the API looks up PBPI's number from the page, and the pasted link also becomes the event's Scores link if that column is empty. Numbers still work.
- Tests: 18 checks (4 new: link ids, page reading without contact details, number or link, /v1/streams route).
- Other follow-ups: tournament pages with draws; add one line to the sheet's Guide tab that Scoring ID also takes the page link; after merging, open /v1/streams?provider=pbpi&id=43 on workers.dev once to confirm it runs on Cloudflare.

## Left
- Vitto: on the Mac, sync the local source folders so publish.sh does not overwrite the live edits:
    cd ~/padelwithvitto && git pull
    cp padel-101/index.html ../padel-101/index.html
    cp shot-breaks/index.html ../padel-shot-breaks/index.html
    rsync -a road-to-pro/ ../padel-athlete-site/
- Vitto: check the live site by eye (cloud sessions cannot fetch github.io).
- Padel 101 phases 3-4.
- Guide 4 (topic not chosen).
- With a second batch of charted sets: re-test Guide 3 findings 3-5 (volley, overhead) and the "would break finding 1" check.

## Decisions
- Guide 3 design: PadelIQ direction A "Signature" (navy #002941, soft blue #B6DFED, coral #FD6E6E). Coral = errors and key numbers, soft blue = winners. Never white on coral.
- Guide 3 data: Indonesian Padel League, high Silver and up (about 4.0-6.5), 23 scored sets from 10 matches, 16-24 Oct 2026, 1,307 points. Everyone except Vitto anonymised; the website does not name João.
- No "forced error" box: a shot that forces a miss counts as a winner. Counting is set by set.
- Claims are worded "in this sample", never "always".
- Landing page: max two cards per row.
- Usage guard: state phase and size, wait for "go", one phase per run, update this file, commit. Merge to main only when Vitto says so.

## Files
- Repo: vittoalexander/padelwithvitto. Work on a claude/ branch, fast-forward main to publish. GitHub Pages serves main.
- Guide 3 and the landing page exist only in this repo. Padel 101, shot-breaks and Road to Pro also have local source folders on the Mac (~/padel-101, ~/padel-shot-breaks, ~/padel-athlete-site) that publish.sh copies over the repo.
- Sheets: Padel Benchmark Lab (findings), Padel Match Charting, Vitto's Padel Match Charting.

## Next step
- Vitto: say "merge" to put the PBPI streams and page-link Scoring ID on main (Cloudflare redeploys the API on push).
- Vitto runs the four sync lines above, then says which is next: Padel 101 phase 3 or Guide 4.
