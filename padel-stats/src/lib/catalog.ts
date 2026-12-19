import type { Category, MatchType, Source } from './types';

export interface Shot {
  id: string;
  label: string;
}

export interface ShotGroup {
  id: string;
  label: string;
  shots: Shot[];
}

export const SHOT_GROUPS: ShotGroup[] = [
  {
    id: 'back',
    label: 'Back',
    shots: [
      { id: 'fh', label: 'FH' },
      { id: 'bh', label: 'BH' },
      { id: 'lob', label: 'Lob' },
      { id: 'chiquita', label: 'Chiquita' },
      { id: 'counter_smash', label: 'Counter smash' },
    ],
  },
  {
    id: 'net',
    label: 'Net',
    shots: [
      { id: 'fh_volley', label: 'FH volley' },
      { id: 'bh_volley', label: 'BH volley' },
      { id: 'drop_shot', label: 'Drop shot' },
    ],
  },
  {
    id: 'overhead',
    label: 'Overhead',
    shots: [
      { id: 'bandeja', label: 'Bandeja' },
      { id: 'vibora', label: 'Víbora' },
      { id: 'smash', label: 'Smash' },
      { id: 'rulo', label: 'Rulo' },
      { id: 'gancho', label: 'Gancho' },
      { id: 'bajada', label: 'Bajada' },
    ],
  },
  {
    id: 'serve_return',
    label: 'Serve / Return',
    shots: [
      { id: 'serve', label: 'Serve' },
      { id: 'fh_return', label: 'FH return' },
      { id: 'bh_return', label: 'BH return' },
    ],
  },
];

export const ALL_SHOTS: Shot[] = SHOT_GROUPS.flatMap((g) => g.shots);
const SHOT_LABEL = new Map(ALL_SHOTS.map((s) => [s.id, s.label]));
export const shotLabel = (id: string | null | undefined): string => (id ? SHOT_LABEL.get(id) ?? id : '');
export const shotGroupOf = (id: string): string | undefined => SHOT_GROUPS.find((g) => g.shots.some((s) => s.id === id))?.id;

export interface MissDir {
  id: 'long' | 'left' | 'right' | 'net';
  label: string;
  arrow: string;
}

export const MISS_DIRS: MissDir[] = [
  { id: 'long', label: 'Out back', arrow: '↑' },
  { id: 'left', label: 'Out left', arrow: '←' },
  { id: 'right', label: 'Out right', arrow: '→' },
  { id: 'net', label: 'Net / short', arrow: '↓' },
];
const MISS_LABEL = new Map(MISS_DIRS.map((m) => [m.id as string, m.label]));
export const missDirLabel = (id: string | null | undefined): string => (id ? MISS_LABEL.get(id) ?? id : '');

// Court places are always seen from the hitter: the player who hit the last shot of the point.
// "opp" = the opponents' half (beyond the net), "own" = the hitter's own half; left and right are
// the hitter's left and right, and back glass 1-5 counts from the hitter's left.
// Codes: "opp:back-left" (a winner's first bounce), "opp:side-left-1", "own:net-right" (a miss).
export type Half = 'own' | 'opp';

export const BOUNCE_ZONES = ['back-left', 'back-right', 'net-left', 'net-right'] as const;
const BOUNCE_LABEL: Record<string, string> = {
  'net-left': 'Short, left',
  'net-right': 'Short, right',
  'back-left': 'Deep, left',
  'back-right': 'Deep, right',
};

const flipSide = (spot: string) => spot.replace(/left|right/, (m) => (m === 'left' ? 'right' : 'left'));

/**
 * Older codes ("A:back-3", "B:side-left-1") named the half by team, with left and right as that
 * half's own team saw them. Turn them into the hitter's view; new codes pass through unchanged.
 */
export function povCode(code: string | null | undefined, hitterTeam: 'A' | 'B'): string | null {
  if (!code) return null;
  const [half, spot] = code.split(':');
  if (half === 'own' || half === 'opp') return code;
  if (half !== 'A' && half !== 'B') return code;
  if (half === hitterTeam) return `own:${spot}`;
  // The opponents' left is the hitter's right, and their back panel 1 is the hitter's panel 5.
  const back = /^back-(\d)$/.exec(spot);
  return `opp:${back ? `back-${6 - Number(back[1])}` : flipSide(spot)}`;
}

export function bounceLabel(code: string | null | undefined, hitterTeam: 'A' | 'B' = 'A'): string {
  const c = povCode(code, hitterTeam);
  if (!c) return '';
  const zone = c.split(':')[1];
  return BOUNCE_LABEL[zone] ?? zone;
}

export const MISS_SPOTS = [
  'back-1', 'back-2', 'back-3', 'back-4', 'back-5',
  'side-left-1', 'side-left-2', 'side-right-1', 'side-right-2',
  'fence-left', 'fence-right', 'net-left', 'net-right', 'out',
] as const;

