import '@fontsource/b612/latin-400.css';
import '@fontsource/b612/latin-700.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './style.css';
import { areaByName } from './areas';
import { correction, same, validMinutes, whoseTurn, type Outing } from './history';
import { pickArea } from './picker';
import { kinds, places } from './places';
import { getRain } from './rain';
import { rank, type Entry, type Ranking } from './rank';
import { settings } from './settings';
import { drawer } from './drawer';
import { icon } from './icons';
import { Stage, SWEEP, type Frame, type MapData } from './stage';
import { freshPlayer, load, save, slotKey } from './state';
import { badges, ESTIMATED, esc, lengthText, mapsLink, nameOf, rainText, readRupiah, rp, shareText, warnings, whenText, why } from './text';
import { clock, minutes, todayInJakarta } from './time';
import { travelMinutes } from './travel';
import type { Player, Rain } from './types';

const app = document.querySelector<HTMLElement>('#app')!;
const state = load();
const shown = () => places.filter((p) => p.type === state.kind);
const rules = () => settings.types[state.kind];
const turnNow = () => whoseTurn(state.outings, state.players.map((p) => p.name));
const slotStep = (e: Entry) => settings.types[e.place.type].slotStep;

const stageReady = import('./map.json?raw').then((x) => new Stage(document.querySelector('#stage')!, JSON.parse(x.default) as MapData));
const wide = matchMedia('(min-width: 900px)');
/** The part of the map the drawer leaves free. */
const frame = (peek: number): Frame => wide.matches
  ? { top: 20, bottom: innerHeight - 20, left: 470, right: innerWidth }
  : { top: 72, bottom: app.clientHeight - peek - 14, left: 0, right: app.clientWidth };
const panel = drawer(app, () => wide.matches);
/** Screens share one shape: a line on top, then a drawer whose first part always shows. */
const screen = (head: string, peek: string, more: string) => {
  const old = document.activeElement?.closest('#app') ? focusKey(document.activeElement as HTMLElement) : '';
  app.innerHTML = `${head}<section class="drawer" data-drawer><button class="grab" data-grab aria-label="Show more or less"></button><div data-peek>${peek}</div><div class="more">${more}</div></section>`;
  panel.attach();
  if (old) [...app.querySelectorAll<HTMLElement>('button, input, select, summary')].find((el) => focusKey(el) === old)?.focus({ preventScroll: true });
};
/** Enough to find the same control again after a redraw. */
const focusKey = (el: HTMLElement) => JSON.stringify([el.tagName, { ...el.dataset }, el.closest<HTMLElement>('[data-i]')?.dataset.i]);

let trips: number[][] = [];
let rain: Rain | null = null;
let onStage = '';
/** Goes up with every search, so a slow reply to an old search is ignored. */
let search = 0;
/** The player being changed, or null. */
let editing: number | null = null;
/** The setup drawer's usual height, so the map stays still while a player is being changed. */
let usual = 0;
/** True after opening the booking page: time to ask if the slot was free. */
let ask = false;
/** True right after tapping Find, for the sweep over the city. */
let fresh = false;

// ---------- Screen 1: players and game ----------

const ready = () => state.players.every((p) => p.area);
function gameProblem() {
  const { date, start } = state.game;
  if (!date) return 'Pick a date.';
  const now = new Date(Date.now() + 7 * 3_600_000);
  if (date < todayInJakarta() || (date === todayInJakarta() && minutes(start) <= now.getUTCHours() * 60 + now.getUTCMinutes()))
    return 'That start time has already passed.';
  return '';
}

