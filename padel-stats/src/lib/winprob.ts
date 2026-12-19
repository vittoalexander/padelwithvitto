// Live win chance: a standard serve-based Markov model, the method used for tennis and padel
// win-probability graphs. Each team has one number, the chance of winning a point on its own serve,
// estimated from the match so far and pulled toward a prior early on. From that, the exact chance of
// winning the current game (any deuce rule), tiebreak, set and match follows.
// Simplification: for sets not started yet, who serves first is averaged (a very small effect).
import {
  deuceInfo,
  formatInfo,
  initialState,
  other,
  pointWinner,
  servingTeamFor,
  type EngineConfig,
  type MatchState,
  type ReplayResult,
  type TaggedPoint,
  type Team,
} from './engine';

export type ServeRates = Record<Team, number>;

/** Prior chance of winning a point on serve, and how many points of evidence it is worth. */
export const SERVE_PRIOR = 0.6;
export const PRIOR_WEIGHT = 20;

/** Chance the server wins the game from (a, b) points (server, receiver) after `dc` deuces. */
export function holdProb(p: number, a = 0, b = 0, dc = 0, decidingAt = Infinity): number {
  const q = 1 - p;
  const memo = new Map<string, number>();
  const rec = (x: number, y: number, d: number): number => {
    if (x >= 4 && x - y >= 2) return 1;
    if (y >= 4 && y - x >= 2) return 0;
    if (x >= 3 && y >= 3) {
      if (x === y) {
        if (d >= decidingAt) return p; // deciding point: one point for the game
        if (!Number.isFinite(decidingAt)) return (p * p) / (p * p + q * q);
        return p * p + 2 * p * q * rec(3, 3, d + 1);
      }
      // Advantage server or receiver; losing it means the next deuce.
      return x > y ? p + q * rec(3, 3, d + 1) : p * rec(3, 3, d + 1);
    }
    const key = `${x},${y},${d}`;
    const hit = memo.get(key);
    if (hit != null) return hit;
    const next = (nx: number, ny: number) => (nx === ny && nx >= 3 ? d + 1 : d);
    const v = p * rec(x + 1, y, next(x + 1, y)) + q * rec(x, y + 1, next(x, y + 1));
    memo.set(key, v);
    return v;
  };
  return rec(a, b, dc);
}

/**
 * Chance Team A wins a tiebreak to `target` (win by two) from (a, b) points, where `first` served
 * its first point. Then each team serves two points in turn.
 */
export function tiebreakProb(target: number, a: number, b: number, first: Team, rates: ServeRates): number {
  const winOn = (i: number) => {
    const step = Math.floor((i + 1) / 2);
    const srv = step % 2 === 0 ? first : other(first);
    return srv === 'A' ? rates.A : 1 - rates.B;
  };
  const memo = new Map<string, number>();
  const rec = (x: number, y: number): number => {
    if (x >= target && x - y >= 2) return 1;
    if (y >= target && y - x >= 2) return 0;
    const i = x + y;
    if (x === y && x >= target - 1) {
      // From a tie each team serves one of the next two points, every time: closed form.
      const w0 = winOn(i);
      const w1 = winOn(i + 1);
      return (w0 * w1) / (w0 * w1 + (1 - w0) * (1 - w1));
    }
    const key = `${x},${y}`;
    const hit = memo.get(key);
    if (hit != null) return hit;
    const w = winOn(i);
    const v = w * rec(x + 1, y) + (1 - w) * rec(x, y + 1);
    memo.set(key, v);
    return v;
  };
  return rec(a, b);
}

interface Model {
  rates: ServeRates;
  decidingAt: number;
  race?: number;
}

/** Chance Team A wins the set from (gA, gB) games when `srv` serves the next game. */
function setProb(m: Model, gA: number, gB: number, srv: Team, memo = new Map<string, number>()): number {
  if (m.race) {
    if (gA >= m.race) return 1;
    if (gB >= m.race) return 0;
  } else {
    if (gA >= 6 && gA - gB >= 2) return 1;
    if (gB >= 6 && gB - gA >= 2) return 0;
    if (gA === 7 && gB === 6) return 1;
    if (gB === 7 && gA === 6) return 0;
    if (gA === 6 && gB === 6) return tiebreakProb(7, 0, 0, srv, m.rates);
  }
  const key = `${gA},${gB},${srv}`;
  const hit = memo.get(key);
  if (hit != null) return hit;
  const hold = holdProb(srv === 'A' ? m.rates.A : m.rates.B, 0, 0, 0, m.decidingAt);
  const gWinA = srv === 'A' ? hold : 1 - hold;
  const v = gWinA * setProb(m, gA + 1, gB, other(srv), memo) + (1 - gWinA) * setProb(m, gA, gB + 1, other(srv), memo);
  memo.set(key, v);
  return v;
}

