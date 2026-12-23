// Călătorii › Harta: the world, a pin for every place in "Am fost" and how much of the world that is.
// The outlines are a big file, so they load only when this page is opened.
import { state, update } from '../store.js';
import { remove } from '../undo.js';
import { esc, uid, count, openSheet, closeSheet, formData, toast, icon } from '../ui.js';
import { imageUrl } from '../images.js';
import { COUNTRIES, CONTINENTS, counted, guess, nameOf } from '../data/places.js';

/* ---------- Where a trip is ---------- */
/** { c, lat, lon }: the pin she placed, else a place known by name, else the middle of the country. Null when unknown. */
export function spot(t) {
  if (t.pin) return { c: t.country, lat: t.pin[0], lon: t.pin[1] };
  const g = guess(t.dest, t.country);
  if (g) return g;
  const c = COUNTRIES[t.country];
  return c ? { c: t.country, lat: c[1], lon: c[2] } : null;
}

export const countryOptions = sel => `<option value="">Alege țara</option>` + Object.keys(COUNTRIES)
  .sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'ro'))
  .map(c => `<option value="${c}" ${c === sel ? 'selected' : ''}>${esc(nameOf(c))}</option>`).join('');

/* ---------- Numbers ---------- */
function visited(trips) {
  const by = {};
  for (const t of trips) { const s = spot(t); if (s?.c) (by[s.c] ||= []).push(t); }
  return by;
}
const TOTAL = Object.keys(counted).length;
/** 0,5% · 3,1% · 24% */
const percent = n => { const p = n / TOTAL * 100; return `${p && p < 10 ? p.toFixed(1).replace('.', ',').replace(',0', '') : Math.round(p)}%`; };

let moving = null;   // id of the trip whose pin she is placing by hand

export function mapView(trips) {
  const by = visited(trips), codes = Object.keys(by).sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'ro'));
  const mine = codes.filter(c => counted[c]), extra = codes.length - mine.length;
  const lost = trips.filter(t => !spot(t));
  const target = moving && trips.find(t => t.id === moving);
  if (!target) moving = null;
  return `
    <section class="glass card map-score">
      <div><b class="map-pct">${percent(mine.length)}</b><span class="muted">din lume</span></div>
      <p>${mine.length ? `Ai fost în <b>${count(mine.length, 'țară', 'țări')}</b> din ${TOTAL}${extra ? ` și în ${count(extra, 'teritoriu', 'teritorii')}` : ''}.` : 'Apasă pe o țară în care ai fost și pune primul pin.'}</p>
      <div class="progress" aria-hidden="true"><i style="width:${mine.length / TOTAL * 100}%"></i></div>
    </section>
    <section class="glass map-card" aria-label="Harta lumii">
      <p class="map-hint ${target ? 'on' : ''}">${target ? `Apasă pe hartă unde e „${esc(target.dest)}”.` : 'Apasă pe o țară ca să adaugi un loc. Mărești cu două degete sau cu +.'}
        ${target ? '<button class="link-btn" data-act="map-move-stop">Renunță</button>' : ''}</p>
      <div class="map-frame">
        <div class="map-box" data-map><p class="muted small">Se încarcă harta…</p></div>
        <div class="map-zoom">
          <button class="icon-btn" data-act="map-zoom" data-z="0.6" aria-label="Mărește harta">+</button>
          <button class="icon-btn" data-act="map-zoom" data-z="1.7" aria-label="Micșorează harta">−</button>
        </div>
      </div>
      <div class="map-tools">
        <button class="chip" data-act="map-fit" data-v="lume">Lumea</button>
        <button class="chip" data-act="map-fit" data-v="europa">Europa</button>
        ${codes.length ? '<button class="chip" data-act="map-fit" data-v="mele">Pin-urile mele</button>' : ''}
      </div>
      <button class="btn soft block map-add" data-act="tr-new" data-k="been">Adaugă un loc după nume</button>
    </section>
    ${lost.length ? `
      <h2 class="group-label">Fără loc pe hartă</h2>
      <div class="list">${lost.map(t => `<button class="item map-lost" data-act="tr-edit" data-id="${t.id}"><span class="txt">${esc(t.dest)}<span class="meta">Apasă și alege țara</span></span><span class="chev">${icon.right}</span></button>`).join('')}</div>` : ''}
    ${codes.length ? `
      <h2 class="group-label">Țările tale</h2>
      <div class="chips wrap">${codes.map(c => `<button class="chip" data-act="map-go" data-c="${c}" aria-label="Arată pe hartă: ${esc(nameOf(c))}">${esc(nameOf(c))}${by[c].length > 1 ? ` · ${by[c].length}` : ''}</button>`).join('')}</div>` : ''}
    <section class="glass card map-cont">
      <h2 class="card-title">Pe continente</h2>
      ${Object.entries(CONTINENTS).map(([k, v]) => { const all = v.split(' ').length, n = mine.filter(c => counted[c] === k).length;
        return `<div><span>${k}</span><span class="muted">${n} din ${all}</span><div class="progress" aria-hidden="true"><i style="width:${n / all * 100}%"></i></div></div>`; }).join('')}
      <p class="muted small">Se numără 195 de țări: cele 193 din ONU, Vatican și Palestina. Teritoriile, ca Groenlanda, primesc pin, dar nu intră în procent.</p>
    </section>`;
}