function setup() {
  document.body.dataset.screen = 'setup';
  panel.close();
  drawSetup();
}
function drawSetup() {
  const b = badges(state.players);
  const { game, players } = state;
  const e = editing;
  const times = Array.from({ length: 35 }, (_, i) => clock(360 + i * 30));
  const faces = `<ul class="faces players">${players.map((p, i) => `
    <li data-i="${i}"${i === e ? ' class="on"' : ''}><button class="face" data-edit-player aria-expanded="${i === e}" aria-label="Change ${esc(nameOf(p, i))}, ${esc(p.area ?? 'no area yet')}">
      <b class="badge colour${p.colour}${p.area ? '' : ' empty'}">${esc(b[i])}</b><b class="name">${esc(nameOf(p, i))}</b><small class="${p.area ? '' : 'todo'}">${esc(p.area ?? 'Set area')}</small></button>
      ${e === null ? `<button class="ridebtn" data-ride="${p.vehicle === 'car' ? 'motorbike' : 'car'}" aria-label="${esc(nameOf(p, i))} goes by ${p.vehicle}. Tap to change">${icon[p.vehicle]}</button>` : ''}</li>`).join('')}
    ${players.length < settings.game.maxPlayers && e === null ? '<li><button class="face" data-add><b class="badge plus">+</b><b class="name">Add</b><small>a player</small></button></li>' : ''}</ul>`;
  const game_ = `
    ${state.groups.length ? `<div class="chips" role="group" aria-label="Saved groups">${state.groups.map((g, i) => `<button data-load="${i}" aria-pressed="${sameTeam(g.players, players)}">${esc(g.name)}</button>`).join('')}</div>` : ''}
    <div class="whenrow">
      <label class="date"><span>${game.date ? whenText(game).split(',')[0] : 'Date'}</span><input type="date" data-date value="${game.date}" min="${todayInJakarta()}" aria-label="Date"></label>
      <label><select data-start aria-label="Start">${times.map((t) => `<option${t === game.start ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <label><select data-hours aria-label="Length">${settings.game.hourChoices.map((h) => `<option value="${h}"${h === game.hours ? ' selected' : ''}>${h} ${h === 1 ? 'hour' : 'hours'}</option>`).join('')}</select></label>
    </div>
    ${rules().price === 'none' ? '' : `<label class="limit"><span>Most each, optional</span><input data-max inputmode="numeric" placeholder="No limit" value="${game.maxPerPerson === null ? '' : rp(game.maxPerPerson)}"></label>`}
    <p class="hint" data-hint role="status"></p><button class="main" data-find>Find the fairest ${rules().noun}</button>`;
  screen(`<header class="brand"><h1>Cari Tengah</h1>${kinds.length > 1 ? `<div class="kinds" role="group" aria-label="What are you planning">${kinds.map((k) => `<button data-kind="${k}" aria-pressed="${k === state.kind}">${settings.types[k].tab}</button>`).join('')}</div>` : ''}</header>`,
    `${e === null ? logPanels() : ''}${faces}${e === null ? game_ : editor(e)}`,
    e === null ? `${turnLine()}${groupsPanel()}${historyPanel()}` : '');
  hint();
  if (e === null) usual = panel.peek();
  void stageReady.then((s) => {
    if (document.body.dataset.screen !== 'setup') return;
    s.scene(players.flatMap((p, i) => (p.area ? [{ badge: b[i], area: p.area, at: areaByName(p.area)!.at, colour: p.colour }] : [])), [], [], frame(usual || panel.peek()));
    s.setup();
  });
}
const sameTeam = (a: Player[], b: Player[]) => a.length === b.length && a.every((p, i) => p.name === b[i].name && p.area === b[i].area && p.vehicle === b[i].vehicle);
function editor(i: number) {
  const p = state.players[i], next = nextEmpty(i);
  return `<div class="editor" data-i="${i}">
    <div class="pair"><label>Name<input data-name value="${esc(p.name)}" placeholder="Player ${i + 1}" maxlength="14" autocomplete="off"></label>
      <div class="field">Starts from<button class="area${p.area ? '' : ' empty'}" data-area>${esc(p.area ?? 'Choose area')}</button></div></div>
    <div class="ride" role="group" aria-label="Car or motorbike">${(['car', 'motorbike'] as const).map((v) => `<button data-ride="${v}" aria-pressed="${p.vehicle === v}">${icon[v]}${v === 'car' ? 'Car' : 'Motorbike'}</button>`).join('')}</div>
    <div class="pair"><button class="quiet" data-colour>Change colour</button>${state.players.length > settings.game.minPlayers ? '<button class="quiet" data-drop>Remove player</button>' : ''}</div>
    ${p.area && next !== null ? `<button class="main" data-next>Next: ${esc(nameOf(state.players[next], next))}</button><button class="quiet" data-done>Done</button>` : `<button class="${p.area ? 'main' : 'second'}" data-done>Done</button>`}</div>`;
}
function nextEmpty(i: number) {
  const j = state.players.findIndex((p, k) => k !== i && !p.area);
  return j < 0 ? null : j;
}
function hint() {
  const find = app.querySelector<HTMLButtonElement>('[data-find]');
  if (!find) return;
  const left = state.players.filter((p) => !p.area).length;
  const text = left ? `Choose ${left === 1 ? 'one more starting area' : `${left} starting areas`}. Tap a player to begin.` : gameProblem();
  app.querySelector('[data-hint]')!.textContent = text;
  find.disabled = !!text;
}

/** Outings whose start time has passed and still need real trip times. */
const passed = (o: Outing) => Date.parse(`${o.date}T${o.start}:00+07:00`) <= Date.now();
function logPanels() {
  return state.outings.filter((o) => !o.done && passed(o)).map((o) => `
    <details class="log" data-outing="${esc(o.id)}"><summary>How was the trip to ${esc(o.place)}?</summary>
      <p>Real minutes door to door. Leave blank if you don't know.</p>
      <div class="fields">${o.players.map((p, i) => `<label>${esc(p.name)}, estimated ${p.est} min<input data-real="${i}" inputmode="numeric" maxlength="3" placeholder="Minutes" value="${p.real ?? ''}"></label>`).join('')}</div>
      <p class="bad" role="alert" hidden>Use minutes between 1 and ${settings.learning.longestMinutes}.</p>
      <div class="two"><button class="second" data-went>Save trip</button><button class="second" data-cancelled>We didn't go</button></div></details>`).join('');
}
function turnLine() {
  const { turn, balance } = turnNow();
  if (!balance.length) return '';
  const each = balance.map((b) => `${esc(b.name)} ${b.extra > 0 ? '+' : ''}${b.extra}`).join(', ');
  return `<p class="turn"><b>${turn ? `${esc(turn)}'s turn to travel furthest` : 'Travel is even so far'}</b><br>Minutes above or below the group average, all trips: ${each}</p>`;
}
function groupsPanel() {
  return `<details class="groups"><summary>Saved groups <span>${state.groups.length || ''}</span></summary>${state.groups.length ? '' : '<p>Save these players, and next time it takes two taps.</p>'}
    <ul class="rows">${state.groups.map((g, i) => `<li><div><b>${esc(g.name)}</b><br>${g.players.map((p, j) => esc(nameOf(p, j))).join(', ')}</div><button class="small" data-forget="${i}" aria-label="Delete ${esc(g.name)}">Delete</button></li>`).join('')}</ul>
    <div class="saveas"><input data-group maxlength="24" placeholder="Name this group" aria-label="Name this group" autocomplete="off"><button class="small" data-savegroup>Save</button></div></details>`;
}
function historyPanel() {
  const done = state.outings.filter((o) => o.done);
  if (!done.length) return '';
  const c = correction(state.outings);
  const learned = (['car', 'motorbike'] as const).map((v) => {
    const pct = Math.round((c[v] - 1) * 100), n = c.trips[v], label = v === 'car' ? 'Car' : 'Motorbike';
    return n < settings.learning.fromTrips ? `${label}: ${n} of ${settings.learning.fromTrips} real trips needed before estimates change.`
      : `${label}: estimates ${pct ? `${Math.abs(pct)}% ${pct > 0 ? 'longer' : 'shorter'}` : 'unchanged'} after ${n} real trips.`;
  });
  return `<details class="history"><summary>Past trips <span>${done.length}</span></summary><p>${learned.join('<br>')}</p><ul class="rows">${[...done].sort((a, b) => b.date.localeCompare(a.date)).map((o) => `
    <li data-outing="${esc(o.id)}"><div><b>${esc(o.place)}</b> ${o.date}<br>${o.players.map((p) => `${esc(p.name)} ${p.real ?? `${p.est} est.`}`).join(', ')} min</div><button class="small" data-cancelled>Delete</button></li>`).join('')}</ul></details>`;
}
/** Remembers the chosen place, so the app can ask for real trip times after the start. */
async function remember(e: Entry) {
  const id = slotKey(state.kind, state.game);
  const { game, players, kind } = state;
  const raw = (await travelMinutes(players.map((p) => areaByName(p.area)!.at), [e.place.location], players.map((p) => p.vehicle), game))[0];
  state.outings = state.outings.filter((o) => o.id !== id || o.done);
  if (state.outings.some((o) => o.id === id)) return;
  state.outings.push({ id, date: game.date, start: game.start, kind, place: e.place.name, done: false,
    players: players.map((p, i) => ({ name: nameOf(p, i), vehicle: p.vehicle, raw: raw[i], est: e.trips[i], real: null })) });
}

// ---------- Screen 2: the answer ----------

async function answer() {
  const mine = ++search;
  const key = slotKey(state.kind, state.game);
  if (state.slotsFor !== key) Object.assign(state, { full: [], locked: null, slotsFor: key });
  save(state);
  rain = null;
  onStage = '';
  ask = false;
  selected = 0;
  const sweep = fresh;
  fresh = false;
  const homes = state.players.map((p) => areaByName(p.area)!.at);
  trips = await travelMinutes(homes, shown().map((c) => c.location), state.players.map((p) => p.vehicle), state.game, correction(state.outings));
  if (mine !== search) return;
  panel.close();
  document.body.toggleAttribute('data-arriving', sweep && ranking().ranked.length > 0);
  results(sweep);
  // The forecast can redraw the drawer, so it waits until the opening move is over.
  const [forecast] = await Promise.all([getRain(state.game), new Promise((r) => setTimeout(r, sweep ? SWEEP + 600 : 0))]);
  if (mine !== search) return;
  document.body.removeAttribute('data-arriving');
  rain = forecast;
  results();
}

const ranking = () => rank({ places: shown(), trips, game: rules().price === 'none' ? { ...state.game, maxPerPerson: null } : state.game, rain: rain ?? { kind: 'failed' }, full: state.full });

type Pick = [entry: Entry, title: string, reason: string];
/** What always shows: who wins, how long for everyone, what to watch out for, and one main button. */
function card(pair: Pick[], i: number, locked: boolean) {
  const [e, title, reason] = pair[i];
  const b = badges(state.players);
  const p = e.place, r = settings.types[p.type];
  const { turn } = turnNow();
  const theirTurn = turn && state.players.some((q, j) => e.trips[j] === e.longest && same(q.name || nameOf(q, j), turn));
  const lastFull = state.full.length && !locked ? places.find((x) => x.id === state.full.at(-1)) : null;
  return `${lastFull ? undoLine(lastFull.id, lastFull.name) : ''}
    ${pair.length > 1 ? `<div class="duel" role="group" aria-label="Compare">${pair.map(([x, t], j) => `<button data-play="${j}" data-id="${x.place.id}" aria-pressed="${j === i}"><span class="kind">${t}</span><strong>${x.longest}</strong><small>min est.<br>longest trip</small></button>`).join('')}</div>` : ''}
    <article class="card" data-id="${p.id}">
    ${pair.length > 1 ? '' : `<p class="kind">${title}</p>`}
    <div class="who"><div><h2>${esc(p.name)}</h2><p>${esc(p.area)}, ${esc(p.city)}</p></div>${r.price === 'none' ? '' : `<p class="pay"><strong>${rp(e.perPerson!)}</strong><span>${r.price === 'perPerson' ? 'typical spend each' : 'each'}</span></p>`}</div>
    ${pair.length > 1 ? '' : `<p class="big"><strong>${e.longest}</strong><span>min est.<br>longest trip</span></p>`}
    <ul class="faces trips" aria-label="Trip times, ${ESTIMATED}">${state.players.map((q, j) => `<li${e.longTrips.includes(j) ? ' class="far"' : ''}><b class="badge colour${q.colour}">${esc(b[j])}</b><strong>${e.trips[j]}<i> min</i></strong><small>${esc(nameOf(q, j))}</small></li>`).join('')}</ul>
    <p class="est">${ESTIMATED}</p>
    ${warnings(e, state.players, rain).map((t) => `<p class="warn">${icon.warn}<span>${esc(t)}</span></p>`).join('')}
    ${theirTurn ? `<p class="turnnote">${esc(turn)} travels furthest, and it's their turn.</p>` : ''}
    ${locked ? `<p class="turnnote">${reason}</p>` : ''}
    ${actions(e, locked)}</article>`;
}
/** One main button at a time: check the slot, then say if it was free, then share. */
function actions(e: Entry, locked: boolean) {
  const p = e.place, r = settings.types[p.type];
  const details = `<button class="quiet" data-grab>More about this ${r.noun}</button>`;
  if (locked) return `<a class="main" href="https://wa.me/?text=${encodeURIComponent(shareText(e, state.players, state.game))}" target="_blank" rel="noopener">Share on WhatsApp</a>
    <div class="pair">${p.bookingLink ? `<a class="second" href="${p.bookingLink}" target="_blank" rel="noopener">${r.price === 'perHourShared' ? 'Open booking page' : r.linkText}</a>` : ''}<button class="second" data-unlock>Pick another ${r.noun}</button></div>`;
  if (!slotStep(e)) return `<button class="main" data-free="${p.id}">Choose this ${r.noun}</button>${details}`;
  if (ask) return `<p class="asked">Was the slot free?</p><div class="pair slot"><button class="main" data-free="${p.id}">Free</button><button class="second" data-full="${p.id}">Full</button></div>`;
  return `<a class="main" data-check href="${p.bookingLink}" target="_blank" rel="noopener">${r.linkText}</a><div class="pair"><button class="quiet" data-ask>Mark Free or Full</button>${details}</div>`;
}
const undoLine = (id: string, name: string) => `<p class="undo" role="status"><span>${esc(name)} is full</span><button data-undo="${id}">Undo</button></p>`;
/** What the drawer shows when pulled up. */
function about(e: Entry, reason: string, locked: boolean) {
  const p = e.place, r = settings.types[p.type];
  const facts: [string, string | undefined | null][] = [
    ...(e.perHour === null ? [] : [['Price', `${rp(e.perHour)} an hour`] as [string, string]]),
    ['Google rating', p.rating && `★ ${p.rating.stars} from ${p.rating.reviews.toLocaleString('en')} reviews when checked`],
    ...(p.notes.quality ? [['Quality', p.notes.quality] as [string, string]] : []),
    ['Getting there', p.notes.access], ['Parking', p.notes.parking], ['Facilities', p.notes.facilities],
    ['Roof', p.roofed === null ? null : p.roofed ? 'Indoor or roofed' : 'Outdoor'], ['Address', p.address],
    ['Points, lower is better', `Quickest overall ${e.quickest.toFixed(2)}, most even ${e.even.toFixed(2)}`],
  ];
  return `<section class="about">${locked ? '' : `<p class="why">${reason}</p>`}<div class="pair"><a class="second" href="${mapsLink(e)}" target="_blank" rel="noopener">Open in Google Maps</a>${!slotStep(e) && p.bookingLink && !locked ? `<a class="second" href="${p.bookingLink}" target="_blank" rel="noopener">${r.linkText}</a>` : ''}</div>
    <dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v || 'Not known')}</dd></div>`).join('')}<div><dt>Checked</dt><dd>${p.checked}, <a href="${p.source}" target="_blank" rel="noopener">source</a></dd></div></dl></section>`;
}

