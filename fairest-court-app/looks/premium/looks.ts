import { actions, areaSelect, badge, credit, dates, details, ESTIMATED, esc, gameLine, icon, kindTabs, nameOf, others, picks, price, ride, rules, small, st, times, warnHtml, whenSelect, type Pick } from './core';
import { DELAY, MS, type Frame } from './night';

export interface Look {
  tab: string;
  /** Where the map sits on each screen, given the height of the phone. */
  frames(h: number, tight: boolean): { show: Frame; ask: Frame };
  setup(): string;
  answer(): string;
  /** After the answer is drawn. */
  ready?(ui: HTMLElement, pick: (i: number) => void): void;
  /** Changes court without redrawing the screen. Returns false to redraw instead. */
  swap?(ui: HTMLElement): boolean;
  parts?(ui: HTMLElement, parts: number[]): void;
}
/** Short phones get less map, so the players move up to stay clear of the panel. */
const above = (bottom: number): Frame => ({ top: Math.min(114, Math.max(84, bottom - 90)), bottom });
const far = (x: Pick, i: number) => (x.e.longTrips.includes(i) ? ' far' : '');
const find = () => `<button class="main" data-find>Find the fairest ${rules().noun}</button>`;
const back = '<button class="round" data-edit aria-label="Back to players"><svg viewBox="0 0 20 20"><path d="M12.500 4l-6 6 6 6"/></svg></button>';
const again = '<button class="round" data-replay aria-label="Replay the routes"><svg viewBox="0 0 20 20"><path d="M4 10a6 6 0 1 0 2-4.500M6 2v4h4"/></svg></button>';
const top = () => `<header class="trip">${back}<p><b>${gameLine()}</b><br>Rain unlikely: 20% chance</p>${again}</header>`;

// ---------- 1. The map fills the screen, with a drawer you pull up ----------
const map: Look = {
  tab: 'Map',
  frames: (h, tight) => ({ show: above(h - (tight ? 372 : 446) - 24), ask: { top: 140, bottom: h - (tight ? 270 : 288) - 62 } }),
  setup: () => `<header class="brand"><h1>Cari Tengah</h1>${kindTabs()}</header>
    <section class="drawer still">
      <ul class="faces">${st.players.map((q, i) => `<li><label>${badge(i)}<b>${esc(nameOf(q, i))}</b><small>${esc(q.area!)}</small>${areaSelect(i)}</label>${ride(i)}</li>`).join('')}</ul>
      <div class="whenrow"><label>${whenSelect.date()}</label><label>${whenSelect.start()}</label><label>${whenSelect.hours()}</label></div>
      ${find()}
    </section>`,
  answer: () => {
    const x = picks[st.sel];
    return `${top()}<section class="drawer" data-drawer>
      <div data-peek>
        <button class="grab" data-grab aria-label="Show or hide details"></button>
        ${picks.length > 1 ? `<div class="duel" role="group" aria-label="Compare">${picks.map((q, i) => `<button data-pick="${i}" aria-pressed="${i === st.sel}"><span>${q.title}</span><strong>${q.e.longest}</strong><small>min est.<br>longest trip</small></button>`).join('')}</div>` : `<p class="kind">${x.title}</p>`}
        <div class="who"><div><h2>${esc(x.e.place.name)}</h2><p>${esc(x.e.place.area)}, ${esc(x.e.place.city)}</p></div>${price(x)}</div>
        <ul class="faces mins">${st.players.map((q, i) => `<li class="${far(x, i)}">${badge(i)}<strong>${x.e.trips[i]}<i> min</i></strong><small>${esc(nameOf(q, i))}</small></li>`).join('')}</ul>
        ${small()}${warnHtml(x)}${actions(x)}
      </div>
      <div class="more">${details(x)}${others()}${credit}</div></section>`;
  },
  ready(ui) {
    const d = ui.querySelector<HTMLElement>('[data-drawer]')!, peek = ui.querySelector<HTMLElement>('[data-peek]')!;
    const shut = () => Math.max(0, d.offsetHeight - peek.offsetHeight - 14);
    let y = shut(), from = 0, start = 0, moved = false, held = false;
    const set = (v: number) => { y = Math.max(0, Math.min(shut(), v)); d.style.transform = `translateY(${y}px)`; d.classList.toggle('open', y < 4); };
    const open = (yes: boolean) => { if (!yes) d.scrollTop = 0; set(yes ? 0 : shut()); };
    set(y);
    d.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('[data-peek]') || d.scrollTop > 0) return; held = true; moved = false; from = e.clientY; start = y; });
    d.addEventListener('pointermove', (e) => {
      if (!held) return;
      if (!moved && Math.abs(e.clientY - from) < 8) return;
      if (!moved) { moved = true; d.setPointerCapture(e.pointerId); d.classList.add('dragging'); }
      set(start + e.clientY - from);
    });
    const end = (e: PointerEvent) => { if (!held) return; held = false; d.classList.remove('dragging'); if (moved) { const by = e.clientY - from; open(Math.abs(by) > 40 ? by < 0 : start === 0); } };
    d.addEventListener('pointerup', end); d.addEventListener('pointercancel', end);
    d.addEventListener('click', (e) => {
      if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; }
      else if ((e.target as HTMLElement).closest('[data-grab]')) open(y > 4);
    }, true);
  },
};

