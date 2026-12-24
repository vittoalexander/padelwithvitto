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
import { Stage, type MapData } from './stage';
import { freshPlayer, load, save, slotKey } from './state';
import { badges, ESTIMATED, esc, lengthText, mapsLink, nameOf, rainText, readRupiah, rp, shareText, warnings, whenText, why } from './text';
import { clock, minutes, todayInJakarta } from './time';
import { travelMinutes } from './travel';
import type { Rain } from './types';

const app = document.querySelector<HTMLElement>('#app')!;
const state = load();
const shown = () => places.filter((p) => p.type === state.kind);
const rules = () => settings.types[state.kind];
const turnNow = () => whoseTurn(state.outings, state.players.map((p) => p.name));
const slotStep = (e: Entry) => settings.types[e.place.type].slotStep;

const mapHeight = () => Math.min(innerWidth * 1.08, 460);
const stageReady = import('./map.json?raw')
  .then((m) => new Stage(document.querySelector('#stage')!, JSON.parse(m.default) as MapData, () => ({ top: 124, bottom: mapHeight() - 24 })));

let trips: number[][] = [];
let rain: Rain | null = null;
let onStage = '';
/** Goes up with every search, so a slow reply to an old search is ignored. */
let search = 0;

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
  const b = badges(state.players);
  const { game, players } = state;
  const times = Array.from({ length: 35 }, (_, i) => clock(360 + i * 30));
  app.innerHTML = `
    <header><div><h1>Cari Tengah</h1><p>Find the ${rules().noun} that's fair for all of you</p></div></header>
    ${kinds.length > 1 ? `<div class="ride kinds" role="group" aria-label="What are you planning">${kinds.map((k) => `<button data-kind="${k}" aria-pressed="${k === state.kind}">${settings.types[k].tab}</button>`).join('')}</div>` : ''}
    ${logPanels()}
    <section class="panel"><h2>Players</h2>
      <ol class="players">${players.map((p, i) => `
        <li data-i="${i}">
          <button class="badge colour${p.colour}" data-colour aria-label="Change colour of ${esc(nameOf(p, i))}">${esc(b[i])}</button>
          <input data-name value="${esc(p.name)}" placeholder="Player ${i + 1}" maxlength="14" aria-label="Name of player ${i + 1}" autocomplete="off">
          <button class="area${p.area ? '' : ' empty'}" data-area>${esc(p.area ?? 'Choose area')}</button>
          <div class="ride" role="group" aria-label="Car or motorbike">${(['car', 'motorbike'] as const).map((v) => `<button data-ride="${v}" aria-pressed="${p.vehicle === v}">${v === 'car' ? 'Car' : 'Motorbike'}</button>`).join('')}</div>
          ${players.length > settings.game.minPlayers ? `<button class="ghost drop" data-drop aria-label="Remove ${esc(nameOf(p, i))}">Remove</button>` : ''}
        </li>`).join('')}</ol>
      ${players.length < settings.game.maxPlayers ? '<button class="ghost" data-add>Add a player</button>' : ''}
      ${turnLine()}${groupsPanel()}
    </section>
    <section class="panel"><h2>${state.kind === 'padel' ? 'Game' : 'When'}</h2><div class="fields">
      <label>Date<input type="date" data-date value="${game.date}" min="${todayInJakarta()}"></label>
      <label>Start<select data-start>${times.map((t) => `<option${t === game.start ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>Length<select data-hours>${settings.game.hourChoices.map((h) => `<option value="${h}"${h === game.hours ? ' selected' : ''}>${h} ${h === 1 ? 'hour' : 'hours'}</option>`).join('')}</select></label>
      ${rules().price === 'none' ? '' : `<label>Most each, optional<input data-max inputmode="numeric" placeholder="No limit" value="${game.maxPerPerson === null ? '' : rp(game.maxPerPerson)}"></label>`}
    </div></section>
    ${historyPanel()}
    <div class="go"><p data-hint role="status"></p><button class="main" data-find>Find the fairest ${rules().noun}</button></div>`;
  hint();
}
function hint() {
  const left = state.players.filter((p) => !p.area).length;
  const text = left ? `Choose ${left === 1 ? 'one more starting area' : `${left} starting areas`}` : gameProblem();
  app.querySelector('[data-hint]')!.textContent = text;
  app.querySelector<HTMLButtonElement>('[data-find]')!.disabled = !!text;
}

/** Outings whose start time has passed and still need real trip times. */
const passed = (o: Outing) => Date.parse(`${o.date}T${o.start}:00+07:00`) <= Date.now();
function logPanels() {
  return state.outings.filter((o) => !o.done && passed(o)).map((o) => `
    <section class="panel log" data-outing="${esc(o.id)}"><h2>How was the trip to ${esc(o.place)}?</h2>
      <p>Real minutes door to door. Leave blank if you don't know.</p>
      <div class="fields">${o.players.map((p, i) => `<label>${esc(p.name)}, estimated ${p.est} min<input data-real="${i}" inputmode="numeric" maxlength="3" placeholder="Minutes" value="${p.real ?? ''}"></label>`).join('')}</div>
      <p class="bad" role="alert" hidden>Use minutes between 1 and ${settings.learning.longestMinutes}.</p>
      <div class="slot"><button data-went>Save trip</button><button data-cancelled>We didn't go</button></div></section>`).join('');
}
function turnLine() {
  const { turn, balance } = turnNow();
  if (!balance.length) return '';
  const each = balance.map((b) => `${esc(b.name)} ${b.extra > 0 ? '+' : ''}${b.extra}`).join(', ');
  return `<p class="turn"><b>${turn ? `${esc(turn)}'s turn to travel furthest` : 'Travel is even so far'}</b><br>Minutes above or below the group average, all trips: ${each}</p>`;
}
function groupsPanel() {
  return `<details class="groups"><summary>Saved groups <span>${state.groups.length || ''}</span></summary>
    <ul class="rows">${state.groups.map((g, i) => `<li><div><b>${esc(g.name)}</b><br>${g.players.map((p, j) => esc(nameOf(p, j))).join(', ')}</div><div class="tools"><button class="ghost" data-load="${i}" aria-label="Use ${esc(g.name)}">Use</button><button class="ghost" data-forget="${i}" aria-label="Delete ${esc(g.name)}">Delete</button></div></li>`).join('')}</ul>
    <div class="saveas"><input data-group maxlength="24" placeholder="Name this group" aria-label="Name this group" autocomplete="off"><button class="ghost" data-savegroup>Save</button></div></details>`;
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
  return `<details class="panel history"><summary>Past trips <span>${done.length}</span></summary><p>${learned.join('<br>')}</p><ul class="rows">${[...done].sort((a, b) => b.date.localeCompare(a.date)).map((o) => `
    <li data-outing="${esc(o.id)}"><div><b>${esc(o.place)}</b> ${o.date}<br>${o.players.map((p) => `${esc(p.name)} ${p.real ?? `${p.est} est.`}`).join(', ')} min</div><button class="ghost" data-cancelled>Delete</button></li>`).join('')}</ul></details>`;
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
  const homes = state.players.map((p) => areaByName(p.area)!.at);
  trips = await travelMinutes(homes, shown().map((c) => c.location), state.players.map((p) => p.vehicle), state.game, correction(state.outings));
  if (mine !== search) return;
  scrollTo(0, 0);
  results();
  const forecast = await getRain(state.game);
  if (mine !== search) return;
  rain = forecast;
  results();
}

