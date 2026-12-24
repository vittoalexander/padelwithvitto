# Fairest Court: notes for later sessions

Phone-first web app, Vite + TypeScript, no framework, no server. The owner is not an engineer: use plain words.

## Where things are
- `src/settings.ts` every number and the rules per place type. `src/courts.ts` the data. `src/areas.ts` starting areas.
- `src/rank.ts` pure ranking, no numbers and no place types hard-coded. `src/travel.ts` `travelMinutes()` is the only source of travel times.
- `src/stage.ts` the animated map (canvas). `src/picker.ts` tap map (MapLibre, loaded on demand). `src/main.ts` screens. `src/text.ts` all sentences.
- `src/map.json` simplified OpenStreetMap roads, in units of 1/1000 of a zoom 11 tile from tile 1630,1058.

## Rules to keep
- Never invent a court, price, location or booking link. Every court needs a source and a checked date, in Jakarta Selatan or Barat.
- Ayo blocks bots in robots.txt. Don't work around it.
- Every trip time shown must be labelled as an estimate. Routes are never called directions.
- Phase 1 is padel only, indoor or roofed. Don't start phase 2 or 3 until asked (see PLAN.md).
- No publishing, sign-ups or spending without asking.

## Checks
- `npm test` ranking, data and estimates. `npm run e2e` the whole flow at 390 px; needs Playwright with Chromium; screenshots in `e2e/shots`.
- Travel speeds are tuned to real trips in `tests/data.test.ts`. If you change the formula, those must still pass.
