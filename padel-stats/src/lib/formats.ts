// Match formats as a small recipe of rules, so a new league rule is a setting, not new code.
// A match stores its format as a short code (the `format` column). The six original codes
// (bo3, bo3_stb, race4, race6, race8, race9) stay valid and mean exactly what they always did.
//
// Code grammar (also enforced by a database check):
//   sets       s{bestOf}g{games}[w][t{tbAt}x{tbTo}[s]][-stb{stbTo}[s]]   e.g. s1g4t3x5s, s3g4wt4x7-stb10
//   tiebreak   tb{to}[s]                                                   e.g. tb10, tb7s
//   points     p{total}e{serveEvery}                                       e.g. p24e4 (Americano / Mexicano)
//   timed      m{minutes}                                                  e.g. m60
// "w" = a set must be won by 2 games; "s" after a tiebreak = sudden death at (to-1)-all.

export type FormatKind = 'sets' | 'tiebreak' | 'points' | 'timed';

export interface FormatRules {
  kind: FormatKind;
  /** sets: 1 set, or best of 3 */
  bestOf: 1 | 3;
  /** sets: games needed to win a set */
  games: number;
  /** sets: a set must be won by 2 games (otherwise first to `games` wins) */
  winBy2: boolean;
  /** sets: a tiebreak decides the set when the games are tbAt-tbAt; null = no tiebreak */
  tbAt: number | null;
  /** sets: the set tiebreak is first to this many points */
  tbTo: number;
  /** sets: in the set tiebreak, at (tbTo-1)-all the next point wins (otherwise win by 2) */
  tbSudden: boolean;
  /** best of 3: the third set is a full set or a super tiebreak */
  decider: 'set' | 'stb';
  /** super tiebreak (deciding, or the whole match when kind = tiebreak): first to this many points */
  stbTo: number;
  /** super tiebreak: sudden death at (stbTo-1)-all (otherwise win by 2) */
  stbSudden: boolean;
  /** points (Americano / Mexicano): the match is this many points in total */
  points: number;
  /** points: the serve moves to the next player every this many points */
  serveEvery: number;
  /** timed: planned length in minutes (the coach finishes the match; a pop-up says when time is up) */
  minutes: number;
}

const BASE: FormatRules = {
  kind: 'sets',
  bestOf: 3,
  games: 6,
  winBy2: true,
  tbAt: 6,
  tbTo: 7,
  tbSudden: false,
  decider: 'set',
  stbTo: 10,
  stbSudden: false,
  points: 24,
  serveEvery: 4,
  minutes: 60,
};

/** The original six codes, kept for old matches and as presets. */
const LEGACY: Record<string, string> = {
  bo3: 's3g6wt6x7',
  bo3_stb: 's3g6wt6x7-stb10',
  race4: 's1g4',
  race6: 's1g6',
  race8: 's1g8',
  race9: 's1g9',
};

/** Same pattern as the database check (migration 20261220000000_formats.sql). */
export const FORMAT_CODE_RE = /^(bo3|bo3_stb|race[4689]|s[13]g[1-9][0-9]?w?(t[0-9]{1,2}x[0-9]{1,2}s?)?(-stb[0-9]{1,2}s?)?|tb[0-9]{1,2}s?|p[0-9]{1,3}e[0-9]{1,2}|m[0-9]{1,3})$/;

const clampInt = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)));

/** Makes any rules valid: in range, and a tiebreak only where it can happen. */
export function normalizeRules(r: FormatRules): FormatRules {
  const x: FormatRules = { ...r };
  x.bestOf = x.bestOf === 1 ? 1 : 3;
  x.games = clampInt(x.games, 1, 30);
  x.tbTo = clampInt(x.tbTo, 3, 30);
  x.stbTo = clampInt(x.stbTo, 3, 30);
  x.points = clampInt(x.points, 1, 200);
  x.serveEvery = clampInt(x.serveEvery, 1, 20);
  x.minutes = clampInt(x.minutes, 5, 600);
  if (x.tbAt != null) {
    // First to N with no win-by-2 can only tie at (N-1)-all; win-by-2 sets tie at (N-1)-all or N-all.
    const ok = x.winBy2 ? [x.games - 1, x.games] : [x.games - 1];
    if (!ok.includes(x.tbAt) || x.tbAt < 1) x.tbAt = x.winBy2 ? x.games : x.games - 1 >= 1 ? x.games - 1 : null;
  }
  if (x.bestOf === 1) x.decider = 'set';
  return x;
}

