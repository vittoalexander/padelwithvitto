# Fairest Court: plan for Phase 1

Status: approved on 24 Dec 2026 with Look A (Night Flight) and bigger numbers. Phases 1 and 2 are built.

## Screens
1. **Players and areas.** Up to four players: name, colour, car or motorbike. Tap an area on the map or search for it.
2. **Game.** Date, start time, length, optional maximum price per person.
3. **Answer.** The map with four routes, two court cards, then "Just missed" underneath.
4. **Slot and share.** Open the booking page, come back, tap Free or Full. Free gives you the WhatsApp text.

## Tools, and why
| Job | Tool | Why |
|---|---|---|
| The app | Vite and TypeScript, no framework | Small, quick on a phone, few parts to break |
| Tap-your-area map | MapLibre with OpenFreeMap | Free, no key, public use allowed |
| Answer map | OpenStreetMap roads stored inside the app | Appears at once, so a recording never shows a half-loaded map |
| Rain | Open-Meteo | Free, no key, gives a rain chance by the hour |
| Checks | Vitest for the points, Playwright for the phone screens | They cover your "done when" list |

Your choices stay on your phone. No accounts, no database.

## Build order
1. Settings file, court file, ranking and tests (your worked example first, then the made-up mall).
2. Travel-time estimates, behind one function.
3. The four screens in the look you pick.
4. The route animation. This gets the most time.
5. Rain, Free/Full with undo, WhatsApp share.
6. Phone checks at 390 px, README, CLAUDE.md, honest final report.

## Rules I filled in (tell me if any are wrong)
- A game that crosses from off-peak to peak pays each hour at its own price.
- A court that is closed for any part of the game can't win.
- A court with a roof and open sides counts as roofed (you confirmed). Phase 1 listed indoor or roofed courts only; since 25 December outdoor ones are allowed.
- "Best on both" picks its runner-up by the Quickest overall points.

## Biggest risks
1. **Prices.** Ayo refuses automated visitors, so most prices come from a directory that copied Ayo in October and November 2026. See COURTS.md.
2. **Estimated times.** They are formulas. Tolls, floods and closures can make a real trip very different.
3. **Cheap courts win a lot.** Rp 100,000 an hour against Rp 450,000 is a 17.5-point gap, about the same as 17 minutes of travel for everyone.
4. **Most Courtside courts don't say if they are roofed.** The app shows "Roof not confirmed" for them. One is known to be outdoor (House of Padel), so the rain rule applies there.

## Going public later
- **Map:** OpenFreeMap allows commercial use, with no guarantee it stays up. OpenStreetMap must be credited on screen. CARTO's dark map is out because it now needs a key.
- **Rain:** Open-Meteo's free service is for non-commercial use, up to 10,000 calls a day. Ads, subscriptions or brand promotion count as commercial, so a padelwithvitto launch probably needs its paid plan. BMKG is a free backup, but only 3 days ahead.

## Switching to Google live traffic (Phase 3)
You would need a Google Cloud account with a card, a key, and a small server so nobody can copy the key. The ranking would not change: only the one travel-time function would.

Google charges for each player-to-court check: US$10 per 1,000 for cars with traffic, US$15 per 1,000 for motorbikes. The first 5,000 car and 1,000 motorbike checks each month are free. Indonesia is on Google's motorbike list.

| Search with 3 cars and 1 motorbike | Checks | Cost after the free amount | Free searches a month |
|---|---|---|---|
| All 16 courts | 64 | about US$0.72 | about 62 |
| Only the best 4 by estimate | 16 | about US$0.18 | about 250 |

I recommend the second. Sources: [Google price list](https://developers.google.com/maps/billing-and-pricing/pricing), [motorbike coverage](https://developers.google.com/maps/documentation/routes/coverage-two-wheeled), [OpenFreeMap terms](https://openfreemap.org/tos/), [Open-Meteo terms](https://open-meteo.com/en/terms), [CARTO keys](https://www.carto.com/basemaps/apikey/). I read these as search summaries on 24 Dec 2026, so recheck them before you spend money.

## Phase 4: price against distance, and tiebreakers (a plan, not built)

**The idea.** Travel and price still pick the group of best courts. When two are about equal, the nicer one wins, and the app says why: "4 min further, same price, has hot showers and parking."

### Step 1: agree what a minute is worth
Today Rp 10,000 each counts the same as 1 minute of travel, one way. That values an hour of one-way travel at Rp 600,000 a person. I tried three values on 400 made-up groups of four, by car, for 2-hour games:

| Rp each that equals 1 minute | Average trip | Average cost each | Searches with a tie |
|---|---|---|---|
| 5,000 (money matters more) | 41.2 min | Rp 57,000 | 49% |
| **10,000 (today)** | 40.0 min | Rp 66,000 | 61% |
| 20,000 (time matters more) | 39.2 min | Rp 76,000 | 73% |

So doubling it from today's value saves under 1 minute and costs about Rp 10,000 more each. These use today's prices, many still unconfirmed, so run it again when prices are better.

### Step 2: what counts as a tie
A court ties with the winner when all three are true:
- its average trip is at most 5 minutes longer
- its longest trip is at most 5 minutes longer, so nobody quietly pays for the nicer court
- it costs at most Rp 10,000 more each

Always compare with the original winner, never with another tied court. Otherwise 5 minutes becomes 10, then 15.

### Step 3: break the tie
First the yes/no must-haves the group picks, such as car parking. Then points out of 100 (a first guess, for Vitto to change):

| What | Points | How we would know | What we have today, of 176 courts |
|---|---|---|---|
| Court quality: glass, turf, lights, height | 30 | Vitto and friends who played there, 1 to 5 | 0 |
| Parking and access: car, motorbike, MRT, easy to enter | 25 | Yes/no, from the club | Parking 11, access 0 |
| Facilities: shower, cafe, prayer room, racket rental, air-con | 20 | Yes/no, from the club | About 15 |
| Popularity: Google stars and number of reviews | 15 | Directory, dated | 171 |
| Community: open games, coaching, level, prestige | 10 | Vitto's view, labelled as an opinion | 0 |

### Rules that keep it honest
- "Not known" is never treated as "no". It earns no points, and the card says "not known".
- If too little is known about either court, there is no tiebreak: the original winner stays.
- Stars barely separate courts (nearly all are 4.3 or higher) and few reviews mean little, so a 5.0 from 12 people must not beat a 4.8 from 300.
- Popular also means harder to book. It never counts as a free slot.
- Opinions are labelled as opinions, and any court with a link to the owner says so.

### Order of work
1. Get trustworthy prices. 2. Settle Steps 1 and 2 with Vitto. 3. Fill in the facts for the 30 courts that win most. 4. Build it with tests. 5. Add the rest of the courts over time.

## What I need from you, and when
| When | What |
|---|---|
| Now | Pick a look, approve this plan, answer the questions in chat |
| Before the ranking is final | Check the six shaky prices in COURTS.md, in the Ayo or Courtside app |
| Before the ranking is final | Five real trips you know well: from, to, day, time, car or motorbike, minutes |
| At the end | A test on your own phone, and a screen recording |
