import type { LatLng } from './types';

/** The night map: city lights, one glowing route per player, all meeting at one place. */
export type MapData = Record<'water' | 'waterway' | 'secondary' | 'primary' | 'trunk' | 'motorway', number[][]>;
type P2 = [number, number];
type Box = [number, number, number, number];
/** The part of the screen no panel covers, in pixels. */
export interface Frame { top: number; bottom: number; left: number; right: number }
export interface Home { badge: string; area: string; at: LatLng; colour: number }
export interface Court { name: string; at: LatLng; trips: number[] }

/** How long the animation takes per minute of real travel. */
const MS = 34;
const DELAY = 250;
/** How long the search sweep lasts. */
export const SWEEP = 1180;
/** Extra map painted around the screen, so the camera can move without showing an edge. */
const M = 130;
/** Setup never zooms in closer than this, so one player alone still sits in a city. */
const SETUP_ZOOM = 0.24;
const RGB = ['95,227,255', '255,122,200', '185,245,106', '255,255,255'];
const DASH = [[], [13, 6], [2, 7], [13, 5, 2, 5]];
const mapX = (lng: number) => (((lng + 180) / 360) * 2048 - 1630) * 1000;
const mapY = (lat: number) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2048e3 - 1058e3;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (n: number) => Math.max(0, Math.min(1, n));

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
  const c1 = [a[0] + dx * 0.3 - dy * bend, a[1] + dy * 0.3 + dx * bend], c2 = [a[0] + dx * 0.72 - dy * bend * 0.8, a[1] + dy * 0.72 + dx * bend * 0.8];
  return Array.from({ length: 91 }, (_, i) => { const t = i / 90, u = 1 - t; return [0, 1].map((j) => u * u * u * a[j] + 3 * u * u * t * c1[j] + 3 * u * t * t * c2[j] + t * t * t * b[j]) as P2; });
}
function trace(x: CanvasRenderingContext2D, p: P2[], end: number, start = 0): P2 {
  const n = p.length - 1;
  const at = (f: number): P2 => { const i = Math.min(n - 1, Math.floor(f)), r = f - i; return [p[i][0] + (p[i + 1][0] - p[i][0]) * r, p[i][1] + (p[i + 1][1] - p[i][1]) * r]; };
  x.beginPath(); x.moveTo(...at(n * start));
  for (let i = Math.ceil(n * start + 1e-6); i <= n * end; i++) x.lineTo(...p[i]);
  const head = at(Math.max(n * end, 1e-6)); x.lineTo(...head);
  return head;
}

export class Stage {
  private world = [0, 1].map(() => document.createElement('div'));
  private frame: Frame = { top: 0, bottom: 0, left: 0, right: 0 };
  private base: CanvasRenderingContext2D;
  private fx: CanvasRenderingContext2D;
  private pins = document.createElement('div');
  private W = 0; private H = 0; private ox = 0; private oy = 0; private k = 1; private raf = 0; private t0 = 0; private cur = 0;
  private home: P2[] = []; private court: P2[] = []; private lamps: P2[] = []; private routes: P2[][] = [];
  private homes: Home[] = []; private courts: Court[] = [];
  private mode: 'setup' | 'search' | 'answer' = 'setup';
  private seen = '';

  constructor(private el: HTMLElement, private map: MapData) {
    const shade = document.createElement('div');
    shade.className = 'shade'; for (const w of this.world) w.className = 'world';
    this.pins.className = 'pins';
    const add = (w: HTMLElement) => w.appendChild(document.createElement('canvas')).getContext('2d')!;
    this.base = add(this.world[0]); this.fx = add(this.world[1]);
    this.world[1].append(this.pins); el.append(this.world[0], shade, this.world[1]);
  }

