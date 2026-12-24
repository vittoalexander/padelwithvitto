import type { LatLng } from './types';

/** The night map: city lights, one glowing route per player, all meeting at one court. */
export type MapData = Record<'water' | 'waterway' | 'secondary' | 'primary' | 'trunk' | 'motorway', number[][]>;
export interface Scene {
  players: { badge: string; area: string; at: LatLng; colour: number }[];
  courts: { name: string; at: LatLng; trips: number[] }[];
}
type P2 = [number, number];
type Box = [x: number, y: number, w: number, h: number];

/** How long the animation takes per minute of real travel. */
const MS_PER_MINUTE = 46;
const START_DELAY = 350;
const RGB = ['95,227,255', '255,122,200', '185,245,106', '255,255,255'];
const DASH = [[], [13, 6], [2, 7], [13, 5, 2, 5]];

const mapX = (lng: number) => (((lng + 180) / 360) * 2048 - 1630) * 1000;
const mapY = (lat: number) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2048e3 - 1058e3;

/** Bends for the routes into one court, so that neighbours swing apart instead of overlapping. */
export function bends(from: P2[], to: P2): number[] {
  const turn = 2 * Math.PI;
  const list = from.map((p, i) => ({ i, a: Math.atan2(p[1] - to[1], p[0] - to[0]) })).sort((x, y) => x.a - y.a || x.i - y.i);
  const gap = (k: number) => (list[(k + 1) % list.length].a - list[k].a + turn) % turn;
  let widest = list.length - 1;
  list.forEach((_, k) => { if (gap(k) > gap(widest)) widest = k; });
  const order = [...list.slice(widest + 1), ...list.slice(0, widest + 1)];
  const groups: (typeof list)[] = [];
  order.forEach((x, k) => {
    const near = k > 0 && (x.a - order[k - 1].a + turn) % turn < 0.7;
    if (near) groups[groups.length - 1].push(x); else groups.push([x]);
  });
  const out: number[] = [];
  groups.forEach((g, n) => g.forEach((x, k) => {
    out[x.i] = g.length === 1 ? (n % 2 ? -0.2 : 0.2) : 0.3 - (0.6 * k) / (g.length - 1);
  }));
  return out;
}

function curve(a: P2, b: P2, bend: number): P2[] {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const c1 = [a[0] + dx * 0.3 - dy * bend, a[1] + dy * 0.3 + dx * bend];
  const c2 = [a[0] + dx * 0.72 - dy * bend * 0.8, a[1] + dy * 0.72 + dx * bend * 0.8];
  return Array.from({ length: 91 }, (_, i) => {
    const t = i / 90, u = 1 - t;
    return [0, 1].map((j) => u * u * u * a[j] + 3 * u * u * t * c1[j] + 3 * u * t * t * c2[j] + t * t * t * b[j]) as P2;
  });
}
/** Puts part of a line on the canvas and returns where it ends. */
function trace(x: CanvasRenderingContext2D, p: P2[], end: number, start = 0): P2 {
  const n = p.length - 1;
  const at = (f: number): P2 => {
    const i = Math.min(n - 1, Math.floor(f)), r = f - i;
    return [p[i][0] + (p[i + 1][0] - p[i][0]) * r, p[i][1] + (p[i + 1][1] - p[i][1]) * r];
  };
  x.beginPath();
  x.moveTo(...at(n * start));
  for (let i = Math.ceil(n * start + 1e-6); i <= n * end; i++) x.lineTo(...p[i]);
  const head = at(Math.max(n * end, 1e-6));
  x.lineTo(...head);
  return head;
}

