// Padel scoring engine. Pure functions, no I/O, so every rule is unit-testable.
// State is always rebuilt by replaying the point list from the start: undo/redo and
// "fix a point" can never leave the score out of step with the points.

export type Team = 'A' | 'B';
export type Outcome = 'winner' | 'error';
export type FormatId = 'bo3' | 'bo3_stb' | 'race4' | 'race6' | 'race8' | 'race9';
export type DeuceRule = 'advantage' | 'star' | 'silver' | 'golden';
/** A server slot: a player id, or null while that team's first server is not known yet. */
export type ServerSlot = string | null;
/** Servers 1-4. Server 2 and 4 can stay null until the other team serves its first game. */
export type Order4 = [ServerSlot, ServerSlot, ServerSlot, ServerSlot];
export type GameMode = 'game' | 'tiebreak' | 'super';

export interface FormatInfo {
  id: FormatId;
  label: string;
  short: string;
  race?: number;
  superTiebreak?: boolean;
}

export const FORMATS: FormatInfo[] = [
  { id: 'bo3', label: 'Best of 3 full sets', short: 'Best of 3' },
  { id: 'bo3_stb', label: 'Best of 3, super tiebreak to 10', short: 'Bo3 + super TB', superTiebreak: true },
  { id: 'race4', label: 'Race to 4 games', short: 'Race to 4', race: 4 },
  { id: 'race6', label: 'Race to 6 games', short: 'Race to 6', race: 6 },
  { id: 'race8', label: 'Race to 8 games', short: 'Race to 8', race: 8 },
  { id: 'race9', label: 'Race to 9 games', short: 'Race to 9', race: 9 },
];

export interface DeuceInfo {
  id: DeuceRule;
  label: string;
  /** Deuce number (1st, 2nd, 3rd...) at which the next point decides the game. */
  decidingAt: number;
  hint: string;
}

export const DEUCE_RULES: DeuceInfo[] = [
  { id: 'advantage', label: 'Advantage', decidingAt: Infinity, hint: 'Win by two after deuce, no limit' },
  { id: 'star', label: 'Star point', decidingAt: 3, hint: 'Two advantages, then a deciding point at the 3rd deuce' },
  { id: 'silver', label: 'Silver point', decidingAt: 2, hint: 'One advantage, then a deciding point at the 2nd deuce' },
  { id: 'golden', label: 'Golden point', decidingAt: 1, hint: 'No advantage: deciding point at the 1st deuce' },
];

export const formatInfo = (id: FormatId): FormatInfo => FORMATS.find((f) => f.id === id) ?? FORMATS[0];
export const deuceInfo = (id: DeuceRule): DeuceInfo => DEUCE_RULES.find((d) => d.id === id) ?? DEUCE_RULES[0];

export interface ServerChange {
  /** Overall game index (0-based, a tiebreak counts as one game) from which `order` applies. */
  gameIndex: number;
  /** order[0] serves game `gameIndex`, order[1] the next game, and so on. */
  order: Order4;
}

export interface EngineConfig {
  format: FormatId;
  deuceRule: DeuceRule;
  /** [left, right] player ids for each team. */
  slots: { A: [string, string]; B: [string, string] };
  /** Servers 1-4. Null until the coach picks server 1; servers 2 and 4 stay null until picked. */
  serverOrder: Order4 | null;
  serverChanges?: ServerChange[];
}

export interface SetResult {
  A: number;
  B: number;
  /** Tiebreak points, when the set went to a tiebreak (or is a super tiebreak). */
  tbA?: number;
  tbB?: number;
  super?: boolean;
  winner: Team;
}

export interface MatchState {
  sets: SetResult[];
  setsWon: Record<Team, number>;
  setNo: number;
  games: Record<Team, number>;
  /** Points in the current game, or tiebreak points in a tiebreak. */
  points: Record<Team, number>;
  /** How many times the current game has reached deuce. */
  deuceCount: number;
  mode: GameMode;
  /** Overall game index, 0-based. A tiebreak or super tiebreak counts as one game. */
  gameIndex: number;
  /** Points already played in the current game or tiebreak. */
  pointInGame: number;
  finished: boolean;
  winner: Team | null;
}

export const other = (t: Team): Team => (t === 'A' ? 'B' : 'A');

export function initialState(): MatchState {
  return {
    sets: [],
    setsWon: { A: 0, B: 0 },
    setNo: 1,
    games: { A: 0, B: 0 },
    points: { A: 0, B: 0 },
    deuceCount: 0,
    mode: 'game',
    gameIndex: 0,
    pointInGame: 0,
    finished: false,
    winner: null,
  };
}