/** Chance Team A wins the match from the state `s`, given each team's chance to win a point on serve. */
export function winChance(s: MatchState, cfg: EngineConfig, rates: ServeRates): number {
  if (s.finished) return s.winner === 'A' ? 1 : 0;
  const f = formatInfo(cfg.format);
  const m: Model = { rates, decidingAt: deuceInfo(cfg.deuceRule).decidingAt, race: f.race };
  const srv: Team = servingTeamFor(s, cfg) ?? 'A';
  const firstOfTiebreak = (): Team => (Math.floor((s.pointInGame + 1) / 2) % 2 === 0 ? srv : other(srv));

  if (s.mode === 'super') return tiebreakProb(10, s.points.A, s.points.B, firstOfTiebreak(), rates);

  let setNow: number;
  if (s.mode === 'tiebreak') setNow = tiebreakProb(7, s.points.A, s.points.B, firstOfTiebreak(), rates);
  else {
    const dc = s.deuceCount;
    const hold = srv === 'A' ? holdProb(rates.A, s.points.A, s.points.B, dc, m.decidingAt) : holdProb(rates.B, s.points.B, s.points.A, dc, m.decidingAt);
    const gWinA = srv === 'A' ? hold : 1 - hold;
    const memo = new Map<string, number>();
    setNow = gWinA * setProb(m, s.games.A + 1, s.games.B, other(srv), memo) + (1 - gWinA) * setProb(m, s.games.A, s.games.B + 1, other(srv), memo);
  }
  if (f.race) return setNow;

  const fresh = (setProb(m, 0, 0, 'A') + setProb(m, 0, 0, 'B')) / 2;
  const superTb = (tiebreakProb(10, 0, 0, 'A', rates) + tiebreakProb(10, 0, 0, 'B', rates)) / 2;
  const from = (sa: number, sb: number): number => {
    if (sa >= 2) return 1;
    if (sb >= 2) return 0;
    if (f.superTiebreak && sa === 1 && sb === 1) return superTb;
    return fresh * from(sa + 1, sb) + (1 - fresh) * from(sa, sb + 1);
  };
  return setNow * from(s.setsWon.A + 1, s.setsWon.B) + (1 - setNow) * from(s.setsWon.A, s.setsWon.B + 1);
}

/** Serve point win rate per team, pulled toward the prior: (won + prior x weight) / (played + weight). */
export function serveRates(counts: Record<Team, { played: number; won: number }>, prior = SERVE_PRIOR, weight = PRIOR_WEIGHT): ServeRates {
  const r = (t: Team) => (counts[t].won + prior * weight) / (counts[t].played + weight);
  return { A: r('A'), B: r('B') };
}

export interface WinChancePoint {
  /** Point number; 0 = before the first point. */
  n: number;
  set: number;
  /** Team A's chance in percent; Team B's is 100 minus this. */
  A: number;
  B: number;
}

/** Team A's and B's win chance before the first point and after each point, using only the points so far. */
export function winChanceSeries(cfg: EngineConfig, points: TaggedPoint[], result: ReplayResult): WinChancePoint[] {
  const counts: Record<Team, { played: number; won: number }> = { A: { played: 0, won: 0 }, B: { played: 0, won: 0 } };
  const first = result.contexts[0]?.setNo ?? 1;
  const start = winChance(initialState(), cfg, serveRates(counts));
  const out: WinChancePoint[] = [{ n: 0, set: first, ...pair(start) }];
  points.forEach((p, i) => {
    const srv = result.contexts[i].servingTeam;
    if (srv) {
      counts[srv].played++;
      if (pointWinner(p) === srv) counts[srv].won++;
    }
    const w = winChance(result.states[i], cfg, serveRates(counts));
    out.push({ n: i + 1, set: result.contexts[i].setNo, ...pair(w) });
  });
  return out;
}

const pct = (x: number) => Math.round(x * 1000) / 10;
/** Both teams' chances in percent, rounded so they always add up to exactly 100. */
const pair = (x: number) => {
  const A = pct(x);
  return { A, B: Math.round((100 - A) * 10) / 10 };
};
