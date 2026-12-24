import { areaByName, areas } from '../../src/areas';
import { kinds, places } from '../../src/places';
import { rank, type Entry } from '../../src/rank';
import { settings } from '../../src/settings';
import { ESTIMATED, esc, lengthText, mapsLink, nameOf, rp, shareText, warnings, why } from '../../src/text';
import { travelMinutes } from '../../src/travel';
import { addDays, dayOf } from '../../src/time';
import type { Game, Player, Rain } from '../../src/types';

/** Shared by all three looks: the example group, the real ranking, and small pieces of screen. */
export const RAIN: Rain = { kind: 'forecast', chance: 20 };
const p = (id: number, name: string, area: string, vehicle: Player['vehicle'] = 'car'): Player => ({ id, name, colour: id, vehicle, area });
export const st = {
  kind: 'padel',
  players: [p(0, 'Vitto', 'Ciledug'), p(1, 'Bima', 'Menteng'), p(2, 'Citra', 'BSD'), p(3, 'Dewi', 'Kelapa Gading', 'motorbike')],
  game: { date: '2026-12-26', start: '19:00', hours: 2, maxPerPerson: null } as Game,
  screen: 'setup' as 'setup' | 'answer',
  sel: 0, ask: false, full: [] as string[], locked: null as string | null,
};
export interface Pick { e: Entry; title: string; why: string; warn: string[] }
export let picks: Pick[] = [];
export let rest: { title: string; list: Entry[] }[] = [];
export const rules = () => settings.types[st.kind];

export async function compute() {
  const list = places.filter((x) => x.type === st.kind);
  const trips = await travelMinutes(st.players.map((q) => areaByName(q.area)!.at), list.map((x) => x.location), st.players.map((q) => q.vehicle), st.game);
  const r = rank({ places: list, trips, game: st.game, rain: RAIN, full: st.full });
  const mk = (e: Entry, title: string, w: string): Pick => ({ e, title, why: w, warn: warn(e) });
  const locked = r.ranked.find((e) => e.place.id === st.locked);
  if (locked) picks = [mk(locked, 'Locked in', 'Book it before someone else does.')];
  else if (r.bestOnBoth) {
    picks = [mk(r.quickest!, 'Best on both', why('both', r.quickest!, r))];
    if (r.runnerUp) picks.push(mk(r.runnerUp, 'Runner-up', why('runnerUp', r.runnerUp, r)));
  } else picks = r.quickest && r.even ? [mk(r.quickest, 'Quickest overall', why('quickest', r.quickest, r)), mk(r.even, 'Most even', why('even', r.even, r))] : [];
  rest = [{ title: 'Full', list: r.full }, { title: 'Price unknown', list: r.priceUnknown }, { title: 'Closed at that time', list: r.closed }].filter((x) => x.list.length);
}
/** Long trips share one line, so the names stay visible without stacking up. */
function warn(e: Entry) {
  const long = e.longTrips.map((i) => `${nameOf(st.players[i], i)} ${e.trips[i]} min`);
  return [...(long.length ? [`Long trip: ${long.join(', ')}`] : []), ...warnings({ ...e, longTrips: [] }, st.players, RAIN)];
}

export const homes = () => st.players.map((q, i) => ({ badge: nameOf(q, i)[0], area: q.area!, at: areaByName(q.area)!.at, colour: q.colour }));
export const candidates = () => places.filter((x) => x.type === st.kind).map((x) => x.location);