function clone(s: MatchState): MatchState {
  return {
    ...s,
    sets: s.sets.map((x) => ({ ...x })),
    setsWon: { ...s.setsWon },
    games: { ...s.games },
    points: { ...s.points },
  };
}

export function isDeuce(s: MatchState): boolean {
  return s.mode === 'game' && s.points.A === s.points.B && s.points.A >= 3;
}

export function isDecidingPoint(s: MatchState, cfg: Pick<EngineConfig, 'deuceRule'>): boolean {
  return isDeuce(s) && s.deuceCount >= deuceInfo(cfg.deuceRule).decidingAt;
}

function resetGame(s: MatchState) {
  s.points = { A: 0, B: 0 };
  s.deuceCount = 0;
  s.pointInGame = 0;
}

function finishSet(s: MatchState, cfg: EngineConfig, won: Team, tb: Record<Team, number> | null, isSuper: boolean) {
  const res: SetResult = isSuper
    ? { A: won === 'A' ? 1 : 0, B: won === 'B' ? 1 : 0, tbA: tb!.A, tbB: tb!.B, super: true, winner: won }
    : { A: s.games.A, B: s.games.B, winner: won, ...(tb ? { tbA: tb.A, tbB: tb.B } : {}) };
  s.sets.push(res);
  s.setsWon[won]++;
  resetGame(s);
  s.games = { A: 0, B: 0 };
  s.mode = 'game';
  const f = formatInfo(cfg.format);
  if (f.race || s.setsWon[won] >= 2) {
    s.finished = true;
    s.winner = won;
    return;
  }
  s.setNo++;
  if (f.superTiebreak && s.setsWon.A === 1 && s.setsWon.B === 1) s.mode = 'super';
}

function winGame(s: MatchState, cfg: EngineConfig, won: Team) {
  const lost = other(won);
  s.games[won]++;
  s.gameIndex++;
  resetGame(s);
  const f = formatInfo(cfg.format);
  if (f.race) {
    // Race to N: the first team to N games wins. No win-by-two, no tiebreak.
    if (s.games[won] >= f.race) finishSet(s, cfg, won, null, false);
    return;
  }
  if (s.games[won] >= 6 && s.games[won] - s.games[lost] >= 2) finishSet(s, cfg, won, null, false);
  else if (s.games.A === 6 && s.games.B === 6) s.mode = 'tiebreak';
}

/** Returns the state after `won` wins one point. Never mutates the input. */
export function applyPoint(prev: MatchState, cfg: EngineConfig, won: Team): MatchState {
  if (prev.finished) return prev;
  const s = clone(prev);
  const lost = other(won);
  if (s.mode === 'game') {
    if (isDecidingPoint(prev, cfg)) {
      winGame(s, cfg, won);
      return s;
    }
    s.points[won]++;
    s.pointInGame++;
    if (s.points[won] >= 4 && s.points[won] - s.points[lost] >= 2) winGame(s, cfg, won);
    else if (s.points.A === s.points.B && s.points.A >= 3) s.deuceCount++;
    return s;
  }
  // Tiebreak to 7 or super tiebreak to 10, win by two.
  s.points[won]++;
  s.pointInGame++;
  const target = s.mode === 'super' ? 10 : 7;
  if (s.points[won] >= target && s.points[won] - s.points[lost] >= 2) {
    const tb = { ...s.points };
    if (s.mode === 'tiebreak') {
      s.games[won]++;
      s.gameIndex++;
      finishSet(s, cfg, won, tb, false);
    } else {
      s.gameIndex++;
      finishSet(s, cfg, won, tb, true);
    }
  }
  return s;
}

// ---------- Serving ----------

export function teamOf(cfg: Pick<EngineConfig, 'slots'>, playerId: string): Team | null {
  if (cfg.slots.A.includes(playerId)) return 'A';
  if (cfg.slots.B.includes(playerId)) return 'B';
  return null;
}

export function partnerOf(cfg: Pick<EngineConfig, 'slots'>, playerId: string): string | null {
  const t = teamOf(cfg, playerId);
  if (!t) return null;
  const [l, r] = cfg.slots[t];
  return l === playerId ? r : l;
}

