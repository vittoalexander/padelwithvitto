// Live checks against a real Supabase project, in an iPad-sized browser:
// real logins for the 3 roles, the airplane-mode sync test (20 fully described points, with a lost server reply),
// and what a player can see.
//
// 1. Build with your project's public settings:  VITE_SUPABASE_URL=... VITE_SUPABASE_ANON_KEY=... npm run build
// 2. Run:  VITE_SUPABASE_URL=... VITE_SUPABASE_ANON_KEY=... E2E_COACH=email:password E2E_PLAYER=email:password \
//          E2E_ADMIN=email:password npm run e2e:live
//    E2E_URL tests a deployed copy instead of the local preview. E2E_KEEP=1 keeps the test match.
// The player login must be linked to a player who plays in the test match's team A (left side).
// Passwords come from the environment only; never write them into this file.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const { createClient } = require('@supabase/supabase-js');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.env.E2E_SHOTS ?? join(root, 'test-results');
mkdirSync(shots, { recursive: true });

const SB_URL = process.env.VITE_SUPABASE_URL;
const SB_KEY = process.env.VITE_SUPABASE_ANON_KEY;
const login = (v) => {
  const i = (v ?? '').indexOf(':');
  return i > 0 ? { email: v.slice(0, i), password: v.slice(i + 1) } : null;
};
const coach = login(process.env.E2E_COACH);
const player = login(process.env.E2E_PLAYER);
const admin = login(process.env.E2E_ADMIN);
if (!SB_URL || !SB_KEY || !coach || !player || !admin) {
  console.error('Set VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, E2E_COACH, E2E_PLAYER and E2E_ADMIN (email:password).');
  process.exit(2);
}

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
  server = spawn(join(root, 'node_modules/.bin/vite'), ['preview', '--port', '4173', '--strictPort'], { cwd: root, stdio: 'pipe' });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}

// Behind an HTTPS proxy (as in a cloud sandbox) the browser has to be told about it.
const proxyUrl = process.env.HTTPS_PROXY || process.env.https_proxy;
const browser = await chromium.launch(proxyUrl ? { proxy: { server: proxyUrl, bypass: 'localhost,127.0.0.1' } } : {});
const ipad = { ...devices['iPad Pro 11 landscape'], deviceScaleFactor: 1 };

const errors = [];
const expectedOffline = [];
let offlineWindow = false;
const watch = (page, label) => {
  const add = (msg) => {
    const net = /ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to fetch|NetworkError|net::/i.test(msg);
    if (offlineWindow && net) expectedOffline.push(`${label}: ${msg}`);
    else errors.push(`${label}: ${msg}`);
  };
  page.on('console', (m) => m.type() === 'error' && add(m.text()));
  page.on('pageerror', (e) => add(e.message));
};

async function signIn(page, who) {
  await page.goto(base);
  await page.locator('input[type=email]').fill(who.email);
  await page.locator('input[type=password]').fill(who.password);
  await page.getByTestId('login-submit').click();
}
const dot = (page) => page.getByTestId('sync-dot').first();
async function waitSynced(page, ms = 90000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const d = dot(page);
    if ((await d.count()) && (await d.getAttribute('data-state')) === 'idle' && (await d.getAttribute('data-pending')) === '0') return true;
    await page.waitForTimeout(500);
  }
  return false;
}
const serverClient = async (who) => {
  const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
  const { error } = await sb.auth.signInWithPassword(who);
  if (error) throw new Error(`sign in failed for ${who.email}: ${error.message}`);
  return sb;
};

// ---------- Tagging: every point is fully described (shot, then bounce or miss direction + spot, confirmed) ----------
const hold = async (p, id) => {
  const b = await p.getByTestId(id).boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await p.mouse.down();
  await p.waitForTimeout(650);
  await p.mouse.up();
};
const yes = (p) => p.getByRole('alertdialog').getByRole('button', { name: 'Yes' }).click();
/** Winner: tap, shot, first-bounce quadrant, confirm. */
async function win(p, box, shot = 'smash', quad = 'back-left') {
  await p.getByTestId(box).tap();
  await p.getByTestId(`shot-${shot}`).click();
  await p.getByTestId(`quad-${quad}`).click();
  await yes(p);
  await p.getByTestId('panel-done').waitFor({ state: 'attached' });
}
/** Unforced error: hold, shot, miss direction, court spot, confirm. */
async function miss(p, box, shot = 'bh', dir = 'net', spot = 'own-net-left') {
  await hold(p, box);
  await p.getByTestId(`shot-${shot}`).click();
  await p.getByTestId(`dir-${dir}`).click();
  await p.getByTestId(`spot-${spot}`).click();
  await yes(p);
  await p.getByTestId('panel-done').waitFor({ state: 'attached' });
}
/** Picks a server by name when the server question is open (server 1 at the start, server 2 at that team's first serve). */
async function pickServer(p, name) {
  const prompt = p.getByTestId('server-prompt');
  if (!(await prompt.isVisible())) return false;
  await prompt.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await prompt.waitFor({ state: 'detached' });
  return true;
}

