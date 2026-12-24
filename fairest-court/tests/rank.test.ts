import { describe, expect, it } from 'vitest';
import { rank } from '../src/rank';
import { settings } from '../src/settings';
import { malls } from '../src/malls';
import { restaurants } from '../src/restaurants';
import type { Game, Place, Rain } from '../src/types';

const game: Game = { date: '2026-12-26', start: '19:00', hours: 2, maxPerPerson: null };
const dry: Rain = { kind: 'forecast', chance: 10 };
const place = (id: string, over: Partial<Place> = {}): Place => ({
  id, type: 'padel', name: id, area: '', city: 'Jakarta Barat', address: '', location: [0, 0], locationIs: 'exact', roofed: true,
  open: [{ days: 'Mon-Sun', from: '06:00', to: '24:00' }],
  prices: [{ days: 'Mon-Sun', from: '06:00', to: '24:00', rp: 300_000 }],
  bookingLink: '', notes: {}, source: '', checked: '', ...over,
});
const A = [20, 25, 30, 50];
const B = [40, 40, 42, 43];

describe('worked example', () => {
  const r = rank({ places: [place('A'), place('B')], trips: [A, B], game, rain: dry });
  const [a, b] = ['A', 'B'].map((id) => r.ranked.find((e) => e.place.id === id)!);
  it('gives exactly the points in the brief', () => {
    expect([a.quickest, a.even]).toEqual([46.25, 76.25]);
    expect([b.quickest, b.even]).toEqual([56.25, 59.25]);
    expect(a.perPerson).toBe(150_000);
  });
  it('picks A as quickest, B as most even', () => {
    expect(r.quickest?.place.id).toBe('A');
    expect(r.even?.place.id).toBe('B');
    expect(r.bestOnBoth).toBe(false);
  });
  it('warns about the 50-minute player at A only', () => {
    expect(a.longTrips).toEqual([3]);
    expect(b.longTrips).toEqual([]);
  });
  it('does not warn at exactly 45 minutes', () => {
    expect(rank({ places: [place('A')], trips: [[45, 46]], game, rain: dry }).ranked[0].longTrips).toEqual([1]);
  });
});

describe('price', () => {
  const each = (players: number, p = place('A'), g = game) =>
    rank({ places: [p], trips: [Array(players).fill(20)], game: g, rain: dry }).ranked[0]?.perPerson;
  it('is right for 2, 3 and 4 players', () => {
    expect([2, 3, 4].map((n) => each(n))).toEqual([300_000, 200_000, 150_000]);
  });
  it('charges each part of a game at its own price', () => {
    const p = place('A', { prices: [{ days: 'Sat', from: '06:00', to: '20:00', rp: 100_000 }, { days: 'Sat', from: '20:00', to: '24:00', rp: 300_000 }] });
    expect(each(4, p)).toBe(100_000);
  });
  it('uses the price of the right day', () => {
    const p = place('A', { prices: [{ days: 'Mon-Fri', from: '06:00', to: '24:00', rp: 400_000 }, { days: 'Sat-Sun', from: '06:00', to: '24:00', rp: 200_000 }] });
    expect(each(4, p)).toBe(100_000);
    expect(each(4, p, { ...game, date: '2026-12-28' })).toBe(200_000);
  });
  it('leaves an unknown price out of the ranking', () => {
    const r = rank({ places: [place('A', { prices: [] }), place('B')], trips: [A, B], game, rain: dry });
    expect(r.ranked.map((e) => e.place.id)).toEqual(['B']);
    expect(r.priceUnknown.map((e) => e.place.id)).toEqual(['A']);
  });
  it('leaves out a court that closes during the game', () => {
    const r = rank({ places: [place('A', { open: [{ days: 'Mon-Sun', from: '06:00', to: '20:00' }] })], trips: [A], game, rain: dry });
    expect(r.closed.length).toBe(1);
    expect(r.quickest).toBeNull();
  });
});