export function spotName(spot: string): string {
  const m = /^back-(\d)$/.exec(spot);
  if (m) return `Back glass ${m[1]}`;
  const s = /^side-(left|right)-(1|2)$/.exec(spot);
  if (s) return `${s[2] === '1' ? 'First' : 'Second'} side glass, ${s[1]}`;
  const f = /^fence-(left|right)$/.exec(spot);
  if (f) return `Fence, ${f[1]}`;
  const n = /^net-(left|right)$/.exec(spot);
  if (n) return `Net, ${n[1]}`;
  if (spot === 'out') return 'Out of the court';
  return spot;
}

export const halfName = (half: string) => (half === 'own' ? 'own side' : "opponents' side");

export function missSpotLabel(code: string | null | undefined, hitterTeam: 'A' | 'B' = 'A'): string {
  const c = povCode(code, hitterTeam);
  if (!c) return '';
  const [half, spot] = c.split(':');
  return spot.startsWith('net-') ? spotName(spot) : `${spotName(spot)} (${halfName(half)})`;
}

/** Diagram places that fit each miss direction, as the hitter sees the court (highlighted, not forced). */
export const DIR_SPOTS: Record<string, string[]> = {
  long: ['opp:back-1', 'opp:back-2', 'opp:back-3', 'opp:back-4', 'opp:back-5', 'opp:out'],
  left: ['opp:side-left-1', 'opp:side-left-2', 'opp:fence-left', 'opp:out'],
  right: ['opp:side-right-1', 'opp:side-right-2', 'opp:fence-right', 'opp:out'],
  net: ['own:net-left', 'own:net-right'],
};

export const MATCH_TYPES: { id: MatchType; label: string }[] = [
  { id: 'training', label: 'Training' },
  { id: 'tournament', label: 'Tournament' },
  { id: 'league', label: 'League' },
  { id: 'social', label: 'Social' },
];

export const CATEGORIES: Category[] = ['Pro', 'Open', 'Gold', 'Silver', 'Bronze', 'Training'];

/**
 * Match level 1-7 follows the Playtomic 0-7 scale: the 4 players' average Playtomic level, rounded
 * (3.6 -> 4). One scale for every match and every tagger.
 */
export const LEVELS = [1, 2, 3, 4, 5, 6, 7];
export const LEVEL_INFO: Record<number, { name: string; range: string; desc: string }> = {
  1: { name: 'Beginner', range: '0 to 1.4', desc: 'New to padel: learning the strokes and the walls.' },
  2: { name: 'Lower intermediate', range: '1.5 to 2.4', desc: 'Slow rallies; starts to play off the back glass.' },
  3: { name: 'Intermediate', range: '2.5 to 3.4', desc: 'Steady rallies, volleys and lobs with some control.' },
  4: { name: 'Upper intermediate', range: '3.5 to 4.4', desc: 'Places the ball; solid bandeja and net position.' },
  5: { name: 'Advanced', range: '4.5 to 5.4', desc: 'Changes pace and spin; víbora, attacks off the glass.' },
  6: { name: 'Competition', range: '5.5 to 6.4', desc: 'Regular tournament player with few unforced errors.' },
  7: { name: 'Professional', range: '6.5 to 7.0', desc: 'Pro tour level.' },
};
export const LEVEL_HINT: Record<number, string> = Object.fromEntries(LEVELS.map((l) => [l, LEVEL_INFO[l].name]));
export const levelLabel = (l: number) => `Level ${l} · ${LEVEL_INFO[l]?.name ?? ''}`.trim();

/** Colour pairs (text on fill) so a match's type, category and level read at a glance. */
export interface Tone {
  fg: string;
  bg: string;
}
export const TYPE_TONE: Record<MatchType, Tone> = {
  tournament: { fg: '#5B3FA0', bg: '#ECE8F7' },
  league: { fg: '#0F6E68', bg: '#DDF1EF' },
  social: { fg: '#A2520B', bg: '#FCEBDD' },
  training: { fg: '#4A5568', bg: '#ECEEF2' },
};
export const CATEGORY_TONE: Record<Category, Tone> = {
  Pro: { fg: '#7A1F3D', bg: '#F5E1E8' },
  Open: { fg: '#1F5F8B', bg: '#DDEBF5' },
  Gold: { fg: '#7A5C00', bg: '#FBF0C9' },
  Silver: { fg: '#4F5B66', bg: '#E8ECEF' },
  Bronze: { fg: '#8A4B1F', bg: '#F3E2D3' },
  Training: { fg: '#4A5568', bg: '#ECEEF2' },
};
/** Levels use one hue from light to dark: higher level, darker blue. */
export const LEVEL_TONE: Record<number, Tone> = {
  1: { fg: '#2B3F6B', bg: '#E8EEF9' },
  2: { fg: '#22365F', bg: '#D3E0F4' },
  3: { fg: '#1B2D52', bg: '#B5CBEC' },
  4: { fg: '#0F2142', bg: '#9DB9E3' },
  5: { fg: '#FFFFFF', bg: '#4A74B8' },
  6: { fg: '#FFFFFF', bg: '#2F5597' },
  7: { fg: '#FFFFFF', bg: '#1F3864' },
};