// Required fields only, then server 1 = Andi (team A); server 2 is asked when team B first serves. Returns the new match id.
const created = [];
async function setupMatch(page) {
  await page.goto(`${base}#/new`);
  await page.getByTestId('team-a').waitFor();
  await page.getByTestId('team-a').selectOption({ label: 'South Navy' });
  await page.getByTestId('team-b').selectOption({ label: 'South Gold' });
  const seg = (group, name) => page.getByRole('radiogroup', { name: group, exact: true }).getByRole('radio', { name });
  await seg('Match type', 'Training').click();
  await seg('Category', 'Training').click();
  {
    const lv = page.getByRole('slider', { name: 'Level' });
    await lv.focus();
    await lv.press('Home');
    await lv.press('ArrowRight'); // level 2
  }
  await seg('Source', 'Live').click();
  await page.getByTestId('setup-next').click();
  // The match exists from here on: note it for clean-up even if a later step fails.
  await page.waitForURL(/#\/match\/[^/]+\/servers/);
  const id = /match\/([^/]+)\//.exec(page.url())[1];
  created.push(id);
  await page.locator('[data-testid^=serve-]', { hasText: /^Andi/ }).first().click();
  await page.getByTestId('live').waitFor();
  return id;
}

let matchId = null;
let coachSb = null;
try {
  // ---------- Coach: real login, pull from the server ----------
  const cctx = await browser.newContext({ ...ipad });
  const page = await cctx.newPage();
  watch(page, 'coach');
  await signIn(page, coach);
  await page.getByTestId('match-card').first().waitFor({ timeout: 60000 });
  const cards = await page.getByTestId('match-card').count();
  check('Coach login works and pulls the seeded matches from Supabase', cards >= 4 && (await dot(page).getAttribute('data-state')) !== 'disabled', `${cards} matches on the dashboard`);

  // ---------- New match, then go offline ----------
  matchId = await setupMatch(page);
  const matchSynced = await waitSynced(page);
  coachSb = await serverClient(coach);
  const { data: mrow } = await coachSb.from('matches').select('id,status').eq('id', matchId).maybeSingle();
  check('New match reaches the server before going offline', matchSynced && mrow?.status === 'live', `match ${matchId.slice(0, 8)}…`);

  offlineWindow = true;
  await cctx.setOffline(true);
  // Games alternate (4 points to A, 4 to B, ...) so the set stays open. Every third point is the other
  // team's unforced error instead of a winner. Team B serves game 2 for the first time: server 2 is asked then.
  let askedS2 = false;
  for (let i = 0; i < 20; i++) {
    const toA = Math.floor(i / 4) % 2 === 0;
    if (i % 3 === 2) await miss(page, toA ? 'box-B-right' : 'box-A-left');
    else await win(page, toA ? 'box-A-left' : 'box-B-right');
    if (await pickServer(page, 'Raka')) askedS2 = true;
  }
  await page.waitForTimeout(1500);
  const offState = await dot(page).getAttribute('data-state');
  const offPending = Number(await dot(page).getAttribute('data-pending'));
  const localCount = await page.evaluate(async (id) => {
    const open = indexedDB.open('padel-stats');
    const dbx = await new Promise((r) => (open.onsuccess = () => r(open.result)));
    const n = await new Promise((r) => {
      const req = dbx.transaction('points').objectStore('points').index('match_id').count(id);
      req.onsuccess = () => r(req.result);
    });
    dbx.close();
    return n;
  }, matchId);
  const { count: serverWhileOffline } = await coachSb.from('points').select('*', { count: 'exact', head: true }).eq('match_id', matchId);
  check(
    'Offline: 20 fully described points are tagged and the dot shows them waiting',
    localCount === 20 && offState === 'offline' && offPending >= 20 && serverWhileOffline === 0 && askedS2,
    `dot "${offState}", ${offPending} changes waiting, ${localCount} points on the iPad, ${serverWhileOffline} on the server; server 2 asked offline at game 2`,
  );
  await page.screenshot({ path: join(shots, 'live-offline.png') });

  // ---------- Reconnect, with the first reply lost on the way back ----------
  // The server saves the first batch, but the iPad never hears back, so it must send it again.
  let firstPush = null;
  await page.route('**/rest/v1/points**', async (route) => {
    if (firstPush === null && route.request().method() === 'POST') {
      const resp = await route.fetch();
      firstPush = resp.status();
      await route.abort('connectionreset');
      return;
    }
    await route.continue();
  });
  await cctx.setOffline(false);
  const synced = await waitSynced(page, 120000);
  offlineWindow = false;
  await page.unroute('**/rest/v1/points**');
  const { data: pts } = await coachSb.from('points').select('client_uuid,seq,outcome,shot,bounce_zone,miss_dir,miss_spot').eq('match_id', matchId).order('seq');
  const seqs = (pts ?? []).map((p) => p.seq);
  const uniq = new Set((pts ?? []).map((p) => p.client_uuid)).size;
  const exact = pts?.length === 20 && uniq === 20 && seqs.every((s, i) => s === i + 1);
  const described = (pts ?? []).filter((p) => p.shot && (p.outcome === 'winner' ? /^opp:/.test(p.bounce_zone ?? '') : p.miss_dir && /^(opp|own):/.test(p.miss_spot ?? ''))).length;
  const errs = (pts ?? []).filter((p) => p.outcome === 'error').length;
  const { data: srv } = await coachSb.from('matches').select('server_order').eq('id', matchId).maybeSingle();
  const s2 = Array.isArray(srv?.server_order) && srv.server_order.filter(Boolean).length === 4;
  check(
    'Airplane test: reconnect sends exactly 20 points, no duplicates, every detail kept',
    synced && exact && described === 20 && s2 && firstPush >= 200 && firstPush < 300,
    `first reply (HTTP ${firstPush}) was dropped and the batch was sent again; server has ${pts?.length} points, ${uniq} unique, seq 1-${seqs.at(-1)}, ${described}/20 fully described (${errs} errors), all 4 servers saved`,
  );
  await page.screenshot({ path: join(shots, 'live-synced.png') });
  await cctx.close();

  // ---------- Player: real login, sees only their own data ----------
  const pctx = await browser.newContext({ ...ipad });
  const pp = await pctx.newPage();
  watch(pp, 'player');
  await signIn(pp, player);
  await pp.getByTestId('player-name').waitFor({ timeout: 60000 });
  const pname = await pp.getByTestId('player-name').innerText();
  await waitSynced(pp);
  const local = await pp.evaluate(async () => {
    const open = indexedDB.open('padel-stats');
    const dbx = await new Promise((r) => (open.onsuccess = () => r(open.result)));
    const all = (store) =>
      new Promise((r) => {
        const req = dbx.transaction(store).objectStore(store).getAll();
        req.onsuccess = () => r(req.result);
      });
    const players = await all('players');
    const points = await all('points');
    dbx.close();
    return { players: players.map((p) => p.id), pointPlayers: [...new Set(points.map((p) => p.player_id))], points: points.length };
  });
  await pp.goto(`${base}#/match/${matchId}/live`);
  await pp.waitForTimeout(1500);
  const blocked = !/\/live$/.test(new URL(pp.url()).hash) || (await pp.getByTestId('live').count()) === 0;
  const playerSb = await serverClient(player);
  const { count: otherPts } = await playerSb.from('points').select('*', { count: 'exact', head: true }).neq('player_id', local.players[0] ?? '00000000-0000-0000-0000-000000000000');
  const { data: ins, error: insErr } = await playerSb.from('teams').insert({ name: 'not allowed' }).select();
  check(
    'Player login sees only their own data (RLS on the server, not just the UI)',
    local.players.length === 1 && local.pointPlayers.length <= 1 && otherPts === 0 && blocked && !ins?.length && !!insErr,
    `${pname}: 1 player row, ${local.points} own points on the device, ${otherPts} other players' points from the API, tagging screen blocked, write refused (${insErr?.code})`,
  );
  await pp.screenshot({ path: join(shots, 'player-home.png') });
  await pctx.close();

  // ---------- Admin: real login, Roster > Logins and roles (the old Users link lands there too) ----------
  const actx = await browser.newContext({ ...ipad });
  const ap = await actx.newPage();
  watch(ap, 'admin');
  await signIn(ap, admin);
  await ap.getByTestId('match-card').first().waitFor({ timeout: 60000 });
  await ap.goto(`${base}#/users`);
  await ap.getByTestId('logins').waitFor({ timeout: 30000 });
  const landed = new URL(ap.url()).hash;
  await ap.waitForTimeout(1500);
  const roleSelects = await ap.locator('select[aria-label^="Role of"]').count();
  check('Admin login works and Roster > Logins and roles lists every account', roleSelects >= 3 && landed.startsWith('#/roster'), `${roleSelects} accounts with a role picker; old /users link opened ${landed}`);
  await ap.getByTestId('logins').screenshot({ path: join(shots, 'admin-logins.png') });
  await actx.close();

  // ---------- At a court with no signal, hours later: the login token has expired ----------
  const octx = await browser.newContext({ ...ipad });
  const op = await octx.newPage();
  watch(op, 'offline-start');
  await signIn(op, coach);
  await op.getByTestId('match-card').first().waitFor({ timeout: 60000 });
  await waitSynced(op);
  // The service worker must control the page, so the app itself loads with no network.
  await op.evaluate(() => navigator.serviceWorker.ready);
  if (!(await op.evaluate(() => !!navigator.serviceWorker.controller))) {
    await op.reload();
    await op.getByTestId('match-card').first().waitFor({ timeout: 60000 });
  }
  await op.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('padel-stats-auth'));
    s.expires_at = Math.floor(Date.now() / 1000) - 3600; // token ran out an hour ago
    localStorage.setItem('padel-stats-auth', JSON.stringify(s));
  });
  offlineWindow = true;
  await octx.setOffline(true);
  const t0 = Date.now();
  await op.reload();
  const opened = await op.getByTestId('match-card').first().waitFor({ timeout: 15000 }).then(() => true, () => false);
  const openMs = Date.now() - t0;
  let courtId = null;
  let courtPts = null;
  let resynced = false;
  if (opened) {
    courtId = await setupMatch(op);
    for (let i = 0; i < 3; i++) await win(op, 'box-A-left');
    await octx.setOffline(false);
    resynced = await waitSynced(op, 120000);
    const { data } = await coachSb.from('points').select('seq').eq('match_id', courtId);
    courtPts = data?.length ?? null;
  }
  offlineWindow = false;
  await op.screenshot({ path: join(shots, 'offline-start.png') });
  check(
    'Opening the app offline after the login expired: still signed in, tags, syncs on reconnect',
    opened && openMs < 10000 && resynced && courtPts === 3,
    opened ? `opened signed in after ${(openMs / 1000).toFixed(1)} s with no network; new match + 3 points reached the server after reconnect (${courtPts})` : `still not signed in ${(openMs / 1000).toFixed(1)} s after opening with no network`,
  );

  // ---------- Signing out with no signal (shared iPad): instant, and nothing left on the device ----------
  if (opened) {
    await op.goto(`${base}#/`);
    await op.getByTestId('match-card').first().waitFor({ timeout: 15000 });
    offlineWindow = true;
    await octx.setOffline(true);
    const t1 = Date.now();
    await op.getByRole('button', { name: 'Sign out' }).first().click();
    await op.getByRole('alertdialog').getByRole('button', { name: 'Sign out' }).click();
    const out = await op.getByTestId('login-submit').waitFor({ timeout: 8000 }).then(() => true, () => false);
    const outMs = Date.now() - t1;
    await op.waitForTimeout(500);
    const left = await op.evaluate(async () => {
      const open = indexedDB.open('padel-stats');
      const dbx = await new Promise((r) => (open.onsuccess = () => r(open.result)));
      const n = await new Promise((r) => {
        const req = dbx.transaction('points').objectStore('points').count();
        req.onsuccess = () => r(req.result);
      });
      dbx.close();
      return { points: n, auth: localStorage.getItem('padel-stats-auth') };
    });
    await op.reload();
    const stillOut = await op.getByTestId('login-submit').waitFor({ timeout: 8000 }).then(() => true, () => false);
    offlineWindow = false;
    check(
      'Signing out with no signal: back to sign-in at once, device cleared, stays signed out',
      out && outMs < 5000 && left.points === 0 && !left.auth && stillOut,
      `sign-in screen after ${(outMs / 1000).toFixed(1)} s, ${left.points} points left on the device, saved sign-in ${left.auth ? 'still there' : 'removed'}, after reopening: ${stillOut ? 'sign-in screen' : 'signed in again'}`,
    );
  }
  await octx.close();
} catch (e) {
  check('Live run finished without a crash', false, e.message);
} finally {
  if (created.length && coachSb && !process.env.E2E_KEEP) {
    const { error } = await coachSb.from('matches').delete().in('id', created);
    console.log(error ? `Could not remove the test matches: ${error.message}` : `Removed ${created.length} test match(es) and their points.`);
  }
  check('No console errors (network errors while offline are expected and not counted)', errors.length === 0, errors.slice(0, 3).join(' | ') || `${expectedOffline.length} expected offline network messages`);
  await browser.close();
  server?.kill();
}

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} live checks passed.`);
process.exit(failed.length ? 1 : 0);