/** Server 3 = partner of server 1, server 4 = partner of server 2. */
export function orderFromFirstTwo(cfg: Pick<EngineConfig, 'slots'>, s1: string, s2: string): Order4 {
  if (teamOf(cfg, s1) === teamOf(cfg, s2)) throw new Error('Servers 1 and 2 must be on different teams');
  return [s1, s2, partnerOf(cfg, s1)!, partnerOf(cfg, s2)!];
}

/** Only server 1 is known: server 3 is their partner, servers 2 and 4 are picked when the other team first serves. */
export function orderFromFirst(cfg: Pick<EngineConfig, 'slots'>, s1: string): Order4 {
  return [s1, null, partnerOf(cfg, s1), null];
}

export const orderComplete = (o: Order4 | null | undefined): boolean => !!o && o.every((x) => !!x);

export function rotationAt(cfg: EngineConfig, gameIndex: number): { order: Order4; offset: number } | null {
  if (!cfg.serverOrder) return null;
  let base: ServerChange = { gameIndex: 0, order: cfg.serverOrder };
  for (const c of cfg.serverChanges ?? []) {
    if (c.gameIndex <= gameIndex && c.gameIndex >= base.gameIndex) base = c;
  }
  return { order: base.order, offset: gameIndex - base.gameIndex };
}

/** Rotation step for the current point: a game is one step; in a tiebreak the first
 * point is served by the player whose turn it is, then each player serves two points. */
function stepInGame(s: MatchState): number {
  return s.mode === 'game' ? 0 : Math.floor((s.pointInGame + 1) / 2);
}

export function serverFor(s: MatchState, cfg: EngineConfig): string | null {
  const rot = rotationAt(cfg, s.gameIndex);
  if (!rot) return null;
  const k = rot.offset + stepInGame(s);
  return rot.order[((k % 4) + 4) % 4];
}

/** Server chip order as it stands now (chip 1..4 = order[0..3]) and which chip serves. */
export function currentRotation(s: MatchState, cfg: EngineConfig): { order: Order4; index: number } | null {
  const rot = rotationAt(cfg, s.gameIndex);
  if (!rot) return null;
  const k = rot.offset + stepInGame(s);
  return { order: rot.order, index: ((k % 4) + 4) % 4 };
}

/**
 * The team serving the current point, even while that team's server is not picked yet
 * (the rotation always alternates teams). Null only when no server has been picked at all.
 */
export function servingTeamFor(s: MatchState, cfg: EngineConfig): Team | null {
  const rot = rotationAt(cfg, s.gameIndex);
  if (!rot) return null;
  const k = rot.offset + stepInGame(s);
  for (let j = 0; j < 4; j++) {
    const pid = rot.order[j];
    const t = pid ? teamOf(cfg, pid) : null;
    if (t) return (((k - j) % 2) + 2) % 2 === 0 ? t : other(t);
  }
  return null;
}

/**
 * New server order (servers 1-4 from game 1) that makes `playerId` serve the current point, used
 * while the order is not complete: the partner gets the slot two games later, and a slot next to it
 * that holds a team-mate is cleared (teams always alternate). Assumes no server changes yet.
 */
export function assignServer(s: MatchState, cfg: EngineConfig, playerId: string, slot?: number): Order4 {
  const team = teamOf(cfg, playerId);
  if (!team) throw new Error('That player is not in this match');
  const order: Order4 = cfg.serverOrder ? [...cfg.serverOrder] : [null, null, null, null];
  // `slot` fills a given server number (0-3) early; by default the slot serving right now.
  const k = slot ?? (((s.gameIndex + stepInGame(s)) % 4) + 4) % 4;
  order[k] = playerId;
  order[(k + 2) % 4] = partnerOf(cfg, playerId);
  for (const j of [(k + 1) % 4, (k + 3) % 4]) {
    const x = order[j];
    if (x && teamOf(cfg, x) === team) order[j] = null;
  }
  return order;
}

/**
 * What to save so that `playerId` serves the current point: while the order is incomplete the
 * order itself is rebuilt; once all four servers are known a server change is added from this game.
 */
export function serverPatch(
  s: MatchState,
  cfg: EngineConfig,
  playerId: string,
): { server_order: Order4; server_changes: ServerChange[] } | { server_changes: ServerChange[] } | null {
  if (!orderComplete(cfg.serverOrder)) return { server_order: assignServer(s, cfg, playerId), server_changes: [] };
  const ch = makeCurrentServer(s, cfg, playerId);
  return ch ? { server_changes: withServerChange(cfg.serverChanges, ch) } : null;
}

