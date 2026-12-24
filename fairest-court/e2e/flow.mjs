// Walks the built app on a 390 px phone screen and checks the "done when" list. Run with: npm run e2e
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { preview } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');

const SHOTS = new URL('./shots/', import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });
const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const URL_ = server.resolvedUrls.local[0];
const browser = await chromium.launch();
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  [${extra}]` : ''}`); };

/** Saturday 26 Dec 2026 is fixed by setting the browser's clock to 24 Dec. */
async function open(name, { width = 390, rain = 20, tiles = true, state } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, timezoneId: 'America/New_York' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.setSystemTime(new Date('2026-12-24T05:00:00Z'));
  await page.route('**/api.open-meteo.com/**', (r) => {
    if (rain === 'real') return r.continue();
    if (rain === 'down') return r.abort();
    const time = [], p = [];
    for (let d = 24; d < 32; d++) for (let h = 0; h < 24; h++) { time.push(`2026-12-${d}T${String(h).padStart(2, '0')}:00`); p.push(rain); }
    return r.fulfill({ json: { hourly: { time, precipitation_probability: p } } });
  });
  if (!tiles) await page.route('**/tiles.openfreemap.org/**', (r) => r.abort());
  if (state) await ctx.addInitScript((s) => { if (!localStorage.length) localStorage.setItem('fairest-court-1', s); }, JSON.stringify(state));
  await page.goto(URL_);
  const shot = (n, full = false) => page.screenshot({ path: `${SHOTS}${name}-${n}.png`, fullPage: full });
  const flat = async (where) => {
    const w = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, ...[...document.querySelectorAll('#app *')].filter((e) => !e.closest('.pins')).map((e) => e.getBoundingClientRect().right)));
    check(`${name}: no sideways scrolling, ${where}`, w <= width + 0.5, `${Math.round(w)} of ${width}`);
    const small = await page.evaluate(() => [...document.querySelectorAll('button, a:not(p a, dd a, .maplibregl-ctrl a), input, select')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5); }).map((e) => e.outerHTML.slice(0, 60)));
    check(`${name}: buttons big enough to tap, ${where}`, !small.length, small.join(' | '));
  };
  const landed = () => page.waitForFunction(() => document.querySelector('#stage').dataset.done === '1', null, { timeout: 15000 });
  return { page, ctx, errors, shot, flat, landed };
}
const team = (rows, game = {}) => ({
  players: rows.map(([name, area, vehicle = 'car'], i) => ({ id: i, name, colour: i, vehicle, area })),
  game: { date: '2026-12-26', start: '19:00', hours: 2, maxPerPerson: null, ...game }, full: [], locked: null, slotsFor: '',
});
const FOUR = [['Vitto', 'Ciledug'], ['Bima', 'Menteng'], ['Citra', 'BSD'], ['Dewi', 'Kelapa Gading', 'motorbike']];
const ids = (page) => page.$$eval('[data-card]', (c) => c.map((x) => x.dataset.id));
const kinds = (page) => page.$$eval('.kind', (c) => c.map((x) => x.textContent));

async function smooth() {
  const { page, landed } = await open('smooth', { state: team(FOUR) });
  await page.click('[data-find]');
  await page.waitForSelector('.pin > b');
  const gaps = await page.evaluate(() => new Promise((done) => {
    const g = []; let last = performance.now(); const end = last + 2500;
    const f = (t) => { g.push(t - last); last = t; t < end ? requestAnimationFrame(f) : done(g.slice(2)); };
    requestAnimationFrame(f);
  }));
  const fps = 1000 / (gaps.reduce((a, b) => a + b) / gaps.length);
  await landed();
  check('routes animate smoothly', fps > 50, `${fps.toFixed(0)} frames a second, longest gap ${Math.max(...gaps).toFixed(0)} ms, in this test browser`);
}

