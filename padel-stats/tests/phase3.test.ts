// Phase 3: server 2 picked later, decisive-point pop-ups, win chance, team stats, momentum runs,
// mandatory point details, goals and personal bests.
import { describe, expect, it } from 'vitest';
import demo from '../src/demo/demoData.json';
import {
  applyPoint,
  assignServer,
  initialState,
  orderFromFirst,
  orderComplete,
  pointContext,
  replay,
  serverFor,
  serverPatch,
  servingTeamFor,
  situationLabels,
  type EngineConfig,
  type MatchState,
  type Team,
} from '../src/lib/engine';
import { holdProb, serveRates, winChance, winChanceSeries } from '../src/lib/winprob';
import { teamStats } from '../src/lib/teamStats';
import { derive, engineConfigOf, missingDetail } from '../src/lib/matchData';
import { currentErrorRun, errorRuns, playerSets, tallyByTeam } from '../src/lib/stats';
import { goalProgress, personalBests } from '../src/lib/goals';
import { DIR_SPOTS, LEVELS, LEVEL_INFO, SHOT_GROUPS, SHOT_GUIDE, povCode } from '../src/lib/catalog';
import type { Goal, MatchRow, PointRow } from '../src/lib/types';

const slots = { A: ['a1', 'a2'] as [string, string], B: ['b1', 'b2'] as [string, string] };
const cfg = (over: Partial<EngineConfig> = {}): EngineConfig => ({ format: 'bo3', deuceRule: 'advantage', slots, serverOrder: ['a1', 'b1', 'a2', 'b2'], ...over });
const play = (c: EngineConfig, seq: string, s: MatchState = initialState()) => {
  for (const ch of seq) s = applyPoint(s, c, ch as Team);
  return s;
};
const games = (w: string) => [...w].map((t) => t.repeat(4)).join('');
const names = { A: 'Navy', B: 'Gold' };
const labelsAt = (c: EngineConfig, s: MatchState) => situationLabels(pointContext(s, c), c.deuceRule, names);

const matches = demo.matches as unknown as MatchRow[];
const points = demo.points as unknown as PointRow[];
const ptsOf = (id: string) => points.filter((p) => p.match_id === id);

describe('servers: pick server 1, then server 2 when that team first serves', () => {
  it('server 1 alone fixes server 3 (the partner); the other team waits', () => {
    const order = orderFromFirst({ slots }, 'a2');
    expect(order).toEqual(['a2', null, 'a1', null]);
    expect(orderComplete(order)).toBe(false);
    const c = cfg({ serverOrder: order });
    let s = initialState();
    expect(serverFor(s, c)).toBe('a2');
    s = play(c, 'AAAA', s); // game 2: team B serves, but who is not known yet
    expect(serverFor(s, c)).toBeNull();
    expect(servingTeamFor(s, c)).toBe('B');
    // Tagging can go on: the score still counts and the serving team is known for stats.
    const s2 = play(c, 'BBBB', s);
    expect(s2.games).toEqual({ A: 1, B: 1 });
    expect(serverFor(s2, c)).toBe('a1');
  });

  it('picking server 2 at game 2 completes the order; games 3-8 need no prompt', () => {
    const c0 = cfg({ serverOrder: orderFromFirst({ slots }, 'a2') });
    const s = play(c0, 'AAAA');
    const patch = serverPatch(s, c0, 'b2');
    expect(patch).toEqual({ server_order: ['a2', 'b2', 'a1', 'b1'], server_changes: [] });
    const c = cfg({ serverOrder: assignServer(s, c0, 'b2') });
    expect(orderComplete(c.serverOrder)).toBe(true);
    let t = s;
    const seen: (string | null)[] = [];
    for (let g = 1; g < 8; g++) {
      seen.push(serverFor(t, c));
      t = play(c, g % 2 ? 'BBBB' : 'AAAA', t);
    }
    expect(seen).toEqual(['b2', 'a1', 'b1', 'a2', 'b2', 'a1', 'b1']);
  });

  it('the serving team is known even in a tiebreak with server 2 still unknown', () => {
    const c = cfg({ serverOrder: orderFromFirst({ slots }, 'a1') });
    const s = play(c, games('ABABABABABAB'));
    expect(s.mode).toBe('tiebreak');
    // Tiebreak (game index 12): first point by the next server in turn, then two each.
    const teams: (Team | null)[] = [];
    let t = s;
    for (let i = 0; i < 5; i++) {
      teams.push(servingTeamFor(t, c));
      t = play(c, 'AB'[i % 2], t);
    }
    expect(teams).toEqual(['A', 'B', 'B', 'A', 'A']);
  });
});

