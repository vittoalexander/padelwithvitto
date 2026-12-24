import '@fontsource/b612/latin-400.css';
import '@fontsource/b612/latin-700.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './style.css';
import { candidates, compute, homes, picks, st } from './core';
import { looks } from './looks';
import { Night } from './night';

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const ui = $('#ui'), bar = $('#bar'), look = $('#look');
const night = new Night($('#stage'));
let name = 'map';
const cur = () => looks[name];

function tabs() {
  bar.innerHTML = `${Object.entries(looks).map(([k, l], i) => `<a href="#${k}"${k === name ? ' aria-current="page"' : ''}>${i + 1}. ${l.tab}</a>`).join('')}`;
}
function scene() {
  const { show, ask } = cur().frames(look.clientHeight, matchMedia('(max-height: 760px)').matches);
  night.scene(homes(), picks.map((x) => ({ name: x.e.place.name, at: x.e.place.location, trips: x.e.trips })), candidates(), show, ask);
}
function draw() {
  look.dataset.screen = st.screen;
  ui.innerHTML = st.screen === 'setup' ? cur().setup() : cur().answer();
  ui.scrollTop = 0;
  if (st.screen === 'answer') cur().ready?.(ui, choose);
  else for (const s of ui.querySelectorAll<HTMLElement>('.strip')) { const on = s.querySelector<HTMLElement>('[aria-pressed=true]'); if (on) s.scrollLeft = on.offsetLeft - s.clientWidth / 2 + on.offsetWidth / 2; }
}
function choose(i: number) {
  st.sel = i; st.ask = false;
  if (!cur().swap?.(ui)) { look.classList.add('swapped'); draw(); }
  night.play(i);
}
/** Works out the answer again after something changed, and shows the screen we are on. */
async function refresh(search = false) {
  await compute();
  st.sel = Math.min(st.sel, picks.length - 1);
  scene(); draw();
  if (st.screen === 'setup') night.setup(); else if (search) night.search(0); else night.play(st.sel);
}
async function home() { Object.assign(st, { screen: 'setup', sel: 0, ask: false, full: [], locked: null }); look.classList.remove('swapped'); await refresh(); }

look.addEventListener('click', async (ev) => {
  const t = (ev.target as HTMLElement).closest<HTMLElement>('button, a');
  if (!t) return;
  const d = t.dataset;
  if ('find' in d) { look.classList.remove('swapped'); Object.assign(st, { screen: 'answer', sel: 0, ask: false }); await refresh(true); }
  else if ('edit' in d) await home();
  else if ('replay' in d) night.play(st.sel);
  else if (d.pick) { if (+d.pick !== st.sel) choose(+d.pick); }
  else if (d.ride) { const p = st.players[+d.ride]; p.vehicle = p.vehicle === 'car' ? 'motorbike' : 'car'; await refresh(); }
  else if (d.kind) { st.kind = d.kind; await refresh(); }
  else if (d.date) { st.game.date = d.date; await refresh(); }
  else if (d.start) { st.game.start = d.start; await refresh(); }
  else if ('check' in d || 'ask' in d) { st.ask = true; setTimeout(() => { look.classList.add('swapped'); if (!cur().swap?.(ui)) draw(); }, 'check' in d ? 400 : 0); }
  else if ('free' in d) { st.locked = picks[st.sel].e.place.id; st.sel = 0; st.ask = false; look.classList.add('swapped'); await refresh(); }
  else if ('full' in d) { st.full.push(picks[st.sel].e.place.id); st.sel = 0; st.ask = false; look.classList.add('swapped'); await refresh(); }
  else if ('undo' in d) { st.full.pop(); await refresh(); }
  else if ('unlock' in d) { st.locked = null; await refresh(); }
});
look.addEventListener('change', async (ev) => {
  const t = ev.target as HTMLSelectElement, d = t.dataset;
  if (d.area) st.players[+d.area].area = t.value;
  else if (d.when === 'date') st.game.date = t.value;
  else if (d.when === 'start') st.game.start = t.value;
  else if (d.when === 'hours') st.game.hours = Number(t.value);
  await refresh();
});
night.onPart = (parts) => {
  if (name !== 'board' || st.screen !== 'answer' || look.classList.contains('swapped')) return;
  ui.querySelectorAll('.bars em').forEach((em, i) => (em.textContent = `${Math.round(parts[i] * picks[st.sel].e.trips[i])}`));
};

function route() { const h = location.hash.slice(1); name = looks[h] ? h : 'map'; look.dataset.look = name; tabs(); void home(); }
addEventListener('hashchange', route);
let w = look.clientWidth;
addEventListener('resize', () => { if (look.clientWidth !== w) { w = look.clientWidth; void refresh(); } });
void document.fonts.ready.then(route);