async function fullFlow() {
  const { page, errors, shot, flat, landed } = await open('flow');
  await shot('1-empty', true);
  check('cannot search before areas are chosen', await page.isDisabled('[data-find]'));
  await page.click('.players li:nth-child(1) [data-area]');
  const mapOk = await page.waitForSelector('.tapmap[data-ready]', { timeout: 20000 }).then(() => true, () => false);
  check('tap map loads with no key', mapOk);
  if (mapOk) {
    await page.waitForTimeout(1500);
    await shot('2-map');
    const b = await page.locator('.tapmap').boundingBox();
    await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5);
    check('tapping the map picks an area', /^Use \S/.test(await page.textContent('[data-use]')), await page.textContent('[data-use]'));
  }
  await flat('area picker');
  await page.click('[data-close]');
  for (const [i, [name, area, ride]] of FOUR.entries()) {
    const li = `.players li:nth-child(${i + 1})`;
    await page.fill(`${li} [data-name]`, name);
    if (ride) await page.click(`${li} [data-ride=motorbike]`);
    await page.click(`${li} [data-area]`);
    await page.fill('.picker input', area);
    if (!i) await shot('3-search');
    await page.click(`.hits [data-area="${area}"]`);
  }
  check('defaults: Saturday 19:00, 2 hours', (await page.inputValue('[data-date]')) === '2026-12-26' && (await page.inputValue('[data-start]')) === '19:00' && (await page.inputValue('[data-hours]')) === '2');
  await shot('4-ready', true);
  await flat('players and game');
  await page.click('[data-find]');
  await page.waitForSelector('.card');
  await page.waitForTimeout(1300);
  await shot('5-flying');
  await landed();
  await shot('6-landed');
  await shot('7-answer', true);
  await flat('answer');
  const first = await ids(page);
  console.log('      answer:', (await kinds(page)).join(' / '), first.join(' / '), (await page.$$eval('.trips', (u) => u.map((x) => x.innerText.replace(/\s+/g, ' ')))).join(' | '));
  check('two courts shown', first.length === 2);
  check('every estimate is labelled', (await page.$$eval('.card', (c) => c.every((x) => x.innerText.includes('Estimated, not live traffic') && x.innerText.includes('min est.')))));
  check('initials on routes', (await page.$$eval('.pin > b', (b) => b.map((x) => x.textContent))).join('') === 'VBCD');
  check('padel answers hold padel courts only', (await page.$$('.pay')).length === 2);
  await page.click('.cards [data-play="1"]');
  await page.waitForTimeout(300);
  await landed();
  await shot('8-second');

  await page.click(`[data-full="${first[0]}"]`);
  const after = await ids(page);
  check('Full moves the next court up', !after.includes(first[0]) && after.length === 2, after.join(' / '));
  await landed();
  await shot('9-full');
  await page.reload();
  check('Full is remembered after a reload', !(await ids(page)).includes(first[0]));
  await page.click('[data-undo]');
  check('Undo brings it back', (await ids(page)).join() === first.join());
  await page.click(`[data-free="${first[0]}"]`);
  check('Free locks it in', (await ids(page)).join() === first[0] && (await kinds(page))[0] === 'Locked in');
  const wa = decodeURIComponent(await page.getAttribute('a[href^="https://wa.me"]', 'href'));
  console.log(wa.split('?text=')[1].replace(/^/gm, '      | '));
  check('share text has times, cost, link and label', FOUR.every(([n]) => wa.includes(`${n}: `)) && /Rp [\d,]+ each/.test(wa) && /Book: https/.test(wa) && wa.includes('estimated, not live traffic'));
  await landed();
  await shot('10-locked', true);
  await flat('locked');
  await page.click('[data-unlock]');
  check('can change my mind', (await ids(page)).length === 2);
  await page.goBack();
  check('phone back button returns to players', await page.isVisible('[data-find]'));
  check('no page errors in the full flow', !errors.length, errors.join());
}

async function phaseTwo() {
  const { page, shot, flat, landed, errors } = await open('two-phase', { state: team(FOUR) });
  check('three kinds offered', (await page.$$eval('[data-kind]', (b) => b.map((x) => x.textContent))).join() === 'Padel,Mall,Food');
  await page.click('.groups summary');
  await page.fill('[data-group]', 'Saturday crew');
  await page.click('[data-savegroup]');
  await flat('saved group');
  await page.click('.players li:nth-child(4) [data-drop]');
  check('a player can be removed', (await page.$$('.players li')).length === 3);
  await page.click('.groups summary');
  await page.click('[data-load="0"]');
  check('a saved group brings everyone back', (await page.$$('.players li')).length === 4 && (await page.inputValue('.players li:nth-child(4) [data-name]')) === 'Dewi');
  await page.click('[data-kind=mall]');
  check('no price limit for malls', !(await page.$('[data-max]')));
  await page.click('[data-find]');
  await page.waitForSelector('.pin > b');
  await landed();
  await shot('1-malls', true);
  await flat('malls');
  const first = (await ids(page))[0];
  console.log('      malls:', (await kinds(page)).join(' / '), (await ids(page)).join(' / '));
  check('malls have no price and no Free or Full', !(await page.$('.pay')) && !(await page.$('.slot')) && !/court/i.test(await page.innerText('.cards')));
  await page.click(`[data-free="${first}"]`);
  await page.waitForSelector('a[href^="https://wa.me"]');
  const wa = decodeURIComponent(await page.getAttribute('a[href^="https://wa.me"]', 'href'));
  check('mall share text has a map link and no cost', wa.includes('Map: https://www.google.com/maps') && !wa.includes('Rp') && wa.includes('Meet at'));
  await page.click('[data-edit]');
  check('not asked for real times before the start', !(await page.$('.log')));

  await page.clock.setSystemTime(new Date('2026-12-27T03:00:00Z'));
  await page.reload();
  await page.waitForSelector('.log');
  await page.goto(URL_);
  await page.fill('[data-real="0"]', '999');
  await page.click('[data-went]');
  check('impossible minutes are refused', await page.isVisible('.log .bad'));
  for (const [i, m] of [60, 60, 60].entries()) await page.fill(`[data-real="${i}"]`, String(m));
  await shot('2-log', true);
  await flat('log real times');
  await page.click('[data-went]');
  check('saving asks no more', !(await page.$('.log')));
  check('whose turn is shown', /turn to travel furthest/.test(await page.innerText('.turn')), (await page.innerText('.turn')).replace(/\n/g, ' '));
  await page.click('.history summary');
  check('estimates learn from real trips', /Car: estimates \d+% longer after 3 real trips/.test(await page.innerText('.history')) && /Motorbike: 0 of 3/.test(await page.innerText('.history')), (await page.innerText('.history p')).replace(/\n/g, ' '));
  await shot('3-history', true);
  await flat('history');
  await page.click('.history [data-cancelled]');
  check('a past trip can be deleted', !(await page.$('.history')) && !(await page.$('.turn')));
  check('no page errors in phase 2', !errors.length, errors.join());
}

