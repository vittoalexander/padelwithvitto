import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { KEY_COLS, type SyncTable } from './db';
import { NetworkError, type RemoteAdapter, type RemoteReader } from './sync';
import type { Profile } from './types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Where supabase-js keeps the sign-in on this device (localStorage). */
export const AUTH_STORAGE_KEY = 'padel-stats-auth';

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: { persistSession: true, autoRefreshToken: true, storageKey: AUTH_STORAGE_KEY },
      })
    : null;

export const supabaseUrl = url ?? null;

interface PgError {
  message: string;
  code?: string;
}

/** No error code means the request never got an answer from the database: treat as offline. */
function fail(error: PgError): never {
  if (!error.code) throw new NetworkError(error.message || 'Network error');
  throw new Error(`${error.message} (${error.code})`);
}

async function paged<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: PgError | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    let res: { data: T[] | null; error: PgError | null };
    try {
      res = await page(from, from + 999);
    } catch (e) {
      throw new NetworkError(e instanceof Error ? e.message : String(e));
    }
    if (res.error) fail(res.error);
    const rows = res.data ?? [];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

async function run(q: PromiseLike<{ error: PgError | null }>) {
  let res: { error: PgError | null };
  try {
    res = await q;
  } catch (e) {
    throw new NetworkError(e instanceof Error ? e.message : String(e));
  }
  if (res.error) fail(res.error);
}

export function supabaseRemote(sb: SupabaseClient): RemoteAdapter & RemoteReader {
  return {
    async upsert(table: SyncTable, rows) {
      await run(sb.from(table).upsert(rows, { onConflict: KEY_COLS[table].join(',') }));
    },
    async remove(table: SyncTable, keys) {
      const kc = KEY_COLS[table];
      if (kc.length === 1) {
        await run(sb.from(table).delete().in(kc[0], keys.map((k) => k[kc[0]] as string)));
        return;
      }
      for (const k of keys) await run(sb.from(table).delete().match(Object.fromEntries(kc.map((c) => [c, k[c]]))));
    },
    fetchAll(table) {
      return paged((from, to) => sb.from(table).select('*').range(from, to));
    },
    fetchPointsSince(since) {
      return paged((from, to) => sb.from('points').select('*').gt('updated_at', since).order('updated_at').order('client_uuid').range(from, to));
    },
    async fetchPointKeys(matchIds) {
      const out: { client_uuid: string; match_id: string }[] = [];
      // Small batches keep the request URL short.
      for (let i = 0; i < matchIds.length; i += 40) {
        const ids = matchIds.slice(i, i + 40);
        out.push(
          ...(await paged<{ client_uuid: string; match_id: string }>((from, to) =>
            sb.from('points').select('client_uuid,match_id').in('match_id', ids).order('client_uuid').range(from, to),
          )),
        );
      }
      return out;
    },
    fetchProfiles() {
      return paged<Profile>((from, to) => sb.from('profiles').select('*').range(from, to));
    },
  };
}