// ---------- 2. One sentence to fill in, then big cards to swipe ----------
const pick = (cls: string, word: string, select: string) => `<label class="word ${cls}">${esc(word)}${select}</label>`;
const swipe: Look = {
  tab: 'Swipe',
  frames: (h, tight) => ({ show: above(h - 118 - (tight ? 316 : 392) - 24), ask: { top: h * 0.2, bottom: h * 0.75 } }),
  setup: () => `<header class="brand"><h1>Cari Tengah</h1>${kindTabs()}</header>
    <section class="story"><p>Find a ${rules().noun} that's fair for</p>
      <ul>${st.players.map((q, i) => `<li class="c${q.colour}"><span><b>${esc(nameOf(q, i))}</b> from ${pick('tint', q.area!, areaSelect(i))}</span>${ride(i)}</li>`).join('')}</ul>
      <p>on ${pick('', `${gameLine().split(',')[0]}`, whenSelect.date())} at ${pick('', st.game.start, whenSelect.start())} for ${pick('', `${st.game.hours} ${st.game.hours === 1 ? 'hour' : 'hours'}`, whenSelect.hours())}</p></section>
    <div class="foot">${find()}</div>`,
  answer: () => `${top()}<section class="deck" data-deck tabindex="0" aria-label="Swipe to compare">${picks.map((x, i) => `
      <article data-slide="${i}"><p class="kind">${x.title}</p><h2>${esc(x.e.place.name)}</h2><p class="sub">${esc(x.e.place.area)}, ${esc(x.e.place.city)}</p>
        <div class="hero"><strong>${x.e.longest}</strong><span>min est.<br>longest trip</span>${price(x)}</div>
        <ul class="pairs">${st.players.map((q, j) => `<li class="${far(x, j)}">${badge(j)}<span>${esc(nameOf(q, j))}</span><strong>${x.e.trips[j]}<i> min</i></strong></li>`).join('')}</ul>
        ${small()}${warnHtml(x)}<details><summary>More about this ${rules().noun}</summary>${details(x)}</details></article>`).join('')}
      ${st.locked ? '' : `<article class="tail"><h2>Not in the running</h2>${others()}${credit}</article>`}</section>
    <div class="foot"><p class="dots">${[...picks, ...(st.locked ? [] : [0])].map((_, i) => `<i${i === st.sel ? ' class="on"' : ''}></i>`).join('')}</p><div data-act>${actions(picks[st.sel])}</div></div>`,
  ready(ui, choose) {
    const deck = ui.querySelector<HTMLElement>('[data-deck]')!, slides = [...deck.children] as HTMLElement[];
    const go = (i: number, smooth = true) => deck.scrollTo({ left: slides[i].offsetLeft - (deck.clientWidth - slides[i].offsetWidth) / 2, behavior: smooth ? 'smooth' : 'instant' });
    if (st.sel) go(st.sel, false);
    let wait = 0, at = st.sel;
    deck.addEventListener('scroll', () => {
      const mid = deck.scrollLeft + deck.clientWidth / 2;
      const i = slides.reduce((a, s, j) => (Math.abs(s.offsetLeft + s.offsetWidth / 2 - mid) < Math.abs(slides[a].offsetLeft + slides[a].offsetWidth / 2 - mid) ? j : a), 0);
      ui.querySelectorAll('.dots i').forEach((d, j) => d.classList.toggle('on', i === j));
      clearTimeout(wait);
      wait = setTimeout(() => { if (i !== at && i < picks.length) { at = i; choose(i); } }, 110);
    }, { passive: true });
    deck.addEventListener('click', (e) => { const s = (e.target as HTMLElement).closest<HTMLElement>('article'); if (s && !(e.target as HTMLElement).closest('a, button, summary')) go(slides.indexOf(s)); });
    deck.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') go(Math.min(slides.length - 1, at + 1)); if (e.key === 'ArrowLeft') go(Math.max(0, at - 1)); });
  },
  swap(ui) { ui.querySelector('[data-act]')!.innerHTML = actions(picks[st.sel]); return true; },
};

