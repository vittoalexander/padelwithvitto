// Renders the app icons (PNG) and favicon (SVG) from the logo artwork, in the colours of src/theme.ts. Run: npm run icons
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { theme } from '../src/theme.ts';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');

const art = `
  <g transform="rotate(-35 32 32)">
    <ellipse cx="32" cy="24" rx="13" ry="15" fill="${theme.card}"/>
    <circle cx="27" cy="19" r="1.8" fill="${theme.primary}"/>
    <circle cx="33" cy="17" r="1.8" fill="${theme.primary}"/>
    <circle cx="37" cy="23" r="1.8" fill="${theme.primary}"/>
    <circle cx="28" cy="26" r="1.8" fill="${theme.primary}"/>
    <circle cx="33" cy="30" r="1.8" fill="${theme.primary}"/>
    <rect x="29.5" y="38" width="5" height="16" rx="2.5" fill="${theme.teamB}"/>
  </g>
  <circle cx="48" cy="46" r="7" fill="${theme.accent}"/>
  <path d="M42 44 q6 3 12 0" stroke="${theme.card}" stroke-width="1.6" fill="none"/>`;

/** rounded: transparent corners (browser icon); square: full bleed (iOS, maskable); inset: shrink art into the safe zone. */
const svg = ({ rounded = true, inset = 1 } = {}) => {
  const off = (64 - 64 * inset) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" ${rounded ? 'rx="14"' : ''} fill="${theme.primary}"/>
  <g transform="translate(${off} ${off}) scale(${inset})">${art}</g>
</svg>`;
};

mkdirSync(join(pub, 'icons'), { recursive: true });
writeFileSync(join(pub, 'favicon.svg'), svg());

const jobs = [
  { file: 'icons/icon-192.png', size: 192, opts: { rounded: true } },
  { file: 'icons/icon-512.png', size: 512, opts: { rounded: true } },
  { file: 'icons/icon-maskable-512.png', size: 512, opts: { rounded: false, inset: 0.72 } },
  { file: 'apple-touch-icon.png', size: 180, opts: { rounded: false, inset: 0.86 } },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const j of jobs) {
  await page.setViewportSize({ width: j.size, height: j.size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg(j.opts).replace('<svg ', `<svg width="${j.size}" height="${j.size}" `)}</body></html>`,
  );
  await page.screenshot({ path: join(pub, j.file), omitBackground: true, clip: { x: 0, y: 0, width: j.size, height: j.size } });
  console.log('wrote', j.file);
}
await browser.close();
