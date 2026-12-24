import type { Place } from './types';

/*
 * THE RESTAURANT LIST. Empty for now, so the app shows no restaurant choice. Add one block and it appears.
 * rp is the typical spend per person. roofed: false means outdoor seating only.
 *
 *  {
 *    id: 'short-name', type: 'restaurant', name: '', area: '', city: '', address: '',
 *    location: [-6.2, 106.8], locationIs: 'exact', roofed: true,
 *    open: [{ days: 'Mon-Sun', from: '10:00', to: '22:00' }],
 *    prices: [{ days: 'Mon-Sun', from: '10:00', to: '22:00', rp: 150_000 }],
 *    bookingLink: 'https://', notes: {}, source: 'https://', checked: '2026-12-24',
 *  },
 */
export const restaurants: Place[] = [];
