// Offline-first sync. Every local write goes to IndexedDB and, in the same transaction,
// to an outbox. The engine pushes the outbox in order when online. Rows carry client-made
// UUIDs and every push is an upsert on that key, so a retried push can never duplicate a row.
import type { IndexableType } from 'dexie';
import { db, KEY_COLS, rowKey, getMeta, setMeta, type OutboxOp, type SyncTable } from './db';
import { MATCH_COLUMNS, POINT_COLUMNS, type Profile } from './types';

export interface RemoteAdapter {
  upsert(table: SyncTable, rows: Record<string, unknown>[]): Promise<void>;
  remove(table: SyncTable, keys: Record<string, unknown>[]): Promise<void>;
}

export interface RemoteReader {
  fetchAll(table: Exclude<SyncTable, 'points'>): Promise<Record<string, unknown>[]>;
  fetchPointsSince(since: string): Promise<Record<string, unknown>[]>;
  /** Keys of every point the user may read in these matches (finds points deleted on another device). */
  fetchPointKeys(matchIds: string[]): Promise<{ client_uuid: string; match_id: string }[]>;
  fetchProfiles(): Promise<Profile[]>;
}

/** Thrown for failures where the request may not have reached the server. */
export class NetworkError extends Error {}

const COLUMNS: Record<SyncTable, string[]> = {
  teams: ['id', 'name', 'roster_limit', 'created_at'],
  players: ['id', 'name', 'profile_id', 'hand', 'preferred_side', 'goals', 'created_at'],
  team_players: ['team_id', 'player_id', 'created_at'],
  matches: MATCH_COLUMNS as string[],
  points: POINT_COLUMNS as string[],
};

// Columns the server keeps NOT NULL: a row made before the column existed sends this instead.
const DEFAULTS: Partial<Record<SyncTable, Record<string, unknown>>> = { players: { goals: [] } };

function pick(table: SyncTable, row: Record<string, unknown>, op: 'upsert' | 'delete') {
  const cols = op === 'delete' ? KEY_COLS[table] : COLUMNS[table];
  const out: Record<string, unknown> = {};
  for (const c of cols) out[c] = row[c] === undefined || row[c] === null ? (op === 'upsert' ? DEFAULTS[table]?.[c] ?? null : null) : row[c];
  return out;
}

let kick: () => void = () => {};
/** The running sync engine registers itself here, so writes trigger a push. */
export function onLocalChange(fn: () => void) {
  kick = fn;
}
export function notifyLocalChange() {
  kick();
}

/** Queue a change. Call inside a Dexie transaction that includes db.outbox. */
export async function enqueue(table: SyncTable, op: 'upsert' | 'delete', row: Record<string, unknown>) {
  const key = rowKey(table, row);
  const clean = pick(table, row, op);
  if (op === 'upsert') {
    const last = await db.outbox.where('[table+key]').equals([table, key]).last();
    if (last && last.op === 'upsert') {
      await db.outbox.update(last.id!, { row: clean, rev: last.rev + 1 });
      return;
    }
  }
  await db.outbox.add({ table, op, key, row: clean, rev: 1, created_at: Date.now(), tries: 0, last_error: null });
}

export type SyncState = 'disabled' | 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncStatus {
  state: SyncState;
  lastError: string | null;
  lastSyncAt: number | null;
}

const BACKOFF = [2000, 5000, 15000, 30000, 60000];

export class SyncEngine {
  status: SyncStatus = { state: 'idle', lastError: null, lastSyncAt: null };
  private listeners = new Set<(s: SyncStatus) => void>();
  private running: Promise<number> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private interval: ReturnType<typeof setInterval> | null = null;
  private failures = 0;
  private onOnline = () => this.schedule(0);
  private onOffline = () => this.setStatus({ state: 'offline' });

  constructor(
    private remote: RemoteAdapter,
    private reader: RemoteReader | null = null,
    private isOnline: () => boolean = () => (typeof navigator === 'undefined' ? true : navigator.onLine),
  ) {}

  subscribe(fn: (s: SyncStatus) => void) {
    this.listeners.add(fn);
    fn(this.status);
    return () => this.listeners.delete(fn);
  }

  private setStatus(p: Partial<SyncStatus>) {
    this.status = { ...this.status, ...p };
    this.listeners.forEach((l) => l(this.status));
  }

