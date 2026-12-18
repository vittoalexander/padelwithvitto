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

// Court halves: A = top of the screen (Team A's end), B = bottom (Team B's end).
// Left and right are as seen on the screen, the same way the player boxes are laid out.
export type Half = 'A' | 'B';

export const BOUNCE_ZONES = ['net-left', 'net-right', 'back-left', 'back-right'] as const;
const BOUNCE_LABEL: Record<string, string> = {
  'net-left': 'Net side, left',
  'net-right': 'Net side, right',
  'back-left': 'Back, left',
  'back-right': 'Back, right',
};

export function bounceLabel(code: string | null | undefined): string {
  if (!code) return '';
  const [half, zone] = code.split(':');
  return `${BOUNCE_LABEL[zone] ?? zone} (Team ${half} end)`;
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

export function missSpotLabel(code: string | null | undefined): string {
  if (!code) return '';
  const [half, spot] = code.split(':');
  return `${spotName(spot)} (Team ${half} end)`;
}

export const MATCH_TYPES: { id: MatchType; label: string }[] = [
  { id: 'training', label: 'Training' },
  { id: 'tournament', label: 'Tournament' },
  { id: 'league', label: 'League' },
  { id: 'social', label: 'Social' },
];

export const CATEGORIES: Category[] = ['Pro', 'Open', 'Gold', 'Silver', 'Bronze', 'Training'];
export const LEVELS = [1, 2, 3, 4, 5];
export const LEVEL_HINT: Record<number, string> = {
  1: 'Beginner',
  2: 'Club',
  3: 'Strong club',
  4: 'National',
  5: 'Premier pro',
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