describe('decisive-point pop-ups and pressure points', () => {
  it('names the 1st and 2nd deuce under advantage', () => {
    const c = cfg();
    expect(labelsAt(c, play(c, 'AAABBB'))).toEqual(['1st deuce']);
    expect(labelsAt(c, play(c, 'AAABBBAB'))).toEqual(['2nd deuce']);
  });

  it('golden, silver and star points come at the 1st, 2nd and 3rd deuce', () => {
    // A deciding point on serve is also a break point for the receivers (one point from the game).
    const golden = cfg({ deuceRule: 'golden' });
    expect(labelsAt(golden, play(golden, 'AAABBB'))).toEqual(['Golden point', 'Break point Gold']);
    const silver = cfg({ deuceRule: 'silver' });
    expect(labelsAt(silver, play(silver, 'AAABBB'))).toEqual(['1st deuce']);
    expect(labelsAt(silver, play(silver, 'AAABBBAB'))).toEqual(['Silver point', 'Break point Gold']);
    const star = cfg({ deuceRule: 'star' });
    expect(labelsAt(star, play(star, 'AAABBBAB'))).toEqual(['2nd deuce']);
    expect(labelsAt(star, play(star, 'AAABBBABAB'))).toEqual(['Star point', 'Break point Gold']);
  });

  it('break point: the receivers are one point from the game', () => {
    const c = cfg(); // a1 serves game 1
    expect(labelsAt(c, play(c, 'BBB'))).toEqual(['Break point Gold']);
    expect(labelsAt(c, play(c, 'AAA'))).toEqual([]); // the server's game point is not a pop-up
    expect(pointContext(play(c, 'BBB'), c).isPressure).toBe(true);
    expect(pointContext(play(c, 'AAA'), c).isPressure).toBe(false);
  });

  it('set point and match point, also on a golden point', () => {
    const c = cfg();
    const sp = play(c, games('AAAAA') + 'AAA'); // 5-0 40-0 with B serving game 6 (a1, b1, a2, b2, a1, b1)
    expect(labelsAt(c, sp)).toEqual(['Set point Navy', 'Break point Navy']);
    const mp = play(c, games('AAAAAA') + games('AAAAA') + 'AAA');
    expect(labelsAt(c, mp)[0]).toBe('Match point Navy');
    expect(pointContext(mp, c).isPressure).toBe(true);
    const g = cfg({ deuceRule: 'golden' });
    const gmp = play(g, games('AAAAAA') + games('AAAAA') + 'AAABBB');
    // Game 12 is served by b2: the golden point is a match point and a break point for Navy.
    expect(labelsAt(g, gmp)).toEqual(['Golden point', 'Match point Navy', 'Break point Navy']);
  });
});

describe('win chance (serve-based Markov model)', () => {
  it('matches the textbook chance of holding serve', () => {
    expect(holdProb(0.6)).toBeCloseTo(0.7357, 4);
    expect(holdProb(0.5)).toBeCloseTo(0.5, 10);
    // Golden point: p^4(1 + 4q + 10q^2) + 20 p^3 q^3 · p
    expect(holdProb(0.6, 0, 0, 0, 1)).toBeCloseTo(0.710208, 6);
  });

  it('starts even in sets when both teams serve alike, and ends at 100% or 0%', () => {
    for (const format of ['bo3', 'bo3_stb'] as const) {
      expect(winChance(initialState(), cfg({ format }), { A: 0.6, B: 0.6 })).toBeCloseTo(0.5, 9);
    }
    // A race (no win by two) really favours the first server: at 3-3 they serve the last game.
    const first = winChance(initialState(), cfg({ format: 'race4' }), { A: 0.6, B: 0.6 })!;
    expect(first).toBeGreaterThan(0.55);
    const bFirst = winChance(initialState(), cfg({ format: 'race4', serverOrder: ['b1', 'a1', 'b2', 'a2'] }), { A: 0.6, B: 0.6 });
    expect(bFirst).toBeCloseTo(1 - first, 9);
    const c = cfg({ format: 'race4' });
    expect(winChance(play(c, games('AAAA')), c, { A: 0.6, B: 0.6 })).toBe(1);
    expect(winChance(play(c, games('BBBB')), c, { A: 0.6, B: 0.6 })).toBe(0);
    expect(winChance(play(c, games('AAA')), c, { A: 0.6, B: 0.6 })).toBeGreaterThan(0.9);
  });

  it('early in a match the rates lean on a 60% prior', () => {
    expect(serveRates({ A: { played: 0, won: 0 }, B: { played: 0, won: 0 } })).toEqual({ A: 0.6, B: 0.6 });
    const r = serveRates({ A: { played: 20, won: 16 }, B: { played: 20, won: 8 } });
    expect(r.A).toBeCloseTo(0.7, 6);
    expect(r.B).toBeCloseTo(0.5, 6);
  });

  it('demo matches: one value per point plus the start, always 0-100, final value 100 or 0', () => {
    for (const m of matches) {
      const { rows, result } = derive(m, ptsOf(m.id));
      const series = winChanceSeries(engineConfigOf(m), rows, result);
      expect(series).toHaveLength(rows.length + 1);
      expect(series.every((x) => x.A >= 0 && x.A <= 100 && Math.abs(x.A + x.B - 100) < 1e-9)).toBe(true); // always adds up to 100
      expect(series[series.length - 1].A).toBe(m.winner_team === 'A' ? 100 : 0);
    }
  });
});

