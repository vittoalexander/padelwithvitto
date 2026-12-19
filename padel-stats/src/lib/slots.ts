import { formatInfo, type Team } from './engine';
import type { MatchRow } from './types';

export type Side = 'left' | 'right';

/** One of the four court places of a match: team plus side. */
export interface Slot {
  id: string;
  team: Team;
  side: Side;
  /** "A-left", "B-right", ... */
  key: string;
  color: string;
  /** Right-side players get dashed lines on charts, so colour is never the only clue. */
  dashed: boolean;
}

/** Team colours (Navy Pro): Team A navy, Team B gold. */
export const TEAM_COLOR: Record<Team, string> = { A: '#1F3864', B: '#BF9000' };

/**
 * Player colours by court place, in team families: the left player wears the team colour.
 * Checked with the dataviz palette validator on white (all pairs): colour-blind separation
 * passes (worst ΔE 16.8, the two golds), normal vision passes (worst 17.7). Navy is darker than
 * the validator's band, but it is the brand colour, and every line also carries a direct label.
 */
export const SLOT_COLOR: Record<string, string> = {
  'A-left': '#1F3864',
  'A-right': '#4F81BD',
  'B-left': '#BF9000',
  'B-right': '#7F6000',
};

export function slotsOf(match: Pick<MatchRow, 'a_left_id' | 'a_right_id' | 'b_left_id' | 'b_right_id'>): Slot[] {
  const mk = (id: string, team: Team, side: Side): Slot => {
    const key = `${team}-${side}`;
    return { id, team, side, key, color: SLOT_COLOR[key], dashed: side === 'right' };
  };
  return [mk(match.a_left_id, 'A', 'left'), mk(match.a_right_id, 'A', 'right'), mk(match.b_left_id, 'B', 'left'), mk(match.b_right_id, 'B', 'right')];
}

/** "Set 2", "Super TB" (third set of a best-of-3 with a super tiebreak) or "Race". */
export function setName(match: Pick<MatchRow, 'format'>, setNo: number): string {
  const f = formatInfo(match.format);
  if (f.race) return 'Race';
  if (f.superTiebreak && setNo === 3) return 'Super TB';
  return `Set ${setNo}`;
}