  start() {
    onLocalChange(() => this.schedule(250));
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.onOnline);
      window.addEventListener('offline', this.onOffline);
    }
    this.interval = setInterval(() => this.schedule(0), 20000);
    this.schedule(0);
  }

  stop() {
    onLocalChange(() => {});
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.onOnline);
      window.removeEventListener('offline', this.onOffline);
    }
    if (this.interval) clearInterval(this.interval);
    if (this.timer) clearTimeout(this.timer);
  }

  schedule(delay: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.sync().catch(() => {});
    }, delay);
  }

  /** Push, then pull. Safe to call any time; concurrent calls share one run. */
  async sync(): Promise<number> {
    if (this.running) return this.running;
    if (!this.isOnline()) {
      this.setStatus({ state: 'offline' });
      return 0;
    }
    this.running = (async () => {
      this.setStatus({ state: 'syncing' });
      try {
        const n = await this.push();
        if (this.reader) await pullAll(this.reader);
        this.failures = 0;
        this.setStatus({ state: 'idle', lastError: null, lastSyncAt: Date.now() });
        return n;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.setStatus({ state: e instanceof NetworkError || !this.isOnline() ? 'offline' : 'error', lastError: msg });
        const wait = BACKOFF[Math.min(this.failures, BACKOFF.length - 1)];
        this.failures++;
        this.schedule(wait);
        throw e;
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }

  /** Sends the whole outbox, in order, in batches. Returns how many changes were sent. */
  async push(): Promise<number> {
    let sent = 0;
    for (;;) {
      const ops = await db.outbox.orderBy('id').limit(400).toArray();
      if (!ops.length) return sent;
      const first = ops[0];
      const batch: OutboxOp[] = [];
      for (const op of ops) {
        if (op.table !== first.table || op.op !== first.op || batch.length >= 200) break;
        batch.push(op);
      }
      const byKey = new Map<string, OutboxOp>();
      for (const op of batch) byKey.set(op.key, op);
      const rows = [...byKey.values()].map((o) => o.row);
      try {
        if (first.op === 'upsert') await this.remote.upsert(first.table, rows);
        else await this.remote.remove(first.table, rows);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        await db.outbox
          .where('id')
          .anyOf(batch.map((b) => b.id!))
          .modify((o) => {
            o.tries = (o.tries ?? 0) + 1;
            o.last_error = msg;
          });
        throw e;
      }
      await db.transaction('rw', db.outbox, async () => {
        for (const op of batch) {
          const cur = await db.outbox.get(op.id!);
          if (cur && cur.rev === op.rev) await db.outbox.delete(op.id!);
        }
      });
      sent += batch.length;
    }
  }
}

/** Pulls what this user may read (RLS decides). Rows with unsent local changes are kept. */
export async function pullAll(reader: RemoteReader) {
  const tables: Exclude<SyncTable, 'points'>[] = ['teams', 'players', 'team_players', 'matches'];
  const fetched: Partial<Record<SyncTable, Record<string, unknown>[]>> = {};
  for (const t of tables) fetched[t] = await reader.fetchAll(t);
  const since = await getMeta<string>('points_pulled_at', '1970-01-01T00:00:00Z');
  // Overlap by two minutes: a row committed late with a slightly older timestamp is still picked up.
  const pts = await reader.fetchPointsSince(new Date(Date.parse(since) - 120_000).toISOString());
  // A match whose row changed on the server may have lost points (undo or delete on another device):
  // fetch the keys of its points and drop local copies that are gone.
  const localMatches = new Map((await db.matches.toArray()).map((m) => [m.id, m.updated_at]));
  const changed = fetched.matches!
    .filter((r) => {
      const local = localMatches.get(r.id as string);
      return local !== undefined && local !== r.updated_at;
    })
    .map((r) => r.id as string);
  const liveKeys = changed.length ? await reader.fetchPointKeys(changed) : [];
  let profiles: Profile[] = [];
  try {
    profiles = await reader.fetchProfiles();
  } catch {
    /* profiles are only names for display */
  }
  await db.transaction('rw', [db.teams, db.players, db.team_players, db.matches, db.points, db.profiles, db.meta, db.outbox], async () => {
    // Read the outbox inside the transaction, so a change made during the fetch is never overwritten.
    const pending = new Set((await db.outbox.toArray()).map((o) => `${o.table}|${o.key}`));
    for (const t of tables) {
      const rows = fetched[t]!;
      const table = db.table(t);
      const remoteKeys = new Set(rows.map((r) => rowKey(t, r)));
      const local = await table.toArray();
      for (const l of local) {
        const k = rowKey(t, l);
        if (!remoteKeys.has(k) && !pending.has(`${t}|${k}`) && (l as { updated_at?: string }).updated_at) {
          // Only rows that came from the server have updated_at, so local-only rows stay.
          const row = l as Record<string, unknown>;
          await table.delete((KEY_COLS[t].length > 1 ? KEY_COLS[t].map((c) => row[c]) : row[KEY_COLS[t][0]]) as IndexableType);
          if (t === 'matches') await db.points.where('match_id').equals((l as { id: string }).id).delete();
        }
      }
      const keep = rows.filter((r) => !pending.has(`${t}|${rowKey(t, r)}`));
      if (keep.length) await table.bulkPut(keep);
    }
    const keepPts = pts.filter((r) => !pending.has(`points|${rowKey('points', r)}`));
    if (keepPts.length) await db.points.bulkPut(keepPts as never[]);
    if (changed.length) {
      const alive = new Set(liveKeys.map((k) => k.client_uuid));
      const gone = await db.points
        .where('match_id')
        .anyOf(changed)
        .filter((p) => !alive.has(p.client_uuid) && !pending.has(`points|${p.client_uuid}`))
        .primaryKeys();
      if (gone.length) await db.points.bulkDelete(gone);
    }
    const maxTs = pts.reduce((m, r) => ((r.updated_at as string) > m ? (r.updated_at as string) : m), since);
    await setMeta('points_pulled_at', maxTs);
    if (profiles.length) await db.profiles.bulkPut(profiles);
  });
}

export async function pendingCount(): Promise<number> {
  return db.outbox.count();
}
