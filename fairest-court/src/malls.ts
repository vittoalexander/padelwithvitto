import type { Place } from './types';

/*
 * THE MALL LIST. A draft: delete any block you never use, and the app follows.
 * Locations and hours come from OpenStreetMap. open: [] means the hours are not known; the app says so.
 */
const daily = [{ days: 'Mon-Sun', from: '10:00', to: '22:00' }];
export const malls: Place[] = [
  {
    id: 'gandaria-city', type: 'mall', name: 'Gandaria City',
    area: 'Gandaria', city: 'Jakarta Selatan', address: 'Jl. Sultan Iskandar Muda',
    location: [-6.244275, 106.783486], locationIs: 'exact', roofed: true,
    open: daily, prices: [], bookingLink: 'https://gandariacity.co.id/', notes: {},
    source: 'https://www.openstreetmap.org/way/119540859', checked: '2026-12-24',
  },
  {
    id: 'pondok-indah-mall', type: 'mall', name: 'Pondok Indah Mall',
    area: 'Pondok Indah', city: 'Jakarta Selatan', address: 'Jl. Metro Pondok Indah',
    location: [-6.265327, 106.784656], locationIs: 'exact', roofed: true,
    open: [], prices: [], bookingLink: '', notes: {},
    source: 'https://www.openstreetmap.org/way/83489551', checked: '2026-12-24',
  },
  {
    id: 'kota-kasablanka', type: 'mall', name: 'Kota Kasablanka',
    area: 'Tebet', city: 'Jakarta Selatan', address: 'Jl. Raya Casablanca',
    location: [-6.223255, 106.842697], locationIs: 'exact', roofed: true,
    open: daily, prices: [], bookingLink: '', notes: {},
    source: 'https://www.openstreetmap.org/way/176433009', checked: '2026-12-24',
  },
  {
    id: 'pacific-place', type: 'mall', name: 'Pacific Place',
    area: 'SCBD', city: 'Jakarta Selatan', address: 'Sudirman Central Business District',
    location: [-6.224767, 106.809851], locationIs: 'exact', roofed: true,
    open: [], prices: [], bookingLink: 'https://www.pacificplace.co.id/', notes: {},
    source: 'https://www.openstreetmap.org/way/125583159', checked: '2026-12-24',
  },
  {
    id: 'cilandak-town-square', type: 'mall', name: 'Cilandak Town Square',
    area: 'Cilandak', city: 'Jakarta Selatan', address: 'Cilandak',
    location: [-6.291469, 106.799949], locationIs: 'exact', roofed: true,
    open: [], prices: [], bookingLink: 'https://www.townsquare.co.id/', notes: {},
    source: 'https://www.openstreetmap.org/way/121261411', checked: '2026-12-24',
  },
  {
    id: 'plaza-senayan', type: 'mall', name: 'Plaza Senayan',
    area: 'Senayan', city: 'Jakarta Pusat', address: 'Jl. Asia Afrika',
    location: [-6.225584, 106.799599], locationIs: 'exact', roofed: true,
    open: daily, prices: [], bookingLink: 'https://plaza-senayan.com', notes: {},
    source: 'https://www.openstreetmap.org/way/119772912', checked: '2026-12-24',
  },
  {
    id: 'senayan-city', type: 'mall', name: 'Senayan City',
    area: 'Senayan', city: 'Jakarta Pusat', address: 'Jl. Asia Afrika',
    location: [-6.227339, 106.797246], locationIs: 'exact', roofed: true,
    open: daily, prices: [], bookingLink: '', notes: {},
    source: 'https://www.openstreetmap.org/way/48036723', checked: '2026-12-24',
  },
  {
    id: 'grand-indonesia', type: 'mall', name: 'Grand Indonesia',
    area: 'Menteng', city: 'Jakarta Pusat', address: 'Jl. Teluk Betung',
    location: [-6.19576, 106.821454], locationIs: 'exact', roofed: true,
    open: daily, prices: [], bookingLink: '', notes: {},
    source: 'https://www.openstreetmap.org/way/974882100', checked: '2026-12-24',
  },
  {
    id: 'plaza-indonesia', type: 'mall', name: 'Plaza Indonesia',
    area: 'Menteng', city: 'Jakarta Pusat', address: 'Jl. M.H. Thamrin',
    location: [-6.193442, 106.821941], locationIs: 'exact', roofed: true,
    open: daily, prices: [], bookingLink: '', notes: {},
    source: 'https://www.openstreetmap.org/way/538319726', checked: '2026-12-24',
  },
  {
    id: 'lippo-mall-puri', type: 'mall', name: 'Lippo Mall Puri',
    area: 'Kembangan', city: 'Jakarta Barat', address: 'Jl. Puri Harum 1',
    location: [-6.18897, 106.738909], locationIs: 'exact', roofed: true,
    open: [], prices: [], bookingLink: '', notes: {},
    source: 'https://www.openstreetmap.org/way/625889356', checked: '2026-12-24',
  },
  {
    id: 'central-park', type: 'mall', name: 'Central Park',
    area: 'Grogol Petamburan', city: 'Jakarta Barat', address: 'Jl. Podomoro Avenue',
    location: [-6.177318, 106.791496], locationIs: 'exact', roofed: true,
    open: daily, prices: [], bookingLink: 'https://www.centralparkjakarta.com/', notes: {},
    source: 'https://www.openstreetmap.org/way/277664694', checked: '2026-12-24',
  },
  {
    id: 'taman-anggrek', type: 'mall', name: 'Mall Taman Anggrek',
    area: 'Grogol Petamburan', city: 'Jakarta Barat', address: 'Jl. Tanjung Duren Timur II',
    location: [-6.178374, 106.792276], locationIs: 'exact', roofed: true,
    open: daily, prices: [], bookingLink: 'https://www.taman-anggrek-mall.com/', notes: {},
    source: 'https://www.openstreetmap.org/way/156924651', checked: '2026-12-24',
  },
  {
    id: 'kelapa-gading', type: 'mall', name: 'Summarecon Mall Kelapa Gading',
    area: 'Kelapa Gading', city: 'Jakarta Utara', address: 'Kelapa Gading',
    location: [-6.157398, 106.908366], locationIs: 'exact', roofed: true,
    open: [], prices: [], bookingLink: 'https://www.malkelapagading.com/', notes: {},
    source: 'https://www.openstreetmap.org/way/391510441', checked: '2026-12-24',
  },
  {
    id: 'pik-avenue', type: 'mall', name: 'PIK Avenue',
    area: 'Pantai Indah Kapuk', city: 'Jakarta Utara', address: 'Penjaringan',
    location: [-6.109144, 106.740448], locationIs: 'exact', roofed: true,
    open: daily, prices: [], bookingLink: '', notes: {},
    source: 'https://www.openstreetmap.org/way/524571822', checked: '2026-12-24',
  },
  {
    id: 'aeon-bsd', type: 'mall', name: 'AEON Mall BSD City',
    area: 'BSD', city: 'Tangerang', address: 'Jl. BSD Raya Utama',
    location: [-6.304409, 106.644157], locationIs: 'exact', roofed: true,
    open: daily, prices: [], bookingLink: 'https://aeonmall-bsdcity.com/', notes: {},
    source: 'https://www.openstreetmap.org/way/562554943', checked: '2026-12-24',
  },
  {
    id: 'summarecon-serpong', type: 'mall', name: 'Summarecon Mall Serpong',
    area: 'Gading Serpong', city: 'Tangerang', address: 'Gading Serpong',
    location: [-6.240671, 106.628574], locationIs: 'exact', roofed: true,
    open: daily, prices: [], bookingLink: '', notes: {},
    source: 'https://www.openstreetmap.org/way/158551420', checked: '2026-12-24',
  },
  {
    id: 'living-world', type: 'mall', name: 'Living World Alam Sutera',
    area: 'Alam Sutera', city: 'Tangerang Selatan', address: 'Jl. Alam Sutera Boulevard',
    location: [-6.24481, 106.653052], locationIs: 'exact', roofed: true,
    open: daily, prices: [], bookingLink: '', notes: {},
    source: 'https://www.openstreetmap.org/way/225090839', checked: '2026-12-24',
  },
  {
    id: 'summarecon-bekasi', type: 'mall', name: 'Summarecon Mall Bekasi',
    area: 'Bekasi', city: 'Bekasi', address: 'Jl. Bulevar Ahmad Yani',
    location: [-6.22601, 107.001061], locationIs: 'exact', roofed: true,
    open: daily, prices: [], bookingLink: '', notes: {},
    source: 'https://www.openstreetmap.org/way/319308063', checked: '2026-12-24',
  },
  {
    id: 'margo-city', type: 'mall', name: 'Margo City',
    area: 'Beji', city: 'Depok', address: 'Beji',
    location: [-6.372885, 106.835099], locationIs: 'exact', roofed: true,
    open: [], prices: [], bookingLink: '', notes: {},
    source: 'https://www.openstreetmap.org/way/291852356', checked: '2026-12-24',
  },
];