  /** Puts players and places on the map, inside the free part of the screen. Leave `courts` empty during setup. */
  scene(homes: Home[], courts: Court[], lamps: LatLng[], frame: Frame) {
    const was = { k: this.k, ox: this.ox, oy: this.oy, seen: this.seen };
    Object.assign(this, { homes, courts, frame });
    const W = this.el.clientWidth, H = this.el.clientHeight;
    const pts = [...homes, ...courts].map((q) => q.at);
    const all = pts.length ? pts : ([[-6.12, 106.66], [-6.34, 106.95]] as LatLng[]);
    const xs = all.map((q) => mapX(q[1])), ys = all.map((q) => mapY(q[0]));
    const hi = Math.max(...xs), lo = Math.min(...xs), dn = Math.max(...ys), up = Math.min(...ys);
    // Room for the pins and their labels.
    const left = frame.left + 52, right = frame.right - 52, top = frame.top + 34, bottom = Math.max(top + 60, frame.bottom - 26);
    this.k = Math.min((right - left) / Math.max(1, hi - lo), (bottom - top) / Math.max(1, dn - up), courts.length ? 0.9 : SETUP_ZOOM * Math.max(1, Math.min(1.5, (right - left) / 400)));
    this.ox = (lo + hi) / 2 - (left + right) / 2 / this.k;
    this.oy = (up + dn) / 2 - (top + bottom) / 2 / this.k;
    const key = [W, H, this.k, this.ox, this.oy].join();
    if (W !== this.W || H !== this.H) { this.W = W; this.H = H; this.size(); this.seen = ''; }
    if (key !== this.seen) {
      this.seen = key;
      this.paint();
      if (was.seen && !calm.matches) this.glide(was, (left + right) / 2, (top + bottom) / 2);
    }
    this.lamps = lamps.map((q) => this.px(q));
    this.court = courts.map((c) => this.px(c.at));
    this.pins.innerHTML = '';
    const pin = (cls: string, html: string, at: P2) => { const d = document.createElement('div'); d.className = cls; d.style.transform = `translate(${at[0]}px,${at[1]}px)`; d.innerHTML = html; this.pins.append(d); return d; };
    courts.forEach((c, i) => (pin('court', '<i></i><b></b>', this.court[i]).querySelector('b')!.textContent = c.name));
    this.home = homes.map((q, i) => {
      const same = homes.flatMap((r, j) => (r.area === q.area ? [j] : [])), [x, y] = this.px(q.at);
      const at: P2 = [x + (same.indexOf(i) - (same.length - 1) / 2) * 34, y];
      const d = pin(`pin colour${q.colour}`, '<b></b><span><em></em><small></small></span>', at);
      d.querySelector('b')!.textContent = q.badge; d.querySelector('small')!.textContent = q.area;
      return at;
    });
  }
  private px([lat, lng]: LatLng): P2 { return [(mapX(lng) - this.ox) * this.k, (mapY(lat) - this.oy) * this.k]; }

