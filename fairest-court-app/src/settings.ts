import type { TypeRules, Vehicle } from './types';

/** Every number the app uses to decide lives in this file. */
export const settings = {
  /** Lists under the answer show at most this many places, best first. */
  listLength: 12,
  ranking: {
    /** Rp 10,000 a person counts the same as 1 minute of travel. A kind below can set its own. */
    rupiahPerPoint: 10_000,
    /** Points added to an outdoor place when rain is likely. */
    rainPoints: 15,
    /** Rain counts as likely from this chance, in percent. */
    rainLikelyFrom: 50,
    /** Trips longer than this many minutes get a warning. */
    longTripMinutes: 45,
    /** How many near misses to show when nothing fits the budget. */
    nearMisses: 3,
  },

  /** One row per kind of place. A kind with no places in its list stays hidden. */
  types: {
    padel: { label: 'Padel court', noun: 'court', tab: 'Padel', linkText: 'Check the slot', price: 'perHourShared', rain: 'outdoorOnly', slotStep: true, shown: true },
    mall: { label: 'Mall', noun: 'mall', tab: 'Mall', linkText: 'Official site', price: 'none', rain: 'none', slotStep: false, shown: true },
    restaurant: { label: 'Restaurant or bar', noun: 'restaurant', tab: 'Food', linkText: 'See details', price: 'perPerson', rupiahPerPoint: 50_000, rain: 'outdoorOnly', slotStep: true, shown: true },
  } as Record<string, TypeRules>,

  /**
   * Travel estimates. Tuned on 24 Dec 2026 to four car trips and one motorbike trip Vitto knows by heart.
   * Minutes = getting out and parking + road distance / speed x time of day.
   */
  travel: {
    /** Roads are longer than a straight line by about this much. */
    roadFactor: 1.35,
    /** Getting out of the house, parking, walking in. */
    fixedMinutes: { car: 8, motorbike: 5 } as Record<Vehicle, number>,
    /** Normal daytime speed in km/h. The inner city is much slower. */
    speed: {
      car: { inner: 25, outer: 40 },
      motorbike: { inner: 30, outer: 45 },
    } as Record<Vehicle, { inner: number; outer: number }>,
    /** The slow zone, roughly Grogol to Tebet and Harmoni to Cilandak. */
    innerCity: { south: -6.3, north: -6.15, west: 106.765, east: 106.87 },
    /** People leave about this long before the game, which decides the traffic used. */
    leaveBeforeMinutes: 40,
    /** First match wins. 1 = normal daytime traffic, 1.3 = 30% slower. */
    timeOfDay: [
      { when: 'Weekday jam, morning', days: 'Mon-Fri', from: '08:00', to: '10:00', car: 1.3, motorbike: 1.1 },
      { when: 'Weekday jam, evening', days: 'Mon-Fri', from: '17:00', to: '19:00', car: 1.3, motorbike: 1.1 },
      { when: 'Weekend evening', days: 'Sat-Sun', from: '17:00', to: '19:00', car: 1.1, motorbike: 1.05 },
      { when: 'Early', days: 'Mon-Sun', from: '00:00', to: '06:30', car: 0.8, motorbike: 0.85 },
      { when: 'Late', days: 'Mon-Sun', from: '21:00', to: '24:00', car: 0.85, motorbike: 0.9 },
    ],
  },

  /** Learning from real trip times. */
  learning: {
    /** Real trips needed, per vehicle, before estimates change. */
    fromTrips: 3,
    /** Higher = estimates change more slowly. */
    steadyingMinutes: 90,
    /** Estimates never change by more than this. */
    least: 0.7,
    most: 1.5,
    longestMinutes: 300,
  },

  game: { defaultHours: 2, hourChoices: [1, 1.5, 2, 2.5, 3], minPlayers: 2, maxPlayers: 4 },
  rain: { location: [-6.23, 106.79] as [number, number], daysAhead: 16 },
};
export type Settings = typeof settings;