function rows(title: string, list: Entry[], say: (e: Entry) => string, open = false, button?: (e: Entry) => string) {
  if (!list.length) return '';
  // With a long list only the closest places help. The number beside the title stays the full count.
  const near = list.slice(0, settings.listLength);
  return `<details${open ? ' open' : ''}><summary>${title} <span>${list.length}</span></summary>${near.length < list.length ? `<p>The ${near.length} best matches of ${list.length}.</p>` : ''}<ul class="rows">${near
    .map((e) => `<li><div><b>${esc(e.place.name)}</b> ${esc(e.place.area)}<br>${say(e)}</div>${button ? button(e) : e.place.bookingLink ? `<a href="${e.place.bookingLink}" target="_blank" rel="noopener">${e.place.type === 'padel' ? 'Booking page' : settings.types[e.place.type].linkText}</a>` : ''}</li>`)
    .join('')}</ul></details>`;
}

function results(sweep = false) {
  document.body.dataset.screen = 'answer';
  const r: Ranking = ranking();
  const locked = r.ranked.find((e) => e.place.id === state.locked) ?? null;
  let pair: Pick[] = [];
  if (locked) pair = [[locked, 'Locked in', `${slotStep(locked) ? 'You marked this slot as free. Book it before someone else does.' : 'This is the one.'} Open the app after you've been to log your real trip times.`]];
  else if (r.bestOnBoth) {
    pair = [[r.quickest!, 'Best on both', why('both', r.quickest!, r)]];
    if (r.runnerUp) pair.push([r.runnerUp, 'Runner-up', why('runnerUp', r.runnerUp, r)]);
  } else if (r.quickest && r.even)
    pair = [[r.quickest, 'Quickest overall', why('quickest', r.quickest, r)], [r.even, 'Most even', why('even', r.even, r)]];

  const key = pair.map(([e]) => e.place.id).join();
  const changed = key !== onStage;
  onStage = key;
  if (changed) selected = 0;
  const limit = state.game.maxPerPerson;
  const missed = rows('Just missed', r.justMissed, (e) => `${rp(e.perPerson!)} each, ${rp(e.perPerson! - limit!)} over your limit. ${e.longest} min est. longest trip.`, true);
  const lastFull = r.full.find((e) => e.place.id === state.full.at(-1));
  const beenOpen = [...app.querySelectorAll('details')].map((d) => [d.querySelector('summary')!.firstChild!.textContent, d.open]);
  const cards = pair.map((_, i) => card(pair, i, !!locked));
  const head = `<header class="trip"><button class="round" data-edit aria-label="Back to players">${icon.back}</button><p><b>${whenText(state.game)}, ${lengthText(state.game)}</b><br><span data-rain>${rainText(rain)}</span></p>${pair.length ? `<button class="round" data-replay aria-label="Replay the routes">${icon.again}</button>` : ''}</header>`;
  const more = `${pair.length ? about(pair[selected][0], pair[selected][2], !!locked) + missed : ''}
    ${rows('Full', r.full, () => 'You marked this full for this game.', false, (e) => `<button class="small" data-undo="${e.place.id}">Undo</button>`)}
    ${rows('Price unknown', r.priceUnknown, (e) => `Not ranked. ${esc(e.place.priceDoubt ?? '')} ${e.longest} min est. longest trip.`)}
    ${rows('Closed at that time', r.closed, (e) => `Not open for the whole time. ${e.longest} min est. longest trip.`)}
    <footer><p>Trip times: ${ESTIMATED.toLowerCase()}. Routes are drawn curves, not directions.</p>
      <p>Map © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors, OpenMapTiles, OpenFreeMap. Rain by <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>.</p></footer>`;
  const none = `<div class="none">${lastFull ? undoLine(lastFull.place.id, lastFull.place.name) : ''}<h2>${r.justMissed.length ? 'Nothing fits your price limit' : `No ${rules().noun} left for this time`}</h2><p>${r.justMissed.length ? 'These are the nearest misses.' : 'Try another time, or undo one you marked full.'}</p>${missed}<button class="main" data-edit>Change the plan</button></div>`;
  screen(head, cards[selected] ?? none, more);
  for (const [name, open] of beenOpen) app.querySelectorAll('details').forEach((d) => { if (d.querySelector('summary')!.firstChild!.textContent === name) d.open = !!open; });

  // Both cards get the taller one's height, so the drawer stays still while comparing.
  const box = app.querySelector<HTMLElement>('[data-peek]')!;
  const tall = Math.max(...(cards.length > 1 ? cards : [box.innerHTML]).map((c, i) => { if (i === selected || cards.length < 2) return box.offsetHeight; const now = box.innerHTML; box.innerHTML = c; const h = box.offsetHeight; box.innerHTML = now; return h; }));
  box.style.minHeight = `${tall}px`;
  panel.settle();
  if (!changed) return;
  const b = badges(state.players), mine = search, free = frame(panel.peek());
  void stageReady.then(async (stage) => {
    await document.fonts.ready;
    if (mine !== search || key !== onStage) return;
    stage.scene(state.players.map((p, i) => ({ badge: b[i], area: p.area!, at: areaByName(p.area)!.at, colour: p.colour })),
      pair.map(([e]) => ({ name: e.place.name, at: e.place.location, trips: e.trips })), shown().map((x) => x.location), free);
    if (!pair.length) stage.setup(); else if (sweep) stage.search(selected); else stage.play(selected);
  });
}
let selected = 0;
const play = (i: number) => {
  if (i !== selected) { selected = i; ask = false; results(); }
  void stageReady.then((s) => s.play(i));
};

