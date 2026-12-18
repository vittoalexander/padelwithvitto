import { describe, expect, it } from 'vitest';
import demo from '../src/demo/demoData.json';
import { derive, engineConfigOf } from '../src/lib/matchData';
import { emptyTally, evolution, mvpOf, playerEvolution, playerSets, shotTable, sma, tallyByPlayer, tallyByTeam, missDirTotals } from '../src/lib/stats';
import { CSV_HEADERS, parseCsv, pointsCsv } from '../src/lib/csv';
import { replay } from '../src/lib/engine';
import type { MatchRow, PlayerRow, PointRow, TeamRow } from '../src/lib/types';

const matches = demo.matches as unknown as MatchRow[];
const points = demo.points as unknown as PointRow[];
const players = demo.players as unknown as PlayerRow[];
const teams = demo.teams as unknown as TeamRow[];
const byName = Object.fromEntries(players.map((p) => [p.name, p.id]));
const ptsOf = (id: string) => points.filter((p) => p.match_id === id);

describe('seeded data', () => {
  it('every stored score, server and set number matches a fresh replay', () => {
    for (const m of matches) {
      const pts = ptsOf(m.id);
      const { rows, result } = derive(m, pts);
      expect(rows).toEqual([...pts].sort((a, b) => a.seq - b.seq));
      expect(result.final.finished).toBe(true);
      expect(result.overflowFrom).toBe(-1);
      expect(replay(engineConfigOf(m), pts).final.winner).toBe(m.winner_team);
    }
  });
});

describe('match pages', () => {
  it('team plus-minus on the evolution chart equals the sum of the player boxes', () => {
    for (const m of matches) {
      const pts = ptsOf(m.id);
      const evo = evolution(pts);
      const last = evo[evo.length - 1];
      const box = tallyByPlayer(pts);
      const pm = (id: string) => box[id]?.pm ?? 0;
      expect(last.A).toBe(pm(m.a_left_id) + pm(m.a_right_id));
      expect(last.B).toBe(pm(m.b_left_id) + pm(m.b_right_id));
      expect(evo.length).toBe(pts.length + 1);
      // And at every point, not just the end.
      for (const e of evo.slice(1)) {
        const upTo = pts.filter((p) => p.seq <= e.n);
        const t = tallyByTeam(upTo);
        expect([e.A, e.B]).toEqual([t.A.pm, t.B.pm]);
      }
    }
  });

  it('stats page totals equal the history list counts (seeded match)', () => {
    const m = matches[0];
    const pts = ptsOf(m.id);
    for (const pid of [m.a_left_id, m.a_right_id, m.b_left_id, m.b_right_id]) {
      const history = pts.filter((p) => p.player_id === pid); // what the History tab lists for this player
      const table = shotTable(history);
      const sum = (k: 'winners' | 'errors') => table.reduce((s, r) => s + r[k], 0);
      expect(sum('winners')).toBe(history.filter((p) => p.outcome === 'winner').length);
      expect(sum('errors')).toBe(history.filter((p) => p.outcome === 'error').length);
      const dirs = missDirTotals(history);
      const dirSum = table.reduce((s, r) => s + r.long + r.left + r.right + r.net, 0);
      expect(dirSum).toBe(dirs.long + dirs.left + dirs.right + dirs.net);
      expect(dirs.long + dirs.left + dirs.right + dirs.net + dirs.none).toBe(sum('errors'));
    }
    const all = shotTable(pts);
    expect(all.reduce((s, r) => s + r.winners + r.errors, 0)).toBe(pts.length);
  });
});

