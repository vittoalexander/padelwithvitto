import type { DeuceRule, FormatId, Order4, ServerChange, Team, Outcome } from './engine';

export type Role = 'admin' | 'coach' | 'player';

export interface Profile {
  id: string;
  full_name: string | null;
  role: Role;
  created_at?: string;
  updated_at?: string;
}

export interface TeamRow {
  id: string;
  name: string;
  /** Most players the team may have; null = no limit. */
  roster_limit?: number | null;
  created_at: string;
  updated_at?: string;
}

export type GoalMetric = 'pm_set' | 'ue_set' | 'w_set' | 'pressure_pm';

/** A target a coach sets for a player, measured over their last 5 sets (or 5 matches). */
export interface Goal {
  id: string;
  metric: GoalMetric;
  target: number;
  note?: string | null;
  created_at: string;
}

export interface PlayerRow {
  id: string;
  name: string;
  profile_id: string | null;
  hand: 'R' | 'L' | null;
  preferred_side: 'left' | 'right' | null;
  /** Goals set by a coach (stored as a JSON list on the player). */
  goals?: Goal[];
  created_at: string;
  updated_at?: string;
}

export interface TeamPlayerRow {
  team_id: string;
  player_id: string;
  created_at: string;
  updated_at?: string;
}

export type MatchType = 'training' | 'tournament' | 'league' | 'social';
export type Category = 'Pro' | 'Open' | 'Gold' | 'Silver' | 'Bronze' | 'Training';
export type Source = 'live' | 'own_video' | 'youtube';
export type MatchStatus = 'setup' | 'live' | 'finished';

export interface MatchRow {
  id: string;
  type: MatchType;
  category: Category;
  level: number;
  format: FormatId;
  deuce_rule: DeuceRule;
  source: Source;
  video_url: string | null;
  tagger_id: string | null;
  tagger_name: string | null;
  team_a_id: string;
  team_b_id: string;
  a_left_id: string;
  a_right_id: string;
  b_left_id: string;
  b_right_id: string;
  server_order: Order4 | null;
  server_changes: ServerChange[];
  status: MatchStatus;
  winner_team: Team | null;
  score_summary: string | null;
  tournament: string | null;
  round: string | null;
  venue: string | null;
  court: string | null;
  indoor: boolean | null;
  outside_play: string | null;
  ball_brand: string | null;
  new_balls: boolean | null;
  court_speed: 'slow' | 'medium' | 'fast' | null;
  time_of_day: 'morning' | 'afternoon' | 'evening' | 'night' | null;
  notes: string | null;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  updated_at?: string;
}

export interface PointRow {
  client_uuid: string;
  match_id: string;
  seq: number;
  set_no: number;
  game_no: number;
  player_id: string;
  team: Team;
  outcome: Outcome;
  shot: string | null;
  miss_dir: string | null;
  bounce_zone: string | null;
  miss_spot: string | null;
  server_id: string | null;
  score_before: string | null;
  score_after: string | null;
  is_pressure: boolean;
  created_at: string;
  updated_at?: string;
}

export const MATCH_COLUMNS: (keyof MatchRow)[] = [
  'id', 'type', 'category', 'level', 'format', 'deuce_rule', 'source', 'video_url', 'tagger_id', 'tagger_name',
  'team_a_id', 'team_b_id', 'a_left_id', 'a_right_id', 'b_left_id', 'b_right_id', 'server_order', 'server_changes',
  'status', 'winner_team', 'score_summary', 'tournament', 'round', 'venue', 'court', 'indoor', 'outside_play',
  'ball_brand', 'new_balls', 'court_speed', 'time_of_day', 'notes', 'started_at', 'ended_at', 'created_at',
];

export const POINT_COLUMNS: (keyof PointRow)[] = [
  'client_uuid', 'match_id', 'seq', 'set_no', 'game_no', 'player_id', 'team', 'outcome', 'shot', 'miss_dir',
  'bounce_zone', 'miss_spot', 'server_id', 'score_before', 'score_after', 'is_pressure', 'created_at',
];
