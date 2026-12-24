import { describe, expect, it } from 'vitest';
import { areas } from '../src/areas';
import { courts } from '../src/courts';
import { chanceDuring, getRain } from '../src/rain';
import { settings } from '../src/settings';
import { dayOf, moment, rowAt, todayInJakarta } from '../src/time';
import { kinds, kindsWith, places } from '../src/places';
import { malls } from '../src/malls';
import { rank } from '../src/rank';
import { restaurants } from '../src/restaurants';
import { estimate, straightKm, travelMinutes } from '../src/travel';
import type { Game, LatLng } from '../src/types';

describe('court file', () => {
  it.each(courts.map((c) => [c.name + ', ' + c.area, c] as const))('%s is complete', (_, c) => {
    expect(['Jakarta Selatan', 'Jakarta Barat', 'Jakarta Pusat', 'Jakarta Utara', 'Jakarta Timur', 'Tangerang Selatan', 'Tangerang', 'Bekasi', 'Depok', 'Bogor']).toContain(c.city);
    expect(c.roofed).not.toBe(false);
    expect(c.source).toMatch(/^https:\/\//);
    expect(c.bookingLink).toMatch(/^https:\/\//);
    expect(c.checked).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(c.location[0]).toBeGreaterThan(-6.7);
    expect(c.location[0]).toBeLessThan(-6.04);
    expect(c.location[1]).toBeGreaterThan(106.45);
    expect(c.location[1]).toBeLessThan(107.2);
    expect(settings.types[c.type].shown).toBe(true);
    for (const row of [...c.open, ...c.prices]) {
      expect(row.days).toMatch(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)(-(Mon|Tue|Wed|Thu|Fri|Sat|Sun))?$/);
      expect(row.from < row.to).toBe(true);
    }
    // Two prices for the same half hour would make the answer depend on their order.
    for (let d = 0; d < 7; d++)
      for (let m = 0; m < 1440; m += 30) {
        const at = moment('2026-12-21', d * 1440 + m);
        expect(c.prices.filter((p) => rowAt([p], at)).length).toBeLessThan(2);
      }
  });
  it('has no doubles, over 100 priced courts and 15 in Selatan and Barat each', () => {
    expect(new Set(courts.map((c) => c.id)).size).toBe(courts.length);
    const priced = courts.filter((c) => c.prices.length);
    expect(priced.length).toBeGreaterThanOrEqual(100);
    for (const city of ['Jakarta Selatan', 'Jakarta Barat']) expect(priced.filter((c) => c.city === city).length).toBeGreaterThanOrEqual(15);
  });
  it('offers only kinds that have places', () => {
    expect(kinds).toEqual(['padel', 'mall', 'restaurant']);
    expect(kindsWith(courts)).toEqual(['padel']);
  });
  it.each([...malls, ...restaurants].map((m) => [m.name, m] as const))('%s is complete', (_, m) => {
    expect(m.type).toBe(malls.includes(m) ? 'mall' : 'restaurant');
    if (m.type === 'restaurant') expect(m.priceDoubt).toBeTruthy();
    expect(m.source).toMatch(/^https:/);
    expect(m.checked).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(m.bookingLink).toMatch(/^(https:.*)?$/);
    expect(straightKm(m.location, [-6.23, 106.8])).toBeLessThan(50);
  });
  it('charges South Padel its December price, then the normal one', () => {
    const south = courts.find((c) => c.id === 'south-padel')!;
    const each = (date: string) => rank({ places: [south], trips: [[20, 20, 20, 20]], game: { date, start: '19:00', hours: 2, maxPerPerson: null }, rain: { kind: 'failed' } }).ranked[0].perHour;
    expect(['2026-12-26', '2026-12-31', '2027-01-01'].map(each)).toEqual([225_000, 225_000, 400_000]);
  });
  it('has no doubled ids', () => expect(new Set(places.map((p) => p.id)).size).toBe(places.length));
});

describe('time', () => {
  it('knows Jakarta days', () => {
    expect(dayOf('2026-12-26')).toBe('Sat');
    expect(todayInJakarta(new Date('2026-12-24T17:30:00Z'))).toBe('2026-12-25');
    expect(moment('2026-12-26', 1470)).toEqual({ date: '2026-12-27', day: 'Sun', min: 30 });
    expect(moment('2026-12-26', -30)).toEqual({ date: '2026-12-25', day: 'Fri', min: 1410 });
  });
});

describe('estimates against trips Vitto knows', () => {
  const at = (name: string) => areas.find((a) => a.name === name)!.at;
  const south: LatLng = [-6.2843, 106.7799];
  const kedoya: LatLng = [-6.1836, 106.7601];
  const permata: LatLng = [-6.214, 106.7796];
  const on = (start: string): Game => ({ date: '2026-12-22', start, hours: 2, maxPerPerson: null });
  const cases = [
    // The toll trip is 20 to 30. Estimates ignore tolls, so a little over is right.
    ['Ciledug to South Padel, morning', at('Ciledug'), south, 'car', '11:00', 20, 34],
    ['Ciledug to Kedoya by car', at('Ciledug'), kedoya, 'car', '11:00', 22, 28],
    ['Ciledug to Kedoya by motorbike', at('Ciledug'), kedoya, 'motorbike', '11:00', 17, 23],
    ['Menteng to South Padel, daytime', at('Menteng'), south, 'car', '13:00', 40, 50],
    ['South Padel to Permata Hijau, afternoon', south, permata, 'car', '15:00', 30, 40],
  ] as const;
  it.each(cases)('%s', (_, a, b, v, start, lo, hi) => {
    const t = estimate(a, b, v, on(start));
    expect(t).toBeGreaterThanOrEqual(lo);
    expect(t).toBeLessThanOrEqual(hi);
  });
  it('is slower in both weekday jams', () => {
    const t = (start: string) => estimate(at('Menteng'), south, 'car', on(start));
    expect(t('09:30')).toBeGreaterThan(t('13:00'));
    expect(t('18:30')).toBeGreaterThan(t('13:00'));
  });
});

it('learned corrections change trip times', async () => {
  const g: Game = { date: '2026-12-22', start: '11:00', hours: 2, maxPerPerson: null };
  const from = [areas[0].at], to: LatLng[] = [[-6.2843, 106.7799]];
  const [[plain]] = await travelMinutes(from, to, ['car'], g);
  expect((await travelMinutes(from, to, ['car'], g, { car: 1.2, motorbike: 1 }))[0][0]).toBe(Math.round(plain * 1.2));
});

describe('rain forecast', () => {
  const game: Game = { date: '2026-12-26', start: '19:00', hours: 2, maxPerPerson: null };
  const reply = (p: (number | null)[]) => ({ hourly: { time: ['18', '19', '20', '21'].map((h) => `2026-12-26T${h}:00`), precipitation_probability: p } });
  it('takes the worst hour of the game and ignores other hours', () => {
    expect(chanceDuring(reply([99, 20, 55, 99]), game)).toEqual({ kind: 'forecast', chance: 55 });
  });
  it('says so when there is no forecast yet', async () => {
    expect(chanceDuring(reply([10, null, 10, 10]), game)).toEqual({ kind: 'tooFarAhead' });
    expect(await getRain({ ...game, date: '2027-03-01' }, '2026-12-24')).toEqual({ kind: 'tooFarAhead' });
  });
});
