// Team stats in the style of pro match centres (Premier Padel / FIP): points, serve and return,
// holds and breaks, shots, and pressure. Built by replaying the match, so every number follows
// the score engine. "Period" is the whole match or one set.
import { initialState, other, pointWinner, replay, type MatchState, type PointContext, type Team } from './engine';
import { engineConfigOf, sortPoints, type EngineFields } from './matchData';
import type { PointRow } from './types';

export type Period = 'all' | number;

export interface Ratio {
  won: number;
  of: number;
}

export interface TeamLine {
  pointsWon: Ratio;
  serveWon: Ratio;
  returnWon: Ratio;
  /** Service games won (holds) out of service games played; tiebreaks are not service games. */
  holds: Ratio;
  /** Break points converted out of break points this team had on the other team's serve. */
  breaks: Ratio;
  /** Break points saved out of break points faced on this team's serve. */
  breakSaved: Ratio;
  gamesWon: number;
  tiebreaks: Ratio;
  setPoints: Ratio;
  winners: number;
  errors: number;
  pm: number;
  /** Serve winners (the serve was the last shot and it won the point). */
  aces: number;
  /** Serve errors: a double fault ends the point on the serve. */
  doubleFaults: number;
  returnWinners: number;
  returnErrors: number;
  /** Golden, silver and star (deciding) points won. */
  deciding: Ratio;
  /** Points played at deuce that were not deciding points. */
  deuce: Ratio;
  pressure: Ratio;
  /** Most points won in a row. */
  streak: number;
}

export interface TeamStats {
  A: TeamLine;
  B: TeamLine;
  points: number;
  /** Sets that have at least one point, for the period toggle. */
  sets: number[];
}

const r0 = (): Ratio => ({ won: 0, of: 0 });
const line0 = (): TeamLine => ({
  pointsWon: r0(),
  serveWon: r0(),
  returnWon: r0(),
  holds: r0(),
  breaks: r0(),
  breakSaved: r0(),
  gamesWon: 0,
  tiebreaks: r0(),
  setPoints: r0(),
  winners: 0,
  errors: 0,
  pm: 0,
  aces: 0,
  doubleFaults: 0,
  returnWinners: 0,
  returnErrors: 0,
  deciding: r0(),
  deuce: r0(),
  pressure: r0(),
  streak: 0,
});

const RETURNS = new Set(['fh_return', 'bh_return']);
const both = (st: Record<Team, TeamLine>, f: (l: TeamLine) => Ratio, winner: Team) => {
  for (const t of ['A', 'B'] as Team[]) {
    f(st[t]).of++;
    if (winner === t) f(st[t]).won++;
  }
};

export function teamStats(match: EngineFields, pts: PointRow[], period: Period = 'all'): TeamStats {
  const sorted = sortPoints(pts);
  const res = replay(engineConfigOf(match), sorted);
  const st: Record<Team, TeamLine> = { A: line0(), B: line0() };
  const sets = [...new Set(res.contexts.map((c) => c.setNo))].sort((a, b) => a - b);
  const run: Record<Team, number> = { A: 0, B: 0 };
  let n = 0;
  sorted.forEach((p, i) => {
    const c: PointContext = res.contexts[i];
    if (period !== 'all' && c.setNo !== period) return;
    n++;
    const before: MatchState = i ? res.states[i - 1] : initialState(engineConfigOf(match));
    const after = res.states[i];
    const w = pointWinner(p);
    const l = other(w);

    both(st, (x) => x.pointsWon, w);
    run[w]++;
    run[l] = 0;
    st[w].streak = Math.max(st[w].streak, run[w]);

    // Serve and return
    const srv = c.servingTeam;
    if (srv) {
      st[srv].serveWon.of++;
      if (w === srv) st[srv].serveWon.won++;
      st[other(srv)].returnWon.of++;
      if (w !== srv) st[other(srv)].returnWon.won++;
    }

    // Shots
    const me = st[p.team];
    if (p.outcome === 'winner') {
      me.winners++;
      if (p.shot === 'serve') me.aces++;
      if (p.shot && RETURNS.has(p.shot)) me.returnWinners++;
    } else {
      me.errors++;
      if (p.shot === 'serve') me.doubleFaults++;
      if (p.shot && RETURNS.has(p.shot)) me.returnErrors++;
    }

    // Pressure, deuce and deciding points
    if (c.isPressure) both(st, (x) => x.pressure, w);
    if (c.isDeciding) both(st, (x) => x.deciding, w);
    else if (c.isDeuce) both(st, (x) => x.deuce, w);

    // Break points and set points
    if (c.situation.breakPoint && srv) {
      const rcv = other(srv);
      st[rcv].breaks.of++;
      st[srv].breakSaved.of++;
      if (w === rcv) st[rcv].breaks.won++;
      else st[srv].breakSaved.won++;
    }
    for (const t of c.situation.setPoint) {
      st[t].setPoints.of++;
      if (w === t) st[t].setPoints.won++;
    }

    // Games: a game ends when the overall game index moves on (or the match ends)
    // (Americano has no games: its serve turns are not counted as games.)
    const ended = c.mode !== 'points' && (after.gameIndex > before.gameIndex || (after.finished && !before.finished));
    if (ended) {
      if (c.mode === 'game') {
        if (srv) {
          st[srv].holds.of++;
          if (w === srv) st[srv].holds.won++;
        }
        st[w].gamesWon++;
      } else {
        both(st, (x) => x.tiebreaks, w);
        if (c.mode === 'tiebreak') st[w].gamesWon++;
      }
    }
  });
  for (const t of ['A', 'B'] as Team[]) st[t].pm = st[t].winners - st[t].errors;
  return { A: st.A, B: st.B, points: n, sets };
}

export const pct = (r: Ratio) => (r.of ? Math.round((r.won / r.of) * 100) : null);
