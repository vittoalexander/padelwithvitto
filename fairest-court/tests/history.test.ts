import { describe, expect, it } from 'vitest';
import { correction, whoseTurn, type Outing } from '../src/history';

const outing = (rows: [name: string, est: number, real: number | null][], done = true, vehicle: 'car' | 'motorbike' = 'car'): Outing => ({
  id: String(Math.random()), date: '2026-12-26', start: '19:00', kind: 'padel', place: 'X', done,
  players: rows.map(([name, est, real]) => ({ name, vehicle, raw: est, est, real })),
});

describe('learning from real trips', () => {
  it('changes nothing before three real trips', () => {
    expect(correction([outing([['A', 30, 60], ['B', 30, 60], ['C', 30, null]])]).car).toBe(1);
  });
  it('moves part of the way, per vehicle', () => {
    const c = correction([outing([['A', 30, 45], ['B', 30, 45], ['C', 30, 45]])]);
    expect(c.car).toBeCloseTo((135 + 90) / (90 + 90));
    expect(c.motorbike).toBe(1);
  });
  it('has a limit, and ignores trips not saved yet', () => {
    const wild: [string, number, number][] = Array.from({ length: 20 }, () => ['A', 20, 200]);
    expect(correction([outing(wild)]).car).toBe(1.5);
    expect(correction([outing(wild, false)]).car).toBe(1);
  });
});

describe('whose turn', () => {
  it('is the player who has travelled least against the average', () => {
    const r = whoseTurn([outing([['Vitto', 20, null], ['Bima', 30, 40], ['Dewi', 60, null]])], ['vitto', 'Bima', 'Dewi']);
    expect(r.turn).toBe('vitto');
    expect(r.balance).toEqual([{ name: 'vitto', extra: -20 }, { name: 'Bima', extra: 0 }, { name: 'Dewi', extra: 20 }]);
  });
  it('adds up over outings', () => {
    const o = [outing([['A', 20, null], ['B', 40, null]]), outing([['A', 70, null], ['B', 20, null]])];
    expect(whoseTurn(o, ['A', 'B']).turn).toBe('B');
  });
  it('is nobody on a tie, for strangers, or without names', () => {
    expect(whoseTurn([outing([['A', 20, null], ['B', 20, null]])], ['A', 'B']).turn).toBeNull();
    expect(whoseTurn([outing([['A', 20, null], ['B', 50, null]])], ['A', 'Z']).balance).toEqual([]);
    expect(whoseTurn([outing([['A', 20, null], ['B', 50, null]])], ['', '']).balance).toEqual([]);
  });
});