export class Stage {
  private ctx: CanvasRenderingContext2D[];
  private pins = document.createElement('div');
  private W = 0;
  private H = 0;
  private ox = 0;
  private oy = 0;
  private k = 1;
  private raf = 0;
  private t0 = 0;
  private cur = 0;
  private scene: Scene = { players: [], courts: [] };
  private homes: P2[] = [];
  private routes: P2[][] = [];
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private el: HTMLElement, private map: MapData, private frame: () => { top: number; bottom: number }) {
    this.ctx = [0, 1].map(() => el.appendChild(document.createElement('canvas')).getContext('2d')!);
    this.pins.className = 'pins';
    el.append(this.pins);
    addEventListener('resize', () => {
      // Phones fire this when the address bar slides away; only a new width needs a redraw.
      if (el.clientWidth !== this.W) this.show(this.scene, this.cur);
    });
  }

  show(scene: Scene, cur = 0) {
    this.scene = scene;
    this.fit();
    this.base();
    this.pins.innerHTML = '';
    const add = (cls: string, html: string, at: P2) => {
      const d = document.createElement('div');
      d.className = cls;
      d.style.transform = `translate(${at[0]}px,${at[1]}px)`;
      d.innerHTML = html;
      this.pins.append(d);
      return d;
    };
    for (const c of scene.courts) add('court', '<i></i><b></b>', this.px(c.at)).querySelector('b')!.textContent = c.name;
    this.homes = scene.players.map((p, i) => {
      // Players who start in the same area stand side by side.
      const same = scene.players.map((q, j) => (q.area === p.area ? j : -1)).filter((j) => j >= 0);
      const [x, y] = this.px(p.at);
      const home: P2 = [x + (same.indexOf(i) - (same.length - 1) / 2) * 34, y];
      const d = add(`pin colour${p.colour}`, '<b></b><span><em></em><small></small></span>', home);
      d.querySelector('b')!.textContent = p.badge;
      d.querySelector('small')!.textContent = p.area;
      return home;
    });
    this.play(cur);
  }

  play(cur = this.cur) {
    cancelAnimationFrame(this.raf);
    this.cur = cur;
    const court = this.scene.courts[cur];
    if (!court) return;
    const to = this.px(court.at);
    const bend = bends(this.homes, to);
    this.routes = this.homes.map((h, i) => curve(h, to, bend[i]));
    this.labels();
    this.t0 = performance.now();
    this.el.dataset.done = '';
    this.raf = requestAnimationFrame(this.tick);
  }

  private px([lat, lng]: LatLng): P2 {
    return [(mapX(lng) - this.ox) * this.k, (mapY(lat) - this.oy) * this.k];
  }

  private fit() {
    const { el, scene } = this;
    this.W = el.clientWidth;
    this.H = el.clientHeight;
    const dpr = Math.min(3, devicePixelRatio || 1);
    for (const c of this.ctx) {
      c.canvas.width = this.W * dpr;
      c.canvas.height = this.H * dpr;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const all = [...scene.players, ...scene.courts].map((p) => p.at);
    const pts = all.length ? all : ([[-6.12, 106.62], [-6.38, 106.98]] as LatLng[]);
    const xs = pts.map((p) => mapX(p[1])), ys = pts.map((p) => mapY(p[0]));
    const { top, bottom } = this.frame();
    const wide = Math.min(this.W, 560);
    this.k = Math.min(
      (wide - 104) / Math.max(1, Math.max(...xs) - Math.min(...xs)),
      (bottom - top) / Math.max(1, Math.max(...ys) - Math.min(...ys)),
      0.9,
    );
    this.ox = (Math.min(...xs) + Math.max(...xs)) / 2 - this.W / 2 / this.k;
    this.oy = (Math.min(...ys) + Math.max(...ys)) / 2 - (top + bottom) / 2 / this.k;
  }

  private base() {
    const { map, W, H, k, ox, oy } = this;
    const x = this.ctx[0];
    // Zoomed out, the roads crowd together, so they dim to keep the routes the brightest thing.
    const glow = Math.max(0.42, Math.min(0.85, k * 2.6));
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const lines = (list: number[][]) => {
      x.beginPath();
      for (const a of list) {
        x.moveTo((a[0] - ox) * k, (a[1] - oy) * k);
        for (let i = 2; i < a.length; i += 2) x.lineTo((a[i] - ox) * k, (a[i + 1] - oy) * k);
      }
    };
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = '#0a0807';
    x.fillRect(0, 0, W, H);
    x.fillStyle = '#04070c';
    lines(map.water);
    x.fill('evenodd');
    x.strokeStyle = '#070d15';
    x.lineWidth = 1.6;
    lines(map.waterway);
    x.stroke();
    x.globalCompositeOperation = 'lighter';
    x.lineCap = x.lineJoin = 'round';
    for (const [kind, w, alpha] of [['secondary', 0.7, 0.16], ['primary', 1, 0.24], ['trunk', 1.2, 0.3], ['motorway', 1.5, 0.36]] as const)
      for (const [m, f] of [[6, 0.12], [1, 1]]) {
        lines(map[kind]);
        x.strokeStyle = `rgba(255,150,62,${alpha * f * glow})`;
        x.lineWidth = w * m;
        x.stroke();
      }
    // Street lamps along every road.
    for (const [kind, step] of [['secondary', 5], ['primary', 3.6], ['trunk', 3], ['motorway', 2.6]] as const)
      for (const a of map[kind])
        for (let i = 2; i < a.length; i += 2) {
          const X = (a[i - 2] - ox) * k, Y = (a[i - 1] - oy) * k;
          const dx = (a[i] - a[i - 2]) * k, dy = (a[i + 1] - a[i - 1]) * k, L = Math.hypot(dx, dy);
          if (X < -20 || X > W + 20 || Y < -20 || Y > H + 20) continue;
          for (let s = 0; s < L; s += (step / glow) * (0.5 + rnd())) {
            const r = rnd(), bright = r > 0.93;
            x.fillStyle = bright ? `rgba(255,240,214,${0.8 * glow})` : `rgba(255,${(168 + r * 40) | 0},${(88 + r * 50) | 0},${(0.18 + r * 0.4) * glow})`;
            x.beginPath();
            x.arc(X + (dx * s) / L + (rnd() - 0.5) * 2.4, Y + (dy * s) / L + (rnd() - 0.5) * 2.4, bright ? 1.25 : 0.55 + r * 0.4, 0, 7);
            x.fill();
          }
        }
    x.globalCompositeOperation = 'source-over';
    const g = x.createLinearGradient(0, 0, 0, H);
    for (const [at, a] of [[0, 0.95], [0.075, 0.8], [0.14, 0.12], [0.5, 0.1], [0.75, 0.6]]) g.addColorStop(at, `rgba(8,7,6,${a})`);
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
  }

  /** Places each label on the side with the least in the way: other labels, pins, routes or the screen edge. */
  private labels() {
    const { scene, W } = this;
    const { bottom } = this.frame();
    const courts = [...this.pins.querySelectorAll<HTMLElement>('.court')];
    const pins = [...this.pins.querySelectorAll<HTMLElement>('.pin')];
    const centre = scene.courts.map((c) => this.px(c.at));
    const taken: Box[] = [
      ...this.homes.map(([x, y]): Box => [x - 15, y - 15, 30, 30]),
      ...centre.map(([x, y]): Box => [x - 9, y - 9, 18, 18]),
    ];
    const hit = (a: Box, b: Box) =>
      Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
    const put = (label: HTMLElement, [x, y]: P2, r: number) => {
      const w = label.offsetWidth, h = label.offsetHeight;
      const spots: P2[] = [
        [x - w / 2, y + r], [x - w / 2, y - r - h], [x + r, y - h / 2], [x - r - w, y - h / 2],
        [x - 12, y + r], [x + 12 - w, y + r], [x - 12, y - r - h], [x + 12 - w, y - r - h],
      ];
      let best: Box = [0, 0, w, h], low = Infinity;
      for (const [sx, sy] of spots) {
        const left = Math.max(8, Math.min(W - 8 - w, sx));
        const box: Box = [left, sy, w, h];
        let score = Math.abs(left - sx) * 3 + Math.max(0, 78 - sy) * 60 + Math.max(0, sy + h - bottom - 34) * 60;
        for (const t of taken) score += hit(box, t) * 4;
        for (const route of this.routes)
          for (const p of route) if (p[0] > left && p[0] < left + w && p[1] > sy && p[1] < sy + h) score += 12;
        if (score < low) [low, best] = [score, box];
      }
      taken.push(best);
      label.style.left = `${best[0] - x}px`;
      label.style.top = `${best[1] - y}px`;
    };
    courts.forEach((c, i) => {
      c.classList.toggle('on', i === this.cur);
      c.classList.remove('hit');
    });
    pins.forEach((p, i) => (p.querySelector('em')!.textContent = `${scene.courts[this.cur].trips[i]} min`));
    put(courts[this.cur].querySelector('b')!, centre[this.cur], 13);
    pins.forEach((p, i) => put(p.querySelector('span')!, this.homes[i], 16));
    courts.forEach((c, i) => i !== this.cur && put(c.querySelector('b')!, centre[i], 11));
  }

  private tick = (now: number) => {
    const x = this.ctx[1];
    x.clearRect(0, 0, this.W, this.H);
    const time = this.calm.matches ? 1e9 : now - this.t0 - START_DELAY;
    const { trips } = this.scene.courts[this.cur];
    let live = false;
    this.routes.forEach((route, i) => {
      const part = Math.max(0, Math.min(1, time / (trips[i] * MS_PER_MINUTE)));
      if (part < 1) live = true;
      this.route(x, route, part, this.scene.players[i].colour, i, time);
      const em = this.pins.querySelectorAll('.pin em')[i];
      const text = `${Math.round(part * trips[i])} min`;
      if (em.textContent !== text) em.textContent = text;
    });
    if (!live) this.pins.querySelectorAll('.court')[this.cur].classList.add('hit');
    this.el.dataset.done = live ? '' : '1';
    if (!this.calm.matches) this.raf = requestAnimationFrame(this.tick);
  };

  private route(x: CanvasRenderingContext2D, p: P2[], part: number, colour: number, i: number, time: number) {
    if (!part) return;
    const C = RGB[colour];
    x.lineCap = x.lineJoin = 'round';
    x.globalCompositeOperation = 'source-over';
    trace(x, p, part);
    x.strokeStyle = 'rgba(8,7,6,.7)';
    x.lineWidth = 7;
    x.stroke();
    x.globalCompositeOperation = 'lighter';
    for (const [w, a] of [[16, 0.07], [9, 0.13]]) {
      x.lineWidth = w;
      x.strokeStyle = `rgba(${C},${a})`;
      x.stroke();
    }
    x.globalCompositeOperation = 'source-over';
    x.setLineDash(DASH[colour]);
    x.lineWidth = 3.6;
    x.strokeStyle = `rgb(${C})`;
    x.stroke();
    x.setLineDash([]);
    if (part >= 1) {
      if (this.calm.matches) return;
      const h = (time / 3800 + i * 0.25) % 1;
      trace(x, p, h, Math.max(0, h - 0.07));
      x.lineWidth = 5;
      x.strokeStyle = 'rgba(255,255,255,.55)';
      x.stroke();
      return;
    }
    const head = trace(x, p, part, Math.max(0, part - 0.12));
    x.lineWidth = 4.5;
    x.strokeStyle = '#fff';
    x.stroke();
    const g = x.createRadialGradient(...head, 0, ...head, 20);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.2, `rgba(${C},.9)`);
    g.addColorStop(1, `rgba(${C},0)`);
    x.fillStyle = g;
    x.beginPath();
    x.arc(...head, 20, 0, 7);
    x.fill();
  }
}