export function encodeRules(input: FormatRules): string {
  const r = normalizeRules(input);
  if (r.kind === 'tiebreak') return `tb${r.stbTo}${r.stbSudden ? 's' : ''}`;
  if (r.kind === 'points') return `p${r.points}e${r.serveEvery}`;
  if (r.kind === 'timed') return `m${r.minutes}`;
  let c = `s${r.bestOf}g${r.games}${r.winBy2 ? 'w' : ''}`;
  if (r.tbAt != null) c += `t${r.tbAt}x${r.tbTo}${r.tbSudden ? 's' : ''}`;
  if (r.bestOf === 3 && r.decider === 'stb') c += `-stb${r.stbTo}${r.stbSudden ? 's' : ''}`;
  return c;
}

/** The code to store: an original code when the rules match one exactly, else the recipe code. */
export function formatCode(r: FormatRules): string {
  const code = encodeRules(r);
  return Object.keys(LEGACY).find((k) => LEGACY[k] === code) ?? code;
}

const cache = new Map<string, FormatRules>();

/** Rules of a stored format code. Unknown codes fall back to best of 3 (the old default). */
export function rulesOf(code: string | null | undefined): FormatRules {
  const key = code ?? 'bo3';
  const hit = cache.get(key);
  if (hit) return hit;
  const c = LEGACY[key] ?? key;
  let r: FormatRules = { ...BASE };
  let m: RegExpMatchArray | null;
  if ((m = c.match(/^s([13])g(\d+)(w?)(?:t(\d+)x(\d+)(s?))?(?:-stb(\d+)(s?))?$/))) {
    r = {
      ...BASE,
      kind: 'sets',
      bestOf: m[1] === '1' ? 1 : 3,
      games: Number(m[2]),
      winBy2: m[3] === 'w',
      tbAt: m[4] != null ? Number(m[4]) : null,
      tbTo: m[5] != null ? Number(m[5]) : 7,
      tbSudden: m[6] === 's',
      decider: m[7] != null ? 'stb' : 'set',
      stbTo: m[7] != null ? Number(m[7]) : 10,
      stbSudden: m[8] === 's',
    };
  } else if ((m = c.match(/^tb(\d+)(s?)$/))) r = { ...BASE, kind: 'tiebreak', bestOf: 1, stbTo: Number(m[1]), stbSudden: m[2] === 's' };
  else if ((m = c.match(/^p(\d+)e(\d+)$/))) r = { ...BASE, kind: 'points', bestOf: 1, points: Number(m[1]), serveEvery: Number(m[2]) };
  else if ((m = c.match(/^m(\d+)$/))) r = { ...BASE, kind: 'timed', bestOf: 1, minutes: Number(m[1]) };
  r = Object.freeze(normalizeRules(r)) as FormatRules;
  cache.set(key, r);
  return r;
}

// ---------- Names and plain-English rules ----------

const DASH = '\u2013';
const tie = (n: number) => `${n}${DASH}${n}`;
const tbRule = (to: number, sudden: boolean) => (sudden ? `sudden death at ${tie(to - 1)}` : 'win by 2');

/** Short name for lists and headers, e.g. "Race to 4 · TB to 5 at 3–3". */
export function formatName(code: string): string {
  const r = rulesOf(code);
  if (r.kind === 'tiebreak') return `${r.stbTo === 10 ? 'Super tiebreak' : 'Tiebreak'} to ${r.stbTo}${r.stbSudden ? ' · sudden death' : ''}`;
  if (r.kind === 'points') return `Americano · ${r.points} points`;
  if (r.kind === 'timed') return `Timed · ${r.minutes} min`;
  // A tiebreak to 5 is sudden death by default (the Fast4 rule); every other tiebreak is win by 2.
  const sd = r.tbAt == null || r.tbSudden === (r.tbTo === 5) ? '' : r.tbSudden ? ' · sudden death' : ' · TB win by 2';
  const tb = r.tbAt == null ? '' : r.tbAt === r.games && r.winBy2 && r.tbTo === 7 ? '' : ` · TB${r.tbTo !== 7 ? ` to ${r.tbTo}` : ''} at ${tie(r.tbAt)}`;
  const stb = r.bestOf === 3 && r.decider === 'stb' ? ` + super TB${r.stbTo !== 10 ? ` to ${r.stbTo}` : ''}${r.stbSudden ? ' (sudden death)' : ''}` : '';
  if (r.bestOf === 3) {
    if (r.games === 6 && r.winBy2 && r.tbAt === 6 && r.tbTo === 7) return `Best of 3${stb}${sd}`;
    if (r.games === 4 && r.winBy2) return `Best of 3 short sets${tb}${stb}${sd}`;
    return `Best of 3 · sets to ${r.games}${r.winBy2 ? '' : ' (no win by 2)'}${tb}${stb}${sd}`;
  }
  if (!r.winBy2) return `Race to ${r.games}${tb}${sd}`;
  if (r.games === 6 && r.tbAt === 6 && r.tbTo === 7) return `One set${sd}`;
  if (r.games >= 8) return `Pro set to ${r.games}${tb}${sd}`;
  return `One set to ${r.games}${tb}${sd}`;
}