describe('team stats (FIP-style) add up', () => {
  it('points, serve/return, holds/breaks and games mirror each other, for the match and each set', () => {
    for (const m of matches) {
      const pts = ptsOf(m.id);
      const all = teamStats(m, pts, 'all');
      for (const period of ['all', ...all.sets] as const) {
        const { A, B, points: n } = teamStats(m, pts, period);
        expect(A.pointsWon.won + B.pointsWon.won).toBe(n);
        expect(A.pointsWon.of).toBe(n);
        expect(A.serveWon.of).toBe(B.returnWon.of);
        expect(A.serveWon.won + B.returnWon.won).toBe(A.serveWon.of);
        expect(A.serveWon.of + B.serveWon.of).toBe(n); // the demo always knows the server
        // Every lost service game ends on a converted break point.
        expect(B.breaks.won).toBe(A.holds.of - A.holds.won);
        expect(A.breaks.won).toBe(B.holds.of - B.holds.won);
        expect(A.breakSaved.of).toBe(B.breaks.of);
        expect(A.breakSaved.won).toBe(B.breaks.of - B.breaks.won);
        expect(A.pm).toBe(A.winners - A.errors);
      }
      // Whole match: winners, errors and games agree with the tallies and the final score.
      const tally = tallyByTeam(pts);
      expect([all.A.winners, all.A.errors, all.B.winners, all.B.errors]).toEqual([tally.A.winners, tally.A.errors, tally.B.winners, tally.B.errors]);
      const fin = replay(engineConfigOf(m), pts).final;
      const games = (t: Team) => fin.sets.filter((s) => !s.super).reduce((x, s) => x + s[t], 0);
      expect(all.A.gamesWon).toBe(games('A'));
      expect(all.B.gamesWon).toBe(games('B'));
      const sum = (f: (t: Team) => number) => f('A') + f('B');
      expect(sum((t) => (t === 'A' ? all.A : all.B).holds.of) + sum((t) => (t === 'A' ? all.A : all.B).tiebreaks.of) / 2).toBeGreaterThan(0);
    }
  });
});

describe('momentum: runs of unforced errors', () => {
  const p = (seq: number, team: Team, outcome: 'winner' | 'error', player = `${team.toLowerCase()}1`) =>
    ({ seq, team, outcome, player_id: player, set_no: 1, created_at: `2026-12-19T00:00:${String(seq).padStart(2, '0')}Z` }) as unknown as PointRow;

  it('finds 3+ errors in a row by one team, and the run still going on', () => {
    const pts = [p(1, 'A', 'error'), p(2, 'A', 'error', 'a2'), p(3, 'A', 'error'), p(4, 'B', 'winner'), p(5, 'B', 'error'), p(6, 'B', 'error'), p(7, 'A', 'error'), p(8, 'B', 'error'), p(9, 'B', 'error'), p(10, 'B', 'error', 'b2')];
    const runs = errorRuns(pts);
    expect(runs.map((r) => [r.team, r.from, r.to, r.count])).toEqual([
      ['A', 1, 3, 3],
      ['B', 8, 10, 3],
    ]);
    expect(runs[0].byPlayer).toEqual({ a1: 2, a2: 1 });
    expect(currentErrorRun(pts)?.from).toBe(8);
    expect(currentErrorRun(pts.slice(0, 6))).toBeNull();
  });
});

