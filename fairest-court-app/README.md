# Cari Tengah

Helps two to four friends in Jakarta pick the padel court, mall or restaurant that is fair for everyone.

## Run it on your computer
1. Install Node.js (version 22 or newer) from nodejs.org.
2. Open a terminal in this folder and run `npm install`. Once is enough.
3. Run `npm run dev`. Open the "Local" address it prints. On a phone on the same Wi-Fi, open the "Network" address.

`npm run onefile` packs the whole app into one file, `onefile/index.html`.

## The website
The live app is at https://vittoalexander.github.io/padelwithvitto/cari-tengah/. This folder holds the source. `npm run site` builds the finished files into `../cari-tengah`; they go live when that folder is pushed to the `main` branch. Never edit `../cari-tengah` by hand. The old `../fairest-court` page only forwards people to the new address.

## Change a court or a price
1. Open `src/courts.ts` (your first 19 courts) or `src/courts-more.ts` (the rest, by city). Each court is one block.
2. Change the number after `rp:`. Prices are rupiah per court per hour, written as `150_000`.
3. Change `checked:` to today's date. If you confirmed a shaky price, delete its `priceDoubt` line.
4. Run `npm test`. It tells you if a date, link or time slot is wrong.

New court: copy a block and edit every line. It must be in Jabodetabek and have a source link. Set `roofed` to true, false, or null if you don't know. No price you trust? Write `prices: [],` and it shows under "Price unknown".

## Malls and restaurants
- `src/malls.ts` and `src/restaurants.ts` work like the court file. Delete any block you never use.
- Restaurant prices are typical spend per person from public guides, so each one shows a price warning until you confirm it.

## After a game
Mark a court Free, or choose a mall. Once the start time has passed, the app asks for real trip times. After three real trips by car (or by motorbike), those estimates adjust. The app also shows whose turn it is to travel furthest. Use the same names each time.

## Change a rule
Every number is in `src/settings.ts`: price points, rain points, the 45-minute warning, travel speeds and jam hours.

## Good to know
- Trip times are estimates, not live traffic. They ignore tolls, floods and road closures.
- Your choices are saved on your own phone only, including groups and past trips. Clearing the browser deletes them.
- The rain forecast (Open-Meteo) is free for non-commercial use. Check its terms before a public launch.
- `COURTS.md` has the shaky prices and the popular courts that still need a price.
