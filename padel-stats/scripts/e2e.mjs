// Browser checks for the done-when list, on an iPad-sized screen, against the production build
// in device-only mode (no database needed). Run: npm run build && npm run e2e
// Set E2E_URL to test a deployed copy instead of the local preview.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.env.E2E_SHOTS ?? join(root, 'test-results');
mkdirSync(shots, { recursive: true });
const demo = JSON.parse(readFileSync(join(root, 'src/demo/demoData.json'), 'utf8'));
const pid = Object.fromEntries(demo.players.map((p) => [p.name, p.id]));

const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass: !!pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// ---------- Court turf: rendered contrast (axe-core), tap targets and theme colours ----------
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const contrast = [];
/** Runs axe's WCAG AA colour-contrast rule on what is on screen now. */
async function audit(label, p = page) {
  await p.waitForTimeout(250); // let transitions settle
  await p.evaluate(axeSource);
  const r = await p.evaluate(() => window.axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] }, resultTypes: ['violations'] }));
  const nodes = r.violations.flatMap((v) => v.nodes.map((n) => `${n.target.join(' ')}: ${n.any[0]?.data ? `${n.any[0].data.contrastRatio}:1 ${n.any[0].data.fgColor} on ${n.any[0].data.bgColor}` : n.failureSummary}`));
  contrast.push({ label, nodes });
}
/** Visible buttons on the tagging screen smaller than 44 x 44 px. */
const smallTargets = (p = page) =>
  p.evaluate(() =>
    [...document.querySelectorAll('.live-screen button, .live-screen [role=button]')]
      .filter((b) => b.offsetParent && getComputedStyle(b).visibility !== 'hidden')
      .map((b) => ({ id: b.dataset.testid || b.className || b.innerText, r: b.getBoundingClientRect() }))
      .filter((x) => x.r.width < 44 || x.r.height < 44)
      .map((x) => `${String(x.id).slice(0, 24)} ${Math.round(x.r.width)}x${Math.round(x.r.height)}`),
  );
const { theme } = await import('../src/theme.ts');
const rgb = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const cssOf = (sel, prop, p = page) => p.locator(sel).first().evaluate((e, pr) => getComputedStyle(e)[pr], prop);
const themeSeen = {};
const targetRuns = [];

