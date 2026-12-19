import type { Team } from './engine';
import { ALL_SHOTS, shotLabel } from './catalog';
import { matchDate, sortPoints, teamOfPlayer } from './matchData';
import type { MatchRow, PointRow } from './types';

export interface Tally {
  winners: number;
  errors: number;
  /** Plus-minus: winners minus unforced errors. */
  pm: number;
}

export const emptyTally = (): Tally => ({ winners: 0, errors: 0, pm: 0 });

export function addTo(t: Tally, p: Pick<PointRow, 'outcome'>) {
  if (p.outcome === 'winner') {
    t.winners++;
    t.pm++;
  } else {
    t.errors++;
    t.pm--;
  }
}

export function tallyByPlayer(points: PointRow[]): Record<string, Tally> {
  const out: Record<string, Tally> = {};
  for (const p of points) addTo((out[p.player_id] ??= emptyTally()), p);
  return out;
}

export function tallyByTeam(points: PointRow[]): Record<Team, Tally> {
  const out: Record<Team, Tally> = { A: emptyTally(), B: emptyTally() };
  for (const p of points) addTo(out[p.team], p);
  return out;
}

export type EvoPoint = {
  n: number;
  A: number;
  B: number;
  set: number;
};

/**
 * Running team plus-minus after each point (n = point number). The first entry is the start at 0:
 * n = 0 for a whole match, or the point just before the first one given (one set on its own).
 */
export function evolution(points: PointRow[]): EvoPoint[] {
  const sorted = sortPoints(points);
  const out: EvoPoint[] = [{ n: sorted.length ? sorted[0].seq - 1 : 0, A: 0, B: 0, set: sorted[0]?.set_no ?? 1 }];
  let a = 0;
  let b = 0;
  for (const p of sorted) {
    const d = p.outcome === 'winner' ? 1 : -1;
    if (p.team === 'A') a += d;
    else b += d;
    out.push({ n: p.seq, A: a, B: b, set: p.set_no });
  }
  return out;
}

/** Running plus-minus of each player after each point: { n, set, [playerId]: pm }. Same start rule as evolution(). */
export function playerEvolution(points: PointRow[], playerIds: string[]): Array<{ n: number; set: number } & Record<string, number>> {
  const sorted = sortPoints(points);
  const run: Record<string, number> = Object.fromEntries(playerIds.map((id) => [id, 0]));
  const out: Array<{ n: number; set: number } & Record<string, number>> = [
    { ...run, n: sorted.length ? sorted[0].seq - 1 : 0, set: sorted[0]?.set_no ?? 1 },
  ];
  for (const p of sorted) {
    if (p.player_id in run) run[p.player_id] += p.outcome === 'winner' ? 1 : -1;
    out.push({ ...run, n: p.seq, set: p.set_no });
  }
  return out;
}

/**
 * Most valuable player: best plus-minus, then more winners, then fewer errors.
 * None when nobody has a point yet or the best two are level on all three.
 */
export function mvpOf(tallies: Record<string, Tally>, playerIds: string[]): string | null {
  const ranked = playerIds
    .map((id) => ({ id, t: tallies[id] ?? emptyTally() }))
    .filter((x) => x.t.winners + x.t.errors > 0)
    .sort((x, y) => y.t.pm - x.t.pm || y.t.winners - x.t.winners || x.t.errors - y.t.errors);
  if (!ranked.length) return null;
  const [a, b] = ranked;
  if (b && a.t.pm === b.t.pm && a.t.winners === b.t.winners && a.t.errors === b.t.errors) return null;
  return a.id;
}

/** A run of unforced errors in a row by one team (points `from`..`to`, by point number). */
export interface ErrorRun {
  team: Team;
  from: number;
  to: number;
  count: number;
  /** Errors per player in the run. */
  byPlayer: Record<string, number>;
}

/** Every run of at least `min` points in a row lost to the same team's unforced errors. */
export function errorRuns(points: PointRow[], min = 3): ErrorRun[] {
  const sorted = sortPoints(points);
  const out: ErrorRun[] = [];
  let cur: ErrorRun | null = null;
  const close = () => {
    if (cur && cur.count >= min) out.push(cur);
    cur = null;
  };
  for (const p of sorted) {
    if (p.outcome !== 'error') {
      close();
      continue;
    }
    if (cur && cur.team === p.team && cur.to === p.seq - 1) {
      cur.to = p.seq;
      cur.count++;
      cur.byPlayer[p.player_id] = (cur.byPlayer[p.player_id] ?? 0) + 1;
    } else {
      close();
      cur = { team: p.team, from: p.seq, to: p.seq, count: 1, byPlayer: { [p.player_id]: 1 } };
    }
  }
  close();
  return out;
}

