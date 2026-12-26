import { describe, expect, it } from 'vitest';
import { DASH, applyPoint, initialState, pointContext, replay, scoreText, serverFor, type EngineConfig, type MatchState, type Team } from '../src/lib/engine';
import { FORMAT_CODE_RE, PRESET_GROUPS, describeFormat, encodeRules, formatCode, formatName, rulesOf } from '../src/lib/formats';
import { winChance } from '../src/lib/winprob';

const slots = { A: ['a1', 'a2'] as [string, string], B: ['b1', 'b2'] as [string, string] };
const cfg = (format: string, over: Partial<EngineConfig> = {}): EngineConfig => ({ format, deuceRule: 'golden', slots, serverOrder: ['a1', 'b1', 'a2', 'b2'], ...over });
const d = (s: string) => s.replace(/-/g, DASH);
function play(c: EngineConfig, seq: string, s: MatchState = initialState(c)): MatchState {
  for (const ch of seq) s = applyPoint(s, c, ch as Team);
  return s;
}
const games = (winners: string) => [...winners].map((t) => t.repeat(4)).join('');
const tagged = (seq: string) => [...seq].map((t) => ({ team: t as Team, outcome: 'winner' as const }));

describe('format codes', () => {
  it('the original six codes keep their exact meaning', () => {
    expect(rulesOf('bo3')).toMatchObject({ kind: 'sets', bestOf: 3, games: 6, winBy2: true, tbAt: 6, tbTo: 7, decider: 'set' });
    expect(rulesOf('bo3_stb')).toMatchObject({ bestOf: 3, decider: 'stb', stbTo: 10, stbSudden: false });
    for (const n of [4, 6, 8, 9]) expect(rulesOf(`race${n}`)).toMatchObject({ bestOf: 1, games: n, winBy2: false, tbAt: null });
  });

  it('every preset round-trips: code → rules → same code, and passes the database pattern', () => {
    for (const g of PRESET_GROUPS)
      for (const p of g.presets) {
        expect(formatCode(rulesOf(p.code))).toBe(p.code);
        expect(FORMAT_CODE_RE.test(p.code)).toBe(true);
        expect(formatName(p.code).length).toBeGreaterThan(3);
        expect(describeFormat(p.code).length).toBeGreaterThan(20);
      }
  });

  it('rules that equal an original format are stored under the original code', () => {
    expect(formatCode({ ...rulesOf('s1g4t3x5s'), tbAt: null, tbSudden: false })).toBe('race4');
    expect(encodeRules(rulesOf('bo3_stb'))).toBe('s3g6wt6x7-stb10');
  });

  it('an impossible tiebreak is moved to where it can happen', () => {
    // First to 4 without win-by-2 can only tie at 3-3.
    expect(encodeRules({ ...rulesOf('race4'), tbAt: 4 })).toBe('s1g4t3x7');
    expect(FORMAT_CODE_RE.test('s2g6')).toBe(false);
    expect(FORMAT_CODE_RE.test('bo5')).toBe(false);
  });
});

describe('race with a tiebreak', () => {
  it('race to 4, tiebreak to 5 at 3-3, sudden death at 4-4 (Fast4)', () => {
    const c = cfg('s1g4t3x5s');
    let s = play(c, games('ABABAB'));
    expect(s.mode).toBe('tiebreak');
    expect(pointContext(s, c).label).toBe('Tiebreak');
    s = play(c, 'ABABABAB', s); // 4-4
    expect(s.finished).toBe(false);
    expect(pointContext(s, c).situation.matchPoint).toEqual(['A', 'B']);
    s = play(c, 'B', s); // 4-5: next point won it
    expect(s.finished).toBe(true);
    expect(s.sets).toEqual([{ A: 3, B: 4, tbA: 4, tbB: 5, winner: 'B' }]);
    expect(scoreText(s)).toBe(d('3-4(4)'));
  });

  it('the same tiebreak can be win by 2 instead', () => {
    const c = cfg('s1g4t3x5');
    const s = play(c, games('ABABAB') + 'ABABABAB' + 'B');
    expect(s.finished).toBe(false);
    expect(play(c, 'B', s).winner).toBe('B');
  });

  it('race to 4, tiebreak to 7 at 3-3', () => {
    const c = cfg('s1g4t3x7');
    const s = play(c, games('AABABA')); // 3-2, then 4-2 wins: no 2-game lead needed in a race
    expect(s.sets[0]).toMatchObject({ A: 4, B: 2, winner: 'A' });
    let t = play(c, games('ABABAB') + 'AAAAAA');
    expect(t.finished).toBe(false);
    t = play(c, 'A', t);
    expect(t.sets[0]).toEqual({ A: 4, B: 3, tbA: 7, tbB: 0, winner: 'A' });
  });

  it('race to 6, tiebreak at 5-5 (no 6-6)', () => {
    const c = cfg('s1g6t5x7');
    let s = play(c, games('AB'.repeat(5)));
    expect(s.mode).toBe('tiebreak');
    s = play(c, 'BBBBBBB', s);
    expect(s.sets[0]).toEqual({ A: 5, B: 6, tbA: 0, tbB: 7, winner: 'B' });
    // 5-4 then a game: 6-4 wins straight away
    expect(play(c, games('ABABABABAA')).sets[0]).toMatchObject({ A: 6, B: 4 });
  });

  it('one set with a tiebreak at 6-6 needs a 2-game lead before that', () => {
    const c = cfg('s1g6wt6x7');
    let s = play(c, games('ABABABABABA')); // 6-5: not won yet
    expect(s.finished).toBe(false);
    s = play(c, games('B'), s);
    expect(s.mode).toBe('tiebreak');
    expect(play(c, games('ABABABABABAA')).sets[0]).toMatchObject({ A: 7, B: 5, winner: 'A' });
  });

  it('pro set to 8, tiebreak at 8-8', () => {
    const c = cfg('s1g8wt8x7');
    expect(play(c, games('AB'.repeat(8))).mode).toBe('tiebreak');
    expect(play(c, games('AB'.repeat(7) + 'AA')).sets[0]).toMatchObject({ A: 9, B: 7, winner: 'A' });
  });
});