// ---------- 3. The list of players becomes the answer ----------
const scale = () => Math.max(60, ...picks.flatMap((x) => x.e.trips)) * 1.02;
const board: Look = {
  tab: 'Board',
  frames: (h, tight) => ({ show: above(h - (tight ? 440 : 520) - 24), ask: { top: 122, bottom: h - (tight ? 372 : 438) - 50 } }),
  setup: () => `<header class="brand"><h1>Cari Tengah</h1>${kindTabs()}</header>
    <section class="board"><ul class="rows">${st.players.map((q, i) => `<li>${badge(i)}<label><b>${esc(nameOf(q, i))}</b><span>${esc(q.area!)}</span>${areaSelect(i)}</label>${ride(i, true)}</li>`).join('')}</ul>
      <div class="strip" aria-label="Date">${dates.map((d) => `<button data-date="${d}" aria-pressed="${d === st.game.date}">${new Date(d).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })}<b>${Number(d.slice(8))}</b></button>`).join('')}</div>
      <div class="strip slim" aria-label="Start">${times.map((t) => `<button data-start="${t}" aria-pressed="${t === st.game.start}">${t}</button>`).join('')}</div></section>
    <div class="foot">${find()}</div>`,
  answer: () => {
    const x = picks[st.sel], y = picks[1 - st.sel];
    return `${top()}<section class="board result"><div class="head"><div><p class="kind" data-title>${x.title}</p><h2 data-name>${esc(x.e.place.name)}</h2><p class="sub" data-sub>${esc(x.e.place.area)}, ${esc(x.e.place.city)}</p></div><p class="long"><strong data-long>${x.e.longest}</strong><span>min est.<br>longest trip</span></p></div>
      <ul class="rows bars">${st.players.map((q, i) => `<li class="${far(x, i)}">${badge(i)}<div><b>${esc(nameOf(q, i))}</b><span class="track"><i class="bar c${q.colour} d${q.colour}" style="--w:${(x.e.trips[i] / scale()) * 100}%;--ms:${x.e.trips[i] * MS}ms"></i>${y ? `<i class="ghost" style="left:${(y.e.trips[i] / scale()) * 100}%"></i>` : ''}</span></div><strong><em>${x.e.trips[i]}</em><i> min</i></strong></li>`).join('')}</ul>
      <p class="est">${ESTIMATED}${y ? `. <span class="key"></span> ${y.title.toLowerCase()}` : ''}</p>
      <div data-lower>${lower(x)}</div>
      ${y ? `<button class="flip" data-pick="${1 - st.sel}">${flip(y)}</button>` : ''}
      <details><summary>More about this ${rules().noun}</summary><div data-det>${details(x)}</div></details>${others()}${credit}</section>`;
  },
  swap(ui) {
    if (picks.length < 2) return false;
    const x = picks[st.sel], y = picks[1 - st.sel], q = (s: string) => ui.querySelector<HTMLElement>(s)!;
    q('[data-title]').textContent = x.title; q('[data-name]').textContent = x.e.place.name; q('[data-sub]').textContent = `${x.e.place.area}, ${x.e.place.city}`; q('[data-long]').textContent = `${x.e.longest}`;
    ui.querySelectorAll<HTMLElement>('.bars li').forEach((li, i) => {
      li.className = far(x, i).trim(); li.querySelector('em')!.textContent = `${x.e.trips[i]}`;
      const bar = li.querySelector<HTMLElement>('.bar')!; bar.style.setProperty('--w', `${(x.e.trips[i] / scale()) * 100}%`);
      li.querySelector<HTMLElement>('.ghost')!.style.left = `${(y.e.trips[i] / scale()) * 100}%`;
    });
    q('.est').innerHTML = `${ESTIMATED}. <span class="key"></span> ${y.title.toLowerCase()}`;
    q('[data-lower]').innerHTML = lower(x); q('[data-det]').innerHTML = details(x);
    q('.flip').innerHTML = flip(y); q('.flip').dataset.pick = `${1 - st.sel}`;
    return true;
  },
  ready(ui) { ui.querySelector('.bars')!.classList.add('grow'); (ui.querySelector('.bars') as HTMLElement).style.setProperty('--delay', `${DELAY}ms`); },
};
const lower = (x: Pick) => `${warnHtml(x)}<div class="buy">${price(x)}${actions(x)}</div>`;
const flip = (y: Pick) => `<span>Compare with ${y.title.toLowerCase()}<b>${esc(y.e.place.name)}</b></span><strong>${y.e.longest}<i> min</i></strong>${icon.warn ? '<svg viewBox="0 0 20 20"><path d="M7.500 4l6 6-6 6"/></svg>' : ''}`;

export const looks: Record<string, Look> = { map, swipe, board };
