// Vision › Anul: how 2027 should feel, the wheel of life once a month, the collage, a letter to open later.
import { state, update } from '../store.js';
import { remove } from '../undo.js';
import { esc, uid, today, addDays, daysBetween, shortDate, MONTHS, openSheet, closeSheet, formData, toast } from '../ui.js';
import { AREAS, areaColor } from '../areas.js';
import { imageUrl } from '../images.js';
import { makeCollage, saveImage, SIZES } from '../collage.js';
import { PARTS, monthSummary } from '../summary.js';

const YEAR = 2027;
const monthKey = (d = today()) => d.slice(0, 7);
const monthName = k => MONTHS[+k.slice(5, 7) - 1];
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const zile = n => n === 1 ? 'o zi' : `${n} ${n % 100 > 0 && n % 100 < 20 ? 'zile' : 'de zile'}`;

/* ---------- How 2027 feels ---------- */
const SUGGEST = ['Liniștit', 'Curajos', 'Ușor', 'Luminos', 'Liber', 'Cald', 'Împlinit', 'Echilibrat', 'Jucăuș', 'Blând cu mine'];
function feelCard() {
  const ws = state.feelWords;
  return `
    <section class="feel-card">
      <div class="card-title">Cum se simte ${YEAR}</div>
      ${ws.length ? `<p class="feel-words">${ws.map(w => `<span>${esc(w.text)}</span>`).join('<i aria-hidden="true"> · </i>')}</p>
        <button class="link-btn" data-act="feel-edit">Schimbă cuvintele</button>`
      : `<p class="feel-empty">Alege trei cuvinte pentru cum vrei să se simtă anul.</p>
        <button class="btn small" data-act="feel-edit">Alege cuvintele</button>`}
    </section>`;
}
function feelBody() {
  const ws = state.feelWords, have = new Set(ws.map(w => w.text.toLowerCase()));
  return `
    <h2 id="sheet-title">Cum se simte ${YEAR}</h2>
    <p class="muted small" style="margin:-6px 0 12px">Cuvinte, nu obiective. Până la șase.</p>
    <div class="chips wrap">${ws.map(w => `<button class="chip on" data-act="feel-del" data-id="${w.id}" aria-label="Scoate cuvântul ${esc(w.text)}">${esc(w.text)} ×</button>`).join('') || '<span class="muted small">Niciun cuvânt încă.</span>'}</div>
    ${ws.length < 6 ? `<form class="add-row" data-submit="feel-add" style="margin-top:14px">
      <input name="text" placeholder="Un cuvânt al tău" maxlength="24" autocomplete="off" aria-label="Cuvânt nou">
      <button aria-label="Adaugă cuvântul">＋</button></form>
      <div class="group-label" style="margin-top:14px">Idei</div>
      <div class="chips wrap">${SUGGEST.filter(s => !have.has(s.toLowerCase())).map(s => `<button class="chip" data-act="feel-pick" data-w="${s}">${s}</button>`).join('')}</div>` : ''}
    <button class="btn block" style="margin-top:18px" data-act="close-sheet">Gata</button>`;
}
function feelSheet() {
  const refresh = f => { const b = document.getElementById('feel-body'); if (b) { b.innerHTML = feelBody(); if (f) b.querySelector('.add-row input')?.focus(); } };
  const add = text => {
    text = text.trim().slice(0, 24);
    if (!text || state.feelWords.length >= 6 || state.feelWords.some(w => w.text.toLowerCase() === text.toLowerCase())) return;
    update(s => s.feelWords.push({ id: uid(), text }));
  };
  openSheet(`<div id="feel-body">${feelBody()}</div>`, {
    'feel-add': form => { add(formData(form).text); refresh(true); },
    'feel-pick': el => { add(el.dataset.w); refresh(); },
    'feel-del': el => { remove('Cuvânt șters', s => { s.feelWords = s.feelWords.filter(w => w.id !== el.dataset.id); }, () => refresh()); refresh(); },
  });
}

