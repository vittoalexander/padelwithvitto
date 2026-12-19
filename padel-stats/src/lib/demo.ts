import { db } from './db';
import type { MatchRow, PlayerRow, PointRow, TeamPlayerRow, TeamRow } from './types';

/** Local mode only: loads the seeded demo (2 teams, 4 players, 4 matches) onto this device. Never synced. */
export async function loadDemoData() {
  const d = (await import('../demo/demoData.json')).default as unknown as {
    teams: TeamRow[];
    players: PlayerRow[];
    team_players: TeamPlayerRow[];
    matches: MatchRow[];
    points: PointRow[];
  };
  await db.transaction('rw', [db.teams, db.players, db.team_players, db.matches, db.points], async () => {
    await db.teams.bulkPut(d.teams);
    await db.players.bulkPut(d.players);
    await db.team_players.bulkPut(d.team_players);
    await db.matches.bulkPut(d.matches);
    await db.points.bulkPut(d.points);
  });
  return d.matches.length;
}
