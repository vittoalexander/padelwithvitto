// Every write goes through here: IndexedDB first, outbox in the same transaction, then a sync kick.
import { db } from './db';
import { enqueue, notifyLocalChange } from './sync';
import { derive, ENGINE_FIELDS, matchSummary, samePoint } from './matchData';
import type { MatchRow, PlayerRow, PointRow, TeamRow } from './types';
import { nowIso } from './ids';

let chain: Promise<unknown> = Promise.resolve();
/** Writes run one at a time, in the order they were asked for. */
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.catch(() => undefined);
  return run;
}

/** Resolves once every queued write has finished. */
export function flushWrites(): Promise<void> {
  return serial(async () => undefined);
}

export function saveTeam(t: TeamRow) {
  return serial(async () => {
    await db.transaction('rw', db.teams, db.outbox, async () => {
      await db.teams.put(t);
      await enqueue('teams', 'upsert', t as never);
    });
    notifyLocalChange();
  });
}

export function savePlayer(p: PlayerRow) {
  return serial(async () => {
    await db.transaction('rw', db.players, db.outbox, async () => {
      await db.players.put(p);
      await enqueue('players', 'upsert', p as never);
    });
    notifyLocalChange();
  });
}

/** Thrown when a team already has as many players as its roster limit allows. */
export class RosterFullError extends Error {}

export function addToTeam(teamId: string, playerId: string) {
  return serial(async () => {
    await db.transaction('rw', db.team_players, db.teams, db.outbox, async () => {
      const row = { team_id: teamId, player_id: playerId, created_at: nowIso() };
      if (await db.team_players.get([teamId, playerId])) return;
      const team = await db.teams.get(teamId);
      const count = await db.team_players.where('team_id').equals(teamId).count();
      if (team?.roster_limit && count >= team.roster_limit) {
        throw new RosterFullError(`${team.name} is full: ${count} of ${team.roster_limit} players. Raise the limit in the team settings first.`);
      }
      await db.team_players.put(row);
      await enqueue('team_players', 'upsert', row);
    });
    notifyLocalChange();
  });
}

export function removeFromTeam(teamId: string, playerId: string) {
  return serial(async () => {
    await db.transaction('rw', db.team_players, db.outbox, async () => {
      await db.team_players.delete([teamId, playerId]);
      await enqueue('team_players', 'delete', { team_id: teamId, player_id: playerId });
    });
    notifyLocalChange();
  });
}

export function createMatch(m: MatchRow) {
  return serial(async () => {
    await db.transaction('rw', db.matches, db.outbox, async () => {
      await db.matches.put(m);
      await enqueue('matches', 'upsert', m as never);
    });
    notifyLocalChange();
  });
}

async function applyPoints(match: MatchRow, next: PointRow[]) {
  const { rows, result } = derive(match, next);
  const existing = await db.points.where('match_id').equals(match.id).toArray();
  const byId = new Map(existing.map((p) => [p.client_uuid, p]));
  const keep = new Set(rows.map((r) => r.client_uuid));
  for (const old of existing) {
    if (!keep.has(old.client_uuid)) {
      await db.points.delete(old.client_uuid);
      await enqueue('points', 'delete', old as never);
    }
  }
  const changed = rows.filter((r) => {
    const o = byId.get(r.client_uuid);
    return !o || !samePoint(o, r);
  });
  if (changed.length) await db.points.bulkPut(changed);
  for (const r of changed) await enqueue('points', 'upsert', r as never);
  return { rows, result, changed: changed.length };
}

/**
 * Saves the full point list of a match. Derived columns are recomputed, only changed rows
 * are written and queued, and removed points are deleted (locally and on the server).
 */
export function commitPoints(matchId: string, next: PointRow[]) {
  return serial(async () => {
    const out = await db.transaction('rw', db.matches, db.points, db.outbox, async () => {
      const match = await db.matches.get(matchId);
      if (!match) throw new Error('Match not found on this device');
      const { rows, result } = await applyPoints(match, next);
      const sum = matchSummary(result);
      if (sum.score_summary !== match.score_summary || sum.winner_team !== match.winner_team) {
        const m2 = { ...match, ...sum };
        await db.matches.put(m2);
        await enqueue('matches', 'upsert', m2 as never);
      }
      return rows;
    });
    notifyLocalChange();
    return out;
  });
}

export function updateMatch(id: string, patch: Partial<MatchRow>) {
  return serial(async () => {
    const out = await db.transaction('rw', db.matches, db.points, db.outbox, async () => {
      const m = await db.matches.get(id);
      if (!m) throw new Error('Match not found on this device');
      let next: MatchRow = { ...m, ...patch };
      if (ENGINE_FIELDS.some((k) => k in patch)) {
        const pts = await db.points.where('match_id').equals(id).toArray();
        const { result } = await applyPoints(next, pts);
        next = { ...next, ...matchSummary(result) };
      }
      await db.matches.put(next);
      await enqueue('matches', 'upsert', next as never);
      return next;
    });
    notifyLocalChange();
    return out;
  });
}

export function deleteMatch(id: string) {
  return serial(async () => {
    await db.transaction('rw', db.matches, db.points, db.outbox, async () => {
      await db.points.where('match_id').equals(id).delete();
      await db.matches.delete(id);
      // The server deletes the match's points with it (on delete cascade).
      await enqueue('matches', 'delete', { id });
    });
    notifyLocalChange();
  });
}

export async function loadPoints(matchId: string): Promise<PointRow[]> {
  const pts = await db.points.where('match_id').equals(matchId).toArray();
  return pts.sort((a, b) => a.seq - b.seq);
}
