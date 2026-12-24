import { settings } from './settings';
import { dayOf } from './time';
import type { Entry, Ranking } from './rank';
import type { Game, Player, Rain } from './types';

export const ESTIMATED = 'Estimated, not live traffic';
export const rp = (n: number) => 'Rp ' + Math.round(n).toLocaleString('en-US');
/** Reads a price the way people type it: 100000, 100.000, 100k, 100rb, 1.5jt. Null when there is none. */
export function readRupiah(text: string): number | null {
  const m = text.toLowerCase().match(/(\d[\d.,]*)\s*(k|rb|ribu|jt|juta)?/);
  if (!m) return null;
  const n = m[2] ? Number(m[1].replace(',', '.')) * (m[2].startsWith('j') ? 1e6 : 1e3) : Number(m[1].replace(/\D/g, ''));
  // Nobody means Rp 100: a bare small number is thousands.
  return n > 0 ? Math.round(n < 1000 ? n * 1000 : n) : null;
}
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const num = (n: number) => String(Math.round(n * 10) / 10);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const whenText = (g: Game) => `${dayOf(g.date)} ${Number(g.date.slice(8))} ${MONTHS[Number(g.date.slice(5, 7)) - 1]}, ${g.start}`;
export const lengthText = (g: Game) => `${num(g.hours)} ${g.hours === 1 ? 'hour' : 'hours'}`;
export const gameText = (g: Game) =>
  `${whenText(g)}, ${lengthText(g)}`;
export const nameOf = (p: Player, i: number) => p.name.trim() || `Player ${i + 1}`;

/** One or two letters that are different for every player, so routes never rely on colour alone. */
export function badges(players: Player[]): string[] {
  const names = players.map((p) => p.name.trim());
  const first = names.map((n, i) => (n ? [...n][0].toUpperCase() : String(i + 1)));
  const two = names.map((n, i) => (n ? [...n].slice(0, 2).join('').replace(/^./u, (c) => c.toUpperCase()) : String(i + 1)));
  const alone = (list: string[], i: number) => list.filter((x) => x === list[i]).length === 1;
  const picked = first.map((b, i) => (alone(first, i) ? b : two[i]));
  return picked.map((b, i) => (alone(picked, i) ? b : first[i] + (i + 1)));
}

export const mapsLink = (e: Entry) => {
  const p = e.place;
  const q = p.locationIs === 'exact' ? p.location.join(',') : `${p.name}, ${p.address}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
};

export function why(kind: 'quickest' | 'even' | 'both' | 'runnerUp', e: Entry, r: Ranking) {
  const { noun, price } = settings.types[e.place.type];
  const paid = price !== 'none';
  const avg = `${num(e.average)} min on average`;
  const least = (f: (x: Entry) => number) => r.ranked.every((x) => f(e) <= f(x));
  if (kind === 'both') return `Best mix of short trips${paid ? ', fair trips and price' : ' and fair trips'}: ${avg}, ${e.gap} min between the shortest and longest.`;
  if (kind === 'runnerUp') return `The next best overall: ${avg}.`;
  if (kind === 'quickest')
    return least((x) => x.average) ? `The least travel of any ${noun}: ${avg}.` : `Best mix of short trips and price: ${avg}.`;
  return least((x) => x.gap)
    ? `The fairest split of any ${noun}: ${e.gap} min between the shortest and longest trip.`
    : `Best mix of fair trips${paid ? ', travel and price' : ' and travel'}: ${e.gap} min between the shortest and longest trip.`;
}

export function warnings(e: Entry, players: Player[], rain: Rain | null): string[] {
  // Long trips share one line, so every name stays visible without stacking up.
  const w = e.longTrips.length ? [`Long trip: ${e.longTrips.map((i) => `${nameOf(players[i], i)} ${e.trips[i]} min`).join(', ')}`] : [];
  if (e.rainPoints && rain?.kind === 'forecast') w.push(`Outdoor, and ${rain.chance}% chance of rain`);
  if (e.place.priceDoubt && e.perPerson !== null) w.push(`Check the price. ${e.place.priceDoubt}`);
  if (e.place.roofed === null && e.place.type === 'padel') w.push('Roof not confirmed');
  if (!e.place.open.length) w.push('Opening hours not known. Check before you go');
  if (e.place.locationIs === 'approximate') w.push('Map location is approximate');
  return w;
}

export function rainText(rain: Rain | null) {
  if (!rain) return 'Checking the rain forecast';
  if (rain.kind === 'tooFarAhead') return 'No rain forecast yet for this date. No points added.';
  if (rain.kind === 'failed') return 'Rain forecast not available right now. No points added.';
  return rain.chance >= settings.ranking.rainLikelyFrom
    ? `Rain likely: ${rain.chance}% chance`
    : `Rain unlikely: ${rain.chance}% chance`;
}

export function shareText(e: Entry, players: Player[], game: Game) {
  const lines = [
    `${e.place.type === 'padel' ? 'Padel at' : 'Meet at'} ${e.place.name}, ${e.place.area}`,
    gameText(game),
    '',
    `Trip times (${ESTIMATED.toLowerCase()}):`,
    ...players.map((p, i) => `${nameOf(p, i)}: ${e.trips[i]} min by ${p.vehicle}`),
  ];
  if (e.perPerson) lines.push('', `Cost: ${e.place.type === 'padel' ? '' : 'about '}${rp(e.perPerson)} each${e.place.priceDoubt ? ' (price to be confirmed)' : ''}`);
  lines.push('', settings.types[e.place.type].slotStep ? `${e.place.type === 'padel' ? 'Book' : 'Details'}: ${e.place.bookingLink}` : `Map: ${mapsLink(e)}`);
  return lines.join('\n');
}
