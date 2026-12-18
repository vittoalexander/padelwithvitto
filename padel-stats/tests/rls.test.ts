// Row level security, tested against the real migration in Postgres (PGlite), not the UI.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const migration = readdirSync(new URL('../supabase/migrations/', import.meta.url)).sort().map((f) => read(`supabase/migrations/${f}`));

const ADMIN = '00000000-0000-4000-8000-00000000000a';
const COACH = '00000000-0000-4000-8000-00000000000c';
const COACH2 = '00000000-0000-4000-8000-00000000000d';
const PLAYER = '00000000-0000-4000-8000-0000000000e1';
const PLAYER2 = '00000000-0000-4000-8000-0000000000e2';
const SNEAKY = '00000000-0000-4000-8000-0000000000e3';

let pg: PGlite;
let ids: Record<string, string>;

async function as<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  await pg.exec(
    uid
      ? `set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`
      : `set role anon; select set_config('request.jwt.claim.sub', '', false);`,
  );
  try {
    return await fn();
  } finally {
    await pg.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}
const rows = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await pg.query<T>(sql, params)).rows;
const affected = async (sql: string, params: unknown[] = []) => (await pg.query(sql, params)).affectedRows ?? 0;

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(read('tests/sql/supabase-stub.sql'));
  for (const m of migration) await pg.exec(m);
  await pg.exec(read('supabase/seed.sql'));
  await pg.exec(`
    insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
      ('${ADMIN}', 'admin@example.com', '{"role":"admin"}', '{"full_name":"Admin"}'),
      ('${COACH}', 'coach@example.com', '{"role":"coach"}', '{"full_name":"Coach"}'),
      ('${COACH2}', 'coach2@example.com', '{"role":"coach"}', '{"full_name":"Coach Two"}'),
      ('${PLAYER}', 'andi@example.com', '{}', '{"full_name":"Andi"}'),
      ('${PLAYER2}', 'raka@example.com', '{}', '{"full_name":"Raka"}'),
      ('${SNEAKY}', 'sneaky@example.com', '{}', '{"full_name":"Sneaky","role":"admin"}');
    update public.players set profile_id = '${PLAYER}' where name = 'Andi';
    update public.players set profile_id = '${PLAYER2}' where name = 'Raka';
  `);
  const p = await rows<{ name: string; id: string }>('select name, id from public.players');
  const t = await rows<{ name: string; id: string }>('select name, id from public.teams');
  ids = Object.fromEntries([...p, ...t].map((r) => [r.name, r.id]));
});

const newMatchSql = (tagger: string) => `
  insert into public.matches (type, category, level, format, deuce_rule, source, tagger_id, team_a_id, team_b_id,
    a_left_id, a_right_id, b_left_id, b_right_id)
  values ('training', 'Training', 2, 'race4', 'golden', 'live', '${tagger}', '${ids['South Navy']}', '${ids['South Gold']}',
    '${ids.Bima}', '${ids.Dimas}', '${ids.Raka}', '${ids.Andi}') returning id`;

describe('sign-up roles', () => {
  it('new users are players; user-supplied metadata cannot make you admin', async () => {
    const r = await rows<{ id: string; role: string }>('select id, role from public.profiles order by id');
    const role = Object.fromEntries(r.map((x) => [x.id, x.role]));
    expect(role[ADMIN]).toBe('admin');
    expect(role[COACH]).toBe('coach');
    expect(role[PLAYER]).toBe('player');
    expect(role[SNEAKY]).toBe('player');
  });
});

describe('player: read only their own stats', () => {
  it('sees only their own points', async () => {
    const total = (await rows<{ n: number }>(`select count(*)::int n from public.points where player_id = '${ids.Andi}'`))[0].n;
    expect(total).toBeGreaterThan(20);
    await as(PLAYER, async () => {
      const r = await rows<{ player_id: string; n: number }>('select player_id, count(*)::int n from public.points group by player_id');
      expect(r).toEqual([{ player_id: ids.Andi, n: total }]);
    });
    await as(PLAYER2, async () => {
      const r = await rows<{ player_id: string }>('select distinct player_id from public.points');
      expect(r).toEqual([{ player_id: ids.Raka }]);
    });
  });

  it('cannot read other players, other profiles, or matches they did not play', async () => {
    await as(COACH, async () => {
      // Coach tags a match without Andi in it.
      await pg.query(`
        insert into public.matches (type, category, level, format, deuce_rule, source, tagger_id, team_a_id, team_b_id,
          a_left_id, a_right_id, b_left_id, b_right_id)
        values ('training', 'Training', 2, 'race4', 'golden', 'live', '${COACH}', '${ids['South Navy']}', '${ids['South Gold']}',
          '${ids.Bima}', '${ids.Dimas}', '${ids.Raka}', '${ids.Dimas}')`);
    });
    await as(PLAYER, async () => {
      expect(await rows('select name from public.players')).toEqual([{ name: 'Andi' }]);
      expect(await rows('select id from public.profiles')).toEqual([{ id: PLAYER }]);
      const m = await rows<{ n: number }>('select count(*)::int n from public.matches');
      expect(m[0].n).toBe(4); // the 4 demo matches Andi played, not the coach's new one
      const tp = await rows<{ player_id: string }>('select player_id from public.team_players');
      expect(tp).toEqual([{ player_id: ids.Andi }]);
    });
  });

  it('cannot write anything', async () => {
    await as(PLAYER, async () => {
      await expect(pg.query(newMatchSql(PLAYER))).rejects.toThrow(/row-level security/);
      expect(await affected(`update public.points set shot = 'smash'`)).toBe(0 + 0); // filtered rows: own points are not writable either
      expect(await affected(`delete from public.points`)).toBe(0);
      expect(await affected(`update public.players set profile_id = '${PLAYER}' where name = 'Raka'`)).toBe(0);
      await expect(pg.query(`insert into public.teams (name) values ('Hack')`)).rejects.toThrow(/row-level security/);
    });
  });

  it('cannot promote themselves', async () => {
    await as(PLAYER, async () => {
      await expect(pg.query(`update public.profiles set role = 'admin' where id = '${PLAYER}'`)).rejects.toThrow(/Only an admin/);
      expect(await affected(`update public.profiles set full_name = 'Andi P' where id = '${PLAYER}'`)).toBe(1);
    });
  });
});