/* ---------- The drawing: one SVG kept between renders, so zoom and position stay ---------- */
const W = 20000, H = 9895, TOP = 1.988173, K = W / (2 * Math.PI), RAD = Math.PI / 180;   // same projection as data/world.js
const toXY = (lat, lon) => [(lon + 180) * W / 360, (TOP - 1.25 * Math.log(Math.tan(Math.PI / 4 + .4 * Math.max(-60, Math.min(83, lat)) * RAD))) * K];
const toLatLon = (x, y) => [(Math.atan(Math.exp((TOP - y / K) / 1.25)) - Math.PI / 4) / .4 / RAD, x * 360 / W - 180];
const NS = 'http://www.w3.org/2000/svg';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let svg = null, pins = null, box = null, trips = [];
let cam = null;        // { x, y, w }: middle of the view and how much of the world fits across
let dragged = false;   // the last press moved the map, so it is not a tap

function build(SHAPES) {
  svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'map-svg');
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', 'Harta lumii. Țările vizitate sunt colorate; lista lor e mai jos.');
  svg.dataset.act = 'map-tap';
  svg.innerHTML = `<g class="map-land">${Object.entries(SHAPES).map(([c, d]) => `<path data-c="${c === '_' ? '' : c}" d="${d}"/>`).join('')}</g><g class="map-pins"></g>`;
  pins = svg.lastElementChild;
  gestures();
}

const size = () => ({ w: box?.clientWidth || 350, h: box?.clientHeight || 270 });
const unit = () => cam.w / size().w;   // map units in one screen pixel
function look() {
  const s = size(), h = () => cam.w * s.h / s.w;
  cam.w = Math.max(260, Math.min(Math.max(W, 0), cam.w));
  // Never slide off the world; when it is lower than the box, keep it centred.
  cam.x = Math.max(cam.w / 2, Math.min(W - cam.w / 2, cam.x));
  cam.y = h() >= H ? H / 2 : Math.max(h() / 2, Math.min(H - h() / 2, cam.y));
  svg.setAttribute('viewBox', `${cam.x - cam.w / 2} ${cam.y - h() / 2} ${cam.w} ${h()}`);
  svg.style.setProperty('--px', unit());
  svg.classList.toggle('zoomed', cam.w < W * .98);   // zoomed in, one finger moves the map; otherwise it scrolls the page
  const k = unit() * Math.max(.5, Math.min(1, 1.15 - cam.w / 30000));   // same size on screen, a bit smaller when the whole world shows
  for (const p of pins.children) p.setAttribute('transform', `translate(${p.dataset.x} ${p.dataset.y}) scale(${k})`);
}
let flying = 0;
function fly(to) {
  cancelAnimationFrame(flying);
  if (!cam || calm.matches) { cam = to; look(); return; }
  const from = { ...cam }, t0 = performance.now();
  const step = now => {
    const t = Math.min(1, (now - t0) / 380), e = 1 - (1 - t) ** 3;
    cam = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w * (to.w / from.w) ** e };
    look();
    if (t < 1) flying = requestAnimationFrame(step);
  };
  flying = requestAnimationFrame(step);
}

const VIEWS = { lume: () => ({ x: W / 2, y: H / 2, w: W }), europa: () => ({ ...at(50, 13), w: 3900 }), mele: fitPins };
function at(lat, lon) { const [x, y] = toXY(lat, lon); return { x, y }; }
function fitPins() {
  const pts = trips.map(spot).filter(Boolean).map(s => toXY(s.lat, s.lon));
  if (!pts.length) return VIEWS.lume();
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), s = size();
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.min(W, Math.max(2600, (x1 - x0) * 1.35, (y1 - y0) * 1.5 * s.w / s.h)) };
}