// ---------- Taps and typing ----------

app.addEventListener('click', async (ev) => {
  const t = (ev.target as HTMLElement).closest<HTMLElement>('button, a[data-check]');
  if (!t) return;
  const d = t.dataset;
  const i = Number(t.closest<HTMLElement>('[data-i]')?.dataset.i ?? -1);
  const p = state.players[i];
  const redraw = () => { save(state); drawSetup(); };

  if ('find' in d) { fresh = true; location.hash = 'answer'; }
  else if ('editPlayer' in d) { editing = editing === i ? null : i; panel.close(); redraw(); }
  else if ('done' in d) { editing = null; redraw(); }
  else if ('next' in d) { editing = nextEmpty(i); redraw(); }
  // Waits a moment, so the booking page opens before the question takes the button's place.
  else if ('check' in d) setTimeout(() => { if (document.body.dataset.screen === 'answer' && !state.locked) { ask = true; results(); } }, 400);
  else if ('ask' in d) { ask = true; results(); }
  else if ('edit' in d) location.hash = '';
  else if ('replay' in d) play(selected);
  else if (d.play) play(+d.play);
  else if (d.free) {
    const e = ranking().ranked.find((x) => x.place.id === d.free)!;
    state.locked = d.free;
    ask = false; panel.close();
    await remember(e); save(state); results(); }
  else if ('unlock' in d) { state.locked = null; state.outings = state.outings.filter((o) => o.done || o.id !== state.slotsFor); save(state); results(); }
  else if (d.full) { state.full.push(d.full); ask = false; panel.close(); save(state); results(); }
  else if (d.undo) { state.full = state.full.filter((x) => x !== d.undo); save(state); results(); }
  else if (d.kind) { state.kind = d.kind; redraw(); }
  else if (d.load) { state.players = structuredClone(state.groups[+d.load].players); redraw(); }
  else if (d.forget) { state.groups.splice(+d.forget, 1); redraw(); app.querySelector<HTMLDetailsElement>('.groups')!.open = true; }
  else if ('savegroup' in d) {
    const box = app.querySelector<HTMLInputElement>('[data-group]')!;
    const name = box.value.trim();
    if (!name) { box.focus(); return; }
    state.groups = [...state.groups.filter((g) => !same(g.name, name)), { name, players: structuredClone(state.players) }];
    redraw();
    app.querySelector<HTMLDetailsElement>('.groups')!.open = true;
  } else if ('went' in d || 'cancelled' in d) {
    const id = t.closest<HTMLElement>('[data-outing]')!.dataset.outing;
    const o = state.outings.find((x) => x.id === id)!;
    if ('cancelled' in d) state.outings = state.outings.filter((x) => x !== o);
    else if (o.players.some((q) => q.real !== null && !validMinutes(q.real))) {
      t.closest('.log')!.querySelector<HTMLElement>('.bad')!.hidden = false;
      return;
    } else o.done = true;
    redraw();
  }
  else if ('add' in d) {
    const free = [0, 1, 2, 3].find((c) => !state.players.some((q) => q.colour === c))!;
    state.players.push(freshPlayer(Date.now(), free));
    editing = state.players.length - 1;
    redraw();
  } else if (p && 'drop' in d) { state.players.splice(i, 1); editing = null; redraw(); }
  else if (p && d.ride) { p.vehicle = d.ride as typeof p.vehicle; redraw(); }
  else if (p && 'colour' in d) {
    // Colours stay unique: whoever has the next one takes this one.
    const next = (p.colour + 1) % 4;
    const other = state.players.find((q) => q.colour === next);
    if (other) other.colour = p.colour;
    p.colour = next;
    redraw();
  } else if (p && 'area' in d) {
    const b = badges(state.players);
    const others = state.players.flatMap((q, j) => (j !== i && q.area ? [{ badge: b[j], colour: q.colour, area: q.area }] : []));
    const area = await pickArea(nameOf(p, i), { badge: b[i], colour: p.colour, area: '' }, others, p.area);
    if (area) { p.area = area; redraw(); }
  }
});

