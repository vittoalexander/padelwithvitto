# Cari Tengah: notes for later sessions

Phone-first web app, Vite + TypeScript, no framework, no server. The owner is not an engineer: use plain words.

## Where things are
- `src/settings.ts` every number and the rules per place type. `src/courts.ts` (with `src/courts-more.ts` and `src/courts-courtside.ts`), `src/malls.ts`, `src/restaurants.ts` the data, joined in `src/places.ts`; a kind with no places is hidden. `src/areas.ts` starting areas.
- `src/rank.ts` pure ranking, no numbers and no place types hard-coded. `src/travel.ts` `travelMinutes()` is the only source of travel times.
- `src/history.ts` past trips: whose turn it is, and the correction learned from real trip times (always learned from `raw`, the uncorrected estimate).
- `src/stage.ts` the animated map (canvas), always on screen: setup, the search sweep, then the routes. `src/drawer.ts` the panel over it that people pull up. `src/picker.ts` tap map (MapLibre, loaded on demand). `src/main.ts` screens, `src/icons.ts` line drawings.
- The part of the drawer marked `data-peek` always shows: the winner, every trip time, all warnings and one main button. Everything else goes in `.more`. `looks/premium` holds the mock-ups the owner chose from (he picked Map). `src/text.ts` all sentences.
- `src/map.json` simplified OpenStreetMap roads, in units of 1/1000 of a zoom 11 tile from tile 1630,1058.

## Website
GitHub Pages serves `main`. `npm run site` writes the built app to `../cari-tengah`; only that folder goes to `main`, and only when the owner asks for a release.

The app was first called Fairest Court. The storage key `fairest-court-1` keeps that name so nobody loses saved groups.

## Rules to keep
- Never invent a court, price, location or booking link. Every court needs a source and a checked date, in Jabodetabek.
- Ayo blocks bots in robots.txt. Don't work around it. Vitto has a list of 17 Ayo courts that stays out of this public repo and site until Ayo agrees or he decides. Courtside's robots.txt does not block its public price tables; read them slowly (4 seconds or more apart, it answers 429 when rushed).
- Every trip time shown must be labelled as an estimate. Routes are never called directions.
- Outdoor courts are allowed (`roofed: false`, the rain rule handles them); `roofed: null` shows "Roof not confirmed". Phase 2 is built; restaurant spend figures come from guides and stay marked with `priceDoubt` until the owner confirms them. Don't start phase 3 until asked.
- No publishing, sign-ups or spending without asking.

## Checks
- `npm test` ranking, data and estimates. `npm run e2e` the whole flow at 390 px; needs Playwright with Chromium; screenshots in `e2e/shots`.
- Travel speeds are tuned to real trips in `tests/data.test.ts`. If you change the formula, those must still pass.
