import { expect, it } from 'vitest';
import { readRupiah, rp } from '../src/text';

it.each([
  ['100000', 100_000], ['100.000', 100_000], ['Rp 100,000', 100_000], ['100k', 100_000], ['100 rb', 100_000], ['100', 100_000],
  ['1.5jt', 1_500_000], ['1,5 juta', 1_500_000], ['1.250.000', 1_250_000], ['', null], ['abc', null], ['0', null],
])('reads %s', (typed, want) => {
  expect(readRupiah(typed)).toBe(want);
  if (want) expect(readRupiah(rp(want))).toBe(want);
});
