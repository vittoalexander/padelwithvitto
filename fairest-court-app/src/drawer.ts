/** The panel over the map: its first part always shows, the rest comes up with a pull or a tap. On a wide screen it stands still. */
export function drawer(app: HTMLElement, fixed: () => boolean) {
  let box: HTMLElement | null = null;
  let open = false;
  let y = 0;
  let from = 0, start = 0, held = false, moved = false;
  const peek = () => box!.querySelector<HTMLElement>('[data-peek]')!.offsetHeight + 24;
  const shut = () => (fixed() ? 0 : Math.max(0, box!.offsetHeight - peek() - 14));
  const move = (to: number) => {
    y = Math.max(0, Math.min(shut(), to));
    box!.style.transform = y ? `translateY(${y}px)` : '';
    box!.classList.toggle('open', y < 1);
  };
  const settle = () => { if (box && !held) move(open ? 0 : shut()); };
  const set = (yes: boolean) => { open = yes; if (box && !yes) box.scrollTop = 0; settle(); };

  const grab = (at: number) => { held = true; moved = false; from = at; start = y; };
  /** True when the finger moves the drawer, false when the page inside should scroll. */
  const drag = (at: number) => {
    const by = at - from;
    if (!held || fixed()) return false;
    if (!moved) {
      if (Math.abs(by) < 6) return false;
      if (start === 0 && (by < 0 || box!.scrollTop > 0)) { held = false; return false; }
      moved = true;
      box!.classList.add('dragging');
    }
    move(start + by);
    return true;
  };
  const drop = (at: number) => {
    if (!held) return;
    held = false;
    box!.classList.remove('dragging');
    if (!moved) return;
    const by = at - from;
    set(Math.abs(by) > 40 ? by < 0 : open);
  };
  const inside = (e: Event) => !!(e.target as Element).closest?.('[data-drawer]') && !(e.target as Element).closest('select, input, .chips');
  let last = 0;
  app.addEventListener('touchstart', (e) => { if (inside(e) && e.touches.length === 1) grab(last = e.touches[0].clientY); }, { passive: true });
  app.addEventListener('touchmove', (e) => { if (drag(last = e.touches[0].clientY) && e.cancelable) e.preventDefault(); }, { passive: false });
  app.addEventListener('touchend', () => drop(last));
  app.addEventListener('touchcancel', () => drop(from));
  app.addEventListener('mousedown', (e) => { if (inside(e)) grab(e.clientY); });
  addEventListener('mousemove', (e) => { if (held) drag(e.clientY); });
  addEventListener('mouseup', (e) => drop(e.clientY));
  // A pull that ends on a button is not a tap.
  app.addEventListener('click', (e) => {
    if (moved) { moved = false; e.preventDefault(); e.stopPropagation(); return; }
    if ((e.target as Element).closest('[data-grab]')) set(!open);
  }, true);
  app.addEventListener('dragstart', (e) => e.preventDefault());
  // Someone moving through the page with a keyboard sees what they land on.
  app.addEventListener('focusin', (e) => { if ((e.target as Element).closest('.more') && !open) set(true); });
  // Opening a details block or a keyboard changes the height.
  const watch = new ResizeObserver(settle);
  watch.observe(app);

  return {
    /** Call after every redraw. Keeps the drawer up or down, and where it was scrolled to. */
    attach() {
      const top = box?.scrollTop ?? 0;
      if (box) watch.unobserve(box);
      box = app.querySelector<HTMLElement>('[data-drawer]')!;
      held = false;
      box.classList.add('dragging');
      settle();
      if (open) box.scrollTop = top;
      void box.offsetHeight;
      box.classList.remove('dragging');
      watch.observe(box);
      watch.observe(box.querySelector('[data-peek]')!);
    },
    settle, peek,
    close() { set(false); },
  };
}