/** The rules in plain words, for setup, the guide and the match page. */
export function describeFormat(code: string): string {
  const r = rulesOf(code);
  if (r.kind === 'tiebreak')
    return `The whole match is one tiebreak: first to ${r.stbTo} points, ${tbRule(r.stbTo, r.stbSudden)}. The serve changes after the first point, then every 2 points.`;
  if (r.kind === 'points')
    return `Americano / Mexicano scoring: ${r.points} points are played and every point counts (no games). The team with more points wins${r.points % 2 === 0 ? '; a tie is a draw' : ''}. The serve moves to the next player every ${r.serveEvery} points.`;
  if (r.kind === 'timed')
    return `Normal games, no set limit: play until the ${r.minutes} minutes are up, then tap the flag. The team with more games wins (equal games = a draw). A pop-up says when time is up.`;
  const set = r.winBy2
    ? `A set is won at ${r.games} games with a 2-game lead${r.tbAt == null ? ', with no tiebreak (it goes on until someone leads by 2)' : ''}.`
    : `A set is a race: the first team to ${r.games} games wins it, no 2-game lead needed.`;
  const tb = r.tbAt == null ? '' : ` At ${tie(r.tbAt)} a tiebreak to ${r.tbTo} decides the set (${tbRule(r.tbTo, r.tbSudden)}).`;
  const match =
    r.bestOf === 1
      ? ' One set is the whole match.'
      : r.decider === 'stb'
        ? ` Best of 3 sets; at one set all, a super tiebreak to ${r.stbTo} (${tbRule(r.stbTo, r.stbSudden)}) replaces the third set.`
        : ' Best of 3 sets.';
  return `${set}${tb}${match}`;
}

// ---------- Presets: one tap in match setup ----------

export type PresetGroup = 'bo3' | 'one' | 'tiebreak' | 'points' | 'timed';

export interface Preset {
  code: string;
  label: string;
}

export const PRESET_GROUPS: { id: PresetGroup; label: string; presets: Preset[] }[] = [
  {
    id: 'bo3',
    label: 'Best of 3',
    presets: [
      { code: 'bo3', label: 'Best of 3 full sets' },
      { code: 'bo3_stb', label: 'Best of 3 + super TB' },
      { code: 's3g4wt4x7-stb10', label: 'Short sets to 4 + super TB' },
    ],
  },
  {
    id: 'one',
    label: 'One set / race',
    presets: [
      { code: 'race4', label: 'Race to 4' },
      { code: 's1g4t3x5s', label: 'Race to 4 · TB to 5 at 3–3' },
      { code: 's1g4t3x7', label: 'Race to 4 · TB to 7 at 3–3' },
      { code: 'race6', label: 'Race to 6' },
      { code: 's1g6t5x7', label: 'Race to 6 · TB at 5–5' },
      { code: 's1g6wt6x7', label: 'One set · TB at 6–6' },
      { code: 'race8', label: 'Race to 8' },
      { code: 's1g8wt8x7', label: 'Pro set to 8 · TB at 8–8' },
      { code: 'race9', label: 'Race to 9' },
    ],
  },
  {
    id: 'tiebreak',
    label: 'Tiebreak only',
    presets: [
      { code: 'tb10', label: 'Super tiebreak to 10' },
      { code: 'tb7', label: 'Tiebreak to 7' },
    ],
  },
  {
    id: 'points',
    label: 'Americano',
    presets: [16, 21, 24, 32].map((n) => ({ code: `p${n}e4`, label: `${n} points` })),
  },
  {
    id: 'timed',
    label: 'Timed',
    presets: [45, 60, 90, 120].map((n) => ({ code: `m${n}`, label: `${n} min` })),
  },
];

/** Which preset group a format belongs to (for the setup tabs). */
export function groupOf(code: string): PresetGroup {
  const r = rulesOf(code);
  if (r.kind === 'tiebreak') return 'tiebreak';
  if (r.kind === 'points') return 'points';
  if (r.kind === 'timed') return 'timed';
  return r.bestOf === 3 ? 'bo3' : 'one';
}

/** Every format in the presets, for lists like the guide. */
export const ALL_PRESETS: Preset[] = PRESET_GROUPS.flatMap((g) => g.presets);
