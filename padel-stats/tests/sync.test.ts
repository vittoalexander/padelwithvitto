// Airplane-mode test: tag offline, reconnect, and the server ends up with exactly the
// points on the iPad. Uses IndexedDB (fake-indexeddb) and Postgres with RLS (PGlite).
import 'fake-indexeddb/auto';
import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PadelDB, db, setDb } from '../src/lib/db';
import { SyncEngine, pullAll } from '../src/lib/sync';
import * as repo from '../src/lib/repo';
import { uuid } from '../src/lib/ids';
import { derive } from '../src/lib/matchData';
import type { MatchRow, PointRow } from '../src/lib/types';
import type { Team } from '../src/lib/engine';
import { COACH, makeServer, pgRemote, type TestRemote } from './helpers/pgRemote';

let pg: PGlite;
let remote: TestRemote;
let engine: SyncEngine;
let ids: Record<string, string>;

beforeAll(async () => {
  pg = await makeServer();
  const p = (await pg.query<{ name: string; id: string }>('select name, id from public.players')).rows;
  const t = (await pg.query<{ name: string; id: string }>('select name, id from public.teams')).rows;
  ids = Object.fromEntries([...p, ...t].map((r) => [r.name, r.id]));
});

beforeEach(async () => {
  setDb(new PadelDB(`test-${uuid()}`));
  remote = pgRemote(pg, COACH);
  engine = new SyncEngine(remote, null, () => remote.online);
  await pullAll(remote); // roster comes down like on first sign-in
});

function newMatch(): MatchRow {
  return {
    id: uuid(), type: 'training', category: 'Training', level: 2, format: 'bo3', deuce_rule: 'golden', source: 'live',
    video_url: null, tagger_id: COACH, tagger_name: 'Coach', team_a_id: ids['South Navy'], team_b_id: ids['South Gold'],
    a_left_id: ids.Andi, a_right_id: ids.Bima, b_left_id: ids.Raka, b_right_id: ids.Dimas,
    server_order: [ids.Andi, ids.Raka, ids.Bima, ids.Dimas], server_changes: [], status: 'live', winner_team: null,
    score_summary: null, tournament: null, round: null, venue: null, court: null, indoor: null, outside_play: null,
    ball_brand: null, new_balls: null, court_speed: null, time_of_day: null, notes: null,
    started_at: new Date().toISOString(), ended_at: null, created_at: new Date().toISOString(),
  };
}

const slotPlayers = () => [ids.Andi, ids.Bima, ids.Raka, ids.Dimas];

function tag(m: MatchRow, list: PointRow[], i: number): PointRow[] {
  const pid = slotPlayers()[i % 4];
  const team: Team = pid === ids.Andi || pid === ids.Bima ? 'A' : 'B';
  const p: PointRow = {
    client_uuid: uuid(), match_id: m.id, seq: list.length + 1, set_no: 0, game_no: 0, player_id: pid, team,
    outcome: i % 3 === 0 ? 'error' : 'winner', shot: null, miss_dir: null, bounce_zone: null, miss_spot: null,
    server_id: null, score_before: null, score_after: null, is_pressure: false,
    created_at: new Date(Date.now() + i * 1000).toISOString(),
  };
  return [...list, p];
}

async function serverPoints(matchId: string) {
  return (await pg.query<PointRow>('select * from public.points where match_id = $1 order by seq', [matchId])).rows;
}