/* ---------- Wheel of life ---------- */
const rated = () => Object.keys(state.lifeWheel).filter(k => Object.keys(state.lifeWheel[k] || {}).length).sort();
function wheelSvg(cur, prev) {
  const C = 150, R = 128, rad = a => a * Math.PI / 180;
  const pt = (r, a) => `${(C + r * Math.cos(rad(a))).toFixed(1)} ${(C + r * Math.sin(rad(a))).toFixed(1)}`;
  const wedge = (i, v) => { const r = R * v / 10, a0 = -90 + i * 45 + 1.5, a1 = -90 + (i + 1) * 45 - 1.5; return `M${C} ${C} L${pt(r, a0)} A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${pt(r, a1)} Z`; };
  return `<svg class="life-wheel" viewBox="0 0 300 300" aria-hidden="true">
    ${[2, 4, 6, 8, 10].map(k => `<circle cx="${C}" cy="${C}" r="${R * k / 10}" fill="none" stroke="rgba(160,120,150,.18)"/>`).join('')}
    <g class="wedges">${AREAS.map((a, i) => cur?.[a] ? `<path d="${wedge(i, cur[a])}" fill="${areaColor(a)}" fill-opacity=".8"/>` : '').join('')}</g>
    ${AREAS.map((a, i) => prev?.[a] ? `<path d="${wedge(i, prev[a])}" fill="none" stroke="#4a4250" stroke-width="1.5" stroke-dasharray="4 4" stroke-opacity=".7"/>` : '').join('')}
  </svg>`;
}
function wheelCard() {
  const ks = rated(), now = monthKey();
  const curK = state.lifeWheel[now] ? now : null;
  const shownK = curK || ks.at(-1) || null;
  const prevK = shownK ? ks.filter(k => k < shownK).at(-1) || null : null;
  const cur = shownK && state.lifeWheel[shownK], prev = prevK && state.lifeWheel[prevK];
  if (!shownK) return `
    <section class="glass card wheel-card">
      <div class="card-title">Roata vieții</div>
      <p class="feel-empty" style="margin-top:8px">Cum stai acum, pe fiecare arie, de la 1 la 10?</p>
      <p class="muted small">E părerea ta, nu un calcul. O dată pe lună e destul, ca să vezi cum se schimbă.</p>
      <button class="btn accent block" style="margin-top:12px" data-act="wheel-rate">Notează luna asta</button>
    </section>`;
  return `
    <section class="glass card wheel-card">
      <div class="row"><div class="card-title">Roata vieții · ${monthName(shownK)}</div></div>
      ${wheelSvg(cur, prev)}
      <p class="muted small wheel-key">${prev ? `Linia punctată: ${monthName(prevK)}.` : 'Luna viitoare o vei vedea comparată cu asta.'}</p>
      <div class="wl">${AREAS.map(a => {
        const v = cur[a], p = prev?.[a], d = v && p ? v - p : null;
        return `<div class="wl-row"><i style="background:${areaColor(a)}" aria-hidden="true"></i><span>${a}</span><b>${v || '–'}</b>${d === null ? '' : `<em class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}" aria-label="${d === 0 ? 'la fel ca luna trecută' : `${d > 0 ? 'cu' : 'cu'} ${Math.abs(d)} ${d > 0 ? 'mai mult' : 'mai puțin'} decât luna trecută`}">${d > 0 ? '+' + d : d < 0 ? '−' + -d : '='}</em>`}</div>`;
      }).join('')}</div>
      <button class="btn ${curK ? 'soft' : 'accent'} block" style="margin-top:14px" data-act="wheel-rate">${curK ? `Schimbă notele din ${monthName(now)}` : `Cum stai în ${monthName(now)}?`}</button>
    </section>`;
}
function rateSheet() {
  const now = monthKey(), base = state.lifeWheel[now] || state.lifeWheel[rated().at(-1)] || {};
  openSheet(`
    <h2>Roata vieții · ${monthName(now)}</h2>
    <p class="muted small" style="margin:-6px 0 12px">Cum stai acum, de la 1 la 10. Fără răspunsuri greșite.</p>
    <form data-submit="wheel-save" class="rate-form">
      ${AREAS.map((a, i) => `<label class="rate-row"><span><i style="background:${areaColor(a)}" aria-hidden="true"></i>${a}</span>
        <input type="range" name="a${i}" min="1" max="10" step="1" value="${base[a] || 5}" data-input="wheel-val" aria-label="${a}">
        <output>${base[a] || 5}</output></label>`).join('')}
      <button class="btn block">Salvează</button>
    </form>`, {
    'wheel-val': el => { el.nextElementSibling.textContent = el.value; },
    'wheel-save': form => {
      const f = formData(form);
      update(s => { s.lifeWheel[now] = Object.fromEntries(AREAS.map((a, i) => [a, Math.min(10, Math.max(1, +f['a' + i] || 5))])); });
      closeSheet();
      toast('Notat. Ne vedem luna viitoare.');
    },
  });
}