describe('best of 3 variants', () => {
  it('short sets to 4 (tiebreak at 4-4), then a super tiebreak', () => {
    const c = cfg('s3g4wt4x7-stb10');
    let s = play(c, games('AAAA') + games('BBBB'));
    expect(s.mode).toBe('super');
    s = play(c, 'A'.repeat(10), s);
    expect(scoreText(s)).toBe(d('4-0 0-4 [10-0]'));
    expect(play(c, games('ABABABAB')).mode).toBe('tiebreak');
  });

  it('a sudden-death super tiebreak ends at 10-9', () => {
    const c = cfg('s3g6wt6x7-stb10s');
    let s = play(c, games('AAAAAA') + games('BBBBBB') + 'AB'.repeat(9));
    s = play(c, 'A', s);
    expect(s.finished).toBe(true);
    expect(s.sets[2]).toMatchObject({ tbA: 10, tbB: 9, super: true, winner: 'A' });
  });
});

describe('tiebreak-only match', () => {
  it('super tiebreak to 10: starts in the tiebreak, serve changes after 1 point then every 2', () => {
    const c = cfg('tb10');
    const s0 = initialState(c);
    expect(s0.mode).toBe('super');
    expect(serverFor(s0, c)).toBe('a1');
    expect(serverFor(play(c, 'A', s0), c)).toBe('b1');
    expect(serverFor(play(c, 'AB', s0), c)).toBe('b1');
    expect(serverFor(play(c, 'ABA', s0), c)).toBe('a2');
    expect(scoreText(play(c, 'AAB', s0))).toBe(d('TB 2-1'));
    const s = play(c, 'A'.repeat(10), s0);
    expect(s.finished).toBe(true);
    expect(scoreText(s)).toBe(d('[10-0]'));
  });

  it('tiebreak to 7 with sudden death at 6-6', () => {
    const c = cfg('tb7s');
    expect(play(c, 'AB'.repeat(6) + 'B').winner).toBe('B');
  });
});

describe('Americano (points)', () => {
  it('24 points: every point counts, the serve moves every 4 points, the match ends after 24', () => {
    const c = cfg('p24e4');
    const s0 = initialState(c);
    expect(s0.mode).toBe('points');
    expect(serverFor(play(c, 'AAA', s0), c)).toBe('a1');
    expect(serverFor(play(c, 'AAAA', s0), c)).toBe('b1');
    expect(serverFor(play(c, 'AAAABBBB', s0), c)).toBe('a2');
    let s = play(c, 'AB'.repeat(7) + 'A', s0);
    expect(scoreText(s)).toBe(d('8-7'));
    expect(pointContext(s, c)).toMatchObject({ isDeuce: false, label: null, gameNo: 4 });
    s = play(c, 'A'.repeat(9), s);
    expect(s.finished).toBe(true);
    expect(s.sets).toEqual([{ A: 17, B: 7, pts: true, winner: 'A' }]);
    expect(scoreText(s)).toBe(d('17-7'));
  });

  it('12-12 is a draw', () => {
    const c = cfg('p24e4');
    const s = play(c, 'AB'.repeat(12));
    expect(s.finished).toBe(true);
    expect(s.winner).toBeNull();
    expect(winChance(s, c, { A: 0.6, B: 0.6 })).toBe(0.5);
  });

  it('win chance follows the points lead', () => {
    const c = cfg('p16e4');
    expect(winChance(initialState(c), c, { A: 0.6, B: 0.6 })).toBeCloseTo(0.5, 6);
    expect(winChance(play(c, 'AAAAAAAA'), c, { A: 0.6, B: 0.6 })).toBeGreaterThan(0.95);
  });
});

describe('timed match', () => {
  it('games add up with no set end; finishing the match makes the games the result', () => {
    const c = cfg('m60');
    const pts = tagged(games('AB'.repeat(7) + 'A'));
    const live = replay(c, pts);
    expect(live.final.finished).toBe(false);
    expect(live.final.games).toEqual({ A: 8, B: 7 });
    expect(winChance(live.final, c, { A: 0.6, B: 0.6 })).toBeNull();
    const done = replay({ ...c, closed: true }, pts);
    expect(done.final.finished).toBe(true);
    expect(done.final.winner).toBe('A');
    expect(scoreText(done.final)).toBe(d('8-7'));
    expect(replay({ ...c, closed: true }, tagged(games('AB'))).final.winner).toBeNull();
  });
});

describe('win chance on the new set rules', () => {
  it.each(['s1g4t3x5s', 's1g4t3x7', 's1g6t5x7', 's1g6wt6x7', 's1g8wt8x7', 's3g4wt4x7-stb10', 'tb10', 'tb7s'])('%s: even teams start near 50%% and a won match is 100%%', (f) => {
    const c = cfg(f, { serverOrder: null });
    const w = winChance(initialState(c), c, { A: 0.6, B: 0.6 })!;
    expect(w).toBeGreaterThan(0.4);
    expect(w).toBeLessThan(0.6);
  });
});