// ---------- Pieces ----------
export const icon = {
  car: '<svg viewBox="0 0 28 20" class="ico"><path d="M3 12l2.6-6.2A3 3 0 0 1 8.400 4h9.300a3 3 0 0 1 2.300 1.100L23.500 9.400l1.700.6A2 2 0 0 1 26.500 12v3h-2.300M18 15h-8M4 15H2v-3" /><circle cx="7" cy="15" r="2.700"/><circle cx="21" cy="15" r="2.700"/></svg>',
  motorbike: '<svg viewBox="0 0 28 20" class="ico"><circle cx="5.500" cy="14" r="3.800"/><circle cx="22.500" cy="14" r="3.800"/><path d="M5.500 14l4-5.500h7l2.500 5.500h-6L9.500 8.500M22.500 14L18.500 4H15M8 7.500h4"/></svg>',
  warn: '<svg viewBox="0 0 16 16" class="tri"><path d="M8 1.800l6.700 12H1.300z"/><path d="M8 6.200v3.600M8 11.700v.2"/></svg>',
};
export const badge = (i: number) => `<b class="badge c${st.players[i].colour}">${esc(nameOf(st.players[i], i)[0])}</b>`;
export const areaSelect = (i: number) =>
  `<select id="area${i}" data-area="${i}" aria-label="Where ${esc(nameOf(st.players[i], i))} starts">${areas.map((a) => `<option${a.name === st.players[i].area ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select>`;
export const ride = (i: number, label = false) => {
  const v = st.players[i].vehicle;
  return `<button class="ridebtn" data-ride="${i}" aria-label="${esc(nameOf(st.players[i], i))} goes by ${v}. Tap to change">${icon[v]}${label ? `<span>${v === 'car' ? 'Car' : 'Motorbike'}</span>` : ''}</button>`;
};
export const kindTabs = () => `<div class="kinds" role="group" aria-label="What are you planning">${kinds.map((k) => `<button data-kind="${k}" aria-pressed="${k === st.kind}">${settings.types[k].tab}</button>`).join('')}</div>`;
export const dates = Array.from({ length: 14 }, (_, i) => addDays('2026-12-25', i));
export const times = Array.from({ length: 35 }, (_, i) => `${String(6 + (i >> 1)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
export const dayText = (d: string) => `${dayOf(d)} ${Number(d.slice(8))} ${d.slice(5, 7) === '12' ? 'Dec' : 'Jan'}`;
export const whenSelect = {
  date: () => `<select id="date" data-when="date" aria-label="Date">${dates.map((d) => `<option value="${d}"${d === st.game.date ? ' selected' : ''}>${dayText(d)}</option>`).join('')}</select>`,
  start: () => `<select id="start" data-when="start" aria-label="Start">${times.map((t) => `<option${t === st.game.start ? ' selected' : ''}>${t}</option>`).join('')}</select>`,
  hours: () => `<select id="hours" data-when="hours" aria-label="Length">${settings.game.hourChoices.map((h) => `<option value="${h}"${h === st.game.hours ? ' selected' : ''}>${h} ${h === 1 ? 'hour' : 'hours'}</option>`).join('')}</select>`,
};
export const warnHtml = (x: Pick) => x.warn.map((w) => `<p class="warn">${icon.warn}<span>${esc(w)}</span></p>`).join('');
export const price = (x: Pick) => (rules().price === 'none' ? '' : `<p class="price"><strong>${rp(x.e.perPerson!)}</strong><span>${rules().price === 'perPerson' ? 'typical spend each' : 'each'}</span></p>`);

/** One main button at a time: check the slot, then say if it was free, then share. */
export function actions(x: Pick) {
  const pl = x.e.place, r = rules();
  if (st.locked) return `<div class="act"><a class="main" href="https://wa.me/?text=${encodeURIComponent(shareText(x.e, st.players, st.game))}" target="_blank" rel="noopener">Share on WhatsApp</a><button class="quiet" data-unlock>Pick another ${r.noun}</button></div>`;
  if (!r.slotStep) return `<div class="act"><button class="main" data-free>Choose this ${r.noun}</button></div>`;
  if (st.ask) return `<div class="act"><p class="asked">Was the slot free?</p><div class="two"><button class="main" data-free>Free</button><button class="second" data-full>Full</button></div></div>`;
  return `<div class="act"><a class="main" data-check href="${pl.bookingLink}" target="_blank" rel="noopener">${r.linkText}</a>${st.full.length ? `<div class="two"><button class="quiet" data-undo>Undo ${esc(places.find((q) => q.id === st.full.at(-1))!.name)} full</button><button class="quiet" data-ask>Mark Free or Full</button></div>` : '<button class="quiet" data-ask>Already checked? Mark it Free or Full</button>'}</div>`;
}
export function details(x: Pick) {
  const q = x.e.place, no = 'Not known';
  const rows = [['Address', `${q.address}, ${q.city}`], ['Google rating', q.rating ? `${q.rating.stars} from ${q.rating.reviews} reviews` : no], ['Roof', q.roofed === null ? no : q.roofed ? 'Indoor or roofed' : 'Outdoor'], ['Parking', q.notes.parking ?? no], ['Facilities', q.notes.facilities ?? no]];
  if (x.e.perHour !== null) rows.unshift(['Price', `${rp(x.e.perHour)} an hour`]);
  return `<p class="whyline">${esc(x.why)}</p><dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}<div><dt>Checked</dt><dd>${q.checked}, <a href="${q.source}" target="_blank" rel="noopener">source</a></dd></div></dl><a class="second" href="${mapsLink(x.e)}" target="_blank" rel="noopener">Open in Google Maps</a>`;
}
export const others = () => rest.map((g) => `<details><summary>${g.title}<span>${g.list.length}</span></summary><ul>${g.list.slice(0, 12).map((e) => `<li><b>${esc(e.place.name)}</b>${esc(e.place.area)}, ${e.longest} min est. longest trip</li>`).join('')}</ul></details>`).join('');
export const small = () => `<p class="est">${ESTIMATED}</p>`;
export const credit = '<p class="credit">Routes are drawn curves, not directions. Map © OpenStreetMap contributors, OpenMapTiles, OpenFreeMap.</p>';
export const gameLine = () => `${dayText(st.game.date)}, ${st.game.start}, ${lengthText(st.game)}`;
export { esc, nameOf, ESTIMATED };
