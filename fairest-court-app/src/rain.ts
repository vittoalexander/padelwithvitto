import { settings } from './settings';
import { addDays, clock, minutes, todayInJakarta } from './time';
import type { Game, Rain } from './types';

type Reply = { hourly?: { time: string[]; precipitation_probability: (number | null)[] } };

/** Highest rain chance in any hour the game touches. */
export function chanceDuring(reply: Reply, game: Game): Rain {
  const start = minutes(game.start);
  const chances: (number | null)[] = [];
  for (let m = Math.floor(start / 60) * 60; m < start + game.hours * 60; m += 60) {
    const key = `${addDays(game.date, Math.floor(m / 1440))}T${clock(m)}`;
    const i = reply.hourly?.time.indexOf(key) ?? -1;
    chances.push(i < 0 ? null : reply.hourly!.precipitation_probability[i]);
  }
  const known = chances.filter((c): c is number => c !== null);
  return known.length === chances.length ? { kind: 'forecast', chance: Math.max(...known) } : { kind: 'tooFarAhead' };
}

export async function getRain(game: Game, today = todayInJakarta()): Promise<Rain> {
  if (game.date > addDays(today, settings.rain.daysAhead - 1)) return { kind: 'tooFarAhead' };
  const [lat, lng] = settings.rain.location;
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&hourly=precipitation_probability&forecast_days=${settings.rain.daysAhead}&timezone=Asia%2FJakarta`,
      { signal: AbortSignal.timeout(6000) },
    );
    return res.ok ? chanceDuring(await res.json(), game) : { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}