describe('rain', () => {
  const points = (roofed: boolean, rain: Rain) => rank({ places: [place('A', { roofed })], trips: [A], game, rain }).ranked[0].quickest;
  it('adds 15 to an outdoor court from 50%', () => {
    expect(points(false, { kind: 'forecast', chance: 50 })).toBe(61.25);
    expect(points(false, { kind: 'forecast', chance: 49 })).toBe(46.25);
  });
  it('adds nothing to a roofed court, or without a forecast', () => {
    expect(points(true, { kind: 'forecast', chance: 90 })).toBe(46.25);
    expect(points(false, { kind: 'tooFarAhead' })).toBe(46.25);
    expect(points(false, { kind: 'failed' })).toBe(46.25);
  });
});

describe('budget', () => {
  const dear = (rp: number) => ({ prices: [{ days: 'Mon-Sun', from: '06:00', to: '24:00', rp }] });
  it('never lets an over-budget court win, and lists it as just missed', () => {
    const r = rank({ places: [place('A', dear(320_000)), place('B')], trips: [A, B], game: { ...game, maxPerPerson: 150_000 }, rain: dry });
    expect(r.quickest?.place.id).toBe('B');
    expect(r.bestOnBoth).toBe(true);
    expect(r.justMissed.map((e) => [e.place.id, e.overBy])).toEqual([['A', 10_000]]);
  });
  it('shows the three nearest misses when nothing fits', () => {
    const r = rank({ places: [500, 200, 400, 300].map((k) => place('c' + k, dear(k * 1000))), trips: [A, A, A, A], game: { ...game, maxPerPerson: 50_000 }, rain: dry });
    expect(r.quickest).toBeNull();
    expect(r.justMissed.map((e) => e.place.id)).toEqual(['c200', 'c300', 'c400']);
  });
});

describe('free or full', () => {
  const go = (full: string[]) => rank({ places: [place('A'), place('B'), place('C')], trips: [A, B, [60, 60, 60, 60]], game, rain: dry, full });
  it('moves the next-best court up, and undo brings the winner back', () => {
    expect(go([]).quickest?.place.id).toBe('A');
    const r = go(['A']);
    expect(r.quickest?.place.id).toBe('B');
    expect([r.bestOnBoth, r.runnerUp?.place.id]).toEqual([true, 'C']);
    expect(r.full[0].place.id).toBe('A');
    expect(go([]).quickest?.place.id).toBe('A');
  });
});

describe('other kinds of place', () => {
  it('ranks real malls on travel alone, and restaurants on typical spend', () => {
    expect(restaurants).toEqual([]);
    const m = rank({ places: [malls[0]], trips: [A], game, rain: { kind: 'forecast', chance: 90 } }).ranked[0];
    expect([m.quickest, m.even]).toEqual([31.25, 61.25]);
    const f = rank({ places: [place('r', { type: 'restaurant', roofed: false, prices: [{ days: 'Sat', from: '10:00', to: '22:00', rp: 200_000 }] })], trips: [A], game, rain: { kind: 'forecast', chance: 90 } }).ranked[0];
    expect(f.quickest).toBe(31.25 + 20 + 15);
  });
  it('keeps a place with unknown hours in the ranking', () => {
    expect(rank({ places: [place('m', { type: 'mall', open: [] })], trips: [A], game, rain: dry }).ranked.length).toBe(1);
  });
  it('ranks a made-up mall using only new data and settings', () => {
    const withArcade = { ...settings, types: { ...settings.types, arcade: { label: 'Arcade', noun: 'arcade', tab: 'Arcade', linkText: 'Book', price: 'perPerson' as const, rain: 'none' as const, slotStep: false, shown: false } } };
    const mall = place('mall', { type: 'mall', prices: [], roofed: false });
    const arcade = place('arcade', { type: 'arcade', prices: [{ days: 'Mon-Sun', from: '06:00', to: '24:00', rp: 100_000 }] });
    const r = rank({ places: [mall, arcade], trips: [B, A], game, rain: { kind: 'forecast', chance: 90 } }, withArcade);
    const points = Object.fromEntries(r.ranked.map((e) => [e.place.id, [e.quickest, e.even]]));
    expect(points).toEqual({ mall: [41.25, 44.25], arcade: [41.25, 71.25] });
    expect(r.even?.place.id).toBe('mall');
  });
});