  /** The map is already painted for the new view; this starts it where the old one was and lets it settle. */
  private glide(was: { k: number; ox: number; oy: number }, cx: number, cy: number) {
    const s = Math.max(0.75, Math.min(1.5, was.k / this.k)), near = (n: number) => Math.max(-160, Math.min(160, n));
    const dx = near((this.ox + cx / this.k - was.ox) * was.k - cx), dy = near((this.oy + cy / this.k - was.oy) * was.k - cy);
    for (const w of this.world) {
      w.style.transformOrigin = `${cx}px ${cy}px`;
      w.animate([{ transform: `translate(${dx}px,${dy}px) scale(${s})` }, { transform: 'none' }], { duration: 950, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }

  setup() { this.go('setup', 0); }
  /** All the candidate places light up, go dark again, and the winner stays. */
  search(cur: number) { this.go(calm.matches ? 'answer' : 'search', cur); }
  play(cur: number) { this.go('answer', cur); }

  private go(mode: typeof this.mode, cur: number) {
    cancelAnimationFrame(this.raf);
    this.mode = mode; this.cur = cur;
    this.el.dataset.mode = mode; this.el.dataset.done = '';
    this.routes = [];
    if (mode !== 'setup' && this.courts[cur]) {
      const b = bends(this.home, this.court[cur]);
      this.routes = this.home.map((h, i) => curve(h, this.court[cur], b[i]));
    }
    this.labels();
    this.t0 = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private size() {
    for (const [c, pad] of [[this.base, M], [this.fx, 0]] as const) {
      const d = Math.min(pad ? 3 : 2.5, devicePixelRatio || 1), w = this.W + pad * 2, h = this.H + pad * 2;
      Object.assign(c.canvas, { width: w * d, height: h * d });
      Object.assign(c.canvas.style, { width: `${w}px`, height: `${h}px`, left: `${-pad}px`, top: `${-pad}px` });
      c.setTransform(d, 0, 0, d, pad * d, pad * d);
    }
  }
  private paint() {
    const { map, W, H, k, ox, oy } = this, x = this.base, glow = Math.max(0.42, Math.min(0.85, k * 2.6));
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const lines = (list: number[][]) => { x.beginPath(); for (const a of list) { x.moveTo((a[0] - ox) * k, (a[1] - oy) * k); for (let i = 2; i < a.length; i += 2) x.lineTo((a[i] - ox) * k, (a[i + 1] - oy) * k); } };
    x.globalCompositeOperation = 'source-over'; x.fillStyle = '#0a0807'; x.fillRect(-M, -M, W + 2 * M, H + 2 * M);
    x.fillStyle = '#04080e'; lines(map.water); x.fill('evenodd');
    x.strokeStyle = '#070d15'; x.lineWidth = 1.6; lines(map.waterway); x.stroke();
    x.globalCompositeOperation = 'lighter';
    // Haze over the middle of the city, the way light hangs in the air at night.
    const [cx, cy] = this.px([-6.21, 106.82]), haze = x.createRadialGradient(cx, cy, 0, cx, cy, Math.min(W, 600) * 0.8);
    haze.addColorStop(0, 'rgba(255,150,70,.13)'); haze.addColorStop(1, 'rgba(255,150,70,0)');
    x.fillStyle = haze; x.fillRect(-M, -M, W + 2 * M, H + 2 * M);
    x.lineCap = x.lineJoin = 'round';
    for (const [kind, w, a] of [['secondary', 0.7, 0.16], ['primary', 1, 0.24], ['trunk', 1.2, 0.3], ['motorway', 1.5, 0.4]] as const)
      for (const [m, f] of [[6, 0.12], [1, 1]]) { lines(map[kind]); x.strokeStyle = `rgba(255,150,62,${a * f * glow})`; x.lineWidth = w * m; x.stroke(); }
    for (const [kind, step] of [['secondary', 5], ['primary', 3.6], ['trunk', 3], ['motorway', 2.6]] as const)
      for (const a of map[kind]) for (let i = 2; i < a.length; i += 2) {
        const X = (a[i - 2] - ox) * k, Y = (a[i - 1] - oy) * k, dx = (a[i] - a[i - 2]) * k, dy = (a[i + 1] - a[i - 1]) * k, L = Math.hypot(dx, dy);
        if (X < -M || X > W + M || Y < -M || Y > H + M) continue;
        for (let s = 0; s < L; s += (step / glow) * (0.5 + rnd())) {
          const r = rnd(), hot = r > 0.93;
          x.fillStyle = hot ? `rgba(255,240,214,${0.85 * glow})` : `rgba(255,${(168 + r * 40) | 0},${(88 + r * 50) | 0},${(0.18 + r * 0.4) * glow})`;
          x.beginPath(); x.arc(X + (dx * s) / L + (rnd() - 0.5) * 2.4, Y + (dy * s) / L + (rnd() - 0.5) * 2.4, hot ? 1.25 : 0.55 + r * 0.4, 0, 7); x.fill();
        }
      }
  }

  private labels() {
    const courts = [...this.pins.querySelectorAll<HTMLElement>('.court')], pins = [...this.pins.querySelectorAll<HTMLElement>('.pin')], answer = this.mode !== 'setup';
    const taken: Box[] = [...this.home.map(([x, y]): Box => [x - 16, y - 16, 32, 32]), ...(answer ? this.court : []).map(([x, y]): Box => [x - 9, y - 9, 18, 18])];
    const hit = (a: Box, b: Box) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
    const { top, bottom: low } = this.frame;
    const put = (el: HTMLElement, [x, y]: P2, r: number) => {
      const w = el.offsetWidth, h = el.offsetHeight;
      let best: Box = [0, 0, w, h], least = Infinity;
      for (const [sx, sy] of [[x - w / 2, y + r], [x - w / 2, y - r - h], [x + r, y - h / 2], [x - r - w, y - h / 2], [x - 12, y + r], [x + 12 - w, y + r], [x - 12, y - r - h], [x + 12 - w, y - r - h]]) {
        const left = Math.max(this.frame.left + 8, Math.min(this.frame.right - 8 - w, sx)), box: Box = [left, sy, w, h];
        let s = Math.abs(left - sx) * 3 + Math.max(0, top - sy) * 60 + Math.max(0, sy + h - low) * 60;
        for (const t of taken) s += hit(box, t) * 4;
        for (const route of this.routes) for (const q of route) if (q[0] > left && q[0] < left + w && q[1] > sy && q[1] < sy + h) s += 12;
        if (s < least) [least, best] = [s, box];
      }
      taken.push(best); el.style.left = `${best[0] - x}px`; el.style.top = `${best[1] - y}px`;
    };
    courts.forEach((c, i) => { c.classList.toggle('on', i === this.cur); c.classList.remove('hit'); });
    pins.forEach((q, i) => (q.querySelector('em')!.textContent = answer ? `${this.courts[this.cur].trips[i]} min` : ''));
    if (answer) put(courts[this.cur].querySelector('b')!, this.court[this.cur], 13);
    pins.forEach((q, i) => put(q.querySelector('span')!, this.home[i], 17));
    if (answer) courts.forEach((c, i) => i !== this.cur && put(c.querySelector('b')!, this.court[i], 11));
  }

  private tick = (now: number) => {
    const x = this.fx, t = calm.matches ? 1e9 : now - this.t0;
    x.clearRect(0, 0, this.W, this.H);
    if (this.mode === 'setup') {
      if (!calm.matches) this.home.forEach(([X, Y], i) => {
        const f = (t / 2600 + i * 0.25) % 1;
        x.beginPath(); x.arc(X, Y, 15 + f * 26, 0, 7); x.lineWidth = 1.5; x.strokeStyle = `rgba(${RGB[this.homes[i].colour]},${0.5 * (1 - f)})`; x.stroke();
      });
      if (!calm.matches) this.raf = requestAnimationFrame(this.tick);
      return;
    }
    if (this.mode === 'search') {
      const [gx, gy] = this.court[this.cur];
      x.globalCompositeOperation = 'lighter';
      for (const [X, Y] of this.lamps) {
        const d = Math.hypot(X - gx, Y - gy), on = clamp((t - 100 - (1 - Math.min(1, d / 420)) * 420) / 160), off = clamp((t - 760 - (1 - Math.min(1, d / 420)) * 260) / 220), a = on * (1 - off);
        if (a <= 0) continue;
        x.fillStyle = `rgba(255,201,138,${0.2 * a})`; x.beginPath(); x.arc(X, Y, 9, 0, 7); x.fill();
        x.fillStyle = `rgba(255,236,206,${a})`; x.beginPath(); x.arc(X, Y, 2.4, 0, 7); x.fill();
      }
      x.globalCompositeOperation = 'source-over';
      if (t > SWEEP) { this.mode = 'answer'; this.el.dataset.mode = 'answer'; this.t0 = now; }
      this.raf = requestAnimationFrame(this.tick);
      return;
    }
    const time = t - DELAY, { trips } = this.courts[this.cur], ems = this.pins.querySelectorAll('.pin em');
    const parts = trips.map((m) => clamp(time / (m * MS))), live = parts.some((q) => q < 1);
    this.routes.forEach((r, i) => {
      this.route(x, r, parts[i], this.homes[i].colour, i, time);
      const text = `${Math.round(parts[i] * trips[i])} min`;
      if (ems[i].textContent !== text) ems[i].textContent = text;
    });
    if (!live) this.pins.querySelectorAll('.court')[this.cur].classList.add('hit');
    this.el.dataset.done = live ? '' : '1';
    if (!calm.matches) this.raf = requestAnimationFrame(this.tick);
  };

  private route(x: CanvasRenderingContext2D, p: P2[], part: number, colour: number, i: number, time: number) {
    if (!part) return;
    const C = RGB[colour];
    x.lineCap = x.lineJoin = 'round'; trace(x, p, part); x.strokeStyle = 'rgba(8,7,6,.7)'; x.lineWidth = 7; x.stroke();
    x.globalCompositeOperation = 'lighter';
    for (const [w, a] of [[18, 0.07], [9, 0.14]]) { x.lineWidth = w; x.strokeStyle = `rgba(${C},${a})`; x.stroke(); }
    x.globalCompositeOperation = 'source-over'; x.setLineDash(DASH[colour]); x.lineWidth = 3.6; x.strokeStyle = `rgb(${C})`; x.stroke(); x.setLineDash([]);
    if (part >= 1) {
      if (calm.matches) return;
      const h = (time / 3800 + i * 0.25) % 1; trace(x, p, h, Math.max(0, h - 0.07)); x.lineWidth = 5; x.strokeStyle = 'rgba(255,255,255,.55)'; x.stroke(); return;
    }
    const head = trace(x, p, part, Math.max(0, part - 0.12)); x.lineWidth = 4.5; x.strokeStyle = '#fff'; x.stroke();
    const g = x.createRadialGradient(...head, 0, ...head, 22); g.addColorStop(0, '#fff'); g.addColorStop(0.2, `rgba(${C},.9)`); g.addColorStop(1, `rgba(${C},0)`);
    x.fillStyle = g; x.beginPath(); x.arc(...head, 22, 0, 7); x.fill();
  }
}
