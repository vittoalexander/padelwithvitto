import { settings as defaults, type Settings } from './settings';
import { minutes, moment, rowAt } from './time';
import type { Game, Place, Rain, TypeRules } from './types';

export interface Entry {
  place: Place;
  trips: number[];
  average: number;
  longest: number;
  gap: number;
  /** Rupiah each for the whole game. null = unknown. */
  perPerson: number | null;
  /** Average rupiah per hour over the game, for places priced by the hour. */
  perHour: number | null;
  pricePoints: number;
  rainPoints: number;
  quickest: number;
  even: number;
  /** Positions of the players whose trip is long. */
  longTrips: number[];
}
export interface Ranking {
  /** Everything that can win, best "Quickest overall" first. */
  ranked: Entry[];
  quickest: Entry | null;
  even: Entry | null;
  bestOnBoth: boolean;
  runnerUp: Entry | null;
  justMissed: (Entry & { overBy: number })[];
  priceUnknown: Entry[];
  closed: Entry[];
  full: Entry[];
}

/** Splits the game into half hours, so an off-peak to peak game pays each part at its own price. */
const slices = (game: Game) => {
  const start = minutes(game.start);
  const n = Math.round(game.hours * 2);
  return Array.from({ length: n }, (_, i) => moment(game.date, start + i * 30));
};

function price(place: Place, rules: TypeRules, game: Game, players: number) {
  if (rules.price === 'none') return { perPerson: 0, perHour: null };
  if (rules.price === 'perPerson') return { perPerson: rowAt(place.prices, slices(game)[0])?.rp ?? null, perHour: null };
  let total = 0;
  for (const at of slices(game)) {
    const row = rowAt(place.prices, at);
    if (!row) return { perPerson: null, perHour: null };
    total += row.rp / 2;
  }
  return { perPerson: total / players, perHour: total / game.hours };
}

export const rainLikely = (rain: Rain, s: Settings = defaults) =>
  rain.kind === 'forecast' && rain.chance >= s.ranking.rainLikelyFrom;

const byQuickest = (a: Entry, b: Entry) => a.quickest - b.quickest || a.even - b.even || a.place.id.localeCompare(b.place.id);
const byEven = (a: Entry, b: Entry) => a.even - b.even || a.quickest - b.quickest || a.place.id.localeCompare(b.place.id);

export function rank(
  input: { places: Place[]; /** trips[place][player] in minutes */ trips: number[][]; game: Game; rain: Rain; full?: string[] },
  s: Settings = defaults,
): Ranking {
  const { game, rain } = input;
  const out: Ranking = { ranked: [], quickest: null, even: null, bestOnBoth: false, runnerUp: null, justMissed: [], priceUnknown: [], closed: [], full: [] };

  input.places.forEach((place, i) => {
    const rules = s.types[place.type];
    if (!rules) throw new Error(`No rules in settings for type "${place.type}" (${place.name})`);
    const trips = input.trips[i];
    const { perPerson, perHour } = price(place, rules, game, trips.length);
    const average = trips.reduce((a, b) => a + b, 0) / trips.length;
    const longest = Math.max(...trips);
    const gap = longest - Math.min(...trips);
    const pricePoints = (perPerson ?? 0) / (rules.rupiahPerPoint ?? s.ranking.rupiahPerPoint);
    const rainPoints = rules.rain === 'outdoorOnly' && place.roofed === false && rainLikely(rain, s) ? s.ranking.rainPoints : 0;
    const quickest = average + pricePoints + rainPoints;
    const entry: Entry = {
      place, trips, average, longest, gap, perPerson, perHour, pricePoints, rainPoints,
      quickest, even: quickest + gap,
      longTrips: trips.flatMap((t, p) => (t > s.ranking.longTripMinutes ? [p] : [])),
    };
    if (input.full?.includes(place.id)) out.full.push(entry);
    else if (place.open.length && !slices(game).every((at) => rowAt(place.open, at))) out.closed.push(entry);
    else if (perPerson === null) out.priceUnknown.push(entry);
    else if (game.maxPerPerson !== null && perPerson > game.maxPerPerson)
      out.justMissed.push({ ...entry, overBy: perPerson - game.maxPerPerson });
    else out.ranked.push(entry);
  });

  out.ranked.sort(byQuickest);
  out.quickest = out.ranked[0] ?? null;
  out.even = [...out.ranked].sort(byEven)[0] ?? null;
  out.bestOnBoth = !!out.quickest && out.quickest === out.even;
  out.runnerUp = out.bestOnBoth ? (out.ranked[1] ?? null) : null;
  out.priceUnknown.sort(byQuickest);
  out.closed.sort(byQuickest);
  out.justMissed.sort((a, b) => a.overBy - b.overBy || byQuickest(a, b));
  if (!out.ranked.length) out.justMissed = out.justMissed.slice(0, s.ranking.nearMisses);
  return out;
}