/* ---------- Collage ---------- */
let skip = new Set();   // areas left out of the collage this time
const boardCards = () => state.vision.cards.filter(c => c.year === YEAR).sort((a, b) => a.order - b.order);
function groups() {
  const out = new Map();
  for (const c of boardCards()) {
    const a = AREAS.includes(c.category) ? c.category : (c.category || 'Altele');
    if (!out.has(a)) out.set(a, []);
    out.get(a).push(c);
  }
  const rank = a => (AREAS.includes(a) ? AREAS.indexOf(a) : 99);
  return [...out].sort((x, y) => rank(x[0]) - rank(y[0]));
}
function collageCard() {
  const gs = groups();
  if (!gs.length) return `
    <section class="glass card collage-card">
      <div class="card-title">Colaj pentru wallpaper</div>
      <p class="muted small" style="margin-top:8px">Pune câteva carduri pe board și aici le aranjez pe categorii, ca imagine pentru telefon și laptop.</p>
      <a class="btn soft block" style="margin-top:12px" href="#/vision">Mergi la board</a>
    </section>`;
  const on = gs.filter(([a]) => !skip.has(a));
  return `
    <section class="glass card collage-card">
      <div class="card-title">Colaj pentru wallpaper</div>
      <div class="chips wrap" style="margin-top:10px">${gs.map(([a, cs]) => `<button class="chip ${skip.has(a) ? '' : 'on'}" data-act="collage-area" data-a="${esc(a)}" aria-pressed="${!skip.has(a)}">${esc(a)} · ${cs.length}</button>`).join('')}</div>
      <div class="collage-preview" aria-hidden="true">${on.flatMap(([, cs]) => cs).slice(0, 12).map(c => {
        const img = imageUrl(c.image);
        return `<span class="${img ? '' : 'g' + (c.order % 5)}" ${img ? `style="background-image:url(${img})"` : ''}></span>`;
      }).join('')}</div>
      <div class="grid-2">
        <button class="btn" data-act="collage-make" data-k="phone" ${on.length ? '' : 'disabled'}>Pentru telefon</button>
        <button class="btn soft" data-act="collage-make" data-k="laptop" ${on.length ? '' : 'disabled'}>Pentru laptop</button>
      </div>
      <p class="muted small" style="margin-top:10px">Pe telefon se deschide meniul de partajare: alege „Salvează imaginea”, apoi pune-o ca wallpaper din Poze.</p>
    </section>`;
}
let making = false;
async function makeAndSave(el, kind) {
  if (making) return;
  making = true;
  const label = el.textContent;
  el.disabled = true; el.textContent = 'Pregătesc imaginea…';
  try {
    const gs = groups().filter(([a]) => !skip.has(a));
    const blob = await makeCollage(kind, gs, state.feelWords.map(w => w.text), YEAR);
    const name = `vision-${YEAR}-${SIZES[kind].name}.png`;
    const how = await saveImage(blob, name);
    if (how === 'downloaded') toast('Imaginea s-a descărcat');
    if (how === 'fallback') showImage(blob);
  } catch (e) { console.warn(e); toast('Nu am putut face imaginea. Încearcă din nou.'); }
  finally { making = false; if (el.isConnected) { el.disabled = false; el.textContent = label; } }
}
function showImage(blob) {
  const url = URL.createObjectURL(blob);
  openSheet(`<h2>Wallpaperul tău</h2>
    <p class="muted small" style="margin:-6px 0 12px">Ține apăsat pe imagine și alege „Salvează în Poze”.</p>
    <img src="${url}" alt="Colajul vision board ${YEAR}" style="width:100%;border-radius:18px">`);
}

