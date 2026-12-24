import { settings, type Settings } from './settings';
import { minutes, moment, rowAt } from './time';
import type { Game, LatLng, Vehicle } from './types';

const rad = (d: number) => (d * Math.PI) / 180;
export function straightKm(a: LatLng, b: LatLng) {
  const h =
    Math.sin(rad(b[0] - a[0]) / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * The only place travel times come from. To use live traffic later, replace what is inside:
 * it is already async and takes everything Google would need.
 */
export async function travelMinutes(from: LatLng[], to: LatLng[], vehicles: Vehicle[], game: Game, learned: Record<Vehicle, number> = { car: 1, motorbike: 1 }): Promise<number[][]> {
  return to.map((place) => from.map((home, i) => Math.round(estimate(home, place, vehicles[i], game) * learned[vehicles[i]])));
}

export function estimate(from: LatLng, to: LatLng, vehicle: Vehicle, game: Game, s: Settings['travel'] = settings.travel) {
  const at = moment(game.date, minutes(game.start) - s.leaveBeforeMinutes);
  const traffic = rowAt(s.timeOfDay, at)?.[vehicle] ?? 1;
  // How much of the way is inside the slow inner city?
  const steps = 60;
  const z = s.innerCity;
  let inside = 0;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const lat = from[0] + (to[0] - from[0]) * t;
    const lng = from[1] + (to[1] - from[1]) * t;
    if (lat > z.south && lat < z.north && lng > z.west && lng < z.east) inside++;
  }
  const km = straightKm(from, to) * s.roadFactor;
  const share = inside / steps;
  const speed = s.speed[vehicle];
  const hours = (km * share) / speed.inner + (km * (1 - share)) / speed.outer;
  return Math.round(s.fixedMinutes[vehicle] + hours * 60 * traffic);
}
