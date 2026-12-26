import Dexie, { type Table } from 'dexie';
import type { MatchRow, PlayerRow, PointRow, Profile, TeamPlayerRow, TeamRow } from './types';

export type SyncTable = 'teams' | 'players' | 'team_players' | 'matches' | 'points';

export interface OutboxOp {
  id?: number;
  table: SyncTable;
  op: 'upsert' | 'delete';
  key: string;
  row: Record<string, unknown>;
  /** Bumped when a later upsert of the same row is merged in; a push only clears the rev it sent. */
  rev: number;
  created_at: number;
  tries?: number;
  last_error?: string | null;
}

export interface MetaRow {
  key: string;
  value: unknown;
}

export class PadelDB extends Dexie {
  teams!: Table<TeamRow, string>;
  players!: Table<PlayerRow, string>;
  team_players!: Table<TeamPlayerRow, [string, string]>;
  matches!: Table<MatchRow, string>;
  points!: Table<PointRow, string>;
  profiles!: Table<Profile, string>;
  outbox!: Table<OutboxOp, number>;
  meta!: Table<MetaRow, string>;

  constructor(name = 'padel-stats') {
    super(name);
    this.version(1).stores({
      teams: 'id, name',
      players: 'id, name, profile_id',
      team_players: '[team_id+player_id], team_id, player_id',
      matches: 'id, created_at, status, type, category, level',
      points: 'client_uuid, match_id, [match_id+seq], player_id',
      profiles: 'id',
      outbox: '++id, [table+key]',
      meta: 'key',
    });
  }
}

export let db = new PadelDB();

/** Tests swap in a fresh database. */
export function setDb(next: PadelDB) {
  db = next;
}

export const KEY_COLS: Record<SyncTable, string[]> = {
  teams: ['id'],
  players: ['id'],
  team_players: ['team_id', 'player_id'],
  matches: ['id'],
  points: ['client_uuid'],
};

export function rowKey(table: SyncTable, row: Record<string, unknown>): string {
  return KEY_COLS[table].map((c) => String(row[c])).join(':');
}

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const r = await db.meta.get(key);
  return (r?.value as T) ?? fallback;
}

export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value });
}
