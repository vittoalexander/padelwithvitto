import { finalScoreText, replay, scoreText, type EngineConfig, type ReplayResult, type Team } from './engine';
import type { MatchRow, PointRow } from './types';

export type EngineFields = Pick<
  MatchRow,
  'format' | 'deuce_rule' | 'a_left_id' | 'a_right_id' | 'b_left_id' | 'b_right_id' | 'server_order' | 'server_changes'
> & Partial<Pick<MatchRow, 'status'>>;

export function engineConfigOf(m: EngineFields): EngineConfig {
  return {
    format: m.format,
    deuceRule: m.deuce_rule,
    slots: { A: [m.a_left_id, m.a_right_id], B: [m.b_left_id, m.b_right_id] },
    serverOrder: m.server_order,
    serverChanges: m.server_changes ?? [],
    // A finished timed match ends on the games won so far.
    closed: m.status === 'finished',
  };
}

export const ENGINE_FIELDS: (keyof MatchRow)[] = [
  'format', 'deuce_rule', 'a_left_id', 'a_right_id', 'b_left_id', 'b_right_id', 'server_order', 'server_changes', 'status',
];

export function sortPoints(pts: PointRow[]): PointRow[] {
  return [...pts].sort((a, b) => a.seq - b.seq || a.created_at.localeCompare(b.created_at));
}

/** Recomputes every derived column (seq, set, game, server, scores, pressure) from the tags. */
export function derive(match: EngineFields, pts: PointRow[]): { rows: PointRow[]; result: ReplayResult } {
  const sorted = sortPoints(pts);
  const result = replay(engineConfigOf(match), sorted);
  const rows = sorted.map((p, i) => {
    const c = result.contexts[i];
    return {
      ...p,
      seq: i + 1,
      set_no: c.setNo,
      game_no: c.gameNo,
      server_id: c.serverId,
      score_before: c.scoreBefore,
      score_after: result.after[i],
      is_pressure: c.isPressure,
    };
  });
  return { rows, result };
}

const CMP: (keyof PointRow)[] = [
  'match_id', 'seq', 'set_no', 'game_no', 'player_id', 'team', 'outcome', 'shot', 'miss_dir', 'bounce_zone',
  'miss_spot', 'server_id', 'score_before', 'score_after', 'is_pressure', 'created_at',
];

export function samePoint(a: PointRow, b: PointRow): boolean {
  return CMP.every((f) => (a[f] ?? null) === (b[f] ?? null));
}

export function matchSummary(result: ReplayResult): { score_summary: string; winner_team: Team | null } {
  return {
    score_summary: result.final.finished ? finalScoreText(result.final) : scoreText(result.final),
    winner_team: result.final.winner,
  };
}

/** The describing steps every point needs; a step is listed while its answer is still missing. */
export type DetailStep = 'shot' | 'bounce' | 'dir' | 'spot';

/**
 * The next detail a point still needs: the shot, then for a winner the first-bounce quadrant, for an
 * unforced error the miss direction and then the court spot. Null once the point is fully described.
 */
export function missingDetail(p: Pick<PointRow, 'outcome' | 'shot' | 'bounce_zone' | 'miss_dir' | 'miss_spot'> | undefined): DetailStep | null {
  if (!p) return null;
  if (!p.shot) return 'shot';
  if (p.outcome === 'winner') return p.bounce_zone ? null : 'bounce';
  if (!p.miss_dir) return 'dir';
  return p.miss_spot ? null : 'spot';
}

export function playerIdsOf(m: MatchRow): string[] {
  return [m.a_left_id, m.a_right_id, m.b_left_id, m.b_right_id];
}

export function teamOfPlayer(m: MatchRow, playerId: string | null): Team | null {
  if (!playerId) return null;
  if (playerId === m.a_left_id || playerId === m.a_right_id) return 'A';
  if (playerId === m.b_left_id || playerId === m.b_right_id) return 'B';
  return null;
}

export function matchDate(m: MatchRow): string {
  return m.started_at ?? m.created_at;
}
