/**
 * Court turf: the one place the app's colours live.
 *
 * Every colour in the app comes from here. CSS reads them as custom properties (applyTheme writes
 * them on :root at start-up as --<kebab-name>); charts, the canvas report and the logo import them
 * directly. To change the look, change this file only.
 *
 * Rules
 * - Brand colours (turf, lime, chalk) are for the interface. Data colours (winner, error, neutral)
 *   are for stats only and never stand in for the brand.
 * - Lime is only ever a fill. Text on lime is limeInk. Never lime text on chalk or white.
 * - The pure data colours are too light for text on white (winner 3.1:1, error 4.4:1), so text uses
 *   the darker *Ink shades. Every text pair below passes WCAG AA (4.5:1); scripts/contrast.mjs checks.
 */
export const theme = {
  // Brand
  primary: '#0E5E45', // turf green: headers, primary buttons, active tabs
  primaryDark: '#0A4634', // pressed / borders on turf
  primaryTint: '#DCEBE3', // selected chips, table headers (turf text on it 6.3:1)
  primarySoft: '#EEF5F0', // quiet panels, selected cards
  onPrimary: '#FFFFFF', // text on turf (7.8:1)
  accent: '#D4F23C', // ball lime: live and score badges, serve ball, focus ring (fill only)
  onAccent: '#1B2A0A', // text on lime (12:1)

  // Surfaces and text
  bg: '#F4F7F1', // chalk page background
  card: '#FFFFFF',
  panel: '#EAF1EC', // tiles, empty states (muted text on it 4.9:1)
  line: '#C9D3CC', // table and card borders
  lineSoft: '#DFE6E1', // dividers inside cards
  ink: '#16241D', // body text (14.9:1 on chalk)
  muted: '#5B6B62', // secondary text (5.2:1 on chalk, 5.6:1 on white)
  overlay: 'rgba(10, 30, 22, 0.45)', // modal backdrop

  // Data colours: stats only
  winner: '#1FA855', // bars, dots, heatmap, chart lines
  winnerInk: '#15703A', // winner text on white or winnerBg
  winnerBg: '#DFF3E5',
  error: '#D64545',
  errorInk: '#A82E2E',
  errorBg: '#FBE4E4',
  neutral: '#8A958F', // zero lines, "no data" bars
  warnBg: '#FFF2CC', // pressure moments, MVP
  warnInk: '#7F6000',

  // Teams (identity, not brand): Team A turf, Team B gold
  teamA: '#0E5E45',
  teamB: '#BF9000',
  teamBInk: '#7F6000', // Team B text on white (5.9:1)
  onTeamB: '#2B2100', // text on the gold band (5.5:1)
  teamBOnPrimary: '#FFD966', // Team B name in the turf header (5.7:1)
  teamASoft: '#EEF5F0',
  teamBSoft: '#FFF7E0',

  // Player colours by court place, in team families
  slotALeft: '#0E5E45',
  slotARight: '#2E8C9A',
  slotBLeft: '#BF9000',
  slotBRight: '#7F6000',
} as const;

export type ThemeKey = keyof typeof theme;

const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Writes every token onto :root as a CSS custom property, e.g. primaryTint -> --primary-tint. */
export function applyTheme(root: HTMLElement = document.documentElement) {
  for (const [k, v] of Object.entries(theme)) root.style.setProperty(`--${kebab(k)}`, v);
}