// ---------- Server ----------
let server = null;
let base = process.env.E2E_URL;
if (!base) {
  base = 'http://localhost:4173/';
  server = spawn(join(root, 'node_modules/.bin/vite'), ['preview', '--port', '4173', '--strictPort'], { cwd: root, stdio: 'pipe', env: { ...process.env, VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' } });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}

const browser = await chromium.launch();
const errors = [];
const watch = (page, label) => {
  page.on('console', (m) => m.type() === 'error' && errors.push(`${label}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
};

const ipad = { ...devices['iPad Pro 11 landscape'], deviceScaleFactor: 1 };
const ctx = await browser.newContext({ ...ipad, acceptDownloads: true });
const page = await ctx.newPage();
watch(page, 'landscape');
const go = (hash, p = page) => p.goto(`${base}#${hash}`);
const text = async (sel, p = page) => (await p.locator(sel).first().innerText()).trim();
const pmStr = (n) => (n > 0 ? `+${n}` : String(n));
const num = (s) => Number(String(s).replace('+', ''));

// ---------- Tagging helpers: every point is fully described ----------
const hold = async (p, id) => {
  const b = await p.getByTestId(id).boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await p.mouse.down();
  await p.waitForTimeout(650);
  await p.mouse.up();
};
const yes = (p = page) => p.getByRole('alertdialog').getByRole('button', { name: 'Yes' }).click();
const no = (p = page) => p.getByRole('alertdialog').getByRole('button', { name: 'No' }).click();
/** Winner: tap, shot, first-bounce quadrant, confirm = 4 taps. */
async function win(box, { shot = 'smash', quad = 'back-left', p = page } = {}) {
  await p.getByTestId(box).tap();
  await p.getByTestId(`shot-${shot}`).click();
  await p.getByTestId(`quad-${quad}`).click();
  await yes(p);
  await p.getByTestId('panel-done').waitFor({ state: 'attached' });
}
/** Unforced error: hold, shot, miss direction, court spot, confirm = 5 taps. */
async function miss(box, { shot = 'bh', dir = 'net', spot = 'own-net-left', p = page } = {}) {
  await hold(p, box);
  await p.getByTestId(`shot-${shot}`).click();
  await p.getByTestId(`dir-${dir}`).click();
  await p.getByTestId(`spot-${spot}`).click();
  await yes(p);
  await p.getByTestId('panel-done').waitFor({ state: 'attached' });
}
const pointsOf = (p, id) =>
  p.evaluate(async (matchId) => {
    const open = indexedDB.open('padel-stats');
    const dbx = await new Promise((r) => (open.onsuccess = () => r(open.result)));
    const all = await new Promise((r) => {
      const req = dbx.transaction('points').objectStore('points').index('match_id').getAll(matchId);
      req.onsuccess = () => r(req.result);
    });
    dbx.close();
    return all.sort((a, b) => a.seq - b.seq);
  }, id);
const seg = (p, group, name) => p.getByRole('radiogroup', { name: group, exact: true }).getByRole('radio', typeof name === 'string' ? { name, exact: true } : { name });
/** Level 1-7 on the slider, with the keyboard (Home = 1, then one step right per level). */
async function setLevel(p, n) {
  const s = p.getByRole('slider', { name: 'Level' });
  await s.focus();
  await s.press('Home');
  for (let i = 1; i < n; i++) await s.press('ArrowRight');
}
const boxOf = { Andi: 'box-A-left', Bima: 'box-A-right', Raka: 'box-B-left', Dimas: 'box-B-right' };
const servingBox = async (p = page) => {
  for (const [name, id] of Object.entries(boxOf)) if (await p.getByTestId(id).getByTestId('serving').count()) return name;
  return null;
};
const histCount = async (p = page) => Number(/\((\d+)\)/.exec(await text('[data-testid=history]', p))[1]);
const score = async (p = page) => `${await text('[data-testid=points-A]', p)}-${await text('[data-testid=points-B]', p)}`;
/** Answers the server prompt (asked when a team serves for the first time) if it is open. */
async function answerServerPrompt(name, p = page) {
  const prompt = p.getByTestId('server-prompt');
  if (!(await prompt.isVisible())) return null;
  const options = await prompt.getByRole('button').allInnerTexts();
  await p.getByTestId(`serve-${pid[name]}`).click();
  await prompt.waitFor({ state: 'detached' });
  return options.map((o) => o.split('\n')[0]);
}

try {
  // ---------- Roster from the demo data ----------
  await go('/');
  await page.getByTestId('load-demo').click();
  await page.getByTestId('match-card').first().waitFor();
  check('Demo data loads (2 teams, 4 players, 4 matches)', (await page.getByTestId('match-card').count()) === 4);
  await audit('Matches (dashboard)');

  // ---------- Phase 3: colours for type, category and level on the dashboard ----------
  const pillBg = async (testid, label) => page.getByTestId(testid).filter({ hasText: label }).first().evaluate((e) => getComputedStyle(e).backgroundColor);
  const tones = [await pillBg('type-pill', 'Tournament'), await pillBg('type-pill', 'Training'), await pillBg('type-pill', 'League'), await pillBg('type-pill', 'Social')];
  const catTones = [await pillBg('category-pill', 'Gold'), await pillBg('category-pill', 'Silver'), await pillBg('category-pill', 'Bronze')];
  const lv = await page.getByTestId('level-pill').allInnerTexts();
  check('Match types, categories and levels each have their own colour', new Set(tones).size === 4 && new Set(catTones).size === 3 && lv.every((l) => /^L[1-7]/.test(l)), `type fills ${tones.join(' / ')}; levels ${[...new Set(lv)].join(', ')}`);

  // ---------- Phase 3: same team on both sides; a player can't be picked twice ----------
  await go('/new');
  await page.getByTestId('team-a').selectOption({ label: 'South Gold' });
  await page.getByTestId('team-b').selectOption({ label: 'South Gold' });
  const sameNote = await page.getByTestId('same-team-note').isVisible();
  const rakaUsed = await page.getByTestId(`pick-${pid.Raka}`).isDisabled();
  const slotTexts = await Promise.all(['a-left', 'a-right', 'b-left', 'b-right'].map((k) => text(`[data-testid=slot-${k}]`)));
  await page.getByTestId(`pick-${pid.Andi}`).click(); // fills the first empty slot (B left)
  await page.getByTestId(`pick-${pid.Bima}`).click();
  const filled = await Promise.all(['b-left', 'b-right'].map((k) => text(`[data-testid=slot-${k}]`)));
  check(
    'New match: the same team can play itself, and a player already picked is greyed out',
    sameNote && rakaUsed && /Raka/.test(slotTexts[0]) && /Dimas/.test(slotTexts[1]) && /Andi/.test(filled[0]) && /Bima/.test(filled[1]),
    `South Gold vs South Gold: A = ${slotTexts[0].split('\n')[0]} + ${slotTexts[1].split('\n')[0]}; Raka disabled for side B; B filled with Andi + Bima`,
  );
  const slider = page.getByRole('slider', { name: 'Level' });
  const unsetHelp = await text('[data-testid=level-help]');
  const lvTexts = [];
  for (const n of [1, 3, 7]) {
    await setLevel(page, n);
    lvTexts.push(await text('[data-testid=level-help]'));
  }
  check(
    'Level is a 1-7 (Playtomic) slider; the description follows it as it slides',
    (await slider.getAttribute('min')) === '1' && (await slider.getAttribute('max')) === '7' && /Slide or tap/.test(unsetHelp) && /Level 1 · Beginner/.test(lvTexts[0]) && /Level 3 · Intermediate/.test(lvTexts[1]) && /Level 7 · Professional/.test(lvTexts[2]),
    lvTexts.map((t) => t.split('(')[0].trim()).join(' → '),
  );

  // ---------- Phase 1: setup with required fields only, then server 1 only ----------
  await go('/');
  await go('/new');
  await page.getByTestId('team-a').waitFor();
  const t0 = Date.now();
  let taps = 0;
  await page.getByTestId('team-a').selectOption({ label: 'South Navy' });
  await page.getByTestId('team-b').selectOption({ label: 'South Gold' });
  taps += 2;
  await seg(page, 'Match type', 'Training').click();
  await seg(page, 'Category', 'Training').click();
  await setLevel(page, 3);
  await seg(page, 'Source', 'Live').click();
  taps += 4;
  await page.getByTestId('setup-next').click();
  taps++;
  await page.getByTestId(`serve-${pid.Andi}`).click();
  taps++;
  await page.getByTestId('live').waitFor();
  const setupMs = Date.now() - t0;
  await audit('Tagging screen, waiting for a tap');
  targetRuns.push({ state: 'waiting', small: await smallTargets() });
  themeSeen.tagging = (await cssOf('.live-top', 'backgroundColor')) === rgb(theme.primary) && (await cssOf('.live-screen', 'backgroundColor')) === rgb(theme.bg);
  themeSeen.scoreboard = (await cssOf('[data-testid=points-A]', 'backgroundColor')) === rgb(theme.accent) && (await cssOf('[data-testid=points-A]', 'color')) === rgb(theme.onAccent) && (await cssOf('.sb-cur', 'backgroundColor')) === rgb(theme.primary);
  check('Match setup takes ≤ 30 s with only the required fields', setupMs < 30000, `${taps} taps incl. server 1, ${(setupMs / 1000).toFixed(1)} s automated; ~2 s per tap by hand ≈ ${taps * 2} s`);
  const matchId = /match\/([^/]+)\/live/.exec(page.url())[1];
  const chips = await Promise.all([1, 2, 3, 4].map((i) => text(`[data-testid=chip-${i}]`)));
  check('Only server 1 is needed to start; server 3 is their partner, 2 and 4 wait', /Andi/.test(chips[0]) && /Not picked/.test(chips[1]) && /Bima/.test(chips[2]) && /Not picked/.test(chips[3]), chips.map((c) => c.replace(/\s+/g, ' ')).join(' | '));

  // ---------- Every point fully described; rotation with server 2 asked at game 2 ----------
  const order = ['Andi', 'Raka', 'Bima', 'Dimas'];
  const rotationSeen = [];
  const prompts = [];
  for (let g = 0; g < 8; g++) {
    if (g === 1) await page.getByTestId('server-prompt').waitFor({ timeout: 4000 });
    else await page.waitForTimeout(120);
    const asked = await answerServerPrompt('Raka');
    if (asked) prompts.push({ game: g + 1, options: asked });
    rotationSeen.push(await servingBox());
    for (let p = 0; p < 4; p++) await win(g % 2 === 0 ? 'box-A-left' : 'box-B-right', { shot: p % 2 ? 'vibora' : 'smash' });
  }
  check(
    'Server 2 is asked when that team first serves (game 2), only from that team',
    prompts.length === 1 && prompts[0].game === 2 && prompts[0].options.join(',') === 'Raka,Dimas',
    prompts.map((x) => `game ${x.game}: ${x.options.join(' or ')}`).join('; '),
  );
  check('Server rotation: games 3-8 get the right server with no prompt', rotationSeen.join() === [...order, ...order].join(), rotationSeen.join(' → '));
  const games = `${await text('[data-testid=games-A]')}-${await text('[data-testid=games-B]')}`;
  check('Games count up from the tagged points', games === '4-4', `games ${games}`);

  // ---------- Mandatory steps: the next point waits until this one is described ----------
  const h0 = await histCount();
  await page.getByTestId('box-B-left').tap(); // Raka winner, not described yet
  await page.getByTestId('panel-shot').waitFor();
  await audit('Tagging screen, describing a point (shot)');
  targetRuns.push({ state: 'describing: shot', small: await smallTargets() });
  await page.getByTestId('box-A-right').tap(); // blocked
  await hold(page, 'box-A-left'); // blocked
  await page.locator('.toast', { hasText: 'first' }).waitFor();
  const toastText = await text('.toast');
  const h1 = await histCount();
  const blockedOk = h1 === h0 + 1 && /Finish point #\d+ first/.test(toastText) && (await page.getByTestId('panel-shot').isVisible());
  let wTaps = 1;
  await page.getByTestId('shot-bandeja').click();
  wTaps++;
  const noSkip = (await page.getByTestId('skip').count()) === 0;
  await page.getByTestId('quad-net-right').click();
  wTaps++;
  await yes();
  wTaps++;
  await page.getByTestId('panel-done').waitFor();
  const afterWinner = await score();
  let eTaps = 1;
  await hold(page, 'box-A-right'); // Bima unforced error -> point to Team B
  await page.getByTestId('shot-fh').click();
  eTaps++;
  await page.getByTestId('dir-net').click();
  eTaps++;
  await page.getByTestId('step-back').click(); // back to the direction
  const backOk = await page.getByTestId('panel-dir').isVisible();
  await page.getByTestId('dir-net').click();
  await page.getByTestId('spot-own-net-right').click();
  eTaps++;
  await yes();
  eTaps++;
  await page.getByTestId('panel-done').waitFor();
  const afterError = await score();
  const bimaErrors = await page.getByTestId('box-A-right').getByTestId('errors').innerText();
  const stored1 = await pointsOf(page, matchId);
  const [pw, pe] = stored1.slice(-2);
  check(
    'Each point must be described before the next: tap/hold is blocked until then, no skip',
    blockedOk && noSkip && backOk && wTaps === 4 && eTaps === 5,
    `2 extra taps added no point ("${toastText}"); winner = ${wTaps} taps, error = ${eTaps} taps; "‹ Back" works`,
  );
  check(
    'Winner adds a point to the tagging team; error adds a point to the other team',
    afterWinner === '0-15' && afterError === '0-30' && bimaErrors === '1',
    `after Raka's winner ${afterWinner}, after Bima's error ${afterError}`,
  );
  check(
    'Court places are saved from the hitter\'s view',
    pw.shot === 'bandeja' && pw.bounce_zone === 'opp:net-right' && pe.shot === 'fh' && pe.miss_dir === 'net' && pe.miss_spot === 'own:net-right',
    `winner ${pw.bounce_zone}, error ${pe.miss_dir} / ${pe.miss_spot}`,
  );

  // ---------- Diagram and quadrant: every tap asks to confirm; "No" keeps the step open ----------
  await hold(page, 'box-A-right');
  await page.getByTestId('shot-bandeja').click();
  await page.getByTestId('dir-long').click();
  const spots = page.locator('[data-testid^=spot-]');
  const nSpots = await spots.count();
  let allConfirm = true;
  for (let i = 0; i < nSpots; i++) {
    await spots.nth(i).click();
    if (!(await page.getByRole('alertdialog').isVisible())) allConfirm = false;
    await no();
    if (!(await page.getByTestId('panel-spot').isVisible())) allConfirm = false;
  }
  await page.getByTestId('spot-opp-side-left-1').click();
  const q = await text('.confirm-q');
  await yes();
  await page.getByTestId('box-B-right').tap();
  await page.getByTestId('shot-vibora').click();
  const quads = page.locator('[data-testid^=quad-]');
  let quadConfirm = (await quads.count()) === 4;
  for (let i = 0; i < 4; i++) {
    await quads.nth(i).click();
    if (!(await page.getByRole('alertdialog').isVisible())) quadConfirm = false;
    await no();
  }
  await page.getByTestId('quad-back-right').click();
  await yes();
  await page.getByTestId('panel-done').waitFor();
  const stored2 = await pointsOf(page, matchId);
  const [de, dw] = stored2.slice(-2);
  check(
    'Diagram and quadrant taps always ask to confirm; both are required',
    allConfirm && quadConfirm && nSpots === 26 && q === 'First side glass, left?' && de.miss_spot === 'opp:side-left-1' && de.miss_dir === 'long' && dw.bounce_zone === 'opp:back-right',
    `${nSpots} diagram spots + 4 quadrants each asked; "No" kept the step open; saved ${de.miss_spot} and ${dw.bounce_zone}`,
  );

  // ---------- Pop-ups for decisive points ----------
  // Game 9 went to South Gold (the points above): 4-5, golden point. Game 10: Raka serves.
  const popup = page.getByTestId('popup');
  const popupWith = async (t) => {
    await popup.filter({ hasText: t }).waitFor({ timeout: 2500 }).catch(() => {});
    return (await popup.count()) ? (await popup.innerText()).replace(/\n/g, ' · ') : null;
  };
  await page.waitForTimeout(150);
  const g10 = await servingBox();
  await win('box-A-left');
  await win('box-A-left');
  await win('box-A-left'); // 0-40 on Raka's serve
  const bp = await popupWith('Break point');
  await page.waitForTimeout(2300);
  const bpGone = (await popup.count()) === 0;
  await win('box-B-left');
  await win('box-B-left');
  await win('box-B-left'); // 40-40: golden point, and South Gold serve for the set at 5-4
  const gp = await popupWith('Golden point');
  await page.screenshot({ path: join(shots, 'live-popup.png') });
  await audit('Tagging screen, golden point pop-up');
  check(
    'Pop-ups for decisive points, gone after about 2 seconds',
    /^Break point South Navy/.test(bp ?? '') && /^Golden point/.test(gp ?? '') && /Set point South Gold/.test(gp ?? '') && /Break point South Navy/.test(gp ?? '') && bpGone,
    `at 0-40 (${g10} serving): "${bp}"; at 40-40: "${gp}"`,
  );
  await win('box-B-left'); // South Gold win the golden point: set 1 6-4

  // ---------- Undo then Redo ----------
  const snapshot = async () =>
    JSON.stringify({
      // Set and game boxes (the running-time box keeps ticking, so it is left out).
      score: (await page.locator('[data-testid=scoreboard] section:not(.time)').allInnerTexts()).join(' | '),
      boxes: await Promise.all(Object.values(boxOf).map(async (id) => [await page.getByTestId(id).getByTestId('winners').innerText(), await page.getByTestId(id).getByTestId('errors').innerText(), await page.getByTestId(id).getByTestId('pm').innerText()])),
      hist: await histCount(),
      db: (await pointsOf(page, matchId)).map(({ updated_at, ...p }) => p),
    });
  await page.waitForTimeout(300);
  const before = await snapshot();
  await page.getByTestId('undo').click();
  const undoQ = await text('.confirm-q');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Undo' }).click();
  await page.waitForTimeout(300);
  const middle = await snapshot();
  await page.getByTestId('redo').click();
  await page.waitForTimeout(300);
  const after = await snapshot();
  check('Undo (with confirm) then Redo restores the exact same state', undoQ.startsWith('Undo point #') && middle !== before && after === before, 'score, all 4 boxes, history count and stored points identical');
  await page.screenshot({ path: join(shots, 'live-landscape.png') });

  // ---------- Swap ends (view only) ----------
  const yOf = async (id) => (await page.getByTestId(id).boundingBox()).y;
  const aTop = (await yOf('box-A-left')) < (await yOf('box-B-left'));
  await page.getByTestId('swap').click();
  const bTop = (await yOf('box-B-left')) < (await yOf('box-A-left'));
  const wBefore = Number(await page.getByTestId('box-A-left').getByTestId('winners').innerText());
  await win('box-A-left');
  const wAfter = Number(await page.getByTestId('box-A-left').getByTestId('winners').innerText());
  await page.getByTestId('swap').click();
  const backTop = (await yOf('box-A-left')) < (await yOf('box-B-left'));
  check('Swap ends: the other team moves to the top, and a tap still counts for the right player', aTop && bTop && backTop && wAfter === wBefore + 1, `Andi winners ${wBefore} → ${wAfter} while swapped`);

  // ---------- Phase 2: evolution = player boxes, on the match just tagged ----------
  const boxPm = {};
  for (const [name, id] of Object.entries(boxOf)) boxPm[name] = num(await page.getByTestId(id).getByTestId('pm').innerText());
  await page.getByRole('button', { name: 'Leave tagging' }).click();
  await page.getByTestId('tab-evolution').click();
  await seg(page, 'Which part of the match', 'Overall').click();
  await page.getByTestId('evolution-chart').locator('svg').first().waitFor();
  const evoA = num(await text('[data-testid=evo-final-A]'));
  const evoB = num(await text('[data-testid=evo-final-B]'));
  const labels = await page.getByTestId('evolution-chart').locator('svg text').allTextContents();
  const endA = labels.find((l) => l.startsWith('South Navy '));
  const endB = labels.find((l) => l.startsWith('South Gold '));
  check(
    'Team plus-minus on the evolution chart = sum of the player boxes',
    evoA === boxPm.Andi + boxPm.Bima && evoB === boxPm.Raka + boxPm.Dimas && endA === `South Navy ${pmStr(evoA)}` && endB === `South Gold ${pmStr(evoB)}`,
    `chart end labels "${endA}", "${endB}"; boxes Andi ${pmStr(boxPm.Andi)} + Bima ${pmStr(boxPm.Bima)}, Raka ${pmStr(boxPm.Raka)} + Dimas ${pmStr(boxPm.Dimas)}`,
  );
  await seg(page, 'Lines per pair or per player', 'Individual').click();
  const indLabels = await page.getByTestId('evolution-chart').locator('svg text').allTextContents();
  check("Individual view: one line per player, each ending at that player's box", Object.keys(boxPm).every((n) => indLabels.includes(`${n} ${pmStr(boxPm[n])}`)), Object.keys(boxPm).map((n) => `${n} ${pmStr(boxPm[n])}`).join(', '));
  await seg(page, 'Lines per pair or per player', 'Pair').click();

  // ---------- Race to 4: match point pop-up, then the finish flag lights up ----------
  await go('/');
  await go('/new');
  await page.getByTestId('team-a').selectOption({ label: 'South Navy' });
  await page.getByTestId('team-b').selectOption({ label: 'South Gold' });
  await seg(page, 'Match type', 'Tournament').click();
  await seg(page, 'Category', 'Open').click();
  await setLevel(page, 5);
  await seg(page, 'Source', 'YouTube').click();
  await seg(page, 'Format type', 'One set / race').click();
  await seg(page, 'Format', 'Race to 4').click();
  await page.getByTestId('setup-next').click();
  await page.getByTestId(`serve-${pid.Andi}`).click();
  await page.getByTestId('live').waitFor();
  let mp = null;
  for (let g = 0; g < 4; g++) {
    await page.waitForTimeout(120);
    await answerServerPrompt('Dimas');
    for (let p = 0; p < 4; p++) {
      await win('box-A-left', { shot: p % 2 ? 'bandeja' : 'smash' });
      if (g === 3 && p === 2) mp = await popupWith('Match point');
    }
  }
  await popupWith('Game, set and match');
  const over = await page.getByTestId('popup').innerText().catch(() => '');
  const pulse = await page.getByTestId('finish').evaluate((e) => e.classList.contains('pulse'));
  const banner = await page.getByTestId('match-over').isVisible();
  await page.getByTestId('box-B-left').tap();
  await page.locator('.toast', { hasText: 'Match point is done' }).waitFor();
  const doneToast = await text('.toast');
  await page.screenshot({ path: join(shots, 'live-match-over.png') });
  check(
    'Match point pop-up; after the last point the finish flag lights up',
    /Match point South Navy/.test(mp ?? '') && /Game, set and match/.test(over) && pulse && banner && /Match point is done/.test(doneToast),
    `"${mp}" then "${over.replace(/\n/g, ' · ')}"; flag pulsing; extra tap: "${doneToast}"`,
  );
  await page.getByTestId('finish').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Finish' }).click();
  await page.getByTestId('tab-home').waitFor();

  // ---------- WhatsApp report picture ----------
  await page.getByTestId('report-btn').click();
  await page.getByTestId('report-preview').waitFor();
  await page.waitForFunction(() => document.querySelector('[data-testid=report-preview]')?.complete);
  const dims = await page.getByTestId('report-preview').evaluate((img) => [img.naturalWidth, img.naturalHeight]);
  const [dlr] = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-download').click()]);
  const png = readFileSync(await dlr.path());
  const pngOk = png.subarray(1, 4).toString() === 'PNG' && png.readUInt32BE(16) === 1080 && png.readUInt32BE(20) === 1350;
  await page.keyboard.press('Escape');
  check('WhatsApp report: a 1080×1350 picture to share or download', dims[0] === 1080 && dims[1] === 1350 && pngOk && /\.png$/.test(dlr.suggestedFilename()), `${dlr.suggestedFilename()}, ${png.length} bytes`);

  // ---------- Every step fits with no scrolling: iPad Pro 11 portrait, and the smallest iPad (mini) both ways ----------
  const fitOn = async (label, dev, shot) => {
    const ctx = await browser.newContext({ ...dev, deviceScaleFactor: 1 });
    const pp = await ctx.newPage();
    watch(pp, label);
    await pp.goto(`${base}#/`);
    await pp.getByTestId('load-demo').click();
    await pp.getByTestId('match-card').first().waitFor();
    await pp.goto(`${base}#/new`);
    await pp.getByTestId('team-a').selectOption({ label: 'South Navy' });
    await pp.getByTestId('team-b').selectOption({ label: 'South Gold' });
    await seg(pp, 'Match type', 'Training').click();
    await seg(pp, 'Category', 'Training').click();
    await setLevel(pp, 3);
    await seg(pp, 'Source', 'Live').click();
    await pp.getByTestId('setup-next').click();
    await pp.getByTestId(`serve-${pid.Raka}`).click();
    await pp.getByTestId('live').waitFor();
    // Nothing scrolls: not the page, not the steps panel
    const noScroll = () =>
      pp.evaluate(() => {
        const body = document.querySelector('.side-panel .sp-body');
        return document.documentElement.scrollHeight <= window.innerHeight + 1 && body.scrollHeight <= body.clientHeight + 1;
      });
    const settle = () => pp.waitForTimeout(260); // the panel grows with a 0.2 s transition
    const fits = await noScroll();
    const boxH = Math.min(...(await Promise.all(['A-left', 'A-right', 'B-left', 'B-right'].map(async (b) => (await pp.getByTestId(`box-${b}`).boundingBox()).height))));
    await hold(pp, 'box-A-right');
    await settle();
    const shotFits = await noScroll();
    await pp.getByTestId('shot-bh').click();
    await pp.getByTestId('dir-long').click();
    await pp.getByTestId('panel-spot').waitFor();
    await settle();
    const spotFits =
      (await noScroll()) &&
      (await pp.evaluate(() => {
        const d = document.querySelector('.court-diagram').getBoundingClientRect();
        const body = document.querySelector('.side-panel .sp-body').getBoundingClientRect();
        return d.top >= body.top && d.bottom <= body.bottom + 1;
      }));
    if (shot) await pp.screenshot({ path: join(shots, shot) });
    await ctx.close();
    return { label, ok: fits && shotFits && spotFits && boxH >= 64, note: `${label}: boxes ${Math.round(boxH)} px${fits ? '' : ', page scrolls'}${shotFits ? '' : ', shots scroll'}${spotFits ? '' : ', diagram scrolls'}` };
  };
  const fitRuns = [
    await fitOn('portrait', devices['iPad Pro 11'], 'live-portrait.png'),
    await fitOn('mini portrait', devices['iPad Mini'], 'live-mini-portrait.png'),
    await fitOn('mini landscape', devices['iPad Mini landscape'], 'live-mini-landscape.png'),
  ];
  check('iPad Pro portrait and iPad mini both ways: shot tiles and the whole court diagram fit with no scrolling', fitRuns.every((r) => r.ok), fitRuns.map((r) => r.note).join('; '));

  // ---------- Phone: four players fit; the steps open as a sheet and close when done ----------
  const phone = await browser.newContext({ ...devices['iPhone 14'], deviceScaleFactor: 1 });
  const ph = await phone.newPage();
  watch(ph, 'phone');
  await ph.goto(`${base}#/`);
  await ph.getByTestId('load-demo').click();
  await ph.getByTestId('match-card').first().waitFor();
  await ph.goto(`${base}#/new`);
  await ph.getByTestId('team-a').selectOption({ label: 'South Navy' });
  await ph.getByTestId('team-b').selectOption({ label: 'South Gold' });
  await seg(ph, 'Match type', 'Training').click();
  await seg(ph, 'Category', 'Training').click();
  await setLevel(ph, 3);
  await seg(ph, 'Source', 'Live').click();
  await ph.getByTestId('setup-next').click();
  await ph.getByTestId(`serve-${pid.Andi}`).click();
  await ph.getByTestId('live').waitFor();
  const phFit = await ph.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const boxes = [...document.querySelectorAll('[data-testid^=box-]')].map((b) => b.getBoundingClientRect());
    return {
      noScroll: document.documentElement.scrollWidth <= vw && document.documentElement.scrollHeight <= vh + 1,
      inView: boxes.length === 4 && boxes.every((r) => r.left >= 0 && r.right <= vw && r.top >= 0 && r.bottom <= vh),
      minH: Math.min(...boxes.map((r) => r.height)),
    };
  });
  await ph.screenshot({ path: join(shots, 'live-phone.png') });
  await ph.getByTestId('box-A-left').tap();
  const sheetOpen = await ph.locator('.live-screen.sheet-open').isVisible();
  await ph.getByTestId('shot-smash').click();
  await ph.getByTestId('quad-back-left').click();
  await yes(ph);
  await ph.getByTestId('panel-done').waitFor({ state: 'attached' });
  const sheetClosed = (await ph.locator('.live-screen.sheet-open').count()) === 0;
  await miss('box-B-right', { p: ph, shot: 'fh', dir: 'right', spot: 'opp-fence-right' });
  const phPts = await histCount(ph);
  check(
    'Phone: four players fit; the steps slide up as a sheet and close when the point is described',
    phFit.noScroll && phFit.inView && phFit.minH >= 64 && sheetOpen && sheetClosed && phPts === 2,
    `no scrolling; smallest player box ${Math.round(phFit.minH)} px; 2 points tagged with every detail`,
  );
  await audit('Phone: tagging screen', ph);
  await phone.close();

  // ---------- Seeded and tagged matches: stats totals = history counts; CSV = one row per point ----------
  await go('/');
  const cards = page.getByTestId('match-card');
  await cards.first().waitFor();
  const nCards = await cards.count();
  let statsOk = true;
  let csvOk = true;
  const csvNotes = [];
  const expectedHeaders =
    'Match date,Match,Type,Category,Level,Source,Set,Game,Point,Tagged at,Player,Team,Side,Outcome,Plus-minus,Shot,Miss direction,First bounce,Miss spot,Server,Serve or return,Score before,Score after,Pressure point,Match ID,Point ID';
  for (let i = 0; i < nCards; i++) {
    await go('/');
    await page.getByTestId('match-card').nth(i).waitFor();
    await page.getByTestId('match-card').nth(i).getByRole('link', { name: 'Open' }).click();
    await page.getByTestId('tab-stats').click();
    const sw = Number(await text('[data-testid=stats-total-w]'));
    const se = Number(await text('[data-testid=stats-total-e]'));
    await page.getByTestId('tab-history').click();
    const hw = Number(/\((\d+)\)/.exec(await text('[data-testid=hist-count-w]'))[1]);
    const he = Number(/\((\d+)\)/.exec(await text('[data-testid=hist-count-e]'))[1]);
    const rows = await page.getByTestId('hist-row').count();
    if (sw !== hw || se !== he || rows !== hw + he) statsOk = false;
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('match-csv').click()]);
    const csv = readFileSync(await dl.path(), 'utf8');
    const lines = csv.trimEnd().split('\r\n');
    if (lines[0] !== expectedHeaders || lines.length - 1 !== rows) csvOk = false;
    csvNotes.push(`${rows} → ${lines.length - 1}`);
    if (i === 0) await page.screenshot({ path: join(shots, 'match-history.png') });
  }
  check('Stats page totals = history list counts (every match)', statsOk && nCards === 6, `${nCards} matches checked`);
  check('CSV: correct headers and one row per point', csvOk && nCards === 6, `points → rows: ${csvNotes.join(', ')}`);

  // ---------- Seeded 3-set match: team stats, period toggles, momentum, win chance, heatmaps ----------
  await go('/');
  await page.getByTestId('match-card').filter({ hasText: '7–6(3)' }).first().getByRole('link', { name: 'Open' }).click();
  await page.getByTestId('tab-home').click();
  const cardsTxt = await page.getByTestId('pcard').allInnerTexts();
  const pmOfCard = (t) => Number(/\n([+-]?\d+)\n/.exec(t)[1]);
  const bestPm = Math.max(...cardsTxt.map(pmOfCard));
  const mvpCards = cardsTxt.filter((t) => t.includes('MVP'));
  check('MVP badge on the player with the best plus-minus', mvpCards.length === 1 && pmOfCard(mvpCards[0]) === bestPm, `${mvpCards[0]?.split('\n')[0]} ${pmStr(bestPm)}`);

  await page.getByTestId('tab-stats').click();
  const frac = async (id, side) => {
    const v = await page.getByTestId(`ts-${id}`).locator('.ts-v').nth(side === 'A' ? 0 : 1).innerText();
    const m = /(\d+)\/(\d+)/.exec(v);
    return m ? [Number(m[1]), Number(m[2])] : [0, 0];
  };
  // Every service game lost ends on a break point the other team converted.
  const mirror = async () => {
    const [ha, hoa] = await frac('holds', 'A');
    const [hb, hob] = await frac('holds', 'B');
    const [ba] = await frac('breaks', 'A');
    const [bb] = await frac('breaks', 'B');
    return { ok: hoa + hob > 0 && bb === hoa - ha && ba === hob - hb, txt: `holds ${ha}/${hoa} vs ${hb}/${hob}, breaks won ${ba} vs ${bb}` };
  };
  const overall = await mirror();
  const serveA = await page.getByTestId('ts-serve').locator('.ts-v').first().innerText();
  await seg(page, 'Period', 'Set 1').click();
  const set1 = await mirror();
  const periodOpts = await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio').allInnerTexts();
  const heat = (await page.getByTestId('heat-winners').isVisible()) && (await page.getByTestId('heat-errors').isVisible());
  await page.screenshot({ path: join(shots, 'match-stats.png'), fullPage: true });
  check(
    'Team stats (FIP style): Team A left, Team B right, Overall / Set 1-3; breaks mirror holds',
    overall.ok && set1.ok && periodOpts.join() === 'Overall,Set 1,Set 2,Set 3' && /%/.test(serveA) && heat,
    `overall ${overall.txt}; set 1 ${set1.txt}; service points won A ${serveA.replace(/\n/g, ' ')}; heatmaps shown`,
  );
  // Per-set: the evolution chart and the stats agree for each set.
  let perSetOk = true;
  const perSet = [];
  for (const sn of ['Set 1', 'Set 2', 'Set 3']) {
    await page.getByTestId('tab-evolution').click();
    await seg(page, 'Which part of the match', sn).click();
    const fa = num(await text('[data-testid=evo-final-A]'));
    const fb = num(await text('[data-testid=evo-final-B]'));
    const sa = num(await text('[data-testid=box-sum-A]'));
    const sb = num(await text('[data-testid=box-sum-B]'));
    await page.getByTestId('tab-stats').click();
    await seg(page, 'Period', sn).click();
    const net = Number(await text('[data-testid=stats-total-w]')) - Number(await text('[data-testid=stats-total-e]'));
    if (fa !== sa || fb !== sb || fa + fb !== net) perSetOk = false;
    perSet.push(`${sn}: ${pmStr(fa)} / ${pmStr(fb)}`);
  }
  check("Evolution per set: each set starts at 0 and matches that set's stats", perSetOk, perSet.join('; '));
  await page.getByTestId('tab-evolution').click();
  await seg(page, 'Which part of the match', 'Overall').click();
  const evoParts = {
    sets: await page.getByTestId('set-team-chart').isVisible(),
    momentum: await page.getByTestId('momentum').isVisible(),
    win: await page.getByTestId('winchance-chart').isVisible(),
  };
  await page.screenshot({ path: join(shots, 'match-evolution.png'), fullPage: true });
  await audit('Match page, evolution and team stats');
  await page.getByTestId('tab-home').click();
  await audit('Match page, home (player cards)');
  themeSeen.stats = (await cssOf('.tabs button.on', 'color')) === rgb(theme.primary) && (await cssOf('.pc-stats .w', 'backgroundColor')) === rgb(theme.winnerBg) && (await cssOf('.pc-stats .e', 'backgroundColor')) === rgb(theme.errorBg);
  await page.getByTestId('tab-stats').click();
  await audit('Match page, stats tab (tables, heatmaps)');
  check('Evolution: set-by-set bars, momentum strip with 3+ error alerts, win chance', evoParts.sets && evoParts.momentum && evoParts.win, JSON.stringify(evoParts));

  // ---------- Player profile: 5-set moving average, goals, personal bests ----------
  await go('/roster');
  await page.getByRole('link', { name: 'Andi' }).first().click();
  await page.getByTestId('sets-table-toggle').click();
  await audit('Player profile');
  const pmCells = await page.locator('[data-testid=sets-table] tbody tr td:nth-child(7)').allInnerTexts();
  const smaCells = await page.getByTestId('sma-cell').allInnerTexts();
  const pms = pmCells.map(num);
  let smaOk = pms.length >= 5;
  pms.forEach((_, i) => {
    const want = i < 4 ? '–' : ((v) => (v > 0 ? '+' : '') + v.toFixed(1))(pms.slice(i - 4, i + 1).reduce((a, b) => a + b, 0) / 5);
    if (smaCells[i] !== want) smaOk = false;
  });
  check('Player profile: 5-set moving average correct on seeded data', smaOk, `${pms.length} sets for Andi; first 4 show "–"; last = ${smaCells[smaCells.length - 1]}`);
  await page.getByTestId('add-goal').click();
  await page.getByTestId('goal-target').fill('4');
  await page.getByTestId('save-goal').click();
  const goalTxt = await text('[data-testid=goal]');
  const nBests = await page.getByTestId('bests').locator('.best').count();
  await page.screenshot({ path: join(shots, 'player-profile.png'), fullPage: true });
  check('Player goals (with progress) and personal bests', /Unforced errors per set/.test(goalTxt) && /(On target|Not yet)/.test(goalTxt) && nBests >= 5, `goal: ${goalTxt.split('\n').slice(0, 3).join(' · ')}; ${nBests} personal bests`);

  // ---------- Dashboard filters ----------
  await go('/');
  await page.getByTestId('filter-type').selectOption('league');
  const leagueCards = await page.getByTestId('match-card').count();
  await page.getByTestId('filter-type').selectOption('');
  await page.getByTestId('filter-level').selectOption('5');
  const l5 = await page.getByTestId('match-card').count();
  await page.getByTestId('filter-level').selectOption('');
  check('Dashboard filters by type and level', leagueCards === 1 && l5 === 3, `${leagueCards} league match; ${l5} level-5 matches`);

  // ---------- Guide next to Settings; the Users tab is folded into Roster ----------
  const navTabs = (await page.locator('.nav a.tab').allInnerTexts()).map((t) => t.trim());
  await page.getByTestId('nav-guide').click();
  await page.getByTestId('guide-shots-back').waitFor();
  await audit('Guide');
  const shotRows = await page.locator('[data-testid^=guide-shots-] tbody tr').count();
  const levelRows = await page.locator('[data-testid=guide-levels] tbody tr').count();
  await go('/users');
  await page.waitForTimeout(300);
  const usersGoesTo = new URL(page.url()).hash;
  check(
    'Guide tab next to Settings: how to tell winners from unforced errors for every shot',
    navTabs.join('|') === 'Matches|New match|Roster|Guide|Settings' && shotRows === 17 && levelRows === 7 && usersGoesTo === '#/roster',
    `tabs ${navTabs.join(' · ')}; ${shotRows} shots, ${levelRows} levels; old /users → ${usersGoesTo}`,
  );

  await go('/roster');
  await page.getByTestId('team-card').first().waitFor();
  await audit('Roster');
  await go('/settings');
  await page.waitForTimeout(300);
  await audit('Settings');
  await go('/new');
  await page.getByTestId('team-a').waitFor();
  await audit('New match');

  // ---------- Roster limit check ----------
  await go('/roster');
  const goldCard = page.getByTestId('team-card').filter({ hasText: 'South Gold' });
  await goldCard.getByRole('combobox', { name: 'Add a player to South Gold' }).selectOption({ label: 'Andi' }); // 3 players, no limit yet
  await goldCard.getByRole('button', { name: 'Team settings' }).click();
  await page.getByTestId('roster-limit').fill('2');
  await page.getByTestId('save-team-settings').click();
  await page.getByTestId('roster-check').waitFor();
  const warn = await text('[data-testid=roster-check]');
  const count1 = await goldCard.getByTestId('roster-count').innerText();
  await goldCard.getByRole('combobox', { name: 'Add a player to South Gold' }).selectOption({ label: 'Bima' });
  await page.locator('.toast', { hasText: 'is full' }).waitFor();
  const fullToast = await text('.toast');
  const count2 = await goldCard.getByTestId('roster-count').innerText();
  check(
    'Roster limit: a full team blocks new players, and the roster check flags a team over its limit',
    /South Gold has 3 players, over its limit of 2/.test(warn) && count1 === '3 / 2 players' && count2 === count1 && /South Gold is full/.test(fullToast),
    `"${warn.replace(/\n/g, ' ')}"; adding Bima: "${fullToast}"`,
  );

  // ---------- New formats: Americano points, then switched to a sudden-death tiebreak to 7 ----------
  await go('/');
  await go('/new');
  await page.getByTestId('team-a').waitFor();
  await page.getByTestId('team-a').selectOption({ label: 'South Navy' });
  await page.getByTestId('team-b').selectOption({ label: 'South Gold' });
  await seg(page, 'Match type', 'Social').click();
  await seg(page, 'Category', 'Training').click();
  await setLevel(page, 4);
  await seg(page, 'Source', 'Live').click();
  await seg(page, 'Format type', 'Americano').click();
  await seg(page, 'Format', '16 points').click();
  const amRules = await text('[data-testid=format-rules]');
  await page.getByTestId('setup-next').click();
  await page.getByTestId(`serve-${pid.Andi}`).click();
  await page.getByTestId('live').waitFor();
  const amServe1 = await servingBox();
  for (let i = 0; i < 4; i++) {
    await answerServerPrompt('Raka');
    await win('box-A-left', { shot: i % 2 ? 'vibora' : 'smash' });
  }
  await page.waitForTimeout(200);
  await answerServerPrompt('Raka');
  const am = { head: await text('.scorebox.game .sb-head'), score: await score(), serve1: amServe1, serve5: await servingBox() };
  check(
    'Americano 16 points: every point counts, and the serve moves to the other team after 4 points',
    /16 points are played/.test(amRules) && /^points/i.test(am.head) && am.score === '4-0' && am.serve1 === 'Andi' && am.serve5 === 'Raka',
    `${am.head.split('\n')[0]} ${am.score}; serve ${am.serve1} → ${am.serve5} after 4 points`,
  );
  await page.getByRole('button', { name: 'Match settings' }).click();
  await seg(page, 'Format type', 'Tiebreak only').click();
  await seg(page, 'Format', 'Tiebreak to 7').click();
  await page.locator('.modal [data-testid=format-custom] summary').click();
  await seg(page, 'Tiebreak at 6–6', /^Sudden death/).click();
  const tbRules = await text('.modal [data-testid=format-rules]');
  await page.getByTestId('apply-format').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Change' }).click();
  await page.waitForTimeout(300);
  const tbHead = await text('.scorebox.game .sb-head');
  const tbScore = await score();
  for (let i = 0; i < 3; i++) {
    await answerServerPrompt('Raka');
    await win('box-A-left');
  }
  const tbOver = await text('[data-testid=match-over]').catch(() => '');
  check(
    'Format changed mid-match to a tiebreak to 7 with sudden death: tagged points re-scored, then the match ends 7–0',
    /sudden death at 6–6/.test(tbRules) && /^tiebreak/i.test(tbHead) && tbScore === '4-0' && /South Navy win \[7–0\]/.test(tbOver),
    `${tbHead.split('\n')[0]} ${tbScore} after the change; "${tbOver}"`,
  );

  // ---------- Court turf: the done-when checks for the restyle ----------
  const bad = contrast.filter((c) => c.nodes.length);
  check(
    'Court turf: every text on every audited screen passes WCAG AA contrast (axe)',
    contrast.length >= 10 && bad.length === 0,
    bad.length ? bad.map((c) => `${c.label}: ${c.nodes.slice(0, 3).join(' | ')}`).join(' || ') : `${contrast.length} screens and states audited, 0 failures`,
  );
  const smallAll = targetRuns.flatMap((r) => r.small.map((x) => `${r.state}: ${x}`));
  check('Court turf: every button on the iPad tagging screen is at least 44 x 44 px', targetRuns.length === 2 && smallAll.length === 0, smallAll.slice(0, 5).join('; ') || targetRuns.map((r) => r.state).join(', '));
  check('Court turf: tagging screen, scoreboard and stats screens use the theme colours', themeSeen.tagging && themeSeen.scoreboard && themeSeen.stats, JSON.stringify(themeSeen));
} catch (e) {
  check('E2E script ran to the end', false, e.message.split('\n')[0]);
  await page.screenshot({ path: join(shots, 'failure.png') }).catch(() => {});
}

check('No console errors', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
server?.kill();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screenshots in ${shots}`);
process.exit(failed.length ? 1 : 0);