describe('mandatory point details', () => {
  it('asks for the shot, then the bounce (winner) or the direction and spot (error)', () => {
    const base = { shot: null, bounce_zone: null, miss_dir: null, miss_spot: null };
    expect(missingDetail({ ...base, outcome: 'winner' })).toBe('shot');
    expect(missingDetail({ ...base, outcome: 'winner', shot: 'smash' })).toBe('bounce');
    expect(missingDetail({ ...base, outcome: 'winner', shot: 'smash', bounce_zone: 'opp:back-left' })).toBeNull();
    expect(missingDetail({ ...base, outcome: 'error', shot: 'bh' })).toBe('dir');
    expect(missingDetail({ ...base, outcome: 'error', shot: 'bh', miss_dir: 'net' })).toBe('spot');
    expect(missingDetail({ ...base, outcome: 'error', shot: 'bh', miss_dir: 'net', miss_spot: 'own:net-left' })).toBeNull();
  });

  it('every miss direction offers spots from the hitter\'s view', () => {
    for (const [dir, spots] of Object.entries(DIR_SPOTS)) {
      expect(spots.length, dir).toBeGreaterThan(0);
      for (const s of spots) expect(povCode(s, 'A')).toBe(s);
    }
  });

  it('the Guide explains every shot tile, and every level 1-7 has a Playtomic band', () => {
    for (const g of SHOT_GROUPS) for (const s of g.shots) expect(SHOT_GUIDE[s.id], s.id).toMatchObject({ what: expect.any(String), winner: expect.any(String), error: expect.any(String) });
    expect(LEVELS).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const l of LEVELS) expect(LEVEL_INFO[l].range).toMatch(/^\d(\.\d)? to \d\.\d$/);
  });
});

describe('player goals and personal bests', () => {
  const andi = (demo.players as { id: string; name: string }[]).find((p) => p.name === 'Andi')!.id;
  const mine = points.filter((p) => p.player_id === andi);
  const sets = playerSets(matches, points, andi);
  const goal = (metric: Goal['metric'], target: number): Goal => ({ id: 'g', metric, target, created_at: '2026-12-19T00:00:00Z' });

  it('averages the last 5 sets, and lower is better for unforced errors', () => {
    const last5 = sets.slice(-5);
    const ue = last5.reduce((x, s) => x + s.errors, 0) / last5.length;
    const pm = last5.reduce((x, s) => x + s.pm, 0) / last5.length;
    const g1 = goalProgress(goal('ue_set', Math.ceil(ue)), sets, matches, mine);
    expect(g1).toMatchObject({ current: ue, over: 5, met: true, toGo: 0 });
    const g2 = goalProgress(goal('ue_set', ue - 2), sets, matches, mine);
    expect(g2.met).toBe(false);
    expect(g2.toGo).toBeCloseTo(2, 9);
    expect(goalProgress(goal('pm_set', pm), sets, matches, mine).met).toBe(true);
    expect(goalProgress(goal('pm_set', pm + 0.5), sets, matches, mine).met).toBe(false);
    expect(goalProgress(goal('w_set', 1), [], [], []).current).toBeNull();
  });

  it('pressure plus-minus uses the last 5 matches with points', () => {
    const r = goalProgress(goal('pressure_pm', 0), sets, matches, mine);
    expect(r.over).toBe(Math.min(5, new Set(mine.map((p) => p.match_id)).size));
    expect(r.current).not.toBeNull();
  });

  it('personal bests come from the player\'s own matches and sets', () => {
    const bests = personalBests(andi, matches, mine, sets, () => 'x');
    const byId = Object.fromEntries(bests.map((b) => [b.id, b]));
    const perMatch = matches.map((m) => {
      const t = mine.filter((p) => p.match_id === m.id);
      const w = t.filter((p) => p.outcome === 'winner').length;
      return { id: m.id, pm: w - (t.length - w), w };
    });
    const best = Math.max(...perMatch.map((x) => x.pm));
    expect(byId['best-pm'].value).toBe(best > 0 ? `+${best}` : String(best));
    expect(byId['most-w'].value).toBe(String(Math.max(...perMatch.map((x) => x.w))));
    expect(byId['best-set'].value.replace('+', '')).toBe(String(Math.max(...sets.map((s) => s.pm))));
  });
});
