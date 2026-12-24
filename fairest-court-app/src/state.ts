import { areaByName } from './areas';
import { settings } from './settings';
import { addDays, dayOf, todayInJakarta } from './time';
import type { Outing } from './history';
import { kinds } from './places';
import type { Game, Player } from './types';

export interface Group { name: string; players: Player[] }
export interface State {
  kind: string;
  groups: Group[];
  outings: Outing[];
  players: Player[];
  game: Game;
  /** Courts marked Full and the locked court, for one game only. */
  full: string[];
  locked: string | null;
  slotsFor: string;
}
const KEY = 'fairest-court-1';
export const slotKey = (kind: string, g: Game) => [kind, g.date, g.start, g.hours].join(' ');

export function nextSaturday(today = todayInJakarta()) {
  let d = addDays(today, 1);
  while (dayOf(d) !== 'Sat') d = addDays(d, 1);
  return d;
}
export const freshPlayer = (id: number, colour: number): Player => ({ id, name: '', colour, vehicle: 'car', area: null });

export function load(): State {
  const fresh: State = {
    players: [0, 1, 2, 3].map((i) => freshPlayer(i, i)),
    game: { date: nextSaturday(), start: '19:00', hours: settings.game.defaultHours, maxPerPerson: null },
    kind: kinds[0], groups: [], outings: [], full: [], locked: null, slotsFor: '',
  };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as State | null;
    if (!s?.players?.length || !s.game?.date) return fresh;
    if (s.game.date < todayInJakarta()) s.game.date = fresh.game.date;
    for (const p of s.players) if (!areaByName(p.area)) p.area = null;
    if (!kinds.includes(s.kind)) s.kind = kinds[0];
    return { ...fresh, ...s };
  } catch {
    return fresh;
  }
}
export function save(s: State) {
  // Private browsing can refuse to store anything; the app still works without it.
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* nothing to do */ }
}
