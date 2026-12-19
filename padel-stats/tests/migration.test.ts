// The phase 3 migration moves old data to the new rules: levels 1-5 -> 1-7, and court spots from
// "A:/B:" (named by team half) to the hitter's view ("opp:/own:"). It must agree with the app's
// own converter (povCode), which reads any old code still on a device.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { povCode } from '../src/lib/catalog';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const files = readdirSync(new URL('../supabase/migrations/', import.meta.url)).sort();
const PHASE3 = files.find((f) => f.includes('phase3'))!;
const before = files.filter((f) => f < PHASE3);

const LEGACY = [
  // [code, hitter team]
  ['A:back-1', 'B'], ['A:back-2', 'B'], ['A:back-3', 'B'], ['A:back-4', 'B'], ['A:back-5', 'B'],
  ['B:back-1', 'A'], ['B:back-5', 'A'],
  ['B:side-left-1', 'A'], ['B:side-right-2', 'A'], ['A:fence-left', 'B'], ['A:fence-right', 'B'],
  ['B:out', 'A'], ['A:back-left', 'B'], ['A:net-right', 'B'],
  ['A:net-left', 'A'], ['B:net-right', 'B'], ['A:side-left-2', 'A'],
] as const;

describe('phase 3 migration on old data', () => {
  it('maps levels, converts every old court code like the app does, and leaves new codes alone', async () => {
    const pg = new PGlite();
    await pg.exec(read('tests/sql/supabase-stub.sql'));
    for (const f of before) await pg.exec(read(`supabase/migrations/${f}`));
    await pg.exec(`
      insert into public.teams (id, name) values ('00000000-0000-4000-8000-0000000000a1', 'T');
      insert into public.players (id, name) values
        ('00000000-0000-4000-8000-0000000000b1', 'P1'), ('00000000-0000-4000-8000-0000000000b2', 'P2'),
        ('00000000-0000-4000-8000-0000000000b3', 'P3'), ('00000000-0000-4000-8000-0000000000b4', 'P4');
    `);
    const mk = (n: number, level: number) => `
      insert into public.matches (id, type, category, level, format, deuce_rule, source, team_a_id, team_b_id, a_left_id, a_right_id, b_left_id, b_right_id)
      values ('00000000-0000-4000-8000-00000000c00${n}', 'training', 'Training', ${level}, 'race4', 'golden', 'live',
        '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000a1',
        '00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000b2',
        '00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000b4');`;
    for (let l = 1; l <= 5; l++) await pg.exec(mk(l, l));
    let seq = 0;
    for (const [code, team] of LEGACY) {
      seq++;
      const isWinner = code.includes('back-left') || code.includes('back-right');
      await pg.query(
        `insert into public.points (client_uuid, match_id, seq, set_no, game_no, player_id, team, outcome, bounce_zone, miss_spot)
         values (gen_random_uuid(), '00000000-0000-4000-8000-00000000c001', $1, 1, 1, '00000000-0000-4000-8000-0000000000b1', $2, $3, $4, $5)`,
        [seq, team, isWinner ? 'winner' : 'error', isWinner ? code : null, isWinner ? null : code],
      );
    }
    await pg.query(
      `insert into public.points (client_uuid, match_id, seq, set_no, game_no, player_id, team, outcome, miss_spot)
       values (gen_random_uuid(), '00000000-0000-4000-8000-00000000c001', 99, 1, 1, '00000000-0000-4000-8000-0000000000b1', 'A', 'error', 'opp:back-2')`,
    );

    await pg.exec(read(`supabase/migrations/${PHASE3}`));

    const levels = (await pg.query<{ id: string; level: number }>('select id, level from public.matches order by id')).rows.map((r) => r.level);
    expect(levels).toEqual([1, 3, 5, 6, 7]);
    const pts = (await pg.query<{ seq: number; team: 'A' | 'B'; bounce_zone: string | null; miss_spot: string | null }>(
      'select seq, team, bounce_zone, miss_spot from public.points order by seq',
    )).rows;
    LEGACY.forEach(([code, team], i) => {
      const got = pts[i].bounce_zone ?? pts[i].miss_spot;
      expect(got, `${code} hit by ${team}`).toBe(povCode(code, team));
    });
    expect(pts[pts.length - 1].miss_spot).toBe('opp:back-2'); // already new: untouched
    // Spot checks against the court: the hitter's view flips the far half.
    expect(povCode('A:back-4', 'B')).toBe('opp:back-2');
    expect(povCode('B:side-left-1', 'A')).toBe('opp:side-right-1');
    expect(povCode('A:net-left', 'A')).toBe('own:net-left');
    // The temporary helper is gone.
    expect((await pg.query(`select count(*)::int n from pg_proc where proname = 'pov_spot'`)).rows[0]).toEqual({ n: 0 });
    await pg.close();
  });
});