/** The error run still going on at the last point, if it is at least `min` long. */
export function currentErrorRun(points: PointRow[], min = 3): ErrorRun | null {
  const runs = errorRuns(points, min);
  const last = runs[runs.length - 1];
  const lastSeq = points.length ? Math.max(...points.map((p) => p.seq)) : 0;
  return last && last.to === lastSeq ? last : null;
}

export type Context = 'all' | 'serve' | 'return';

/** Was the tagged player's team serving (Serve) or receiving (Return) on this point? */
export function servingContext(match: MatchRow, p: PointRow): 'serve' | 'return' | null {
  const t = teamOfPlayer(match, p.server_id);
  if (!t) return null;
  return t === p.team ? 'serve' : 'return';
}

export interface ShotRow extends Tally {
  shot: string;
  label: string;
  long: number;
  left: number;
  right: number;
  net: number;
}

export function shotTable(points: PointRow[]): ShotRow[] {
  const rows = new Map<string, ShotRow>();
  const get = (id: string) => {
    let r = rows.get(id);
    if (!r) {
      r = { shot: id, label: id === '' ? 'Shot not tagged' : shotLabel(id), ...emptyTally(), long: 0, left: 0, right: 0, net: 0 };
      rows.set(id, r);
    }
    return r;
  };
  for (const p of points) {
    const r = get(p.shot ?? '');
    addTo(r, p);
    if (p.outcome === 'error' && p.miss_dir && p.miss_dir in r) (r as unknown as Record<string, number>)[p.miss_dir]++;
  }
  const order = [...ALL_SHOTS.map((s) => s.id), ''];
  return [...rows.values()].sort((x, y) => order.indexOf(x.shot) - order.indexOf(y.shot));
}

export interface MissDirTotals {
  long: number;
  left: number;
  right: number;
  net: number;
  none: number;
}

export function missDirTotals(points: PointRow[]): MissDirTotals {
  const t: MissDirTotals = { long: 0, left: 0, right: 0, net: 0, none: 0 };
  for (const p of points) {
    if (p.outcome !== 'error') continue;
    if (p.miss_dir && p.miss_dir in t) t[p.miss_dir as keyof MissDirTotals]++;
    else t.none++;
  }
  return t;
}

export interface SetPm extends Tally {
  key: string;
  matchId: string;
  date: string;
  setNo: number;
  label: string;
  sma5: number | null;
}

/** Simple moving average; null until a full window exists (standard SMA). */
export function sma(values: number[], window = 5): (number | null)[] {
  return values.map((_, i) => {
    if (i < window - 1) return null;
    let s = 0;
    for (let j = i - window + 1; j <= i; j++) s += values[j];
    return s / window;
  });
}

/**
 * One row per set the player played, oldest first, with the 5-set moving average.
 * A race counts as one set; a super tiebreak counts as one set.
 */
export function playerSets(matches: MatchRow[], points: PointRow[], playerId: string, window = 5): SetPm[] {
  const byMatch = new Map<string, PointRow[]>();
  for (const p of points) {
    const arr = byMatch.get(p.match_id);
    if (arr) arr.push(p);
    else byMatch.set(p.match_id, [p]);
  }
  const played = matches
    .filter((m) => teamOfPlayer(m, playerId))
    .sort((a, b) => matchDate(a).localeCompare(matchDate(b)));
  const rows: SetPm[] = [];
  for (const m of played) {
    const pts = byMatch.get(m.id) ?? [];
    const sets = [...new Set(pts.map((p) => p.set_no))].sort((a, b) => a - b);
    for (const s of sets) {
      const t = emptyTally();
      for (const p of pts) if (p.set_no === s && p.player_id === playerId) addTo(t, p);
      const d = matchDate(m).slice(0, 10);
      rows.push({ key: `${m.id}:${s}`, matchId: m.id, date: d, setNo: s, label: `${d.slice(5)} S${s}`, ...t, sma5: null });
    }
  }
  const avg = sma(rows.map((r) => r.pm), window);
  rows.forEach((r, i) => (r.sma5 = avg[i]));
  return rows;
}

export const fmtPm = (n: number) => (n > 0 ? `+${n}` : String(n));
export const fmtAvg = (n: number | null) => (n == null ? '–' : (n > 0 ? '+' : '') + n.toFixed(1));
