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

const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass: !!pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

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
const go = (hash) => page.goto(`${base}#${hash}`);
const dialogOpen = async () => (await page.locator('[role=dialog], [role=alertdialog]').count()) > 0;
const text = async (sel) => (await page.locator(sel).first().innerText()).trim();

try {
  // ---------- Roster from the demo data ----------
  await go('/');
  await page.getByTestId('load-demo').click();
  await page.getByTestId('match-card').first().waitFor();
  check('Demo data loads (2 teams, 4 players, 4 matches)', (await page.getByTestId('match-card').count()) === 4);

  // ---------- Phase 1: setup with required fields only, then servers ----------
  await go('/new');
  await page.getByTestId('team-a').waitFor();
  const t0 = Date.now();
  let taps = 0;
  await page.getByTestId('team-a').selectOption({ label: 'South Navy' });
  taps++;
  await page.getByTestId('team-b').selectOption({ label: 'South Gold' });
  taps++;
  const seg = (group, name) => page.getByRole('radiogroup', { name: group }).getByRole('radio', { name });
  await seg('Match type', 'Training').click();
  await seg('Category', 'Training').click();
  await seg('Level', /^2/).click();
  await seg('Source', 'Live').click();
  taps += 4;
  await page.getByTestId('setup-next').click();
  taps++;
  await page.locator('.big-choice button', { hasText: 'Andi' }).click();
  await page.locator('.big-choice button', { hasText: 'Raka' }).click();
  taps += 2;
  await page.getByTestId('live').waitFor();
  const setupMs = Date.now() - t0;
  check('Match setup takes ≤ 30 s with only the required fields', setupMs < 30000, `${taps} taps incl. 2 server picks, ${(setupMs / 1000).toFixed(1)} s automated; ~2 s per tap by hand ≈ ${taps * 2} s`);
  const liveUrl = page.url();
  const matchId = /match\/([^/]+)\/live/.exec(liveUrl)[1];

  // Expected rotation: S1 Andi (A left), S2 Raka (B left), S3 Bima (partner of S1), S4 Dimas (partner of S2).
  const boxOf = { Andi: 'box-A-left', Bima: 'box-A-right', Raka: 'box-B-left', Dimas: 'box-B-right' };
  const order = ['Andi', 'Raka', 'Bima', 'Dimas'];
  const servingBox = async () => {
    for (const [name, id] of Object.entries(boxOf)) if (await page.getByTestId(id).getByTestId('serving').count()) return name;
    return null;
  };
  const histCount = async () => Number(/\((\d+)\)/.exec(await text('[data-testid=history]'))[1]);

  // ---------- One tap per point, and rotation for games 1-8 ----------
  let onePerTap = true;
  let rotationOk = true;
  const rotationSeen = [];
  for (let g = 0; g < 8; g++) {
    const server = await servingBox();
    rotationSeen.push(server);
    if (server !== order[g % 4]) rotationOk = false;
    const winner = g % 2 === 0 ? 'box-A-left' : 'box-B-right'; // alternate so the set stays open (4-4)
    for (let p = 0; p < 4; p++) {
      const before = await histCount();
      await page.getByTestId(winner).tap();
      const after = await histCount();
      if (after !== before + 1 || (await dialogOpen())) onePerTap = false;
    }
  }
  check('A full game is taggable with one tap per point (no optional steps)', onePerTap, '32 taps = 32 points, no dialog opened');
  check('Server rotation: games 3-8 get the right server with no prompt', rotationOk && !(await dialogOpen()), rotationSeen.join(' → '));
  const games = `${await text('[data-testid=games-A]')}-${await text('[data-testid=games-B]')}`;
  check('Games count up from the taps', games === '4-4', `games ${games}`);

  // ---------- Winner / error attribution ----------
  await page.getByTestId('box-B-left').tap(); // Raka winner -> Team B 15
  const afterWinner = `${await text('[data-testid=points-A]')}-${await text('[data-testid=points-B]')}`;
  const hold = async (id) => {
    const b = await page.getByTestId(id).boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(650);
    await page.mouse.up();
  };
  await hold('box-A-right'); // Bima unforced error -> point to Team B (30)
  const afterError = `${await text('[data-testid=points-A]')}-${await text('[data-testid=points-B]')}`;
  const bimaErrors = await page.getByTestId('box-A-right').getByTestId('errors').innerText();
  check('Winner adds a point to the tagging team; error adds a point to the other team', afterWinner === '0-15' && afterError === '0-30' && bimaErrors === '1', `after winner ${afterWinner}, after error ${afterError}`);

  // ---------- Error flow: shot, direction, diagram confirm ----------
  await page.getByTestId('panel-shot').waitFor();
  await page.getByTestId('shot-bandeja').click();
  await page.getByTestId('dir-long').click();
  await page.getByTestId('open-diagram').click();
  const spots = page.locator('[data-testid^=spot-]');
  const nSpots = await spots.count();
  let allConfirm = true;
  for (let i = 0; i < nSpots; i++) {
    await spots.nth(i).click();
    const c = page.getByRole('alertdialog');
    if (!(await c.isVisible())) allConfirm = false;
    await c.getByRole('button', { name: 'No' }).click();
  }
  await page.getByTestId('spot-B-side-left-1').click();
  const q = await text('.confirm-q');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Yes' }).click();
  const stored = await page.evaluate(async (id) => {
    const open = indexedDB.open('padel-stats');
    const dbx = await new Promise((r) => (open.onsuccess = () => r(open.result)));
    const all = await new Promise((r) => {
      const req = dbx.transaction('points').objectStore('points').index('match_id').getAll(id);
      req.onsuccess = () => r(req.result);
    });
    dbx.close();
    return all.sort((a, b) => a.seq - b.seq);
  }, matchId);
  const lastPt = stored[stored.length - 1];
  check(
    'Diagram taps always show the confirm step',
    allConfirm && nSpots === 28 && q === 'First side glass, left?' && lastPt.miss_spot === 'B:side-left-1' && lastPt.shot === 'bandeja' && lastPt.miss_dir === 'long',
    `${nSpots} diagram spots each asked to confirm; "No" kept the point unchanged; saved ${lastPt.miss_spot}`,
  );

  // Winner flow: shot, then the first-bounce quadrant (also confirmed).
  await page.getByTestId('box-B-right').tap();
  await page.getByTestId('shot-vibora').click();
  const quads = page.locator('[data-testid^=quad-]');
  let quadConfirm = (await quads.count()) === 4;
  for (let i = 0; i < 4; i++) {
    await quads.nth(i).click();
    if (!(await page.getByRole('alertdialog').isVisible())) quadConfirm = false;
    await page.getByRole('alertdialog').getByRole('button', { name: 'No' }).click();
  }
  await page.getByTestId('skip').click(); // skip the optional bounce

  // Skip from the very first step.
  await page.getByTestId('box-A-left').tap();
  await page.getByTestId('skip').click();
  await page.getByTestId('panel-done').waitFor();
  await hold('box-B-left');
  await page.getByTestId('shot-smash').click();
  await page.getByTestId('dir-net').click();
  await page.getByTestId('skip').click(); // skip the diagram
  const stored2 = await page.evaluate(async (id) => {
    const open = indexedDB.open('padel-stats');
    const dbx = await new Promise((r) => (open.onsuccess = () => r(open.result)));
    const all = await new Promise((r) => {
      const req = dbx.transaction('points').objectStore('points').index('match_id').getAll(id);
      req.onsuccess = () => r(req.result);
    });
    dbx.close();
    return all.sort((a, b) => a.seq - b.seq);
  }, matchId);
  const [w1, s1, e1] = stored2.slice(-3);
  check(
    'Skipping the optional steps works (and the quadrant also confirms)',
    quadConfirm && w1.shot === 'vibora' && !w1.bounce_zone && !s1.shot && e1.shot === 'smash' && e1.miss_dir === 'net' && !e1.miss_spot,
    'winner kept its shot with no bounce; skipped point has no shot; error kept shot + direction with no spot',
  );

  // ---------- Undo then Redo ----------
  const snapshot = async () =>
    JSON.stringify({
      score: await text('[data-testid=scoreboard]'),
      boxes: await Promise.all(Object.values(boxOf).map(async (id) => page.getByTestId(id).locator('.bars, .pm').allInnerTexts())),
      hist: await histCount(),
      db: await page.evaluate(async (id) => {
        const open = indexedDB.open('padel-stats');
        const dbx = await new Promise((r) => (open.onsuccess = () => r(open.result)));
        const all = await new Promise((r) => {
          const req = dbx.transaction('points').objectStore('points').index('match_id').getAll(id);
          req.onsuccess = () => r(req.result);
        });
        dbx.close();
        return all.sort((a, b) => a.seq - b.seq).map(({ updated_at, ...p }) => p);
      }, matchId),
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

  // Portrait layout fits without scrolling.
  const portrait = await browser.newContext({ ...devices['iPad Pro 11'], deviceScaleFactor: 1 });
  const pp = await portrait.newPage();
  watch(pp, 'portrait');
  // Copy this device's data by opening the same build in a fresh context: load demo, open its first match.
  await pp.goto(`${base}#/`);
  await pp.getByTestId('load-demo').click();
  await pp.getByTestId('match-card').first().waitFor();
  await pp.getByTestId('match-card').first().getByRole('link', { name: 'Open' }).click();
  await pp.getByRole('link', { name: /Open tagging screen|Tag points/ }).click();
  await pp.getByTestId('live').waitFor();
  const fits = await pp.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1);
  const boxH = (await pp.getByTestId('box-A-left').boundingBox()).height;
  await pp.screenshot({ path: join(shots, 'live-portrait.png') });
  check('iPad portrait: court and panel fit on one screen', fits && boxH >= 64, `player box ${Math.round(boxH)} px tall`);
  await portrait.close();

  // ---------- Phone: all four players on screen, one tap per point, shot details on demand ----------
  const phone = await browser.newContext({ ...devices['iPhone 14'], deviceScaleFactor: 1 });
  const ph = await phone.newPage();
  watch(ph, 'phone');
  await ph.goto(`${base}#/`);
  await ph.getByTestId('load-demo').click();
  await ph.getByTestId('match-card').first().waitFor();
  await ph.goto(`${base}#/new`);
  await ph.getByTestId('team-a').selectOption({ label: 'South Navy' });
  await ph.getByTestId('team-b').selectOption({ label: 'South Gold' });
  const phSeg = (group, name) => ph.getByRole('radiogroup', { name: group }).getByRole('radio', { name });
  await phSeg('Match type', 'Training').click();
  await phSeg('Category', 'Training').click();
  await phSeg('Level', /^2/).click();
  await phSeg('Source', 'Live').click();
  await ph.getByTestId('setup-next').click();
  await ph.locator('.big-choice button', { hasText: 'Andi' }).click();
  await ph.locator('.big-choice button', { hasText: 'Raka' }).click();
  await ph.getByTestId('live').waitFor();
  const phHist = async () => Number(/\((\d+)\)/.exec(await ph.getByTestId('history').innerText())[1]);
  let phOneTap = true;
  for (const id of ['box-A-left', 'box-B-right', 'box-A-right', 'box-B-left', 'box-A-left', 'box-B-right', 'box-A-right', 'box-B-left']) {
    const before = await phHist();
    await ph.getByTestId(id).tap();
    if ((await phHist()) !== before + 1 || (await ph.locator('.side-panel').isVisible()) || (await ph.locator('[role=dialog], [role=alertdialog]').count())) phOneTap = false;
  }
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
  await ph.getByTestId('detail').click();
  await ph.getByTestId('panel-shot').waitFor();
  await ph.getByTestId('shot-smash').click();
  const sheetStep = await ph.getByTestId('panel-bounce').isVisible();
  await ph.getByTestId('skip').click();
  const sheetClosed = !(await ph.locator('.side-panel').isVisible());
  check(
    'Phone: four players fit, one tap per point, shot details only on "+ Detail"',
    phOneTap && phFit.noScroll && phFit.inView && phFit.minH >= 64 && sheetStep && sheetClosed,
    `8 taps = 8 points with no panel; no scrolling; smallest player box ${Math.round(phFit.minH)} px; "+ Detail" opened shots, then Skip closed it`,
  );
  await phone.close();

  // ---------- Swap ends (view only) ----------
  const yOf = async (id) => (await page.getByTestId(id).boundingBox()).y;
  const aTop = (await yOf('box-A-left')) < (await yOf('box-B-left'));
  await page.getByTestId('swap').click();
  const bTop = (await yOf('box-B-left')) < (await yOf('box-A-left'));
  const wBefore = Number(await page.getByTestId('box-A-left').getByTestId('winners').innerText());
  const hBefore = await histCount();
  await page.getByTestId('box-A-left').tap();
  const wAfter = Number(await page.getByTestId('box-A-left').getByTestId('winners').innerText());
  const hAfter = await histCount();
  await page.getByTestId('skip').click();
  await page.getByTestId('swap').click();
  const backTop = (await yOf('box-A-left')) < (await yOf('box-B-left'));
  check('Swap ends: the other team moves to the top, and a tap still counts for the right player', aTop && bTop && backTop && wAfter === wBefore + 1 && hAfter === hBefore + 1, `Andi winners ${wBefore} → ${wAfter} while swapped`);

  // ---------- Phase 2 ----------
  // Evolution chart vs the player boxes, on the match just tagged.
  const boxPm = {};
  for (const [name, id] of Object.entries(boxOf)) boxPm[name] = Number((await page.getByTestId(id).getByTestId('pm').innerText()).replace('+', ''));
  await page.locator('.live-top .icon-btn').first().click();
  await page.getByTestId('tab-evolution').click();
  await page.getByTestId('evolution-chart').locator('svg').first().waitFor();
  const evoA = Number((await text('[data-testid=evo-final-A]')).replace('+', ''));
  const evoB = Number((await text('[data-testid=evo-final-B]')).replace('+', ''));
  const labels = await page.getByTestId('evolution-chart').locator('svg text').allTextContents();
  const endA = labels.find((l) => l.startsWith('South Navy '));
  const endB = labels.find((l) => l.startsWith('South Gold '));
  const pmStr = (n) => (n > 0 ? `+${n}` : String(n));
  check(
    'Team plus-minus on the evolution chart = sum of the player boxes',
    evoA === boxPm.Andi + boxPm.Bima && evoB === boxPm.Raka + boxPm.Dimas && endA === `South Navy ${pmStr(evoA)}` && endB === `South Gold ${pmStr(evoB)}`,
    `chart end labels "${endA}", "${endB}"; boxes Andi ${pmStr(boxPm.Andi)} + Bima ${pmStr(boxPm.Bima)}, Raka ${pmStr(boxPm.Raka)} + Dimas ${pmStr(boxPm.Dimas)}`,
  );
  await page.screenshot({ path: join(shots, 'match-evolution.png') });
  const evoRadio = (group, name) => page.getByRole('radiogroup', { name: group }).getByRole('radio', { name });
  await evoRadio('Lines per pair or per player', 'Individual').click();
  const indLabels = await page.getByTestId('evolution-chart').locator('svg text').allTextContents();
  const indOk = Object.keys(boxPm).every((n) => indLabels.includes(`${n} ${pmStr(boxPm[n])}`));
  check('Individual view: one line per player, each ending at that player\'s box', indOk, Object.keys(boxPm).map((n) => `${n} ${pmStr(boxPm[n])}`).join(', '));
  await evoRadio('Lines per pair or per player', 'Pair').click();

  // Seeded matches: stats totals = history counts; CSV = one row per point.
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
    await page.getByTestId('tab-stats').waitFor();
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
    csvNotes.push(`${rows} points → ${lines.length - 1} rows`);
    if (i === 0) await page.screenshot({ path: join(shots, 'match-history.png') });
  }
  check('Seeded matches: stats page totals = history list counts', statsOk && nCards === 5, `${nCards} matches checked`);
  check('CSV: correct headers and one row per point', csvOk && nCards === 5, csvNotes.join('; '));

  // Player profile: 5-set moving average on seeded data.
  await go('/roster');
  await page.getByRole('link', { name: 'Andi' }).first().click();
  await page.getByTestId('sets-table-toggle').click();
  const pmCells = await page.locator('[data-testid=sets-table] tbody tr td:nth-child(7)').allInnerTexts();
  const smaCells = await page.getByTestId('sma-cell').allInnerTexts();
  const pms = pmCells.map((s) => Number(s.replace('+', '')));
  let smaOk = pms.length >= 5;
  pms.forEach((_, i) => {
    const want = i < 4 ? '–' : ((v) => (v > 0 ? '+' : '') + v.toFixed(1))(pms.slice(i - 4, i + 1).reduce((a, b) => a + b, 0) / 5);
    if (smaCells[i] !== want) smaOk = false;
  });
  check('Player profile: 5-set moving average correct on seeded data', smaOk, `${pms.length} sets for Andi; first 4 show "–"; last = ${smaCells[smaCells.length - 1]}`);
  await page.screenshot({ path: join(shots, 'player-profile.png'), fullPage: true });

  // Dashboard filters.
  await go('/');
  await page.getByTestId('filter-type').selectOption('league');
  const leagueCards = await page.getByTestId('match-card').count();
  await page.getByTestId('filter-type').selectOption('');
  check('Dashboard filter by type works', leagueCards === 1, `${leagueCards} league match`);

  // Seeded 3-set match: per-set chart = per-set stats, and the MVP badge sits on the best plus-minus.
  await page.getByTestId('match-card').filter({ hasText: '7–6(6)' }).first().getByRole('link', { name: 'Open' }).click();
  await page.getByTestId('tab-home').click();
  const cardsTxt = await page.getByTestId('pcard').allInnerTexts();
  const pmOfCard = (t) => Number(/\n([+-]?\d+)\n/.exec(t)[1]);
  const bestPm = Math.max(...cardsTxt.map(pmOfCard));
  const mvpCards = cardsTxt.filter((t) => t.includes('MVP'));
  check('MVP badge on the player with the best plus-minus', mvpCards.length === 1 && pmOfCard(mvpCards[0]) === bestPm, `${mvpCards[0]?.split('\n')[0]} ${pmStr(bestPm)}`);
  const setRadio = (group, name) => page.getByRole('radiogroup', { name: group }).getByRole('radio', { name });
  let perSetOk = true;
  const perSet = [];
  for (const sn of ['Set 1', 'Set 2', 'Set 3']) {
    await page.getByTestId('tab-evolution').click();
    await setRadio('Which part of the match', sn).click();
    const fa = Number((await text('[data-testid=evo-final-A]')).replace('+', ''));
    const fb = Number((await text('[data-testid=evo-final-B]')).replace('+', ''));
    const sa = Number((await text('[data-testid=box-sum-A]')).replace('+', ''));
    const sb = Number((await text('[data-testid=box-sum-B]')).replace('+', ''));
    await page.getByTestId('tab-stats').click();
    await setRadio('Set', sn).click();
    const net = Number(await text('[data-testid=stats-total-w]')) - Number(await text('[data-testid=stats-total-e]'));
    if (fa !== sa || fb !== sb || fa + fb !== net) perSetOk = false;
    perSet.push(`${sn}: ${pmStr(fa)} / ${pmStr(fb)}`);
  }
  check('Per-set chart view: each set starts at 0 and matches that set\'s stats', perSetOk, perSet.join('; '));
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
