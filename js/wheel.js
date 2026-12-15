// A big wheel of days. Swipe it, tap a day, or use the arrow keys; the day at the top is the chosen one.
// Days are whole numbers counted from today (0 = today, -1 = yesterday).

const POOL = 21;          // day circles kept in the page and reused as the wheel turns
const GAP = 50;           // distance along the rim between two days, in px
const still = matchMedia('(prefers-reduced-motion: reduce)');

/** opts: { at, min, max, bead(n) -> { text, cls, label }, onDay(n) } */
export function mountWheel(el, opts) {
  el.stopWheel?.();
  const off = new AbortController();
  const on = (type, fn) => el.addEventListener(type, fn, { signal: off.signal });
  const host = el.querySelector('.w-beads');
  host.innerHTML = Array.from({ length: POOL }, () => '<button type="button" class="bead" tabindex="-1"></button>').join('');
  const beads = [...host.children];

  let pos = opts.at, day = null, R = 0, frame = 0;
  const clamp = n => Math.max(opts.min, Math.min(opts.max, n));

  function paint() {
    const mid = Math.round(pos);
    for (let n = mid - 10; n <= mid + 10; n++) {
      const b = beads[((n % POOL) + POOL) % POOL];
      if (b.n !== n) {
        b.n = n;
        const x = opts.bead(n);
        b.className = ['bead', ...x.cls].join(' ');
        b.textContent = x.text;
        b.setAttribute('aria-label', x.label);
      }
      const a = (n - pos) * GAP / R;
      const shown = Math.abs(a) < 1.35 && n >= opts.min && n <= opts.max;
      b.style.visibility = shown ? '' : 'hidden';
      if (!shown) continue;
      const near = Math.max(0, 1 - Math.abs(n - pos));
      b.style.transform = `translate(${R * Math.sin(a)}px, ${R * (1 - Math.cos(a))}px) scale(${1 + near * .18})`;
    }
    if (mid !== day) {
      beads.forEach(b => { b.classList.toggle('on', b.n === mid); b.tabIndex = b.n === mid ? 0 : -1; });
      day = mid;
      opts.onDay(mid);
    }
  }

  function go(target) {
    cancelAnimationFrame(frame);
    target = clamp(Math.round(target));
    const from = pos, dist = target - from;
    if (!dist || still.matches) { pos = target; paint(); return; }
    const ms = Math.min(900, 260 + Math.abs(dist) * 70), t0 = performance.now();
    const step = now => {
      if (!el.isConnected) return;
      const k = Math.min(1, Math.max(0, (now - t0) / ms));
      pos = k === 1 ? target : from + dist * (1 - (1 - k) ** 3);
      paint();
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  /* ---------- Finger or mouse ---------- */
  let drag = null, dragged = false;
  on('pointerdown', e => {
    dragged = false;
    if (e.button > 0 || e.target.closest('[data-act]')) return;
    cancelAnimationFrame(frame);
    drag = { id: e.pointerId, x: e.clientX, from: pos, moves: [[e.timeStamp, e.clientX]] };
  });
  on('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!dragged) {
      if (Math.abs(dx) < 6) return;
      dragged = true;
      el.setPointerCapture(e.pointerId);
    }
    drag.moves.push([e.timeStamp, e.clientX]);
    if (drag.moves.length > 5) drag.moves.shift();
    pos = clamp(drag.from - dx / GAP);
    paint();
  });
  const release = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const [t0, x0] = drag.moves[0];
    const dt = e.timeStamp - t0;
    drag = null;
    // A quick flick carries on for a few days.
    const speed = dragged && e.type === 'pointerup' && dt > 0 && dt < 200 ? (x0 - e.clientX) / dt : 0;
    go(pos + Math.max(-5, Math.min(5, speed * 180 / GAP)));
  };
  on('pointerup', release);
  on('pointercancel', release);
  on('click', e => {
    const b = e.target.closest('.bead');
    if (b && !dragged) go(b.n);
  });
  on('keydown', e => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    go(day + by);
    beads.find(b => b.n === day)?.focus({ preventScroll: true });
  });
  on('wheel-go', e => go(e.detail));

  const size = new ResizeObserver(() => { measure(); paint(); });
  function measure() { R = el.querySelector('.w-ring').offsetWidth / 2 - 30; }
  measure();
  paint();
  size.observe(el);
  el.stopWheel = () => { off.abort(); size.disconnect(); cancelAnimationFrame(frame); };
}