const ranking = () => rank({ places: shown(), trips, game: rules().price === 'none' ? { ...state.game, maxPerPerson: null } : state.game, rain: rain ?? { kind: 'failed' }, full: state.full });

function card(e: Entry, title: string, reason: string, i: number, locked = false) {
  const b = badges(state.players);
  const p = e.place;
  const r = settings.types[p.type];
  const { turn } = turnNow();
  const furthest = state.players.filter((_, j) => e.trips[j] === e.longest);
  const w = warnings(e, state.players, rain);
  const notes = [['Quality', p.notes.quality ?? (p.rating && `Rated ${p.rating.stars} from ${p.rating.reviews.toLocaleString('en')} Google reviews when checked`)], ['Getting there', p.notes.access], ['Parking', p.notes.parking], ['Facilities', p.notes.facilities]];
  return `<article class="card" data-card="${i}" data-id="${p.id}">
    <button class="pick" data-play="${i}"><span class="kind">${title}</span><strong>${esc(p.name)}</strong><small>${esc(p.area)}, ${esc(p.city)}</small>${p.rating ? `<small class="stars">★ ${p.rating.stars} on Google (${p.rating.reviews.toLocaleString('en')})</small>` : ''}</button>
    <p class="big"><strong>${e.longest}</strong><span>min est.<br>longest trip</span></p>
    <ul class="trips" aria-label="Trip times, ${ESTIMATED}">${state.players.map((q, j) => `<li${e.longTrips.includes(j) ? ' class="far"' : ''}><b class="badge colour${q.colour}">${esc(b[j])}</b><span>${esc(nameOf(q, j))}</span><strong>${e.trips[j]}<i> min</i></strong></li>`).join('')}</ul>
    <p class="est">${ESTIMATED}</p>
    ${r.price === 'none' ? '' : `<p class="pay"><strong>${rp(e.perPerson!)}</strong><span>${r.price === 'perPerson' ? 'typical spend each' : 'each'}${e.perHour === null ? '' : `, ${rp(e.perHour)} an hour`}</span></p>`}
    <p class="why">${reason}${turn && furthest.some((q) => same(q.name, turn)) ? ` ${esc(turn)} travels furthest, and it's their turn.` : ''}</p>
    ${w.map((t) => `<p class="warn">${esc(t)}</p>`).join('')}
    <details><summary>More about this ${r.noun}</summary><dl>
      ${notes.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v ?? 'Not known')}</dd>`).join('')}
      <dt>Roof</dt><dd>${p.roofed === null ? 'Not known' : p.roofed ? 'Indoor or roofed' : 'Outdoor'}</dd>
      <dt>Address</dt><dd>${esc(p.address)}</dd>
      <dt>Points, lower is better</dt><dd>Quickest overall ${e.quickest.toFixed(2)}, most even ${e.even.toFixed(2)}</dd>
      <dt>Checked</dt><dd>${p.checked}, <a href="${p.source}" target="_blank" rel="noopener">source</a></dd></dl></details>
    <div class="act">
      ${locked ? `<a class="main" href="https://wa.me/?text=${encodeURIComponent(shareText(e, state.players, state.game))}" target="_blank" rel="noopener">Share on WhatsApp</a>` : ''}
      ${!locked && !slotStep(e) ? `<button class="main" data-free="${p.id}">Choose this ${r.noun}</button>` : ''}
      ${p.bookingLink ? `<a class="${locked || !slotStep(e) ? 'ghost' : 'main'}" href="${p.bookingLink}" target="_blank" rel="noopener">${locked && slotStep(e) ? r.price === 'perHourShared' ? 'Open booking page' : r.linkText : r.linkText}</a>` : ''}
      ${slotStep(e) && !locked ? `<div class="slot"><button data-free="${p.id}">Free</button><button data-full="${p.id}">Full</button></div>` : ''}
      <a class="link" href="${mapsLink(e)}" target="_blank" rel="noopener">Open in Google Maps</a>
      ${locked ? `<button class="link" data-unlock>Pick another ${r.noun}</button>` : ''}
    </div></article>`;
}