function paint() {
  const by = visited(trips);
  for (const p of svg.firstElementChild.children) p.classList.toggle('on', !!by[p.dataset.c]);
  // Pins on the very same spot step aside a little, so each can be tapped.
  const taken = {};
  pins.innerHTML = trips.map(t => {
    const s = spot(t);
    if (!s) return '';
    let [x, y] = toXY(s.lat, s.lon);
    const key = `${Math.round(x / 8)},${Math.round(y / 8)}`, n = taken[key] = (taken[key] ?? -1) + 1;
    if (n) { x += Math.cos(n * 2.4) * 22 * Math.sqrt(n); y += Math.sin(n * 2.4) * 22 * Math.sqrt(n); }
    return `<g class="map-pin ${t.id === moving ? 'moving' : ''}" data-id="${esc(t.id)}" data-x="${x.toFixed(1)}" data-y="${y.toFixed(1)}" role="button" tabindex="0" aria-label="${esc(t.dest)}">
      <circle class="hit" cy="-13" r="17"/><path d="M0 0C-3-6-9-10-9-17a9 9 0 0 1 18 0c0 7-6 11-9 17z"/><circle class="eye" cy="-17" r="3.4"/></g>`;
  }).join('');
}

/** Puts the map in the page that was just rendered. */
export async function mapAfter(root, list) {
  const here = root.querySelector('[data-map]');
  if (!here) return;
  trips = list;
  if (!svg) {
    try { const { SHAPES } = await import('../data/world.js'); if (!svg) build(SHAPES); }
    catch { here.innerHTML = '<p class="muted small">Harta nu s-a putut încărca. Verifică internetul și deschide din nou pagina.</p>'; return; }
    if (!here.isConnected) return;   // she already moved on, or the page was drawn again
  }
  box = here;
  box.replaceChildren(svg);
  paint();
  if (!cam) cam = fitPins();
  look();
  seen.disconnect(); seen.observe(box);
}
const seen = new ResizeObserver(() => { if (box?.isConnected && cam) look(); });

/* ---------- Fingers and mouse ---------- */
function gestures() {
  const down = new Map();
  let last = null;
  const mid = () => { const p = [...down.values()]; return { x: p.reduce((n, q) => n + q.x, 0) / p.length, y: p.reduce((n, q) => n + q.y, 0) / p.length, d: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 }; };
  svg.addEventListener('pointerdown', e => {
    if (!down.size) dragged = false;
    cancelAnimationFrame(flying);
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    last = mid(); last.sum = 0;
  });
  // On window, so a drag that leaves the map keeps working without stealing the tap from the country under it.
  window.addEventListener('pointermove', e => {
    if (!down.has(e.pointerId)) return;
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const now = mid(), sum = (last.sum || 0) + Math.hypot(now.x - last.x, now.y - last.y) + Math.abs(now.d - last.d);
    if (sum > 8) dragged = true;
    if (dragged) {
      const u = unit();
      cam.x -= (now.x - last.x) * u; cam.y -= (now.y - last.y) * u;
      if (now.d && last.d) zoomAt(last.d / now.d, now.x, now.y); else look();
    }
    last = { ...now, sum };
  });
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, e => {
    if (!down.delete(e.pointerId)) return;
    if (down.size) { last = mid(); last.sum = 99; }
  });
  svg.addEventListener('wheel', e => { if (!e.ctrlKey && cam.w >= W && e.deltaY > 0) return; e.preventDefault(); zoomAt(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .005), e.clientX, e.clientY); }, { passive: false });
  svg.addEventListener('keydown', e => { const p = e.target.closest('.map-pin'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); placeSheet(p.dataset.id); } });
}
/** Zoom keeping the point under the fingers in place. */
function zoomAt(k, cx, cy) {
  const r = box.getBoundingClientRect(), before = unit(), w = Math.max(260, Math.min(W, cam.w * k)), after = w / size().w;
  cam.x += (cx - r.left - r.width / 2) * (before - after);
  cam.y += (cy - r.top - r.height / 2) * (before - after);
  cam.w = w;
  look();
}

/* ---------- Sheets ---------- */
const whenText = t => t.start ? `${t.start.slice(0, 4)}` : t.year ? String(t.year) : '';
function placeSheet(id) {
  const t = state.trips.find(x => x.id === id);
  if (!t) return;
  const url = t.image && imageUrl(t.image), y = whenText(t);
  openSheet(`
    ${url ? `<div class="recipe-photo" style="background-image:url(${url})"></div>` : ''}
    <h2 style="margin-bottom:4px">${esc(t.dest)}</h2>
    <p class="muted" style="margin-bottom:16px">${[nameOf(spot(t)?.c), y].filter(Boolean).map(esc).join(' · ')}</p>
    <div class="stack">
      <button class="btn block" data-act="tr-edit" data-id="${esc(t.id)}">Editează</button>
      <button class="btn soft block" data-act="map-move">Mută pin-ul</button>
      <button class="btn danger block" data-act="map-del">Șterge locul</button>
    </div>`, {
    'map-move': () => { moving = t.id; closeSheet(); update(() => {}); },
    'map-del': () => { remove('Loc șters', s => { s.trips = s.trips.filter(x => x.id !== t.id); }); closeSheet(); },
  });
}