/* ---------- Letter to myself ---------- */
export const readyLetters = () => state.letters.filter(l => !l.opened && l.openOn <= today());
function letterCard() {
  const t = today(), ls = [...state.letters].sort((a, b) => a.openOn.localeCompare(b.openOn));
  const ready = ls.filter(l => !l.opened && l.openOn <= t), sealed = ls.filter(l => !l.opened && l.openOn > t), open = ls.filter(l => l.opened);
  return `
    <section class="glass card letter-card">
      <div class="card-title">Scrisoare către mine</div>
      ${!ls.length ? `<p class="muted small" style="margin-top:8px">Scrie-i acum celei care vei fi la final de an. Rămâne sigilată până în ziua pe care o alegi.</p>` : ''}
      <div class="list" style="margin-top:10px">
        ${ready.map(l => `<button class="item letter ready" data-act="letter-open" data-id="${l.id}"><span class="env" aria-hidden="true"></span><span class="txt">A sosit ziua. Deschide scrisoarea<div class="meta">scrisă pe ${shortDate(l.written)}</div></span></button>`).join('')}
        ${sealed.map(l => `<div class="item letter"><span class="env sealed" aria-hidden="true"></span><span class="txt">Sigilată până pe ${shortDate(l.openOn)}${l.openOn.slice(0, 4) !== t.slice(0, 4) ? ' ' + l.openOn.slice(0, 4) : ''}<div class="meta">mai sunt ${zile(daysBetween(t, l.openOn))} · scrisă pe ${shortDate(l.written)}</div></span>
          <button class="del" data-act="letter-del" data-id="${l.id}" aria-label="Șterge scrisoarea sigilată">×</button></div>`).join('')}
        ${open.map(l => `<button class="item letter" data-act="letter-open" data-id="${l.id}"><span class="env opened" aria-hidden="true"></span><span class="txt">Deschisă pe ${shortDate(l.opened)}<div class="meta">scrisă pe ${shortDate(l.written)}</div></span></button>`).join('')}
      </div>
      <button class="btn ${ls.length ? 'soft' : 'accent'} block" style="margin-top:12px" data-act="letter-new">Scrie o scrisoare</button>
    </section>`;
}
function letterSheet() {
  const t = today(), def = t < `${YEAR}-12-31` ? `${YEAR}-12-31` : addDays(t, 365);
  openSheet(`
    <h2>Scrisoare către mine</h2>
    <form data-submit="letter-save">
      <label class="field"><span>Dragă eu din viitor,</span>
        <textarea class="textarea letter-text" name="text" required maxlength="6000" placeholder="Ce speri să fi trăit? Ce vrei să-ți amintești?"></textarea></label>
      <label class="field"><span>Se deschide pe</span>
        <input class="input" type="date" name="openOn" min="${addDays(t, 1)}" value="${def}" required></label>
      <p class="muted small">După ce o sigilezi, nu o mai vezi în aplicație până atunci. E ascunsă doar aici: ajunge totuși în copia de siguranță și în contul tău online, ca restul datelor.</p>
      <button class="btn accent block">Sigilează scrisoarea</button>
    </form>`, {
    'letter-save': form => {
      const f = formData(form), text = f.text.trim();
      if (!text) return;
      if (!f.openOn || f.openOn <= t) { toast('Alege o zi din viitor'); return; }
      update(s => s.letters.push({ id: uid(), text, written: t, openOn: f.openOn, opened: '' }));
      closeSheet();
      toast(`Sigilată până pe ${shortDate(f.openOn)}`);
    },
  });
}
function readLetter(id) {
  const l = state.letters.find(x => x.id === id);
  if (!l || l.openOn > today()) return;
  if (!l.opened) update(s => { s.letters.find(x => x.id === id).opened = today(); });
  openSheet(`
    <h2>De la tine</h2>
    <p class="muted small" style="margin:-6px 0 14px">Scrisă pe ${shortDate(l.written)} ${l.written.slice(0, 4)}</p>
    <div class="letter-read">${esc(l.text).replace(/\n/g, '<br>')}</div>`);
}

