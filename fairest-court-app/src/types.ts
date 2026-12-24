export type Vehicle = 'car' | 'motorbike';
export type LatLng = [lat: number, lng: number];
export interface Player { id: number; name: string; colour: number; vehicle: Vehicle; area: string | null }
/** date YYYY-MM-DD, start HH:MM, both in Jakarta time. */
export interface Game { date: string; start: string; hours: number; maxPerPerson: number | null }

export interface PriceRow {
  /** 'Mon' … 'Sun', or a range such as 'Mon-Fri' */
  days: string;
  from: string;
  to: string;
  /** Rupiah per hour for a court, rupiah per person for a restaurant or bar */
  rp: number;
  /** Optional first and last date, YYYY-MM-DD, for a price that changes */
  since?: string;
  until?: string;
}
export interface OpenRow { days: string; from: string; to: string }
export interface Place {
  id: string;
  type: string;
  name: string;
  area: string;
  city: string;
  address: string;
  location: LatLng;
  locationIs: 'exact' | 'approximate';
  /** null means not known */
  roofed: boolean | null;
  /** Empty means not known */
  open: OpenRow[];
  /** Empty means "Price unknown": listed, never ranked. */
  prices: PriceRow[];
  /** Filled in when the price still needs checking by a person. */
  priceDoubt?: string;
  /** Booking page, or the official site for a mall. May be empty for a mall. */
  bookingLink: string;
  /** Google rating as shown in the directory on the checked date */
  rating?: { stars: number; reviews: number };
  notes: { quality?: string; parking?: string; facilities?: string; access?: string };
  source: string;
  checked: string;
}

export interface TypeRules {
  label: string;
  /** Words used on screen, such as 'court' */
  noun: string;
  tab: string;
  linkText: string;
  price: 'perHourShared' | 'perPerson' | 'none';
  /** Rupiah a person that count as 1 minute of travel, when this kind differs from the usual */
  rupiahPerPoint?: number;
  rain: 'outdoorOnly' | 'none';
  slotStep: boolean;
  /** Only types switched on are shown in the app. */
  shown: boolean;
}
export type Rain =
  | { kind: 'forecast'; chance: number }
  | { kind: 'tooFarAhead' }
  | { kind: 'failed' };
