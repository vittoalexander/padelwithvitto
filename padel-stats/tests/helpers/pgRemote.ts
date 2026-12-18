// A sync remote backed by PGlite running the real migration and RLS, signed in as one user.
// It can be switched offline, or made to lose the response after the write was applied.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { KEY_COLS, type SyncTable } from '../../src/lib/db';
import { NetworkError, type RemoteAdapter, type RemoteReader } from '../../src/lib/sync';
import type { Profile } from '../../src/lib/types';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

export const COACH = '00000000-0000-4000-8000-00000000000c';
export const ADMIN = '00000000-0000-4000-8000-00000000000a';

export async function makeServer(withSeed = true): Promise<PGlite> {
  const pg = new PGlite();
  await pg.exec(read('tests/sql/supabase-stub.sql'));
  for (const f of readdirSync(new URL('../../supabase/migrations/', import.meta.url)).sort()) {
    await pg.exec(read(`supabase/migrations/${f}`));
  }
  if (withSeed) await pg.exec(read('supabase/seed.sql'));
  await pg.exec(`insert into auth.users (id, email, raw_app_meta_data) values
    ('${COACH}', 'coach@example.com', '{"role":"coach"}'),
    ('${ADMIN}', 'admin@example.com', '{"role":"admin"}')`);
  return pg;
}

const JSON_COLS = new Set(['server_order', 'server_changes']);

export interface TestRemote extends RemoteAdapter, RemoteReader {
  online: boolean;
  /** Apply the next write, then throw as if the response never arrived. */
  loseNextResponse: boolean;
  calls: number;
  gate: Promise<void> | null;
}

export function pgRemote(pg: PGlite, uid: string): TestRemote {
  async function asUser<T>(fn: () => Promise<T>): Promise<T> {
    await pg.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`);
    try {
      return await fn();
    } finally {
      await pg.exec('reset role');
    }
  }
  const r: TestRemote = {
    online: true,
    loseNextResponse: false,
    calls: 0,
    gate: null,
    async upsert(table: SyncTable, rows: Record<string, unknown>[]) {
      r.calls++;
      if (!r.online) throw new NetworkError('Failed to fetch');
      if (r.gate) await r.gate;
      const keys = KEY_COLS[table];
      const cols = Object.keys(rows[0]);
      const sets = cols.filter((c) => !keys.includes(c)).map((c) => `${c} = excluded.${c}`);
      const sql = `insert into public.${table} (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})
        on conflict (${keys.join(', ')}) do ${sets.length ? `update set ${sets.join(', ')}` : 'nothing'}`;
      await asUser(() =>
        pg.transaction(async (tx) => {
          for (const row of rows) {
            await tx.query(sql, cols.map((c) => (JSON_COLS.has(c) && row[c] != null ? JSON.stringify(row[c]) : row[c])));
          }
        }),
      );
      if (r.loseNextResponse) {
        r.loseNextResponse = false;
        throw new NetworkError('The network connection was lost');
      }
    },
    async remove(table: SyncTable, keys: Record<string, unknown>[]) {
      r.calls++;
      if (!r.online) throw new NetworkError('Failed to fetch');
      const kc = KEY_COLS[table];
      await asUser(async () => {
        for (const k of keys) {
          await pg.query(`delete from public.${table} where ${kc.map((c, i) => `${c} = $${i + 1}`).join(' and ')}`, kc.map((c) => k[c]));
        }
      });
    },
    async fetchAll(table) {
      if (!r.online) throw new NetworkError('Failed to fetch');
      return asUser(async () => (await pg.query<Record<string, unknown>>(`select * from public.${table}`)).rows.map(norm));
    },
    async fetchPointsSince(since: string) {
      if (!r.online) throw new NetworkError('Failed to fetch');
      return asUser(async () =>
        (await pg.query<Record<string, unknown>>(`select * from public.points where updated_at > $1 order by updated_at`, [since])).rows.map(norm),
      );
    },
    async fetchPointKeys(matchIds: string[]) {
      if (!r.online) throw new NetworkError('Failed to fetch');
      return asUser(
        async () =>
          (await pg.query<{ client_uuid: string; match_id: string }>('select client_uuid, match_id from public.points where match_id = any($1::uuid[])', [matchIds])).rows,
      );
    },
    async fetchProfiles() {
      return asUser(async () => (await pg.query<Record<string, unknown>>('select * from public.profiles')).rows.map(norm) as unknown as Profile[]);
    },
  };
  return r;
}

/** PGlite returns Date objects for timestamps; the app stores ISO strings. */
function norm<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) out[k] = v instanceof Date ? v.toISOString() : v;
  return out as T;
}
