// Călătorii: the next departure as a ticket, and every trip with what was set aside for it.
// Money set aside is a list of deposits, so adding on the phone and on the laptop both count after a sync.
import { state, update } from '../store.js';
import { remove } from '../undo.js';
import { esc, uid, today, addDays, daysBetween, shortDate, zile, openSheet, closeSheet, formData, toast, icon } from '../ui.js';
import { imageUrl } from '../images.js';
import { photoField } from '../photo.js';
import { lei, num } from './money.js';

const BY = {
  avion: ['Avion', '<path d="M10.5 20.5 12 14l-6.5 3-1.5-1 6-6-5-6 2-.5 7 4 3.5-3.2c1-.9 2.7-1 3.2-.5s.4 2.2-.5 3.2L17 10.5l4 7-.5 2-6-5z" transform="rotate(8 12 12)"/>'],
  tren: ['Tren', '<rect x="6" y="3.5" width="12" height="13" rx="3"/><path d="M6 10.5h12M9.5 13.5h.01M14.5 13.5h.01M8.5 16.5 6 20.5M15.5 16.5l2.5 4"/>'],
  masina: ['Mașină', '<path d="M4 16.5v-4l2-5.5a2 2 0 0 1 1.9-1.5h8.2A2 2 0 0 1 18 7l2 5.5v4zM4 12.5h16M6 16.5v2M18 16.5v2M7.5 14.5h.01M16.5 14.5h.01"/>'],
  autocar: ['Autocar', '<rect x="5" y="4" width="14" height="13.5" rx="2.5"/><path d="M5 11.5h14M8 14.5h.01M16 14.5h.01M7.5 17.5v2M16.5 17.5v2"/>'],
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${(BY[k] || BY.avion)[1]}</svg>`;

const endOf = t => t.end || t.start;
const isPast = (t, d = today()) => !!t.start && endOf(t) < d;
const look = t => 'g' + [...t.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 5;
export const savedFor = t => (t.deposits || []).reduce((n, x) => n + x.amount, 0);
/** Coming trips first by date, then the ones without a date. */
const coming = () => state.trips.filter(t => !isPast(t)).sort((a, b) => (a.start || '9').localeCompare(b.start || '9') || a.createdAt - b.createdAt);
const past = () => state.trips.filter(t => isPast(t)).sort((a, b) => b.start.localeCompare(a.start));

function when(t, d = today()) {
  if (!t.start) return 'Într-o zi';
  if (isPast(t, d)) return `${shortDate(t.start)} ${t.start.slice(0, 4)}`;
  const n = daysBetween(d, t.start);
  if (n > 1) return `Peste ${zile(n)}`;
  if (n === 1) return 'Pleci mâine';
  if (n === 0) return 'Pleci azi';
  return `Ziua ${1 - n} din ${daysBetween(t.start, endOf(t)) + 1}`;
}
const dates = t => !t.start ? 'fără dată încă' : t.end && t.end !== t.start ? `${shortDate(t.start)} – ${shortDate(t.end)}` : shortDate(t.start);
const pctOf = t => t.budget ? Math.min(100, Math.max(0, Math.round(savedFor(t) / t.budget * 100))) : 0;

/** For the home page: a departure in the next two weeks, or the trip she is on. */
export function tripCard() {
  const t = coming()[0];
  if (!t?.start || t.start > addDays(today(), 14)) return '';
  return `
        <a class="glass card row" href="#/calatorii">
          <span class="trip-dot">${svg(t.by)}</span>
          <span style="flex:1;min-width:0;overflow-wrap:anywhere"><span class="card-title">Călătorie</span><br>
            <b style="font-weight:500">${esc(t.dest)}</b><br><span class="muted small">${when(t)} · ${dates(t)}</span></span>
          <span class="chev">${icon.right}</span>
        </a>`;
}

function ticket(t) {
  const cell = (label, value) => value ? `<div><span>${label}</span><b>${value}</b></div>` : '';
  return `
    <section class="ticket-wrap" aria-label="Următoarea plecare">
      <div class="ticket">
        <div class="ticket-top">
          <div class="row"><span class="card-title">Următoarea plecare</span><span class="spacer"></span><b class="ticket-when">${when(t)}</b></div>
          <div class="ticket-route ${Math.max(t.dest.length, t.from.length) > 13 ? 'long' : ''}">
            <span><span>De la</span><b>${esc(t.from || 'Acasă')}</b></span>
            <span class="ticket-line">${svg(t.by)}</span>
            <span><span>Spre</span><b>${esc(t.dest)}</b></span>
          </div>
        </div>
        <div class="ticket-info">
          ${cell('Data', dates(t))}${cell('Ora plecării', esc(t.time || ''))}${cell('Loc sau rezervare', esc(t.seat || ''))}
          ${cell('Buget', t.budget ? `${pctOf(t)}% din ${lei(t.budget)}` : '')}
        </div>
      </div>
    </section>`;
}

let moved = null;   // { id, from }: the savings bar slides from its old value
function card(t) {
  const saved = Math.round(savedFor(t)), pct = pctOf(t), left = t.budget - saved, old = isPast(t);
  return `
    <section class="glass project trip">
      <button class="project-open" data-act="tr-edit" data-id="${t.id}">
        <span class="project-img ${t.image ? '' : look(t)}" ${t.image ? `style="background-image:url(${imageUrl(t.image)})"` : ''}><span class="badge">${when(t)}</span></span>
        <span class="project-txt"><b>${esc(t.dest)}</b><span class="muted">${dates(t)}</span></span>
        <span class="sr-only">Editează</span>
      </button>
      <div class="project-foot">
        ${t.budget && (saved || !old) ? `
          <div class="row small"><span>${saved ? `${lei(saved)} din ${lei(t.budget)}` : `Buget: ${lei(t.budget)}`}</span><span class="spacer"></span><b>${pct}%</b></div>
          <div class="progress slide" aria-hidden="true"><i data-bar="${t.id}" style="transform:translateX(${pct - 100}%)"></i></div>
          ${old ? '' : `<p class="muted small">${left > 0 ? `Mai sunt ${lei(left)} de strâns.` : 'Bugetul e strâns. Poftă de drum!'}</p>`}` : ''}
        ${old ? '' : t.budget ? `<button class="btn ${left > 0 ? '' : 'soft'} block" data-act="tr-save-money" data-id="${t.id}" aria-label="Pune bani deoparte pentru ${esc(t.dest)}">Pune bani deoparte</button>`
          : `<button class="btn soft block" data-act="tr-edit" data-id="${t.id}">Adaugă un buget</button>`}
      </div>
    </section>`;
}

function render() {
  const next = coming(), old = past(), first = next[0]?.start ? next[0] : null;
  const head = `
    <header class="topbar">
      <div><h1 class="page-title">Călătorii</h1><p class="page-sub">Unde mergi și unde visezi să ajungi</p></div>
      <button class="icon-btn" data-act="tr-new" aria-label="Călătorie nouă">${icon.plus}</button>
    </header>`;
  if (!state.trips.length) return `${head}
    <section class="glass card empty-hero">
      <p class="lead">Unde ai vrea să ajungi?</p>
      <p class="muted small">Merge și fără dată. Pui o poză, un buget și strângi câte puțin.</p>
      <button class="btn accent block" data-act="tr-new">Adaugă prima călătorie</button>
    </section>`;
  return `${head}
    ${first ? ticket(first) : ''}
    ${next.length ? `<div class="ch-list trips">${next.map(card).join('')}</div>` : ''}
    ${old.length ? `<h2 class="group-label">Amintiri</h2><div class="ch-list trips">${old.map(card).join('')}</div>` : ''}`;
}

/* ---------- Sheets ---------- */
function sheet(t) {
  const isNew = !t;
  t = t || { dest: '', from: '', start: '', end: '', time: '', by: 'avion', seat: '', budget: 0, image: '' };
  const photo = photoField(t.image);
  openSheet(`
    <h2>${isNew ? 'Călătorie nouă' : 'Editează călătoria'}</h2>
    <form data-submit="tr-save">
      ${photo.html}
      <label class="field"><span>Unde mergi</span>
        <input class="input" name="dest" required maxlength="50" value="${esc(t.dest)}" placeholder="ex. Milano" autocomplete="off"></label>
      <div class="grid-2">
        <label class="field"><span>Plecare (opțional)</span><input class="input" name="start" type="date" value="${t.start}"></label>
        <label class="field"><span>Întoarcere</span><input class="input" name="end" type="date" value="${t.end}"></label>
      </div>
      <label class="field"><span>Buget în lei (opțional)</span>
        <input class="input" name="budget" inputmode="decimal" maxlength="10" value="${t.budget || ''}" placeholder="ex. 3000" autocomplete="off"></label>
      <fieldset class="field plain"><legend>Cu ce mergi</legend>
        <div class="chips wrap">${Object.entries(BY).map(([k, [label]]) => `<label class="chip pick"><input class="sr-only" type="radio" name="by" value="${k}" ${k === t.by ? 'checked' : ''}>${label}</label>`).join('')}</div></fieldset>
      <div class="grid-2">
        <label class="field"><span>De la</span><input class="input" name="from" maxlength="40" value="${esc(t.from)}" placeholder="ex. București" autocomplete="off"></label>
        <label class="field"><span>Ora plecării</span><input class="input" name="time" type="time" value="${esc(t.time)}"></label>
      </div>
      <label class="field"><span>Loc sau rezervare (opțional)</span>
        <input class="input" name="seat" maxlength="40" value="${esc(t.seat)}" placeholder="ex. 14A" autocomplete="off"></label>
      <button class="btn block">${isNew ? 'Adaugă călătoria' : 'Salvează'}</button>
      ${isNew ? '' : '<button type="button" class="btn danger block" data-act="tr-delete">Șterge călătoria</button>'}
    </form>`, {
    ...photo.actions,
    'tr-save': async form => {
      const f = formData(form), btn = form.querySelector('.btn.block');
      const data = { dest: f.dest.trim(), from: f.from.trim(), start: f.start, end: f.start ? f.end : '', time: f.time, by: f.by || 'avion', seat: f.seat.trim(), budget: Math.max(0, num(f.budget) || 0) };
      if (!data.dest || btn.disabled) return;
      if (!f.start && f.end) { toast('Pune și data plecării'); return; }
      if (data.end && data.end < data.start) { toast('Întoarcerea e înainte de plecare. Verifică datele.'); return; }
      btn.disabled = true;
      try { data.image = await photo.save(); } catch { btn.disabled = false; toast('Nu am putut salva poza'); return; }
      update(s => {
        const cur = s.trips.find(x => x.id === t.id);
        if (cur) Object.assign(cur, data); else if (isNew) s.trips.push({ id: uid(), ...data, deposits: [], createdAt: Date.now() });
      });
      closeSheet();
    },
    'tr-delete': () => {
      remove('Călătorie ștearsă', s => { s.trips = s.trips.filter(x => x.id !== t.id); });
      closeSheet();
    },
  });
}

function moneySheet(id) {
  const t = state.trips.find(x => x.id === id), list = [...(t.deposits || [])].reverse();
  const add = amount => {
    moved = { id, from: pctOf(t) };
    update(s => { (s.trips.find(x => x.id === id).deposits ||= []).push({ id: uid(), date: today(), amount }); });
    closeSheet();
    toast(pctOf(state.trips.find(x => x.id === id)) >= 100 ? 'Ai strâns tot bugetul. Felicitări!' : `${lei(amount)} puși deoparte`);
  };
  openSheet(`
    <h2>Bani pentru ${esc(t.dest)}</h2>
    <p class="muted small" style="margin-bottom:12px">${lei(savedFor(t))} din ${lei(t.budget)}. Aici doar ții socoteala: suma nu se scade din conturile de la Bani.</p>
    <form data-submit="tr-add">
      <div class="chips wrap">${[50, 100, 200, 500].map(n => `<button type="button" class="chip" data-act="tr-quick" data-n="${n}">+${n} lei</button>`).join('')}</div>
      <label class="field"><span>Altă sumă (lei)</span><input class="input" name="amount" inputmode="decimal" maxlength="10" placeholder="ex. 150" autocomplete="off"></label>
      <button class="btn block">Pune deoparte</button>
    </form>
    ${list.length ? `<div class="group-label" style="margin-top:20px">Ce ai pus până acum</div>
      <div class="list">${list.map(x => `<div class="item"><span class="txt">${lei(x.amount)}<div class="meta">${shortDate(x.date)}</div></span><button type="button" class="del" data-act="tr-undo" data-id="${x.id}" aria-label="Șterge ${lei(x.amount)} din ${shortDate(x.date)}">×</button></div>`).join('')}</div>` : ''}`, {
    'tr-quick': el => add(+el.dataset.n),
    'tr-add': form => {
      const n = num(formData(form).amount);
      if (!(n > 0)) { toast('Scrie o sumă mai mare ca zero'); return; }
      add(n);
    },
    'tr-undo': el => {
      remove('Sumă ștearsă', s => { const x = s.trips.find(y => y.id === id); x.deposits = x.deposits.filter(y => y.id !== el.dataset.id); },
        () => { if (document.querySelector('#sheet [data-act="tr-quick"]')) moneySheet(id); });
      moneySheet(id);
    },
  });
}

export default {
  render,
  after(root) {
    const bar = moved && root.querySelector(`[data-bar="${moved.id}"]`);
    if (bar && !matchMedia('(prefers-reduced-motion: reduce)').matches) bar.animate([{ transform: `translateX(${moved.from - 100}%)` }, {}], { duration: 450, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    moved = null;
  },
  actions: {
    'tr-new': () => sheet(null),
    'tr-edit': el => sheet(state.trips.find(t => t.id === el.dataset.id)),
    'tr-save-money': el => moneySheet(el.dataset.id),
  },
};
