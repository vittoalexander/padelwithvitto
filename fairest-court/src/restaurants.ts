import type { Place } from './types';

/*
 * THE RESTAURANT LIST. rp is a typical spend per person, the middle of the range in priceDoubt unless that says "from".
 * Every figure comes from a public guide or reviews read through web search on 24 Dec 2026, not from the restaurant.
 * Know the real spend? Change rp and delete priceDoubt. open: [] means hours not known. roofed: null means not known.
 */
const spend = (rp: number) => [{ days: 'Mon-Sun', from: '00:00', to: '24:00', rp }];
export const restaurants: Place[] = [
  {
    id: 'lentrecote-bouchon', type: 'restaurant', name: "L'Entrecôte by Bouchon", area: 'Senopati', city: 'Jakarta Selatan', address: 'Jl. Senopati No. 79',
    location: [-6.231339, 106.809409], locationIs: 'approximate', roofed: null,
    open: [], prices: spend(225_000),
    priceDoubt: 'Guide estimate, before tax and service: Rp 185,000 to 260,000 each.',
    bookingLink: 'https://eatandlaugh.id/id/restoran/lentrecote-by-bouchon-senopati', notes: {}, source: 'https://eatandlaugh.id/id/restoran/lentrecote-by-bouchon-senopati', checked: '2026-12-24',
  },
  {
    id: 'salira', type: 'restaurant', name: 'Salira', area: 'Senopati', city: 'Jakarta Selatan', address: 'Jl. Senopati No. 52',
    location: [-6.23008, 106.8063], locationIs: 'approximate', roofed: null,
    open: [], prices: spend(325_000),
    priceDoubt: 'Guide estimate, before tax and service: Rp 250,000 to 400,000 each.',
    bookingLink: 'https://eatandlaugh.id/id/restoran/salira-senopati', notes: {}, source: 'https://eatandlaugh.id/id/restoran/salira-senopati', checked: '2026-12-24',
  },
  {
    id: 'hwaro-grill', type: 'restaurant', name: 'Hwaro Grill', area: 'Senopati', city: 'Jakarta Selatan', address: 'Jl. Suryo No. 56',
    location: [-6.2361, 106.813915], locationIs: 'approximate', roofed: null,
    open: [], prices: spend(500_000),
    priceDoubt: 'Guide estimate, before tax and service: Rp 280,000 to 725,000 each.',
    bookingLink: 'https://eatandlaugh.id/id/restoran/hwaro-grill', notes: {}, source: 'https://eatandlaugh.id/id/restoran/hwaro-grill', checked: '2026-12-24',
  },
  {
    id: 'gokuniku', type: 'restaurant', name: 'Gokuniku', area: 'Senopati', city: 'Jakarta Selatan', address: 'Jl. Senopati No. 46',
    location: [-6.230607, 106.807773], locationIs: 'approximate', roofed: null,
    open: [], prices: spend(685_000),
    priceDoubt: 'Guide estimate, before tax and service: Rp 368,000 to 1,000,000 each.',
    bookingLink: 'https://eatandlaugh.id/id/restoran/gokuniku', notes: {}, source: 'https://eatandlaugh.id/id/restoran/gokuniku', checked: '2026-12-24',
  },
  {
    id: 'little-frenchie', type: 'restaurant', name: 'Little Frenchie', area: 'Senopati', city: 'Jakarta Selatan', address: 'Jl. Taman Mpu Sendok No. 9',
    location: [-6.232399, 106.812142], locationIs: 'approximate', roofed: null,
    open: [], prices: spend(600_000),
    priceDoubt: 'Guide estimate, before tax and service: Rp 350,000 to 850,000 each.',
    bookingLink: 'https://eatandlaugh.id/restoran/little-frenchie', notes: {}, source: 'https://eatandlaugh.id/restoran/little-frenchie', checked: '2026-12-24',
  },
  {
    id: 'surasang-wijaya', type: 'restaurant', name: 'Surasang', area: 'Wijaya', city: 'Jakarta Selatan', address: 'Jl. Wijaya IX No. 19, Melawai',
    location: [-6.247894, 106.802639], locationIs: 'approximate', roofed: null,
    open: [{ days: 'Mon-Thu', from: '11:00', to: '22:00' }, { days: 'Fri-Sun', from: '11:00', to: '23:00' }], prices: spend(700_000),
    priceDoubt: 'Guide estimate, before tax and service: Rp 400,000 to 1,000,000 each.',
    bookingLink: 'https://eatandlaugh.id/id/restoran/surasang-kebayoran-baru', notes: {}, source: 'https://eatandlaugh.id/id/restoran/surasang-kebayoran-baru', checked: '2026-12-24',
  },
  {
    id: 'le-quartier', type: 'restaurant', name: 'Le Quartier', area: 'Gunawarman', city: 'Jakarta Selatan', address: 'Jl. Gunawarman No. 34, Selong',
    location: [-6.235769, 106.8076], locationIs: 'approximate', roofed: null,
    open: [{ days: 'Mon-Sun', from: '07:00', to: '23:00' }], prices: spend(250_000),
    priceDoubt: 'Starts from Rp 250,000 each. Another guide says about US$35.',
    bookingLink: 'https://www.chope.co/jakarta-restaurants/restaurant/le-quartier-gunawarman', notes: {}, source: 'https://www.chope.co/jakarta-restaurants/restaurant/le-quartier-gunawarman', checked: '2026-12-24',
  },
  {
    id: 'aged-butchered', type: 'restaurant', name: 'Aged + Butchered', area: 'Kuningan', city: 'Jakarta Selatan', address: 'MD Place, 12th floor, Jl. Setiabudi Selatan No. 7',
    location: [-6.207789, 106.828292], locationIs: 'exact', roofed: null,
    open: [{ days: 'Mon-Sun', from: '12:00', to: '14:00' }, { days: 'Mon-Sun', from: '17:00', to: '23:00' }], prices: spend(1_300_000),
    priceDoubt: 'From older diner reviews: Rp 600,000 to 2,000,000 each.',
    bookingLink: 'https://www.lemon8-app.com/experience/aged-and-butchered-jakarta?region=id', notes: {}, source: 'https://www.lemon8-app.com/experience/aged-and-butchered-jakarta?region=id', checked: '2026-12-24',
  },
  {
    id: 'sudestada', type: 'restaurant', name: 'Sudestada', area: 'Menteng', city: 'Jakarta Pusat', address: 'Jl. Irian, Gondangdia',
    location: [-6.192162, 106.824044], locationIs: 'exact', roofed: null,
    open: [], prices: [],
    priceDoubt: 'Sources disagree on the spend.',
    bookingLink: 'https://www.sudestadagrill.com/', notes: {}, source: 'https://www.sudestadagrill.com/', checked: '2026-12-24',
  },
  {
    id: 'asa-menteng', type: 'restaurant', name: 'ASA Menteng', area: 'Menteng', city: 'Jakarta Pusat', address: 'Jl. Taman Lawang No. 1',
    location: [-6.200999, 106.827027], locationIs: 'approximate', roofed: null,
    open: [], prices: spend(400_000),
    priceDoubt: 'Guide estimate, before tax and service: Rp 300,000 to 500,000 each.',
    bookingLink: 'https://eatandlaugh.id/id/restoran/asa-menteng', notes: {}, source: 'https://eatandlaugh.id/id/restoran/asa-menteng', checked: '2026-12-24',
  },
  {
    id: 'rozelle', type: 'restaurant', name: 'Rozelle Bistro', area: 'Menteng', city: 'Jakarta Pusat', address: 'Jl. Teuku Cik Ditiro No. 25',
    location: [-6.197259, 106.83716], locationIs: 'approximate', roofed: null,
    open: [], prices: spend(475_000),
    priceDoubt: 'Guide estimate, before tax and service: Rp 300,000 to 650,000 each.',
    bookingLink: 'https://eatandlaugh.id/id/restoran/rozelle-bistro-delicatessen', notes: {}, source: 'https://eatandlaugh.id/id/restoran/rozelle-bistro-delicatessen', checked: '2026-12-24',
  },
  {
    id: 'sola', type: 'restaurant', name: 'SOLA Ristorante', area: 'Menteng', city: 'Jakarta Pusat', address: 'Jl. Purworejo No. 23',
    location: [-6.201428, 106.826402], locationIs: 'approximate', roofed: null,
    open: [], prices: spend(975_000),
    priceDoubt: 'Guide estimate, before tax and service: Rp 600,000 to 1,350,000 each.',
    bookingLink: 'https://eatandlaugh.id/restoran/sola-ristorante-bisteccheria', notes: {}, source: 'https://eatandlaugh.id/restoran/sola-ristorante-bisteccheria', checked: '2026-12-24',
  },
  {
    id: 'kampung-kecil-kedoya', type: 'restaurant', name: 'Kampung Kecil', area: 'Kedoya', city: 'Jakarta Barat', address: 'Jl. Kedoya Raya No. 66, Kedoya Selatan',
    location: [-6.179681, 106.758419], locationIs: 'exact', roofed: null,
    open: [{ days: 'Mon-Sun', from: '10:00', to: '21:00' }], prices: spend(75_000),
    priceDoubt: 'Guide estimate: Rp 50,000 to 100,000 each.',
    bookingLink: 'https://www.idntimes.com/food/dining-guide/5-restoran-saung-di-jakarta-untuk-tempat-bukber-keluarga-01-r4p71-zyv16y', notes: {}, source: 'https://www.idntimes.com/food/dining-guide/5-restoran-saung-di-jakarta-untuk-tempat-bukber-keluarga-01-r4p71-zyv16y', checked: '2026-12-24',
  },
  {
    id: 'hachi-grill-puri', type: 'restaurant', name: 'Hachi Grill', area: 'Puri Indah', city: 'Jakarta Barat', address: 'Puri Indah Blok P1, Kembangan Selatan',
    location: [-6.189931, 106.734627], locationIs: 'approximate', roofed: null,
    open: [], prices: spend(200_000),
    priceDoubt: 'Guide estimate: Rp 150,000 to 250,000 each.',
    bookingLink: 'https://blog.cove.id/all-you-can-eat-di-jakarta-barat/', notes: {}, source: 'https://blog.cove.id/all-you-can-eat-di-jakarta-barat/', checked: '2026-12-24',
  },
  {
    id: 'shaburi-puri', type: 'restaurant', name: 'Shaburi', area: 'Puri Indah', city: 'Jakarta Barat', address: 'Puri Indah Mall, Kembangan Selatan',
    location: [-6.188257, 106.733888], locationIs: 'exact', roofed: null,
    open: [{ days: 'Mon-Sun', from: '10:00', to: '22:00' }], prices: spend(200_000),
    priceDoubt: 'Guide estimate: Rp 150,000 to 250,000 each.',
    bookingLink: 'https://blog.cove.id/all-you-can-eat-di-jakarta-barat/', notes: {}, source: 'https://blog.cove.id/all-you-can-eat-di-jakarta-barat/', checked: '2026-12-24',
  },
  {
    id: 'dear-clio', type: 'restaurant', name: 'Dear Clio', area: 'Puri Indah', city: 'Jakarta Barat', address: 'The Hachi, opposite Puri Indah Mall',
    location: [-6.189931, 106.734627], locationIs: 'approximate', roofed: null,
    open: [], prices: spend(150_000),
    priceDoubt: 'Guide estimate: Rp 100,000 to 200,000 each.',
    bookingLink: 'https://blog.cove.id/restoran-di-jakarta-barat/', notes: {}, source: 'https://blog.cove.id/restoran-di-jakarta-barat/', checked: '2026-12-24',
  },
  {
    id: 'wangja', type: 'restaurant', name: 'Wangja Korean BBQ', area: 'Kembangan', city: 'Jakarta Barat', address: 'Jl. Pesanggrahan No. 6A',
    location: [-6.190833, 106.755736], locationIs: 'approximate', roofed: null,
    open: [{ days: 'Mon-Sun', from: '10:00', to: '22:00' }], prices: spend(99_000),
    priceDoubt: 'Starts from Rp 99,000 each.',
    bookingLink: 'https://blog.cove.id/all-you-can-eat-di-jakarta-barat/', notes: {}, source: 'https://blog.cove.id/all-you-can-eat-di-jakarta-barat/', checked: '2026-12-24',
  },
  {
    id: 'onni-house', type: 'restaurant', name: 'ONNI House', area: 'Tanjung Duren', city: 'Jakarta Barat', address: 'Jl. Tanjung Duren Utara V No. 242',
    location: [-6.173261, 106.781551], locationIs: 'approximate', roofed: null,
    open: [{ days: 'Mon-Sun', from: '10:00', to: '21:30' }], prices: spend(75_000),
    priceDoubt: 'Guide estimate: Rp 50,000 to 100,000 each.',
    bookingLink: 'https://blog.cove.id/restoran-di-jakarta-barat/', notes: {}, source: 'https://blog.cove.id/restoran-di-jakarta-barat/', checked: '2026-12-24',
  },
  {
    id: 'pagi-sore-kedoya', type: 'restaurant', name: 'Pagi Sore', area: 'Kedoya', city: 'Jakarta Barat', address: 'Jl. Panjang, Kedoya Selatan',
    location: [-6.186378, 106.768616], locationIs: 'approximate', roofed: null,
    open: [], prices: spend(150_000),
    priceDoubt: 'Guide estimate: Rp 100,000 to 200,000 each.',
    bookingLink: 'https://restoranpagisore.com/pagi-sore-kedoya-restoran-padang-autentik-jakarta-barat/', notes: {}, source: 'https://restoranpagisore.com/pagi-sore-kedoya-restoran-padang-autentik-jakarta-barat/', checked: '2026-12-24',
  },
  {
    id: 'bandar-djakarta', type: 'restaurant', name: 'Bandar Djakarta', area: 'Ancol', city: 'Jakarta Utara', address: 'Taman Impian Jaya Ancol, east gate',
    location: [-6.122244, 106.843383], locationIs: 'exact', roofed: null,
    open: [{ days: 'Mon-Fri', from: '11:00', to: '21:30' }, { days: 'Sat-Sun', from: '10:00', to: '23:00' }], prices: spend(150_000),
    priceDoubt: 'From older diner reviews: Rp 100,000 to 200,000 each, plus Ancol entry.',
    bookingLink: 'https://pergikuliner.com/restaurants/jakarta/bandar-djakarta-ancol', notes: {}, source: 'https://pergikuliner.com/restaurants/jakarta/bandar-djakarta-ancol', checked: '2026-12-24',
  },
];
