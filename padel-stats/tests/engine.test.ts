import { describe, expect, it } from 'vitest';
import {
  DASH,
  applyPoint,
  initialState,
  makeCurrentServer,
  orderFromFirstTwo,
  pointContext,
  pointWinner,
  replay,
  scoreText,
  serverFor,
  withServerChange,
  type EngineConfig,
  type MatchState,
  type Team,
} from '../src/lib/engine';

const slots = { A: ['a1', 'a2'] as [string, string], B: ['b1', 'b2'] as [string, string] };
const cfg = (over: Partial<EngineConfig> = {}): EngineConfig => ({
  format: 'bo3',
  deuceRule: 'advantage',
  slots,
  serverOrder: ['a1', 'b1', 'a2', 'b2'],
  ...over,
});
const d = (s: string) => s.replace(/-/g, DASH);

function play(c: EngineConfig, seq: string, s: MatchState = initialState()): MatchState {
  for (const ch of seq) s = applyPoint(s, c, ch as Team);
  return s;
}
/** Points for a sequence of game winners, each game won to love. */
const games = (winners: string) => [...winners].map((t) => t.repeat(4)).join('');

describe('deuce rules', () => {
  it('advantage: deuce, advantage, back to deuce, then two in a row wins', () => {
    const c = cfg({ deuceRule: 'advantage' });
    let s = play(c, 'AAABBB');
    expect(scoreText(s)).toBe(d('0-0 40-40'));
    expect(pointContext(s, c)).toMatchObject({ isDeuce: true, isDeciding: false, isPressure: true, label: 'Deuce' });
    s = play(c, 'A', s);
    expect(scoreText(s)).toBe(d('0-0 AD-40'));
    s = play(c, 'B', s);
    expect(s.deuceCount).toBe(2);
    s = play(c, 'ABABABAB', s); // many more deuces, never decided
    expect(s.games).toEqual({ A: 0, B: 0 });
    expect(pointContext(s, c).isDeciding).toBe(false);
    s = play(c, 'BB', s);
    expect(s.games).toEqual({ A: 0, B: 1 });
  });

  it('golden point: no advantage, the point at deuce decides', () => {
    const c = cfg({ deuceRule: 'golden' });
    const s = play(c, 'AAABBB');
    expect(pointContext(s, c)).toMatchObject({ isDeciding: true, isPressure: true, label: 'Golden point' });
    expect(play(c, 'B', s).games).toEqual({ A: 0, B: 1 });
    expect(play(c, 'A', s).games).toEqual({ A: 1, B: 0 });
  });

  it('silver point: one advantage, then a deciding point at the second deuce', () => {
    const c = cfg({ deuceRule: 'silver' });
    let s = play(c, 'AAABBB');
    expect(pointContext(s, c).isDeciding).toBe(false);
    expect(play(c, 'AA', s).games).toEqual({ A: 1, B: 0 }); // advantage converted
    s = play(c, 'AB', s); // back to deuce: 2nd deuce
    expect(pointContext(s, c)).toMatchObject({ isDeciding: true, label: 'Silver point' });
    expect(play(c, 'B', s).games).toEqual({ A: 0, B: 1 });
  });

  it('star point: two advantages, then a deciding point at the third deuce', () => {
    const c = cfg({ deuceRule: 'star' });
    let s = play(c, 'AAABBB'); // deuce 1
    s = play(c, 'AB', s); // deuce 2
    expect(pointContext(s, c).isDeciding).toBe(false);
    expect(play(c, 'BB', s).games).toEqual({ A: 0, B: 1 });
    s = play(c, 'BA', s); // deuce 3
    expect(pointContext(s, c)).toMatchObject({ isDeciding: true, isPressure: true, label: 'Star point' });
    expect(play(c, 'A', s).games).toEqual({ A: 1, B: 0 });
  });

  it('flags pressure on deuce and deciding points (not on the server\'s own game points)', () => {
    const c = cfg({ deuceRule: 'star' });
    const tags = 'AAABBBABABA'.split('').map((t) => ({ team: t as Team, outcome: 'winner' as const }));
    const r = replay(c, tags);
    // Before each point: 0-0,15-0,30-0,40-0,40-15,40-30, deuce, AD, deuce, AD, deciding (3rd deuce).
    expect(r.contexts.map((x) => x.isPressure)).toEqual([false, false, false, false, false, false, true, false, true, false, true]);
    expect(r.contexts[10].isDeciding).toBe(true);
    expect(r.final.games).toEqual({ A: 1, B: 0 });
  });
});