/**
 * A server change that makes `playerId` serve the current point, keeping the
 * team-alternating rotation from here on. Applied from the start of the current game.
 * Needs a complete order (see serverPatch for the incomplete case).
 */
export function makeCurrentServer(s: MatchState, cfg: EngineConfig, playerId: string): ServerChange | null {
  const now = serverFor(s, cfg);
  const team = teamOf(cfg, playerId);
  if (!team) return null;
  let base: Order4;
  if (!now) {
    // No order yet: the other team's left player serves next.
    const o = other(team);
    base = [playerId, cfg.slots[o][0], partnerOf(cfg, playerId)!, cfg.slots[o][1]];
  } else {
    if (now === playerId) return null;
    const cur = currentRotation(s, cfg)!;
    const nextOld = cur.order[(cur.index + 1) % 4];
    const q = teamOf(cfg, now) === team ? nextOld : now;
    if (!q) return null;
    base = [playerId, q, partnerOf(cfg, playerId), partnerOf(cfg, q)];
  }
  // In a tiebreak the current point may be several steps into the game: rotate so that
  // order[step] is the chosen player.
  const step = stepInGame(s) % 4;
  const order = [0, 1, 2, 3].map((i) => base[(i - step + 4) % 4]) as Order4;
  return { gameIndex: s.gameIndex, order };
}

export function withServerChange(changes: ServerChange[] | undefined, c: ServerChange): ServerChange[] {
  return [...(changes ?? []).filter((x) => x.gameIndex !== c.gameIndex), c].sort((a, b) => a.gameIndex - b.gameIndex);
}

// ---------- Labels ----------

const PTS = ['0', '15', '30', '40'];

export function gamePointLabels(s: MatchState): Record<Team, string> {
  if (s.mode !== 'game') return { A: String(s.points.A), B: String(s.points.B) };
  const { A, B } = s.points;
  if (A >= 3 && B >= 3) {
    if (A === B) return { A: '40', B: '40' };
    return A > B ? { A: 'AD', B: '40' } : { A: '40', B: 'AD' };
  }
  return { A: PTS[A], B: PTS[B] };
}

// En dash, not hyphen: Google Sheets reads "6-4" in a CSV as a date (4 June).
export const DASH = '\u2013';

export function setText(r: SetResult): string {
  if (r.super) return `[${r.tbA}${DASH}${r.tbB}]`;
  if (r.tbA != null && r.tbB != null) return `${r.A}${DASH}${r.B}(${Math.min(r.tbA, r.tbB)})`;
  return `${r.A}${DASH}${r.B}`;
}

/** Score from Team A's side, e.g. "6–4 3–2 30–15", "6–6 TB 3–2", "6–4 4–6 STB 5–3". */
export function scoreText(s: MatchState): string {
  const parts = s.sets.map(setText);
  if (!s.finished) {
    if (s.mode === 'super') parts.push(`STB ${s.points.A}${DASH}${s.points.B}`);
    else {
      parts.push(`${s.games.A}${DASH}${s.games.B}`);
      if (s.mode === 'tiebreak') parts.push(`TB ${s.points.A}${DASH}${s.points.B}`);
      else {
        const g = gamePointLabels(s);
        parts.push(`${g.A}${DASH}${g.B}`);
      }
    }
  }
  return parts.join(' ');
}

export function decidingLabel(rule: DeuceRule): string {
  return rule === 'advantage' ? 'Deuce' : deuceInfo(rule).label;
}

// ---------- Point context and replay ----------

/** What is at stake on the next point. */
export interface Situation {
  /** Teams that win the current (normal) game if they win this point. */
  gamePoint: Team[];
  /** The receiving team has game point: winning it breaks serve. */
  breakPoint: boolean;
  /** Teams that win the set (or the race) with this point. */
  setPoint: Team[];
  /** Teams that win the match with this point. */
  matchPoint: Team[];
  /** 1 at the first deuce of the game, 2 at the second, ...; 0 when not at deuce. */
  deuceNo: number;
}

export function situationOf(s: MatchState, cfg: EngineConfig, servingTeam: Team | null): Situation {
  const sit: Situation = { gamePoint: [], breakPoint: false, setPoint: [], matchPoint: [], deuceNo: isDeuce(s) ? s.deuceCount : 0 };
  if (s.finished) return sit;
  for (const t of ['A', 'B'] as Team[]) {
    const n = applyPoint(s, cfg, t);
    if (n.finished) sit.matchPoint.push(t);
    if (n.finished || n.setNo > s.setNo) sit.setPoint.push(t);
    if (s.mode === 'game' && n.gameIndex > s.gameIndex) sit.gamePoint.push(t);
  }
  sit.breakPoint = !!servingTeam && sit.gamePoint.includes(other(servingTeam));
  return sit;
}

