// The formats migration: the database accepts exactly the format codes the app can write.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FORMAT_CODE_RE, PRESET_GROUPS } from '../src/lib/formats';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const files = readdirSync(new URL('../supabase/migrations/', import.meta.url)).sort();

describe('formats migration', () => {
  it('keeps old matches, accepts every preset and recipe code, and refuses anything else', async () => {
    const pg = new PGlite();
    await pg.exec(read('tests/sql/supabase-stub.sql'));
    const formats = files.find((f) => f.includes('formats'))!;
    for (const f of files.filter((x) => x < formats)) await pg.exec(read(`supabase/migrations/${f}`));
    await pg.exec(`
      insert into public.teams (id, name) values ('00000000-0000-4000-8000-0000000000a1', 'T');
      insert into public.players (id, name) values
        ('00000000-0000-4000-8000-0000000000b1', 'P1'), ('00000000-0000-4000-8000-0000000000b2', 'P2'),
        ('00000000-0000-4000-8000-0000000000b3', 'P3'), ('00000000-0000-4000-8000-0000000000b4', 'P4');`);
    let n = 0;
    const insert = (format: string) =>
      pg.query(
        `insert into public.matches (id, type, category, level, format, deuce_rule, source, team_a_id, team_b_id, a_left_id, a_right_id, b_left_id, b_right_id)
         values ($1, 'training', 'Training', 3, $2, 'golden', 'live',
           '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000a1',
           '00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000b2',
           '00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000b4')`,
        [`00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, format],
      );
    await insert('race6'); // an old match, before the migration
    await expect(insert('s1g4t3x5s')).rejects.toThrow(); // the old check refuses new codes

    await pg.exec(read(`supabase/migrations/${formats}`));
    const codes = [...PRESET_GROUPS.flatMap((g) => g.presets.map((p) => p.code)), 's3g6wt6x7-stb10s', 'tb7s', 'p20e2', 'm75', 's1g5wt4x10'];
    for (const c of codes) {
      expect(FORMAT_CODE_RE.test(c)).toBe(true);
      await insert(c);
    }
    for (const bad of ['', 'bo5', 'race5', 's2g6', 'tb', 'p24', 'drop table', 's1g4t3x5s;']) {
      expect(FORMAT_CODE_RE.test(bad)).toBe(false);
      await expect(insert(bad)).rejects.toThrow();
    }
    const count = (await pg.query<{ n: number }>('select count(*)::int as n from public.matches')).rows[0].n;
    expect(count).toBe(1 + codes.length);
  });
});
