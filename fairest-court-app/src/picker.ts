import { areas, areaByName } from './areas';
import { straightKm } from './travel';
import { esc } from './text';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

export interface OtherPin { badge: string; colour: number; area: string }

/** Full-screen area picker: tap the map or search. Resolves with an area name, or null when closed. */
export function pickArea(who: string, me: OtherPin, others: OtherPin[], current: string | null): Promise<string | null> {
  return new Promise((resolve) => {
    const box = document.createElement('dialog');
    box.className = 'picker';
    box.innerHTML = `
      <header><div><h2>Where does ${esc(who)} start?</h2><p>Just the area, never an address</p></div><button class="small" data-close autofocus>Close</button></header>
      <input type="search" placeholder="Search an area, such as Ciledug" aria-label="Search an area" autocomplete="off">
      <div class="where"><div class="tapmap"></div><ul class="hits" hidden></ul></div>
      <footer><button class="main" data-use disabled>Tap the map to choose</button></footer>`;
    document.body.append(box);
    const $ = <T extends HTMLElement>(q: string) => box.querySelector<T>(q)!;
    const input = $<HTMLInputElement>('input'), hits = $('.hits'), use = $<HTMLButtonElement>('[data-use]');
    let chosen = current;
    let mapFailed = false;
    let onChoose = (_: string) => {};
    let cleanUp = () => {};

    const choose = (name: string) => {
      chosen = name;
      use.disabled = false;
      use.textContent = `Use ${name}`;
      onChoose(name);
    };
    const list = () => {
      const q = input.value.trim().toLowerCase();
      hits.hidden = !q && !mapFailed;
      const found = areas.filter((a) => `${a.name} ${a.city}`.toLowerCase().includes(q));
      hits.innerHTML = found.length
        ? found.map((a) => `<li><button data-area="${esc(a.name)}"><b>${esc(a.name)}</b><span>${esc(a.city)}</span></button></li>`).join('')
        : '<li class="none">No area with that name. Try a bigger area nearby.</li>';
    };
    const finish = (name: string | null) => {
      cleanUp();
      box.remove();
      resolve(name);
    };
    if (current) choose(current);
    input.addEventListener('input', list);
    hits.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-area]');
      if (b) finish(b.dataset.area!);
    });
    use.addEventListener('click', () => finish(chosen));
    $('[data-close]').addEventListener('click', () => finish(null));
    box.addEventListener('cancel', (e) => { e.preventDefault(); finish(null); });
    box.showModal();

    const failed = () => {
      if (mapFailed) return;
      mapFailed = true;
      if (!chosen) use.textContent = 'Choose from the list';
      list();
    };
    drawMap($('.tapmap'), me, others, current, choose, failed)
      .then((m) => { if (box.isConnected) { onChoose = m.mark; cleanUp = m.remove; if (chosen) m.mark(chosen); } else m.remove(); })
      .catch(failed);
  });
}

async function drawMap(el: HTMLElement, me: OtherPin, others: OtherPin[], current: string | null, choose: (n: string) => void, failed: () => void) {
  // The map library is big, so it is only fetched when someone opens the picker.
  const [gl] = await Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')]);
  gl.setWorkerUrl(workerUrl);
  const flip = ([lat, lng]: [number, number]): [number, number] => [lng, lat];
  const map = new gl.Map({
    container: el,
    style: 'https://tiles.openfreemap.org/styles/dark',
    center: current ? flip(areaByName(current)!.at) : [106.8, -6.25],
    zoom: current ? 10.6 : 9.3,
    minZoom: 8, maxZoom: 13,
    maxBounds: [[106.2, -6.85], [107.45, -5.85]],
    dragRotate: false, pitchWithRotate: false,
    attributionControl: { compact: false },
  });
  map.touchZoomRotate.disableRotation();
  const slow = setTimeout(failed, 12_000);
  let ready = false;
  map.on('error', () => { if (!ready) { clearTimeout(slow); failed(); } });
  map.on('load', () => {
    ready = true;
    clearTimeout(slow);
    el.dataset.ready = '1';
    map.addSource('areas', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: areas.map((a) => ({ type: 'Feature', properties: { name: a.name }, geometry: { type: 'Point', coordinates: flip(a.at) } })) },
    });
    map.addLayer({ id: 'dots', type: 'circle', source: 'areas', paint: { 'circle-radius': 6, 'circle-color': '#ffc98a', 'circle-stroke-width': 2, 'circle-stroke-color': '#0a0807' } });
    map.addLayer({
      id: 'names', type: 'symbol', source: 'areas',
      layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 14, 'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': 0.7 },
      paint: { 'text-color': '#fff6ea', 'text-halo-color': '#0a0807', 'text-halo-width': 1.6 },
    });
  });
  const pin = (p: OtherPin, faded = false) => {
    const d = document.createElement('div');
    d.className = `badge colour${p.colour}${faded ? ' faded' : ''}`;
    d.textContent = p.badge;
    return new gl.Marker({ element: d });
  };
  for (const o of others) pin(o, true).setLngLat(flip(areaByName(o.area)!.at)).addTo(map);
  const mine = pin(me);
  map.on('click', (e) => {
    const at: [number, number] = [e.lngLat.lat, e.lngLat.lng];
    choose(areas.reduce((a, b) => (straightKm(at, b.at) < straightKm(at, a.at) ? b : a)).name);
  });
  return {
    mark: (name: string) => { mine.setLngLat(flip(areaByName(name)!.at)).addTo(map); },
    remove: () => { clearTimeout(slow); map.remove(); },
  };
}