app.addEventListener('input', (ev) => {
  const t = ev.target as HTMLInputElement;
  const d = t.dataset;
  if ('name' in d) {
    state.players[Number(t.closest<HTMLElement>('[data-i]')!.dataset.i)].name = t.value;
    const b = badges(state.players);
    app.querySelectorAll('.players .face:not([data-add])').forEach((el, j) => {
      el.querySelector('.badge')!.textContent = b[j];
      el.querySelector('.name')!.textContent = nameOf(state.players[j], j);
    });
    document.querySelectorAll('.pin > b').forEach((el, j) => (el.textContent = state.players.flatMap((q, k) => (q.area ? [b[k]] : []))[j]));
  } else if (d.real) {
    const o = state.outings.find((x) => x.id === t.closest<HTMLElement>('[data-outing]')!.dataset.outing)!;
    const typed = t.value.replace(/\D/g, '');
    o.players[+d.real].real = typed ? Number(typed) : null;
  } else if ('date' in d) {
    state.game.date = t.value;
    t.previousElementSibling!.textContent = t.value ? whenText(state.game).split(',')[0] : 'Date';
  }
  else if ('start' in d) state.game.start = t.value;
  else if ('hours' in d) state.game.hours = Number(t.value);
  else if ('max' in d) state.game.maxPerPerson = readRupiah(t.value);
  hint();
  if (state.game.date) save(state);
});
app.addEventListener('change', (ev) => {
  const t = ev.target as HTMLInputElement;
  if ('max' in t.dataset) t.value = state.game.maxPerPerson === null ? '' : rp(state.game.maxPerPerson);
});

function go() {
  if (location.hash === '#answer' && ready() && !gameProblem()) void answer();
  else { search++; editing = null; setup(); }
}
addEventListener('hashchange', go);
let width = innerWidth;
addEventListener('resize', () => {
  // Phones fire this when the address bar slides away or the keyboard opens; only a new width needs a redraw.
  if (innerWidth === width) return;
  width = innerWidth;
  onStage = '';
  usual = 0;
  if (document.body.dataset.screen === 'answer') results(); else drawSetup();
});
go();
