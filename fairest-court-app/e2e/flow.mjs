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
async function open(name, { width = 390, height = 844, rain = 20, tiles = true, state } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: width < 900, timezoneId: 'America/New_York' });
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
  const shot = async (n) => { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}${name}-${n}.png` }); };
  const flat = async (where) => {
    const w = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, ...[...document.querySelectorAll('#app *')].filter((e) => !e.closest('.pins, .chips')).map((e) => e.getBoundingClientRect().right)));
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
/** Opens the drawer, or puts it back down. */
const pull = async (page, up = true) => {
  if ((await page.evaluate(() => document.querySelector('.drawer').classList.contains('open'))) !== up) await page.click('.grab');
  await page.waitForTimeout(550);
};
const player = (page, n) => page.click(`.players li:nth-child(${n}) .face`);
/** Runs a check on every answer, one after the other, and ends on the first. */
const eachCard = async (page, look) => {
  const out = [], n = await page.locator('[data-play]').count();
  for (let i = 0; i < Math.max(1, n); i++) { if (n) await page.click(`[data-play="${i}"]`); out.push(await page.evaluate(look)); }
  if (n) await page.click('[data-play="0"]');
  return out;
};
/** What a person sees without touching anything: inside the screen and not covered. */
const inSight = (page, query) => page.$$eval(query, (all) => all.length > 0 && all.every((e) => {
  const r = e.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && !!top && (e.contains(top) || top.contains(e));
}));
/** Text that is too faint on the drawer, by the WCAG AA formula. Uses the lightest plain colour behind each text. */
const faint = (page) => page.evaluate(() => {
  const rgb = (s) => (s.match(/[\d.]+/g) ?? []).map(Number);
  const lum = (c) => { const [r, g, b] = c.map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const out = [];
  for (const el of document.querySelectorAll('.drawer *')) {
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!text || !el.getClientRects().length || el.closest('option')) continue;
    let back = [29, 22, 17], seen = 1;
    for (let p = el; p && !p.matches('.drawer'); p = p.parentElement) {
      const s = getComputedStyle(p), c = rgb(s.backgroundColor);
      seen *= +s.opacity;
      if (s.backgroundImage.includes('gradient')) { back = [255, 191, 120]; break; }
      if (c.length === 3) { back = c; break; }
    }
    const ink = rgb(getComputedStyle(el).color).slice(0, 3).map((v, i) => v * seen + back[i] * (1 - seen));
    const [a, b] = [lum(ink), lum(back)].sort((x, y) => y - x);
    if ((a + 0.05) / (b + 0.05) < 4.5) out.push(`${el.textContent.trim().slice(0, 20)} ${((a + 0.05) / (b + 0.05)).toFixed(1)}`);
  }
  return out;
});
const FOUR = [['Vitto', 'Ciledug'], ['Bima', 'Menteng'], ['Citra', 'BSD'], ['Dewi', 'Kelapa Gading', 'motorbike']];
const ids = (page) => page.$$eval('.duel [data-id]', (c) => c.map((x) => x.dataset.id)).then(async (l) => (l.length ? l : page.$$eval('.card', (c) => c.map((x) => x.dataset.id))));
const kinds = (page) => page.$$eval('.kind', (c) => c.map((x) => x.textContent));

async function smooth() {
  const { page, landed } = await open('smooth', { state: team(FOUR) });
  await page.click('[data-find]');
  await page.waitForSelector('.card');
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
  await shot('1-empty');
  check('cannot search before areas are chosen', await page.isDisabled('[data-find]'));
  await player(page, 1);
  await flat('player');
  await shot('1b-player');
  await page.click('[data-area]');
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
    if (i === 1) await page.click('[data-next]');
    else if (i) { await page.click('.editor [data-done]'); await player(page, i + 1); }
    await page.fill('[data-name]', name);
    if (ride) await page.click('.editor [data-ride=motorbike]');
    await page.click('.editor [data-area]');
    await page.fill('.picker input', area);
    if (!i) await shot('3-search');
    await page.click(`.hits [data-area="${area}"]`);
  }
  await page.click('.editor [data-done]');
  check('names and areas show on the players', (await page.innerText('.players')).replace(/\s+/g, ' ').includes('Vitto Ciledug') && (await page.$$eval('.pin > b', (b) => b.map((x) => x.textContent))).join('') === 'VBCD');
  check('defaults: Saturday 19:00, 2 hours', (await page.inputValue('[data-date]')) === '2026-12-26' && (await page.inputValue('[data-start]')) === '19:00' && (await page.inputValue('[data-hours]')) === '2');
  await shot('4-ready');
  await flat('players and game');
  await page.click('[data-find]');
  await page.waitForSelector('.card');
  await page.waitForTimeout(1300);
  await shot('5-flying');
  await landed();
  await shot('6-landed');
  check('winner, longest trip and every trip time in sight', (await inSight(page, '.who h2, .duel strong, .trips li strong, .est, .warn, .card .main')) && (await page.$$('.trips li')).length === 4);
  await pull(page);
  await shot('7-answer');
  await flat('answer');
  let weak = await faint(page);
  check('text is easy to read, answer', !weak.length, weak.join(' | '));
  await pull(page, false);
  const first = await ids(page);
  console.log('      answer:', (await kinds(page)).join(' / '), first.join(' / '), (await eachCard(page, () => document.querySelector('.trips').innerText.replace(/\s+/g, ' '))).join(' | '));
  check('two courts shown', first.length === 2);
  check('every estimate is labelled', (await eachCard(page, () => { const t = document.querySelector('[data-peek]').innerText; return t.includes('Estimated, not live traffic') && t.includes('min est.'); })).every(Boolean));
  check('initials on routes', (await page.$$eval('.pin > b', (b) => b.map((x) => x.textContent))).join('') === 'VBCD');
  const tints = (q) => page.$$eval(q, (b) => b.map((x) => getComputedStyle(x).backgroundColor).join());
  check('pins on the map wear the same colours as the drawer', (await tints('.pin > b')) === (await tints('.trips .badge')) && new Set((await tints('.pin > b')).split('),')).size === 4, await tints('.pin > b'));
  check('padel answers hold padel courts only', (await eachCard(page, () => document.querySelectorAll('.pay').length === 1)).join() === 'true,true');
  await page.click('[data-play="1"]');
  await page.waitForTimeout(300);
  await landed();
  await shot('8-second');

  await page.click('[data-play="0"]');
  await page.click('[data-ask]');
  await flat('free or full');
  await page.click(`[data-full="${first[0]}"]`);
  const after = await ids(page);
  check('Full moves the next court up', !after.includes(first[0]) && after.length === 2, after.join(' / '));
  await landed();
  await shot('9-full');
  await page.reload();
  check('Full is remembered after a reload', !(await ids(page)).includes(first[0]));
  await page.click('[data-undo]');
  check('Undo brings it back', (await ids(page)).join() === first.join());
  await page.click('[data-ask]');
  await page.click(`[data-free="${first[0]}"]`);
  await page.waitForSelector('a[href^="https://wa.me"]');
  check('Free locks it in', (await ids(page)).join() === first[0] && (await kinds(page))[0] === 'Locked in');
  const wa = decodeURIComponent(await page.getAttribute('a[href^="https://wa.me"]', 'href'));
  console.log(wa.split('?text=')[1].replace(/^/gm, '      | '));
  check('share text has times, cost, link and label', FOUR.every(([n]) => wa.includes(`${n}: `)) && /Rp [\d,]+ each/.test(wa) && /Book: https/.test(wa) && wa.includes('estimated, not live traffic'));
  await landed();
  await shot('10-locked');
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
  await pull(page);
  await page.click('.groups summary');
  await page.fill('[data-group]', 'Saturday crew');
  await page.click('[data-savegroup]');
  await flat('saved group');
  await pull(page, false);
  await player(page, 4);
  await page.click('[data-drop]');
  check('a player can be removed', (await page.$$('.players [data-edit-player]')).length === 3);
  await page.click('[data-load="0"]');
  check('a saved group brings everyone back', (await page.$$('.players li')).length === 4 && (await page.textContent('.players li:nth-child(4) .name')) === 'Dewi');
  await page.click('[data-kind=mall]');
  check('no price limit for malls', !(await page.$('[data-max]')));
  await page.click('[data-find]');
  await page.waitForSelector('.card');
  await landed();
  check('mall warnings in sight', await inSight(page, '.warn, .trips li strong, .card .main'));
  await shot('1-malls');
  await flat('malls');
  const first = (await ids(page))[0];
  console.log('      malls:', (await kinds(page)).join(' / '), (await ids(page)).join(' / '));
  check('malls have no price and no Free or Full', !(await page.$('.pay')) && !(await page.$('.slot')) && !/court/i.test((await eachCard(page, () => document.querySelector('.drawer').innerText)).join()));
  await pull(page, false);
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
  await page.click('.log summary');
  await page.fill('[data-real="0"]', '999');
  await page.click('[data-went]');
  check('impossible minutes are refused', await page.isVisible('.log .bad'));
  for (const [i, m] of [60, 60, 60].entries()) await page.fill(`[data-real="${i}"]`, String(m));
  await shot('2-log');
  await flat('log real times');
  await page.click('[data-went]');
  check('saving asks no more', !(await page.$('.log')));
  check('whose turn is shown', /turn to travel furthest/.test(await page.innerText('.turn')), (await page.innerText('.turn')).replace(/\n/g, ' '));
  await pull(page);
  await page.click('.history summary');
  check('estimates learn from real trips', /Car: estimates \d+% longer after 3 real trips/.test(await page.innerText('.history')) && /Motorbike: 0 of 3/.test(await page.innerText('.history')), (await page.innerText('.history p')).replace(/\n/g, ' '));
  await shot('3-history');
  await flat('history');
  const weak = await faint(page);
  check('text is easy to read, setup', !weak.length, weak.join(' | '));
  await page.click('.history [data-cancelled]');
  check('a past trip can be deleted', !(await page.$('.history')) && !(await page.$('.turn')));
  check('no page errors in phase 2', !errors.length, errors.join());
}

async function food() {
  const { page, shot, flat, landed, errors } = await open('food', { state: { ...team(FOUR, { maxPerPerson: 500000 }), kind: 'restaurant' } });
  await page.click('[data-find]');
  await page.waitForSelector('.card');
  await landed();
  check('food warnings in sight', await inSight(page, '.warn, .trips li strong, .card .main'));
  await shot('1-answer');
  await pull(page);
  await shot('2-open');
  await flat('food');
  await pull(page, false);
  console.log('      food:', (await kinds(page)).join(' / '), (await ids(page)).join(' / '));
  check('spend is marked as typical, with a price warning', (await eachCard(page, () => { const t = document.querySelector('.card').innerText; return /typical spend each/.test(t) && /Check the price/.test(t); })).every(Boolean));
  check('restaurants have Free and Full', (await eachCard(page, () => { document.querySelector('[data-ask]').click(); return !!document.querySelector('.slot [data-free]') && !!document.querySelector('.slot [data-full]'); })).join() === 'true,true');
  check('unknown spend is listed, not ranked', /Sudestada/.test(await page.evaluate(() => document.querySelector('.more').textContent)) && !(await ids(page)).includes('sudestada'));
  check('no page errors for food', !errors.length, errors.join());
}

async function budget() {
  const { page, shot, flat } = await open('budget', { rain: 80, state: team(FOUR, { maxPerPerson: 10000 }) });
  await page.click('[data-find]');
  await page.waitForSelector('.none');
  check('nothing fits: three nearest misses', (await page.$$('details[open] .rows li')).length === 3);
  await flat('nothing fits');
  await shot('1-none');
  await page.click('[data-edit]');
  await page.fill('[data-max]', '80000');
  await page.click('[data-find]');
  await page.waitForSelector('.card');
  const each = await eachCard(page, () => Number(document.querySelector('.pay strong').textContent.replace(/\D/g, '')));
  check('no winner is over budget, misses are listed', each.every((n) => n <= 80000) && (await page.evaluate(() => document.querySelector('.more').textContent)).includes('over your limit'), each.join(' / '));
  await page.waitForFunction(() => document.querySelector('[data-rain]').textContent.includes('80%'));
  check('likely rain is announced', (await page.textContent('[data-rain]')).startsWith('Rain likely: 80%'));
}

async function offline() {
  const { page, shot, errors } = await open('offline', { tiles: false, rain: 'down' });
  await player(page, 1);
  await page.click('[data-area]');
  await page.waitForSelector('.hits:not([hidden]) li', { timeout: 15000 });
  check('area list appears when the map cannot load', (await page.$$('.hits li')).length > 50);
  await shot('1-list');
  await page.click('.hits [data-area="Ciledug"]');
  check('area chosen from the list', (await page.textContent('.editor [data-area]')) === 'Ciledug');
  check('no page errors offline', !errors.length, errors.join());
}

async function crowd() {
  // Same starting area, same initials, long names, narrow phone, far-out players.
  const { page, shot, flat, landed } = await open('crowd', { width: 360, rain: 'down', state: team([['Bartholomeusss', 'Kota Bogor'], ['Bagus', 'Kota Bogor', 'motorbike'], ['Budi', 'Cikarang'], ['<b>x', 'Karawaci'.length ? 'Lippo Karawaci' : '']]) });
  await flat('players');
  await page.click('[data-find]');
  await page.waitForSelector('.card');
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
  await page.waitForSelector('.card');
  await landed();
  await shot('1-answer');
  check('two players work', (await page.$$('.pin')).length === 2);
  check('far date: no forecast yet', (await page.textContent('[data-rain]')).startsWith('No rain forecast yet'));
}

/** A saved group, a tap on it, a tap on Find. Then a pull on the drawer with a finger. */
async function returning() {
  const saved = team(FOUR);
  const { page, shot, landed, errors } = await open('returning', { width: 430, height: 740, state: { ...team([['Adi', 'Ciledug'], ['Budi', 'Menteng']]), groups: [{ name: 'Saturday crew', players: saved.players }] } });
  let taps = 0;
  const tap = async (q) => { taps++; await page.tap(q); };
  check('saved group in sight', await inSight(page, '[data-load="0"]'));
  await tap('[data-load="0"]');
  await tap('[data-find]');
  await page.waitForSelector('.card');
  await landed();
  check('a saved group reaches an answer in 3 taps or fewer', taps <= 3 && (await page.$$('.trips li')).length === 4, `${taps} taps`);
  await shot('1-answer');
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (from, to) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: from }] });
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: from + ((to - from) * i) / 8 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(600);
  };
  const isOpen = () => page.evaluate(() => document.querySelector('.drawer').classList.contains('open'));
  await swipe(560, 300);
  const up = await isOpen();
  await swipe(600, 350);
  const scrolled = await page.evaluate(() => document.querySelector('.drawer').scrollTop);
  await page.evaluate(() => { document.querySelector('.drawer').scrollTop = 0; });
  await swipe(200, 500);
  check('a finger opens, scrolls and closes the drawer', up && scrolled > 50 && !(await isOpen()), `open ${up}, scrolled ${Math.round(scrolled)}`);
  check('no page errors for a returning group', !errors.length, errors.join());
}

async function sizes(width, height) {
  const { page, shot, flat, landed, errors } = await open(`size-${width}`, { width, height, state: team(FOUR) });
  await flat('players');
  await shot('1-setup');
  await page.click('[data-find]');
  await page.waitForSelector('.card');
  await landed();
  check(`${width} px: the answer is in sight`, await inSight(page, '.who h2, .duel strong, .trips li strong, .est, .warn, .card .main'));
  await flat('answer');
  await shot('2-answer');
  check(`${width} px: no page errors`, !errors.length, errors.join());
}

try {
  await smooth(); // Alone, so nothing else slows it down.
  const runs = await Promise.allSettled([fullFlow(), phaseTwo(), food(), budget(), offline(), crowd(), pairOnly(), returning(), sizes(360, 640), sizes(390, 664), sizes(430, 932), sizes(1280, 800)]);
  for (const r of runs) if (r.status === 'rejected') check('a run stopped early', false, String(r.reason).split('\n').slice(0, 3).join(' '));
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}
console.log(bad ? `\n${bad} FAILED` : '\nAll passed');
process.exit(bad ? 1 : 0);