async function food() {
  const { page, shot, flat, landed, errors } = await open('food', { state: { ...team(FOUR, { maxPerPerson: 500000 }), kind: 'restaurant' } });
  await page.click('[data-find]');
  await page.waitForSelector('.pin > b');
  await landed();
  await shot('1-answer', true);
  await flat('food');
  console.log('      food:', (await kinds(page)).join(' / '), (await ids(page)).join(' / '));
  check('spend is marked as typical, with a price warning', (await page.$$eval('.card', (c) => c.every((x) => /typical spend each/.test(x.innerText) && /Check the price/.test(x.innerText)))));
  check('restaurants have Free and Full', (await page.$$('.slot')).length === (await page.$$('.card')).length);
  check('unknown spend is listed, not ranked', /Sudestada/.test(await page.evaluate(() => document.querySelector('.more').textContent)) && !(await ids(page)).includes('sudestada'));
  check('no page errors for food', !errors.length, errors.join());
}

async function budget() {
  const { page, shot, flat } = await open('budget', { rain: 80, state: team(FOUR, { maxPerPerson: 10000 }) });
  await page.click('[data-find]');
  await page.waitForSelector('.none');
  check('nothing fits: three nearest misses', (await page.$$('details[open] .rows li')).length === 3);
  await flat('nothing fits');
  await shot('1-none', true);
  await page.click('[data-edit]');
  await page.fill('[data-max]', '80000');
  await page.click('[data-find]');
  await page.waitForSelector('.card');
  const each = await page.$$eval('.pay strong', (p) => p.map((x) => Number(x.textContent.replace(/\D/g, ''))));
  check('no winner is over budget, misses are listed', each.every((n) => n <= 80000) && (await page.innerText('.more')).includes('over your limit'), each.join(' / '));
  await page.waitForFunction(() => document.querySelector('[data-rain]').textContent.includes('80%'));
  check('likely rain is announced', (await page.textContent('[data-rain]')).startsWith('Rain likely: 80%'));
}

async function offline() {
  const { page, shot, errors } = await open('offline', { tiles: false, rain: 'down' });
  await page.click('.players li:nth-child(1) [data-area]');
  await page.waitForSelector('.hits:not([hidden]) li', { timeout: 15000 });
  check('area list appears when the map cannot load', (await page.$$('.hits li')).length > 50);
  await shot('1-list');
  await page.click('.hits [data-area="Ciledug"]');
  check('area chosen from the list', (await page.textContent('.players [data-area]')) === 'Ciledug');
  check('no page errors offline', !errors.length, errors.join());
}

async function crowd() {
  // Same starting area, same initials, long names, narrow phone, far-out players.
  const { page, shot, flat, landed } = await open('crowd', { width: 360, rain: 'down', state: team([['Bartholomeusss', 'Kota Bogor'], ['Bagus', 'Kota Bogor', 'motorbike'], ['Budi', 'Cikarang'], ['<b>x', 'Karawaci'.length ? 'Lippo Karawaci' : '']]) });
  await flat('players');
  await page.click('[data-find]');
  await page.waitForSelector('.pin > b');
  await landed();
  await shot('1-answer');
  await flat('answer');
  const b = await page.$$eval('.pin > b', (x) => x.map((y) => y.textContent));
  check('badges stay different', new Set(b).size === 4, b.join(' '));
  await page.waitForFunction(() => document.querySelector('[data-rain]').textContent.includes('not available'));
  check('says when the forecast is missing', true);
}

async function pairOnly() {
  const { page, shot, landed } = await open('two', { state: team([['Adi', 'Ciledug'], ['Bima', 'Pondok Indah']], { date: '2027-02-06' }) });
  await page.click('[data-find]');
  await page.waitForSelector('.pin > b');
  await landed();
  await shot('1-answer');
  check('two players work', (await page.$$('.pin')).length === 2);
  check('far date: no forecast yet', (await page.textContent('[data-rain]')).startsWith('No rain forecast yet'));
}

try {
  await smooth(); // Alone, so nothing else slows it down.
  const runs = await Promise.allSettled([fullFlow(), phaseTwo(), food(), budget(), offline(), crowd(), pairOnly()]);
  for (const r of runs) if (r.status === 'rejected') check('a run stopped early', false, String(r.reason).split('\n').slice(0, 3).join(' '));
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}
console.log(bad ? `\n${bad} FAILED` : '\nAll passed');
process.exit(bad ? 1 : 0);