function rows(title: string, list: Entry[], say: (e: Entry) => string, open = false, button?: (e: Entry) => string) {
  if (!list.length) return '';
  // With a long list only the closest places help. The number beside the title stays the full count.
  const near = list.slice(0, settings.listLength);
  return `<details class="panel"${open ? ' open' : ''}><summary>${title} <span>${list.length}</span></summary>${near.length < list.length ? `<p>The ${near.length} best matches of ${list.length}.</p>` : ''}<ul class="rows">${near
    .map((e) => `<li><div><b>${esc(e.place.name)}</b> ${esc(e.place.area)}<br>${say(e)}</div>${button ? button(e) : e.place.bookingLink ? `<a href="${e.place.bookingLink}" target="_blank" rel="noopener">${e.place.type === 'padel' ? 'Booking page' : settings.types[e.place.type].linkText}</a>` : ''}</li>`)
    .join('')}</ul></details>`;
}

function results() {
  document.body.dataset.screen = 'answer';
  const r: Ranking = ranking();
  const locked = r.ranked.find((e) => e.place.id === state.locked) ?? null;
  let pair: [Entry, string, string][] = [];
  if (locked) pair = [[locked, 'Locked in', `${slotStep(locked) ? 'You marked this slot as free. Book it before someone else does.' : 'This is the one.'} Open the app after you've been to log your real trip times.`]];
  else if (r.bestOnBoth) {
    pair = [[r.quickest!, 'Best on both', why('both', r.quickest!, r)]];
    if (r.runnerUp) pair.push([r.runnerUp, 'Runner-up', why('runnerUp', r.runnerUp, r)]);
  } else if (r.quickest && r.even)
    pair = [[r.quickest, 'Quickest overall', why('quickest', r.quickest, r)], [r.even, 'Most even', why('even', r.even, r)]];

  const limit = state.game.maxPerPerson;
  const lastFull = r.full.find((e) => e.place.id === state.full.at(-1));
  const none = r.justMissed.length ? 'Nothing fits your price limit' : `No ${rules().noun} left for this time`;
  const beenOpen = [...app.querySelectorAll('details[open] > summary')].map((s) => s.firstChild!.textContent);
  app.innerHTML = `
    <header><div><h1>${whenText(state.game)}</h1><p>${lengthText(state.game)}</p><p data-rain>${rainText(rain)}</p></div>
      <div class="tools"><button class="ghost" data-edit>Edit</button>${pair.length ? '<button class="ghost" data-replay>Replay</button>' : ''}</div></header>
    <div class="sky"${pair.length ? '' : ' hidden'}></div>
    ${!locked && lastFull ? `<p class="panel undo" role="status"><span>${esc(lastFull.place.name)} is full</span><button class="ghost" data-undo="${lastFull.place.id}">Undo</button></p>` : ''}
    ${pair.length ? `<section class="cards${pair.length === 1 ? ' one' : ''}">${pair.map(([e, t, y], i) => card(e, t, y, i, !!locked)).join('')}</section>`
      : `<section class="panel none"><h2>${none}</h2><p>${r.justMissed.length ? 'These are the nearest misses.' : 'Try another time, or undo one you marked full.'}</p></section>`}
    <div class="more">
      ${rows('Just missed', r.justMissed, (e) => `${rp(e.perPerson!)} each, ${rp(e.perPerson! - limit!)} over your limit. ${e.longest} min est. longest trip.`, true)}
      ${rows('Full', r.full, () => 'You marked this full for this game.', false, (e) => `<button class="ghost" data-undo="${e.place.id}">Undo</button>`)}
      ${rows('Price unknown', r.priceUnknown, (e) => `Not ranked. ${esc(e.place.priceDoubt ?? '')} ${e.longest} min est. longest trip.`)}
      ${rows('Closed at that time', r.closed, (e) => `Not open for the whole time. ${e.longest} min est. longest trip.`)}
    </div>
    <footer><p>Trip times: ${ESTIMATED.toLowerCase()}. Routes are drawn curves, not directions.</p>
      <p>Map © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors, OpenMapTiles, OpenFreeMap. Rain by <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>.</p></footer>`;
  app.querySelectorAll('details').forEach((d) => { if (beenOpen.includes(d.querySelector('summary')!.firstChild!.textContent)) d.open = true; });

  const key = pair.map(([e]) => e.place.id).join();
  const same = key === onStage;
  onStage = key;
  mark(same ? selected : 0);
  if (!same && pair.length) {
    const b = badges(state.players);
    const mine = search;
    void stageReady.then(async (stage) => {
      await document.fonts.ready;
      if (mine !== search || key !== onStage) return;
      stage.show({
        players: state.players.map((p, i) => ({ badge: b[i], area: p.area!, at: areaByName(p.area)!.at, colour: p.colour })),
        courts: pair.map(([e]) => ({ name: e.place.name, at: e.place.location, trips: e.trips })),
      }, selected);
    });
  }
}
let selected = 0;
function mark(i: number) {
  selected = i;
  app.querySelectorAll<HTMLElement>('[data-card]').forEach((c) => c.toggleAttribute('data-on', +c.dataset.card! === i));
}
const play = (i: number) => {
  mark(i);
  void stageReady.then((s) => s.play(i));
};

