import { settings } from './settings';
import type { Vehicle } from './types';

/** One place the group chose. It counts once `done` is true. */
export interface Outing {
  id: string;
  date: string;
  start: string;
  kind: string;
  place: string;
  done: boolean;
  players: { name: string; vehicle: Vehicle; /** estimate before any correction */ raw: number; /** estimate shown */ est: number; real: number | null }[];
}
export type Correction = Record<Vehicle, number>;
export const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const validMinutes = (n: number) => Number.isFinite(n) && n >= 1 && n <= settings.learning.longestMinutes;

/** How much to stretch or shrink estimates, learned from real trips. 1 = no change. */
export function correction(outings: Outing[], s = settings.learning): Correction & { trips: Record<Vehicle, number> } {
  const one = (v: Vehicle) => {
    const t = outings.filter((o) => o.done).flatMap((o) => o.players).filter((p) => p.vehicle === v && p.real !== null);
    const sum = (f: (p: (typeof t)[number]) => number) => t.reduce((a, p) => a + f(p), 0);
    // The steadying minutes stop a few odd trips from swinging everything.
    const f = t.length < s.fromTrips ? 1 : (sum((p) => p.real!) + s.steadyingMinutes) / (sum((p) => p.raw) + s.steadyingMinutes);
    return { f: Math.max(s.least, Math.min(s.most, f)), n: t.length };
  };
  const car = one('car'), motorbike = one('motorbike');
  return { car: car.f, motorbike: motorbike.f, trips: { car: car.n, motorbike: motorbike.n } };
}

/**
 * Who has travelled least compared with the group so far. Each outing adds a player's minutes minus that group's average.
 * Only outings with at least two of today's players count. Needs names; `turn` is null on a tie or with nothing to go on.
 */
export function whoseTurn(outings: Outing[], names: string[]) {
  const known = names.filter((n, i) => n.trim() && names.findIndex((m) => same(m, n)) === i);
  const total = new Map<string, number>();
  for (const o of outings) {
    if (!o.done) continue;
    const here = known.flatMap((n) => { const p = o.players.find((x) => same(x.name, n)); return p ? [{ n, m: p.real ?? p.est }] : []; });
    if (here.length < 2) continue;
    const all = o.players.map((p) => p.real ?? p.est);
    const average = all.reduce((a, b) => a + b, 0) / all.length;
    for (const { n, m } of here) total.set(n, (total.get(n) ?? 0) + m - average);
  }
  const balance = [...total].map(([name, extra]) => ({ name, extra: Math.round(extra) })).sort((a, b) => a.extra - b.extra);
  const turn = balance.length > 1 && balance[0].extra < balance[1].extra ? balance[0].name : null;
  return { turn, balance };
}