function countrySheet(c, pin) {
  const here = (visited(trips)[c] || []);
  openSheet(`
    <h2>${esc(nameOf(c))}</h2>
    ${here.length ? `<div class="list" style="margin-bottom:16px">${here.map(t => `<button class="item map-lost" data-act="map-open" data-id="${esc(t.id)}"><span class="txt">${esc(t.dest)}${whenText(t) ? `<span class="meta">${whenText(t)}</span>` : ''}</span><span class="chev">${icon.right}</span></button>`).join('')}</div>` : ''}
    <form data-submit="map-add" class="stack">
      <label class="field"><span>${here.length ? 'Alt loc de aici' : 'Unde ai fost aici'} (opțional)</span>
        <input class="input" name="dest" maxlength="50" placeholder="Orașul sau locul" autocomplete="off"></label>
      <label class="field"><span>Anul (opțional)</span>
        <input class="input" name="year" inputmode="numeric" maxlength="4" placeholder="ex. 2024" autocomplete="off"></label>
      <button class="btn block">Am fost aici</button>
    </form>`, {
    'map-open': el => placeSheet(el.dataset.id),
    'map-add': form => {
      const f = formData(form), dest = f.dest.trim(), year = +f.year || 0;
      if (f.year.trim() && !(year >= 1900 && year <= new Date().getFullYear())) { toast('Verifică anul'); return; }
      // A known place goes to its real spot; anything else stays where she tapped.
      const known = dest && guess(dest, c);
      update(s => s.trips.push({ id: uid(), dest: dest || nameOf(c), from: '', start: '', end: '', time: '', by: 'avion', seat: '', budget: 0, image: '', been: true, year, country: c, pin: dest && !known ? pin : null, deposits: [], createdAt: Date.now() }));
      closeSheet();
      toast('Pin pus pe hartă');
    },
  });
}

/** The country under the finger. Small islands are hard to hit, so in the sea the closest one within a fingertip counts. */
function countryAt(el, x, y) {
  if (el.dataset?.c) return el.dataset.c;
  let best = '', far = 20 * unit();
  for (const [c, [, lat, lon]] of Object.entries(COUNTRIES)) {
    const [cx, cy] = toXY(lat, lon), d = Math.hypot(cx - x, cy - y);
    if (d < far) { far = d; best = c; }
  }
  return best;
}

export const mapActions = {
  'map-tap': (el, ev) => {
    if (dragged) return;
    const pin = ev.target.closest('.map-pin');
    if (pin && !moving) { placeSheet(pin.dataset.id); return; }
    const r = box.getBoundingClientRect(), u = unit();
    const x = cam.x + (ev.clientX - r.left - r.width / 2) * u, y = cam.y + (ev.clientY - r.top - r.height / 2) * u;
    // While moving, a pin may cover the spot: look at the land below it.
    const land = pin ? document.elementsFromPoint(ev.clientX, ev.clientY).find(e => e.dataset?.c) || el : ev.target;
    const c = countryAt(land, x, y);
    if (!c || !COUNTRIES[c]) { toast('Aici e apă. Apasă pe o țară.'); return; }
    const at = toLatLon(x, y).map(n => +n.toFixed(2));
    if (!moving) { countrySheet(c, at); return; }
    const id = moving;
    moving = null;
    update(s => { const t = s.trips.find(q => q.id === id); if (t) { t.country = c; t.pin = at; } });
    toast('Pin mutat');
  },
  'map-move-stop': () => { moving = null; update(() => {}); },
  'map-fit': el => fly(VIEWS[el.dataset.v]()),
  'map-zoom': el => fly({ ...cam, w: Math.max(260, Math.min(W, cam.w * +el.dataset.z)) }),
  'map-go': el => {
    const c = el.dataset.c, [, lat, lon] = COUNTRIES[c], b = svg.querySelector(`path[data-c="${c}"]`)?.getBBox();
    fly({ ...at(lat, lon), w: Math.max(900, Math.min(9000, (b ? Math.max(b.width, b.height) : 0) * 1.8)) });
    box.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
  },
};
