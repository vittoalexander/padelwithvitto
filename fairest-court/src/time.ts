const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
/** Day name of a calendar date. The date is already a Jakarta date, so no time zone is involved. */
export const dayOf = (date: string) => DAYS[new Date(date + 'T00:00:00Z').getUTCDay()];
export const addDays = (date: string, n: number) =>
  new Date(Date.parse(date + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
export const todayInJakarta = (now = new Date()) =>
  new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);

export function inDays(days: string, day: string) {
  const [a, b = a] = days.split('-').map((d) => WEEK.indexOf(d));
  const i = WEEK.indexOf(day);
  return i >= a && i <= b;
}
/** Date and clock minutes for a moment counted from midnight of `date`; copes with going past midnight or before it. */
export function moment(date: string, min: number) {
  const shift = Math.floor(min / 1440);
  return { date: addDays(date, shift), day: dayOf(addDays(date, shift)), min: min - shift * 1440 };
}
export const clock = (min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
/** The row covering a given moment, if any. */
export const rowAt = <R extends { days: string; from: string; to: string; since?: string; until?: string }>(rows: R[], at: { date: string; day: string; min: number }) =>
  rows.find((r) => (!r.since || at.date >= r.since) && (!r.until || at.date <= r.until) && inDays(r.days, at.day) && at.min >= minutes(r.from) && at.min < minutes(r.to));
