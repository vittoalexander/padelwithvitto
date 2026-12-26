// Colour rules for the Court turf theme. Run: npm run check:colors
// 1. No navy anywhere: the old Navy Pro values, and no dark blue of any kind.
// 2. src/theme.ts is the only source file with hex colours.
// 3. Every text pair the theme declares passes WCAG AA (4.5:1). Rendered pages are checked by axe in npm run e2e.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { categoryTones, heat, levelTones, theme, typeTones } from '../src/theme.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = [...walk(join(root, 'src')).filter((f) => /\.(tsx?|css)$/.test(f)), ...walk(join(root, 'public')).filter((f) => f.endsWith('.svg')), join(root, 'index.html'), join(root, 'vite.config.ts'), join(root, 'scripts/gen-icons.mjs')];

// Every blue the Navy Pro look used, plus its blue-grey tints.
const OLD_NAVY = ['1F3864', '2D4D85', '0F2142', '1B2D52', '22365F', '2B3F6B', '2F5597', '4A74B8', '4F81BD', '8A9BBB', '8FAADC', '9DB9E3', 'B5CBEC', 'D3E0F4', 'E8EEF9', 'D9E1F2', 'F3F6FB', 'F2F5FA', 'E6EAF2', 'DDE3EE', 'EEF2FA', 'EEF3FB', 'DFEAF9', '9FB0D0', 'B9C3D6', '1F5F8B'];
const OLD_RGBA = [/rgba\(\s*15,\s*25,\s*45/, /rgba\(\s*31,\s*56,\s*100/, /rgba\(\s*79,\s*129,\s*189/];

const hsl = (h) => {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const hue = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (hue * 60 + 360) % 360, s, l };
};
const isNavy = (hex) => {
  const { h, s, l } = hsl(hex);
  return h >= 200 && h <= 255 && s >= 0.2 && l < 0.5;
};

const problems = [];
for (const f of files) {
  const rel = relative(root, f);
  const text = readFileSync(f, 'utf8');
  for (const m of text.matchAll(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z])/g)) {
    const hex = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
    const line = text.slice(0, m.index).split('\n').length;
    if (OLD_NAVY.includes(hex.toUpperCase())) problems.push(`${rel}:${line} old navy #${m[1]}`);
    else if (isNavy(hex)) problems.push(`${rel}:${line} navy-like #${m[1]}`);
    if (rel.startsWith('src') && rel !== 'src/theme.ts') problems.push(`${rel}:${line} hex colour outside src/theme.ts: #${m[1]}`);
  }
  for (const re of OLD_RGBA) if (re.test(text)) problems.push(`${rel} old navy rgba ${re}`);
}

// Contrast of the declared text pairs
const lum = (h) => {
  const c = [0, 2, 4].map((i) => parseInt(h.replace('#', '').slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const t = theme;
const pairs = [
  ['onPrimary on primary', t.onPrimary, t.primary], ['onAccent on accent', t.onAccent, t.accent], ['ink on bg', t.ink, t.bg], ['ink on card', t.ink, t.card],
  ['muted on bg', t.muted, t.bg], ['muted on card', t.muted, t.card], ['muted on panel', t.muted, t.panel], ['muted on primarySoft', t.muted, t.primarySoft], ['muted on primaryTint', t.muted, t.primaryTint],
  ['primary on card', t.primary, t.card], ['primary on bg', t.primary, t.bg], ['primary on primaryTint', t.primary, t.primaryTint], ['primary on panel', t.primary, t.panel],
  ['winnerInk on card', t.winnerInk, t.card], ['winnerInk on winnerBg', t.winnerInk, t.winnerBg], ['errorInk on card', t.errorInk, t.card], ['errorInk on errorBg', t.errorInk, t.errorBg],
  ['warnInk on warnBg', t.warnInk, t.warnBg], ['teamBInk on card', t.teamBInk, t.card], ['teamBInk on teamBSoft', t.teamBInk, t.teamBSoft], ['onTeamB on teamB', t.onTeamB, t.teamB], ['teamBOnPrimary on primary', t.teamBOnPrimary, t.primary],
  ...heat.winner.map((bg, i) => [`heat winner step ${i}`, heat.winnerText[i], bg]),
  ...heat.error.map((bg, i) => [`heat error step ${i}`, heat.errorText[i], bg]),
  ...Object.entries({ ...levelTones, ...typeTones, ...categoryTones }).map(([k, v]) => [`pill ${k}`, v.fg, v.bg]),
];
let worst = 99;
for (const [name, fg, bg] of pairs) {
  const r = ratio(fg, bg);
  worst = Math.min(worst, r);
  if (r < 4.5) problems.push(`contrast ${name}: ${r.toFixed(2)}:1 (needs 4.5)`);
}
// Every CSS variable used must be defined: by the theme, in a stylesheet, or set inline ('--c').
const kebab = (k) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const defined = new Set(Object.keys(theme).map(kebab));
const used = new Map();
for (const f of files.filter((x) => /\.(tsx?|css)$/.test(x))) {
  const text = readFileSync(f, 'utf8');
  for (const m of text.matchAll(/--([a-z][a-z0-9-]*)\s*:/g)) defined.add(m[1]);
  for (const m of text.matchAll(/['"]--([a-z][a-z0-9-]*)['"]/g)) defined.add(m[1]);
  for (const m of text.matchAll(/var\(--([a-z][a-z0-9-]*)/g)) used.set(m[1], relative(root, f));
}
for (const [v, f] of used) if (!defined.has(v)) problems.push(`${f} uses var(--${v}), which nothing defines`);
// Lime is a fill only: never a text colour
if (/color:\s*var\(--accent\)/.test(readFileSync(join(root, 'src/styles.css'), 'utf8'))) problems.push('styles.css uses lime (--accent) as a text colour');

console.log(`Scanned ${files.length} files, ${pairs.length} text pairs (worst ${worst.toFixed(2)}:1).`);
if (problems.length) {
  console.log(problems.map((p) => `FAIL  ${p}`).join('\n'));
  process.exit(1);
}
console.log('PASS  no navy, hex colours only in src/theme.ts, all theme text pairs ≥ 4.5:1, lime never used as text');