describe('sets, tiebreaks and match end', () => {
  it('wins a set 6-4 and a set 7-5, but not at 6-5', () => {
    const c = cfg();
    let s = play(c, games('AAAAABBBBA'));
    expect(s.sets).toEqual([{ A: 6, B: 4, winner: 'A' }]);
    s = play(c, games('ABABABABAB') + games('A'), s);
    expect(s.games).toEqual({ A: 6, B: 5 });
    expect(s.sets.length).toBe(1);
    s = play(c, games('A'), s);
    expect(s.sets[1]).toEqual({ A: 7, B: 5, winner: 'A' });
    expect(s.finished).toBe(true);
    expect(s.winner).toBe('A');
  });

  it('plays a tiebreak to 7 (win by two) at 6-6', () => {
    const c = cfg();
    let s = play(c, games('ABABABABABAB'));
    expect(s.games).toEqual({ A: 6, B: 6 });
    expect(s.mode).toBe('tiebreak');
    s = play(c, 'ABABABABABAB', s); // 6-6 in the tiebreak
    expect(scoreText(s)).toBe(d('6-6 TB 6-6'));
    s = play(c, 'A', s); // 7-6: not over
    expect(s.sets.length).toBe(0);
    s = play(c, 'A', s); // 8-6
    expect(s.sets[0]).toEqual({ A: 7, B: 6, tbA: 8, tbB: 6, winner: 'A' });
    expect(scoreText(s)).toBe(d('7-6(6) 0-0 0-0'));
    expect(s.setNo).toBe(2);
  });

  it('deuce rules do not apply inside a tiebreak', () => {
    const c = cfg({ deuceRule: 'golden' });
    let s = play(c, games('ABABABABABAB'));
    s = play(c, 'AAABBB', s);
    expect(pointContext(s, c)).toMatchObject({ isDeciding: false, isPressure: false, label: 'Tiebreak' });
  });

  it('best of 3 full sets: third set is a normal set with a 6-6 tiebreak', () => {
    const c = cfg({ format: 'bo3' });
    let s = play(c, games('AAAAAA') + games('BBBBBB'));
    expect(s.setsWon).toEqual({ A: 1, B: 1 });
    expect(s.mode).toBe('game');
    s = play(c, games('ABABABABABAB'), s);
    expect(s.mode).toBe('tiebreak');
    s = play(c, 'BBBBBBB', s);
    expect(s.finished).toBe(true);
    expect(s.winner).toBe('B');
    expect(scoreText(s)).toBe(d('6-0 0-6 6-7(0)'));
  });

  it('super tiebreak to 10 (win by two) replaces the third set', () => {
    const c = cfg({ format: 'bo3_stb' });
    let s = play(c, games('AAAAAA') + games('BBBBBB'));
    expect(s.mode).toBe('super');
    expect(pointContext(s, c)).toMatchObject({ setNo: 3, gameNo: 1, label: 'Super tiebreak' });
    s = play(c, 'ABABABABABABABABAB', s); // 9-9
    s = play(c, 'A', s); // 10-9: not over
    expect(s.finished).toBe(false);
    expect(scoreText(s)).toBe(d('6-0 0-6 STB 10-9'));
    s = play(c, 'A', s); // 11-9
    expect(s.finished).toBe(true);
    expect(s.sets[2]).toEqual({ A: 1, B: 0, tbA: 11, tbB: 9, super: true, winner: 'A' });
    expect(scoreText(s)).toBe(d('6-0 0-6 [11-9]'));
  });

  it('a 2-0 match ends after two sets and ignores extra points', () => {
    const c = cfg({ format: 'bo3_stb' });
    const s = play(c, games('AAAAAA') + games('AAAAAA'));
    expect(s.finished).toBe(true);
    expect(s.winner).toBe('A');
    expect(applyPoint(s, c, 'B')).toBe(s);
  });

  it.each([4, 6, 8, 9])('race to %i: first to %i games wins, no tiebreak, no win-by-two', (n) => {
    const c = cfg({ format: `race${n}` as EngineConfig['format'] });
    // Alternate games up to (n-1)-(n-1): never a tiebreak.
    let s = play(c, games('AB'.repeat(n - 1)));
    expect(s.games).toEqual({ A: n - 1, B: n - 1 });
    expect(s.mode).toBe('game');
    expect(s.finished).toBe(false);
    s = play(c, games('B'), s);
    expect(s.finished).toBe(true);
    expect(s.winner).toBe('B');
    expect(s.sets).toEqual([{ A: n - 1, B: n, winner: 'B' }]);
    // Straight race: n-0.
    const t = play(c, games('A'.repeat(n)));
    expect(t.sets).toEqual([{ A: n, B: 0, winner: 'A' }]);
  });
});