const ORD = ['', '1st', '2nd', '3rd'];
export const ordinal = (n: number) => ORD[n] ?? `${n}th`;

/**
 * Short labels for a decisive point, e.g. ["Golden point", "Set point South Navy"]; empty for an
 * ordinary point. Deuce and deciding points, break points, set points and match points count.
 */
export function situationLabels(ctx: Pick<PointContext, 'isDeuce' | 'isDeciding' | 'situation' | 'servingTeam'>, rule: DeuceRule, teamName: Record<Team, string>): string[] {
  const out: string[] = [];
  const sit = ctx.situation;
  if (ctx.isDeciding) out.push(decidingLabel(rule));
  else if (ctx.isDeuce) out.push(`${ordinal(sit.deuceNo)} deuce`);
  const who = (ts: Team[]) => (ts.length === 2 ? 'both teams' : teamName[ts[0]]);
  if (sit.matchPoint.length) out.push(`Match point ${who(sit.matchPoint)}`);
  else if (sit.setPoint.length) out.push(`Set point ${who(sit.setPoint)}`);
  if (sit.breakPoint && ctx.servingTeam) out.push(`Break point ${teamName[other(ctx.servingTeam)]}`);
  return out;
}

export interface PointContext {
  setNo: number;
  /** Game number within the set; a set tiebreak is game 13, a super tiebreak is game 1. */
  gameNo: number;
  serverId: string | null;
  /** Known from the rotation even before that team's server is picked. */
  servingTeam: Team | null;
  mode: GameMode;
  isDeuce: boolean;
  isDeciding: boolean;
  situation: Situation;
  /**
   * Auto-flag for pressure points: deuce and deciding (golden / silver / star) points, plus
   * break points, set points and match points.
   */
  isPressure: boolean;
  label: string | null;
  scoreBefore: string;
}

export function pointContext(s: MatchState, cfg: EngineConfig): PointContext {
  const gameNo = s.mode === 'super' ? 1 : s.games.A + s.games.B + 1;
  const serverId = serverFor(s, cfg);
  const servingTeam = servingTeamFor(s, cfg);
  const deuce = isDeuce(s);
  const deciding = deuce && isDecidingPoint(s, cfg);
  const situation = situationOf(s, cfg, servingTeam);
  return {
    setNo: s.setNo,
    gameNo,
    serverId,
    servingTeam,
    mode: s.mode,
    isDeuce: deuce,
    isDeciding: deciding,
    situation,
    isPressure: deuce || situation.breakPoint || situation.setPoint.length > 0,
    label: deciding ? decidingLabel(cfg.deuceRule) : deuce ? 'Deuce' : s.mode === 'tiebreak' ? 'Tiebreak' : s.mode === 'super' ? 'Super tiebreak' : null,
    scoreBefore: scoreText(s),
  };
}

export interface TaggedPoint {
  team: Team;
  outcome: Outcome;
}

/** A winner is a point for the tagged player's team; an unforced error is a point for the other team. */
export const pointWinner = (p: TaggedPoint): Team => (p.outcome === 'winner' ? p.team : other(p.team));

export interface ReplayResult {
  /** Context of each point (state before it was played). */
  contexts: PointContext[];
  /** Score text after each point. */
  after: string[];
  /** State after each point. */
  states: MatchState[];
  final: MatchState;
  /** Index of the first point tagged after the match was already over (-1 if none). */
  overflowFrom: number;
}

export function replay(cfg: EngineConfig, points: TaggedPoint[]): ReplayResult {
  let s = initialState();
  const contexts: PointContext[] = [];
  const after: string[] = [];
  const states: MatchState[] = [];
  let overflowFrom = -1;
  points.forEach((p, i) => {
    if (s.finished && overflowFrom < 0) overflowFrom = i;
    contexts.push(pointContext(s, cfg));
    s = applyPoint(s, cfg, pointWinner(p));
    states.push(s);
    after.push(scoreText(s));
  });
  return { contexts, after, states, final: s, overflowFrom };
}

export function finalScoreText(s: MatchState): string {
  return s.sets.map(setText).join(' ');
}