/* ---------- Monthly review: a summary to paste into Claude ---------- */
// In the first week of a month the review is about the month that just ended.
const reviewMonth = () => { const t = today(); return +t.slice(8) <= 7 ? addDays(t.slice(0, 8) + '01', -1).slice(0, 7) : t.slice(0, 7); };
function monthCard() {
  return `
    <section class="glass card month-card">
      <div class="card-title">Review-ul lunii</div>
      <p class="muted small" style="margin:6px 0 12px">Copiezi rezumatul lunii ${monthName(reviewMonth())} și îl lipești într-o discuție cu Claude.</p>
      <button class="btn block" data-act="month-review">Copiază rezumatul pentru Claude</button>
    </section>`;
}
function monthSheet() {
  const mk = reviewMonth(), parts = new Set(PARTS.filter(p => p[2]).map(p => p[0]));
  const preview = () => { const el = document.getElementById('month-text'); if (el) el.value = monthSummary(mk, parts); };
  openSheet(`
    <h2>Review-ul lunii ${monthName(mk)}</h2>
    <p class="muted small" style="margin:-6px 0 10px">Alege ce intră în rezumat.</p>
    <div class="chips wrap">${PARTS.map(([k, label, on]) => `<label class="chip pick"><input type="checkbox" class="sr-only" data-change="month-part" value="${k}" ${on ? 'checked' : ''}>${label}</label>`).join('')}</div>
    <textarea class="textarea month-text" id="month-text" readonly aria-label="Textul care se copiază">${esc(monthSummary(mk, parts))}</textarea>
    <button class="btn accent block" data-act="month-copy" style="margin-top:12px">Copiază</button>`, {
    'month-part': el => { el.checked ? parts.add(el.value) : parts.delete(el.value); preview(); },
    'month-copy': async () => {
      const ta = document.getElementById('month-text');
      try { await navigator.clipboard.writeText(ta.value); toast('Copiat. Lipește-l în Claude.'); }
      catch { ta.focus(); ta.select(); toast('Selectat. Apasă Copiază din meniu.'); }
    },
  });
}

export function render() {
  return `${feelCard()}${wheelCard()}${monthCard()}${collageCard()}${letterCard()}`;
}

export const actions = {
  'feel-edit': () => feelSheet(),
  'wheel-rate': () => rateSheet(),
  'month-review': () => monthSheet(),
  'collage-area': el => { const a = el.dataset.a; skip.has(a) ? skip.delete(a) : skip.add(a); update(() => {}); },
  'collage-make': el => makeAndSave(el, el.dataset.k),
  'letter-new': () => letterSheet(),
  'letter-open': el => readLetter(el.dataset.id),
  'letter-del': el => { if (confirm('Ștergi scrisoarea sigilată? Nu o vei mai putea citi.')) remove('Scrisoare ștearsă', s => { s.letters = s.letters.filter(l => l.id !== el.dataset.id); }); },
};