describe('server rotation', () => {
  it('after picking servers 1 and 2, games 3-8 get the right server with no prompt', () => {
    const order = orderFromFirstTwo({ slots }, 'a2', 'b1');
    expect(order).toEqual(['a2', 'b1', 'a1', 'b2']);
    const c = cfg({ serverOrder: order });
    const servers: (string | null)[] = [];
    let s = initialState();
    for (let g = 0; g < 8; g++) {
      servers.push(serverFor(s, c));
      s = play(c, g % 2 ? 'BBBB' : 'AAAA', s);
    }
    expect(servers).toEqual(['a2', 'b1', 'a1', 'b2', 'a2', 'b1', 'a1', 'b2']);
  });

  it('rotation carries across sets', () => {
    const c = cfg();
    const s = play(c, games('AAAAAA')); // set 1 is 6 games: next is game 7 of the match
    expect(s.setNo).toBe(2);
    expect(serverFor(s, c)).toBe('a2'); // index 6 -> order[2]
  });

  it('tiebreak: first point by the next server, then two each; the team that served first receives next set', () => {
    const c = cfg();
    let s = play(c, games('ABABABABABAB')); // 12 games -> tiebreak is game index 12
    const seen: (string | null)[] = [];
    for (let i = 0; i < 9; i++) {
      seen.push(serverFor(s, c));
      s = play(c, 'AB'[i % 2], s);
    }
    expect(seen).toEqual(['a1', 'b1', 'b1', 'a2', 'a2', 'b2', 'b2', 'a1', 'a1']);
    s = play(c, 'AA', s); // 5-4 -> 7-4 in the tiebreak
    expect(s.sets[0]).toMatchObject({ A: 7, B: 6, tbA: 7, tbB: 4 });
    expect(s.setNo).toBe(2);
    expect(serverFor(s, c)).toBe('b1'); // team B serves first in set 2
  });

  it('changing the current server mid-match keeps the team alternation', () => {
    const c = cfg();
    let s = play(c, games('AB')); // game 3: a2 would serve
    expect(serverFor(s, c)).toBe('a2');
    const ch = makeCurrentServer(s, c, 'b2')!;
    expect(ch).toEqual({ gameIndex: 2, order: ['b2', 'a2', 'b1', 'a1'] });
    const c2 = cfg({ serverChanges: withServerChange([], ch) });
    const seen: (string | null)[] = [];
    for (let g = 0; g < 4; g++) {
      seen.push(serverFor(s, c2));
      s = play(c2, 'AAAA', s);
    }
    expect(seen).toEqual(['b2', 'a2', 'b1', 'a1']);
  });

  it('swapping partners mid-match', () => {
    const c = cfg();
    const s = play(c, games('AB')); // a2 due
    const ch = makeCurrentServer(s, c, 'a1')!;
    expect(ch.order).toEqual(['a1', 'b2', 'a2', 'b1']);
  });
});

describe('tagging', () => {
  it('a winner is a point for the tagged team; an error is a point for the other team', () => {
    expect(pointWinner({ team: 'A', outcome: 'winner' })).toBe('A');
    expect(pointWinner({ team: 'A', outcome: 'error' })).toBe('B');
    expect(pointWinner({ team: 'B', outcome: 'winner' })).toBe('B');
    expect(pointWinner({ team: 'B', outcome: 'error' })).toBe('A');
    const r = replay(cfg(), [
      { team: 'A', outcome: 'winner' },
      { team: 'B', outcome: 'error' },
      { team: 'A', outcome: 'error' },
    ]);
    expect(r.after).toEqual([d('0-0 15-0'), d('0-0 30-0'), d('0-0 30-15')]);
  });

  it('one tag per point: four taps win a game', () => {
    const r = replay(cfg(), Array.from({ length: 4 }, () => ({ team: 'B' as Team, outcome: 'winner' as const })));
    expect(r.final.games).toEqual({ A: 0, B: 1 });
  });
});