describe('offline tagging and sync', () => {
  it('airplane mode: 20 points tagged offline sync as exactly 20 rows, no duplicates', async () => {
    const m = newMatch();
    remote.online = false;
    await repo.createMatch(m);
    let list: PointRow[] = [];
    for (let i = 0; i < 20; i++) {
      list = tag(m, list, i);
      await repo.commitPoints(m.id, list);
      await engine.sync().catch(() => {}); // the app keeps trying while offline
    }
    expect(await db.points.where('match_id').equals(m.id).count()).toBe(20);
    expect((await serverPoints(m.id)).length).toBe(0);
    expect(engine.status.state).toBe('offline');

    remote.online = true;
    await engine.sync();
    const rows = await serverPoints(m.id);
    expect(rows.length).toBe(20);
    expect(new Set(rows.map((r) => r.client_uuid)).size).toBe(20);
    expect(rows.map((r) => r.client_uuid)).toEqual(list.map((p) => p.client_uuid));
    expect(await db.outbox.count()).toBe(0);

    // Syncing again changes nothing.
    await engine.sync();
    expect((await serverPoints(m.id)).length).toBe(20);
  });

  it('a lost response after the server saved the points does not duplicate them on retry', async () => {
    const m = newMatch();
    await repo.createMatch(m);
    let list: PointRow[] = [];
    remote.online = false;
    for (let i = 0; i < 8; i++) {
      list = tag(m, list, i);
      await repo.commitPoints(m.id, list);
    }
    remote.online = true;
    remote.loseNextResponse = true;
    await expect(engine.push()).rejects.toThrow(/lost/);
    expect(await db.outbox.count()).toBeGreaterThan(0);
    await engine.push();
    expect((await serverPoints(m.id)).length).toBe(8);
  });

  it('undo, redo and fixing a point offline: the server ends up exactly like the iPad', async () => {
    const m = newMatch();
    await repo.createMatch(m);
    let list: PointRow[] = [];
    for (let i = 0; i < 12; i++) {
      list = tag(m, list, i);
      await repo.commitPoints(m.id, list);
    }
    await engine.sync();
    remote.online = false;
    // Undo 3, redo 2 (same client UUIDs come back), then fix point 2's outcome.
    const undone = list.slice(9);
    list = list.slice(0, 9);
    await repo.commitPoints(m.id, list);
    list = [...list, undone[0], undone[1]];
    await repo.commitPoints(m.id, list);
    list = list.map((p) => (p.seq === 2 ? { ...p, outcome: p.outcome === 'winner' ? 'error' : 'winner' } : p));
    await repo.commitPoints(m.id, list);
    remote.online = true;
    await engine.sync();

    const local = (await db.points.where('match_id').equals(m.id).toArray()).sort((a, b) => a.seq - b.seq);
    const server = await serverPoints(m.id);
    const strip = (p: PointRow) => ({ ...p, created_at: new Date(p.created_at).toISOString(), updated_at: undefined });
    expect(server.length).toBe(11);
    expect(server.map(strip)).toEqual(local.map(strip));
    // The fixed point re-scored every later point the same way on both sides.
    const expected = derive(m, local).rows;
    expect(server.map((p) => p.score_after)).toEqual(expected.map((p) => p.score_after));
    const sm = (await pg.query<{ score_summary: string }>('select score_summary from public.matches where id = $1', [m.id])).rows[0];
    expect(sm.score_summary).toBe((await db.matches.get(m.id))!.score_summary);
  });

  it('a change made while a push is in flight is sent on the next push, not dropped', async () => {
    const m = newMatch();
    await repo.createMatch(m);
    let list = tag(m, [], 0);
    await repo.commitPoints(m.id, list);
    await engine.push(); // match + first point are on the server
    list = tag(m, list, 1);
    await repo.commitPoints(m.id, list);
    let release!: () => void;
    remote.gate = new Promise<void>((res) => (release = res));
    const inflight = engine.push();
    await new Promise((r) => setTimeout(r, 20));
    // Coach adds the shot while the first upload of point 2 is still on its way.
    list = list.map((p, i) => (i === 1 ? { ...p, shot: 'vibora' } : p));
    await repo.commitPoints(m.id, list);
    release();
    remote.gate = null;
    await inflight;
    await engine.push();
    const rows = await serverPoints(m.id);
    expect(rows.length).toBe(2);
    expect(rows[1].shot).toBe('vibora');
    expect(await db.outbox.count()).toBe(0);
  });

  it('pull brings the server copy down without overwriting unsent local changes', async () => {
    const m = newMatch();
    await repo.createMatch(m);
    let list: PointRow[] = [];
    for (let i = 0; i < 4; i++) list = tag(m, list, i);
    await repo.commitPoints(m.id, list);
    await engine.push();
    remote.online = false;
    list = list.map((p, i) => (i === 0 ? { ...p, shot: 'smash' } : p));
    await repo.commitPoints(m.id, list);
    remote.online = true;
    await pullAll(remote);
    expect((await db.points.get(list[0].client_uuid))!.shot).toBe('smash');
    await engine.sync();
    expect((await serverPoints(m.id))[0].shot).toBe('smash');
  });

  it('a point undone on the iPad disappears from a second device on its next pull', async () => {
    const ipad = db;
    const m = newMatch();
    await repo.createMatch(m);
    let list: PointRow[] = [];
    for (let i = 0; i < 5; i++) list = tag(m, list, i);
    await repo.commitPoints(m.id, list);
    await engine.sync();

    const laptop = new PadelDB(`test-${uuid()}`);
    setDb(laptop);
    await pullAll(remote);
    expect(await db.points.where('match_id').equals(m.id).count()).toBe(5);

    setDb(ipad);
    await repo.commitPoints(m.id, list.slice(0, 4)); // undo the 5th point
    await engine.sync();
    expect((await serverPoints(m.id)).length).toBe(4);

    setDb(laptop);
    await pullAll(remote);
    const left = (await db.points.where('match_id').equals(m.id).toArray()).map((p) => p.client_uuid).sort();
    expect(left).toEqual(list.slice(0, 4).map((p) => p.client_uuid).sort());
    setDb(ipad);
  });
});
