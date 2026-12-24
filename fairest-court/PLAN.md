# Fairest Court: plan for Phase 1

Status: approved on 24 Dec 2026 with Look A (Night Flight) and bigger numbers. Phases 1 and 2 are built. Restaurants wait for your list.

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
- A court with a roof and open sides counts as roofed (you confirmed). Phase 1 lists indoor or roofed courts only.
- "Best on both" picks its runner-up by the Quickest overall points.

## Biggest risks
1. **Prices.** Ayo refuses automated visitors, so most prices come from a directory that copied Ayo in October and November 2026. See COURTS.md.
2. **Estimated times.** They are formulas. Tolls, floods and closures can make a real trip very different.
3. **Cheap courts win a lot.** Rp 100,000 an hour against Rp 450,000 is a 17.5-point gap, about the same as 17 minutes of travel for everyone.
4. **Every court I could price is roofed.** The rain rule will be built and tested, but you won't see it until an outdoor court is added.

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

## What I need from you, and when
| When | What |
|---|---|
| Now | Pick a look, approve this plan, answer the questions in chat |
| Before the ranking is final | Check the six shaky prices in COURTS.md, in the Ayo or Courtside app |
| Before the ranking is final | Five real trips you know well: from, to, day, time, car or motorbike, minutes |
| At the end | A test on your own phone, and a screen recording |