describe('coach: create matches and tag', () => {
  it('reads everything', async () => {
    const total = (await rows<{ n: number }>('select count(*)::int n from public.points'))[0].n;
    await as(COACH, async () => {
      expect((await rows<{ n: number }>('select count(*)::int n from public.points'))[0].n).toBe(total);
      expect((await rows('select id from public.players')).length).toBe(4);
    });
  });

  it('creates a match as its tagger and tags points with upserts that never duplicate', async () => {
    await as(COACH, async () => {
      const [{ id }] = await rows<{ id: string }>(newMatchSql(COACH));
      const up = `insert into public.points (client_uuid, match_id, seq, set_no, game_no, player_id, team, outcome)
        values ($1, $2, 1, 1, 1, $3, 'A', 'winner')
        on conflict (client_uuid) do update set outcome = excluded.outcome, shot = 'smash'`;
      const pid = '11111111-1111-4111-8111-111111111111';
      await pg.query(up, [pid, id, ids.Bima]);
      await pg.query(up, [pid, id, ids.Bima]); // a retried sync
      expect(await rows(`select shot from public.points where match_id = '${id}'`)).toEqual([{ shot: 'smash' }]);
    });
  });

  it('cannot tag as someone else or touch matches they do not tag', async () => {
    await as(COACH, async () => {
      await expect(pg.query(newMatchSql(COACH2))).rejects.toThrow(/row-level security/);
      const seedMatch = (await rows<{ id: string }>(`select id from public.matches where tagger_id is null limit 1`))[0].id;
      expect(await affected(`update public.matches set notes = 'x' where id = '${seedMatch}'`)).toBe(0);
      await expect(
        pg.query(`insert into public.points (client_uuid, match_id, seq, set_no, game_no, player_id, team, outcome)
          values ('22222222-2222-4222-8222-222222222222', '${seedMatch}', 999, 1, 1, '${ids.Andi}', 'A', 'winner')`),
      ).rejects.toThrow(/row-level security/);
      expect(await affected(`delete from public.teams`)).toBe(0); // only admin deletes teams
      await expect(pg.query(`update public.profiles set role = 'admin' where id = '${COACH}'`)).rejects.toThrow(/Only an admin/);
    });
    await as(COACH2, async () => {
      expect(await affected(`update public.matches set notes = 'x' where tagger_id = '${COACH}'`)).toBe(0);
      expect(await affected(`delete from public.points where match_id in (select id from public.matches where tagger_id = '${COACH}')`)).toBe(0);
    });
  });
});

describe('admin: everything', () => {
  it('edits any match, any point and any role', async () => {
    await as(ADMIN, async () => {
      expect(await affected(`update public.matches set notes = 'checked' where tagger_id is null`)).toBe(4);
      expect(await affected(`update public.points set is_pressure = is_pressure where seq = 1`)).toBeGreaterThan(0);
      expect(await affected(`update public.profiles set role = 'coach' where id = '${PLAYER2}'`)).toBe(1);
      const [{ id }] = await rows<{ id: string }>(`insert into public.teams (name) values ('Temp') returning id`);
      expect(await affected(`delete from public.teams where id = '${id}'`)).toBe(1);
    });
  });
});

describe('anonymous visitors', () => {
  it('get nothing', async () => {
    await as(null, async () => {
      await expect(pg.query('select * from public.points')).rejects.toThrow(/permission denied/);
      await expect(pg.query('select * from public.matches')).rejects.toThrow(/permission denied/);
    });
  });
});

describe('hardening (Supabase advisors)', () => {
  it('role helpers are private and trigger functions cannot be called directly', async () => {
    await as(null, async () => {
      await expect(pg.query('select private.is_admin()')).rejects.toThrow(/permission denied/);
    });
    await as(PLAYER, async () => {
      await expect(pg.query('select public.is_admin()')).rejects.toThrow(/does not exist/);
      await expect(pg.query('select public.handle_new_user()')).rejects.toThrow(/permission denied/);
      await expect(pg.query('select public.touch_updated_at()')).rejects.toThrow(/permission denied/);
    });
  });

  it('sign-up still makes a profile when the inserting role has no EXECUTE right on the trigger', async () => {
    const id = '00000000-0000-4000-8000-0000000000f1';
    await pg.exec(`
      create role auth_sim nologin;
      grant usage on schema auth to auth_sim;
      grant insert on auth.users to auth_sim;
      set role auth_sim;
      insert into auth.users (id, email, raw_user_meta_data) values ('${id}', 'new@example.com', '{"full_name":"New Coach"}');
      reset role;
    `);
    expect(await rows(`select full_name, role from public.profiles where id = '${id}'`)).toEqual([{ full_name: 'New Coach', role: 'player' }]);
  });
});