// ---------- Taps and typing ----------

app.addEventListener('click', async (ev) => {
  const t = (ev.target as HTMLElement).closest<HTMLElement>('button');
  if (!t) return;
  const d = t.dataset;
  const i = Number(t.closest<HTMLElement>('[data-i]')?.dataset.i ?? -1);
  const p = state.players[i];
  const redraw = () => { save(state); setup(); };

  if ('find' in d) location.hash = 'answer';
  else if ('edit' in d) location.hash = '';
  else if ('replay' in d) play(selected);
  else if (d.play) { play(+d.play); scrollTo({ top: 0, behavior: 'smooth' }); }
  else if (d.free) {
    const e = ranking().ranked.find((x) => x.place.id === d.free)!;
    state.locked = d.free;
    await remember(e); save(state); results(); scrollTo({ top: 0, behavior: 'smooth' }); }
  else if ('unlock' in d) { state.locked = null; state.outings = state.outings.filter((o) => o.done || o.id !== state.slotsFor); save(state); results(); }
  else if (d.full) { state.full.push(d.full); save(state); results(); scrollTo({ top: 0, behavior: 'smooth' }); }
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
    redraw();
  } else if (p && 'drop' in d) { state.players.splice(i, 1); redraw(); }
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
    app.querySelectorAll('.players .badge').forEach((el, j) => (el.textContent = b[j]));
  } else if (d.real) {
    const o = state.outings.find((x) => x.id === t.closest<HTMLElement>('[data-outing]')!.dataset.outing)!;
    const typed = t.value.replace(/\D/g, '');
    o.players[+d.real].real = typed ? Number(typed) : null;
  } else if ('date' in d) state.game.date = t.value;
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
  else { search++; setup(); scrollTo(0, 0); }
}
addEventListener('hashchange', go);
go();