describe('match page views (whole match or one set, pair or individual)', () => {
  it('one set on its own starts at 0 and ends at that set\'s plus-minus', () => {
    for (const m of matches) {
      const pts = ptsOf(m.id);
      for (const set of new Set(pts.map((p) => p.set_no))) {
        const inSet = pts.filter((p) => p.set_no === set);
        const evo = evolution(inSet);
        const first = Math.min(...inSet.map((p) => p.seq));
        expect(evo[0]).toEqual({ n: first - 1, A: 0, B: 0, set });
        const t = tallyByTeam(inSet);
        expect([evo[evo.length - 1].A, evo[evo.length - 1].B]).toEqual([t.A.pm, t.B.pm]);
      }
    }
  });

  it('individual lines end at each player\'s box, and the two players of a team add up to the team line', () => {
    for (const m of matches) {
      const pts = ptsOf(m.id);
      const ids = [m.a_left_id, m.a_right_id, m.b_left_id, m.b_right_id];
      const ind = playerEvolution(pts, ids);
      const team = evolution(pts);
      expect(ind.length).toBe(team.length);
      const box = tallyByPlayer(pts);
      for (const id of ids) expect(ind[ind.length - 1][id]).toBe(box[id]?.pm ?? 0);
      ind.forEach((row, i) => {
        expect(row[m.a_left_id] + row[m.a_right_id]).toBe(team[i].A);
        expect(row[m.b_left_id] + row[m.b_right_id]).toBe(team[i].B);
      });
    }
  });

  it('MVP: best plus-minus, then more winners, then fewer errors; none on a full tie or with no points', () => {
    const t = (winners: number, errors: number) => ({ winners, errors, pm: winners - errors });
    expect(mvpOf({ a: t(5, 3), b: t(4, 1), c: t(2, 2) }, ['a', 'b', 'c'])).toBe('b');
    expect(mvpOf({ a: t(6, 3), b: t(4, 1) }, ['a', 'b'])).toBe('a'); // both +3, a has more winners
    expect(mvpOf({ a: t(4, 1), b: t(4, 1) }, ['a', 'b'])).toBeNull();
    expect(mvpOf({}, ['a', 'b'])).toBeNull();
    expect(mvpOf({ a: emptyTally(), b: t(0, 2) }, ['a', 'b'])).toBe('b'); // the only player with a point
  });
});

describe('player profile', () => {
  it('5-set moving average on seeded data matches a hand count', () => {
    const andi = byName.Andi;
    const rows = playerSets(matches, points, andi);
    // Independent count: matches by date, sets in order, Andi's winners minus errors.
    const ordered = [...matches].sort((a, b) => (a.started_at ?? '').localeCompare(b.started_at ?? ''));
    const pms: number[] = [];
    for (const m of ordered) {
      const pts = ptsOf(m.id);
      const sets = [...new Set(pts.map((p) => p.set_no))].sort();
      for (const s of sets) {
        let pm = 0;
        for (const p of pts) if (p.set_no === s && p.player_id === andi) pm += p.outcome === 'winner' ? 1 : -1;
        pms.push(pm);
      }
    }
    expect(pms.length).toBe(9); // 2 + 3 + 1 + 3 sets
    expect(rows.map((r) => r.pm)).toEqual(pms);
    expect(rows.slice(0, 4).every((r) => r.sma5 === null)).toBe(true);
    for (let i = 4; i < pms.length; i++) {
      const avg = (pms[i - 4] + pms[i - 3] + pms[i - 2] + pms[i - 1] + pms[i]) / 5;
      expect(rows[i].sma5).toBeCloseTo(avg, 10);
    }
  });

  it('sma is the standard simple moving average', () => {
    expect(sma([1, 2, 3, 4, 5, 6, 7], 5)).toEqual([null, null, null, null, 3, 4, 5]);
    expect(sma([2, -1], 5)).toEqual([null, null]);
  });
});

describe('CSV export', () => {
  const lk = { players: new Map(players.map((p) => [p.id, p])), teams: new Map(teams.map((t) => [t.id, t])) };

  it('one row per point with the right headers, readable back', () => {
    const csv = pointsCsv(matches, points, lk);
    const rows = parseCsv(csv);
    expect(rows[0]).toEqual(CSV_HEADERS);
    expect(rows.length - 1).toBe(points.length);
    expect(rows.every((r) => r.length === CSV_HEADERS.length)).toBe(true);
    const col = (h: string) => CSV_HEADERS.indexOf(h);
    const ids = rows.slice(1).map((r) => r[col('Point ID')]);
    expect(new Set(ids).size).toBe(points.length);
    // Plus-minus column sums to the same total as the app.
    const andi = rows.slice(1).filter((r) => r[col('Player')] === 'Andi');
    const total = andi.reduce((s, r) => s + Number(r[col('Plus-minus')]), 0);
    expect(total).toBe(tallyByPlayer(points)[byName.Andi].pm);
  });

  it('no cell that Google Sheets would turn into a date by mistake', () => {
    const rows = parseCsv(pointsCsv(matches, points, lk));
    const scoreCols = ['Score before', 'Score after'].map((h) => CSV_HEADERS.indexOf(h));
    for (const r of rows.slice(1)) for (const c of scoreCols) expect(r[c]).not.toMatch(/^\d{1,2}-\d{1,2}$/);
    const dt = rows[1][CSV_HEADERS.indexOf('Tagged at')];
    expect(dt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });

  it('a single match exports only its points', () => {
    const m = matches[2];
    const rows = parseCsv(pointsCsv([m], ptsOf(m.id), lk));
    expect(rows.length - 1).toBe(ptsOf(m.id).length);
  });
});