export const SOURCES: { id: Source; label: string }[] = [
  { id: 'live', label: 'Live' },
  { id: 'own_video', label: 'Own video' },
  { id: 'youtube', label: 'YouTube' },
];

export const OUTSIDE_PLAY = [
  { id: 'none', label: 'Not allowed' },
  { id: 'por3', label: 'Por 3' },
  { id: 'por4', label: 'Por 4' },
  { id: 'both', label: 'Por 3 and 4' },
];

export const COURT_SPEEDS = [
  { id: 'slow', label: 'Slow' },
  { id: 'medium', label: 'Medium' },
  { id: 'fast', label: 'Fast' },
];

export const TIMES_OF_DAY = [
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening', label: 'Evening' },
  { id: 'night', label: 'Night' },
];

export const typeLabel = (id: string) => MATCH_TYPES.find((t) => t.id === id)?.label ?? id;
export const sourceLabel = (id: string) => SOURCES.find((s) => s.id === id)?.label ?? id;

/** Guide text per shot: what it is, what a winner and an unforced error with it look like. */
export const SHOT_GUIDE: Record<string, { what: string; winner: string; error: string }> = {
  fh: {
    what: 'Forehand from the back of the court, after the bounce (often off the glass).',
    winner: 'A passing shot down the line or a fast ball through the middle that nobody reaches.',
    error: 'A routine ball hit into the net or out, with time and balance.',
  },
  bh: {
    what: 'Backhand from the back of the court, after the bounce.',
    winner: 'A passing shot or a low fast ball at the feet that cannot be played back.',
    error: 'A comfortable backhand into the net or out.',
  },
  lob: {
    what: 'High ball over the net players to push them back.',
    winner: 'Lands deep and the opponents cannot reach it, even off the back glass.',
    error: 'Hits the back glass or fence on the full, or goes into the net. (A short lob that gets smashed is the smasher’s winner, not an error.)',
  },
  chiquita: {
    what: 'Soft, low ball from the back that dips at the net players’ feet.',
    winner: 'Rare: it dips so low the volley cannot come back.',
    error: 'Floats up or drops into the net on a ball the player had time for.',
  },
  counter_smash: {
    what: 'The defender’s attacking reply from the back to a smash or high ball (an overhead hit back hard).',
    winner: 'The net team cannot return it.',
    error: 'Hit into the net or out from a ball the defender had time to set up.',
  },
  fh_volley: {
    what: 'Forehand at the net, before the ball bounces.',
    winner: 'An angled or firm volley that the opponents cannot reach.',
    error: 'An easy volley into the net or out.',
  },
  bh_volley: {
    what: 'Backhand at the net, before the ball bounces.',
    winner: 'A placed volley to the side glass or the feet that cannot come back.',
    error: 'An easy backhand volley into the net or out.',
  },
  drop_shot: {
    what: 'Soft ball just over the net (dejada) so it dies before the back players arrive.',
    winner: 'Bounces twice before anyone gets there.',
    error: 'Into the net, or so high it is an easy ball (only an error if it ends the point by itself).',
  },
  bandeja: {
    what: 'Controlled, sliced overhead to keep the net position. Not hit to finish the point.',
    winner: 'Rare: a placed bandeja that dies in the corner or off the side glass.',
    error: 'Into the net, or out on the full (fence or glass before the bounce).',
  },
  vibora: {
    what: 'Aggressive sidespin overhead (snake), faster than a bandeja, aimed at the side glass.',
    winner: 'Skids low off the side glass and cannot be returned.',
    error: 'Into the net or out on the full.',
  },
  smash: {
    what: 'Hard overhead to finish the point: flat (x3, over the back glass) or with topspin (x4, out over the side).',
    winner: 'The ball bounces out of the court or out of reach.',
    error: 'Into the net, or out on the full, from a ball high and slow enough to smash.',
  },
  rulo: {
    what: 'Topspin overhead hit at the side fence so the ball rolls low and does not bounce up.',
    winner: 'The ball dies off the fence and cannot be played.',
    error: 'Into the net or out on the full.',
  },
  gancho: {
    what: 'Hook overhead on the weak side (a lob over the backhand shoulder), hit with the forehand above the head.',
    winner: 'Placed out of reach, usually to the side glass.',
    error: 'Into the net or out on the full.',
  },
  bajada: {
    what: 'Attacking overhead on a ball coming off the back glass (the ball “comes down” and is hit hard).',
    winner: 'Fast and low; the net team cannot return it.',
    error: 'Into the net or out on a ball the player was set for.',
  },
  serve: {
    what: 'Underarm serve after a bounce, cross-court into the box.',
    winner: 'An ace, or a serve the receiver cannot control (fast, skidding off the glass).',
    error: 'A double fault (only the second fault ends the point).',
  },
  fh_return: {
    what: 'Forehand return of serve.',
    winner: 'A return the serving team cannot play.',
    error: 'A normal serve returned into the net or out.',
  },
  bh_return: {
    what: 'Backhand return of serve.',
    winner: 'A return the serving team cannot play.',
    error: 'A normal serve returned into the net or out.',
  },
};
