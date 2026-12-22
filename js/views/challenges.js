// Provocări: something she keeps up for a set number of days ("75 de zile blânde", "10.0 de pași").
// Ticks are saved per day, { 'YYYY-MM-DD': { challengeId: true } }, so two devices merge tick by tick.
// A missed day never resets anything: the challenge simply goes on.
import { state, update } from '../store.js';
import { esc, uid, today, addDays, daysBetween, weekStart, parseISO, shortDate, DAYS_LONG, openSheet, closeSheet, formData, toast, icon } from '../ui.js';

const MAX_DAYS = 366;
const ICONS = {
  stea: ['Stea', '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>'],
  inima: ['Inimă', '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>'],
  apa: ['Apă', '<path d="M12 3.5s6.5 6.6 6.5 11a6.5 6.5 0 0 1-13 0c0-4.4 6.5-11 6.5-11z"/>'],
  miscare: ['Mișcare', '<path d="M3 12.5h4l2.5-6 4.5 11 2.5-5H21"/>'],
  carte: ['Carte', '<path d="M12 7c-2-1.5-4.5-2-8-2v13c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2V5c-3.5 0-6 .5-8 2zM12 7v13"/>'],
  bani: ['Bani', '<rect x="3.5" y="6.5" width="17" height="12" rx="3"/><circle cx="12" cy="12.5" r="2.5"/>'],
  luna: ['Lună', '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>'],
  frunza: ['Frunză', '<path d="M5 19c0-9 5-14 14.5-14C19.5 14 14 19 7.5 17M5 20.5c1-4 3.5-7 7.5-9"/>'],
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${(ICONS[k] || ICONS.stea)[1]}</svg>`;

const IDEAS = [
  { name: '75 de zile blânde', note: 'Mișcare, apă, 10 pagini, somn bun', days: 75, icon: 'inima' },
  { name: 'Fără cumpărături în ianuarie', note: 'Doar strictul necesar', days: 31, icon: 'bani', january: true },
  { name: '10.0 de pași', note: 'În fiecare zi, în ritmul meu', days: 30, icon: 'miscare' },
  { name: '2 litri de apă', note: 'Un pahar la fiecare masă ajută', days: 30, icon: 'apa' },
  { name: 'Citesc 10 pagini', note: 'Seara, înainte de culcare', days: 21, icon: 'carte' },
  { name: 'Fără telefon în pat', note: 'Îl las la încărcat în altă cameră', days: 14, icon: 'luna' },
];

/** "1 zi", "19 zile", "75 de zile" */
const zile = n => n === 1 ? '1 zi' : `${n} ${n === 0 || (n % 100 > 0 && n % 100 < 20) ? '' : 'de '}zile`;
const last = c => addDays(c.start, c.days - 1);
const daysOf = c => Array.from({ length: c.days }, (_, i) => addDays(c.start, i));
export const isKept = (c, d) => !!state.challengeDays[d]?.[c.id];
const phase = (c, t = today()) => c.start > t ? 'soon' : last(c) < t ? 'over' : 'now';
const keptIn = c => daysOf(c).filter(d => isKept(c, d)).length;
const sorted = () => [...state.challenges].sort((a, b) => a.createdAt - b.createdAt);

function longestRun(c) {
  let best = 0, run = 0;
  for (const d of daysOf(c)) { run = isKept(c, d) ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}

function toggle(id, d) {
  update(s => {
    const day = s.challengeDays[d] ||= {};
    if (day[id]) delete day[id]; else day[id] = true;
    if (!Object.keys(day).length) delete s.challengeDays[d];
  });
}

/* ---------- Page ---------- */
let popped = '';   // the challenge just ticked: today's dot gives a small bounce

function overview() {
  const cs = state.challenges, t = today();
  const active = cs.filter(c => phase(c) === 'now').length;
  const best = Math.max(0, ...cs.map(longestRun)), total = cs.reduce((n, c) => n + keptIn(c), 0);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart(), i));
  const n = week.map(d => cs.filter(c => d >= c.start && d <= last(c) && isKept(c, d)).length), top = Math.max(1, ...n);
  const sum = n.reduce((a, b) => a + b, 0);
  return `
    <div class="ch-top">
      <div class="stats">
        <div class="glass"><b>${active}</b><span>${active === 1 ? 'activă' : 'active'}</span></div>
        <div class="glass"><b>${best}</b><span>${best === 1 ? 'zi' : 'zile'} la rând, recordul</span></div>
        <div class="glass"><b>${total}</b><span>${total === 1 ? 'zi ținută' : 'zile ținute'} în total</span></div>
      </div>
      <section class="glass card">
        <div class="row"><div class="card-title">Săptămâna asta</div><span class="spacer"></span><span class="muted small">${sum === 1 ? '1 bifă' : `${sum} ${sum >= 20 ? 'de ' : ''}bife`}</span></div>
        <div class="bars ch-week">${week.map((d, i) => `<div class="${d === t ? 'today' : ''}"><span>${n[i] || (d > t ? '' : '0')}</span><i style="height:${n[i] / top * 100}%${d > t ? ';opacity:.3' : ''}"></i><span>${['L', 'M', 'M', 'J', 'V', 'S', 'D'][i]}</span></div>`).join('')}</div>
      </section>
    </div>`;
}

const R = 25, LEN = 2 * Math.PI * R;
function card(c) {
  const t = today(), ph = phase(c), kept = keptIn(c), pct = Math.round(kept / c.days * 100);
  const nth = Math.min(c.days, daysBetween(c.start, t) + 1), on = isKept(c, t);
  const wait = daysBetween(t, c.start);
  const where = ph === 'soon' ? `Începe pe ${shortDate(c.start)}, ${wait === 1 ? 'mâine' : `peste ${zile(wait)}`}`
    : ph === 'over' ? `S-a încheiat pe ${shortDate(last(c))}` : `Ziua ${nth} din ${c.days}`;
  return `
    <section class="glass card challenge">
      <button class="ch-head" data-act="ch-edit" data-id="${c.id}">
        <span class="ch-ring"><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="${R}"/><circle class="fg" cx="30" cy="30" r="${R}" stroke-dasharray="${LEN}" stroke-dashoffset="${LEN * (1 - kept / c.days)}" ${kept ? '' : 'visibility="hidden"'}/></svg>${svg(c.icon)}</span>
        <span class="ch-name"><b>${esc(c.name)}</b>${c.note ? `<span class="muted small">${esc(c.note)}</span>` : ''}</span>
        <span class="sr-only">Editează</span>
      </button>
      <div class="row ch-where"><b>${where}</b><span class="spacer"></span><span class="muted small">${ph === 'soon' ? zile(c.days) : `${kept === 1 ? '1 ținută' : `${kept} ținute`} · ${pct}%`}</span></div>
      <button class="ch-dots" data-act="ch-days" data-id="${c.id}" ${ph === 'soon' ? 'disabled' : ''} aria-label="Vezi și schimbă zilele provocării ${esc(c.name)}">${daysOf(c).map(d => `<i class="${isKept(c, d) ? 'on' : d < t ? 'off' : ''} ${d === t ? 'today' : ''} ${d === t && popped === c.id ? 'pop' : ''}"></i>`).join('')}</button>
      ${ph === 'now' ? `<button class="btn block ${on ? 'soft' : 'accent'}" data-act="ch-today" data-id="${c.id}" aria-pressed="${on}">${on ? 'Făcut azi ✓' : 'Am făcut-o azi'}</button>`
        : ph === 'over' ? `<p class="muted small">${kept >= c.days ? 'Ai ținut fiecare zi. Felicitări!' : kept ? `${kept === 1 ? '1 zi' : zile(kept)} pentru tine. Toate contează.` : 'O poți relua oricând, cu o dată nouă.'}</p>` : ''}
    </section>`;
}

function render() {
  const head = `
    <header class="topbar">
      <div><h1 class="page-title">Provocări</h1><p class="page-sub">Câte o zi pe rând</p></div>
      <button class="icon-btn" data-act="ch-new" aria-label="Provocare nouă">${icon.plus}</button>
    </header>`;
  if (!state.challenges.length) return `${head}
    <section class="glass card empty-hero">
      <p class="lead">Alege ceva mic și ține-l câteva zile la rând.</p>
      <p class="muted small">Dacă sari o zi, nu o iei de la capăt. Provocarea merge mai departe cu tine.</p>
      <button class="btn accent block" data-act="ch-new">Începe prima provocare</button>
    </section>`;
  const cs = sorted(), list = ph => cs.filter(c => phase(c) === ph).map(card).join('');
  const now = list('now'), soon = list('soon'), over = list('over');
  const html = `${head}${overview()}
    ${now ? `<div class="ch-list">${now}</div>` : ''}
    ${soon ? `<h2 class="group-label">Urmează</h2><div class="ch-list">${soon}</div>` : ''}
    ${over ? `<h2 class="group-label">Încheiate</h2><div class="ch-list">${over}</div>` : ''}`;
  popped = '';
  return html;
}

/* ---------- Sheets ---------- */
function editSheet(c) {
  const isNew = !c, t = today();
  c = c || { name: '', note: '', days: 30, start: t, icon: 'stea' };
  openSheet(`
    <h2>${isNew ? 'Provocare nouă' : 'Editează provocarea'}</h2>
    <form data-submit="ch-save">
      ${isNew ? `<div class="field"><span>Idei, atinge una ca să completez eu</span>
        <div class="chips wrap">${IDEAS.map((x, i) => `<button type="button" class="chip" data-act="ch-idea" data-i="${i}">${x.name}</button>`).join('')}</div></div>` : ''}
      <label class="field"><span>Provocarea</span>
        <input class="input" name="name" required maxlength="60" value="${esc(c.name)}" placeholder="ex. 20 de minute de mers" autocomplete="off"></label>
      <label class="field"><span>Ce înseamnă (opțional)</span>
        <input class="input" name="note" maxlength="100" value="${esc(c.note)}" placeholder="ex. după prânz, fără telefon" autocomplete="off"></label>
      <div class="grid-2">
        <label class="field"><span>Câte zile (max. ${MAX_DAYS})</span><input class="input" name="days" type="number" inputmode="numeric" min="2" max="${MAX_DAYS}" required value="${c.days}"></label>
        <label class="field"><span>Începe pe</span><input class="input" name="start" type="date" required value="${c.start}"></label>
      </div>
      <fieldset class="field plain"><legend>Iconiță</legend>
        <div class="ch-icons">${Object.entries(ICONS).map(([k, [label]]) => `<label class="ch-icon"><input class="sr-only" type="radio" name="icon" value="${k}" ${k === c.icon ? 'checked' : ''}>${svg(k)}<span class="sr-only">${label}</span></label>`).join('')}</div></fieldset>
      <button class="btn block">${isNew ? 'Începe provocarea' : 'Salvează'}</button>
      ${isNew ? '' : '<button type="button" class="btn danger block" data-act="ch-delete">Șterge provocarea</button>'}
    </form>`, {
    'ch-idea': el => {
      const x = IDEAS[el.dataset.i], f = el.closest('form').elements;
      f.name.value = x.name; f.note.value = x.note; f.days.value = x.days; f.icon.value = x.icon;
      f.start.value = !x.january ? t : t.slice(5, 7) === '01' ? `${t.slice(0, 4)}-01-01` : `${+t.slice(0, 4) + 1}-01-01`;
      el.parentElement.querySelectorAll('.chip').forEach(b => b.classList.toggle('on', b === el));
    },
    'ch-save': form => {
      const f = formData(form);
      const data = { name: f.name.trim(), note: f.note.trim(), days: Math.min(MAX_DAYS, Math.max(2, Math.round(+f.days) || 30)), start: f.start || t, icon: f.icon || 'stea' };
      if (!data.name) return;
      update(s => {
        if (isNew) s.challenges.push({ id: uid(), ...data, createdAt: Date.now() });
        else Object.assign(s.challenges.find(x => x.id === c.id), data);
      });
      closeSheet();
    },
    'ch-delete': () => {
      if (!confirm('Ștergi provocarea? Zilele bifate dispar și ele.')) return;
      update(s => {
        s.challenges = s.challenges.filter(x => x.id !== c.id);
        for (const d of Object.keys(s.challengeDays)) {
          delete s.challengeDays[d][c.id];
          if (!Object.keys(s.challengeDays[d]).length) delete s.challengeDays[d];
        }
      });
      closeSheet();
    },
  });
}

/** All the days, big enough to tap, for a day she forgot to tick. */
function daysSheet(c) {
  const t = today();
  openSheet(`
    <h2>${esc(c.name)}</h2>
    <p class="muted small" style="margin-bottom:14px">Ai uitat să bifezi o zi? Atinge-o aici.</p>
    <div class="ch-grid">${daysOf(c).map((d, i) => `<button type="button" class="${isKept(c, d) ? 'on' : ''} ${d === t ? 'today' : ''}" data-act="ch-day" data-d="${d}" ${d > t ? 'disabled' : ''} aria-pressed="${isKept(c, d)}" aria-label="Ziua ${i + 1}, ${DAYS_LONG[parseISO(d).getDay()]} ${shortDate(d)}"><b>${i + 1}</b><span>${shortDate(d)}</span></button>`).join('')}</div>
    <button type="button" class="btn block" style="margin-top:16px" data-act="close-sheet">Gata</button>`, {
    'ch-day': el => {
      toggle(c.id, el.dataset.d);
      const on = isKept(c, el.dataset.d);
      el.classList.toggle('on', on); el.setAttribute('aria-pressed', on);
    },
  });
  if (c.days > 40) document.querySelector('.ch-grid .today')?.scrollIntoView({ block: 'center' });
}

const find = el => state.challenges.find(c => c.id === el.dataset.id);

export default {
  render,
  actions: {
    'ch-new': () => editSheet(null),
    'ch-edit': el => editSheet(find(el)),
    'ch-days': el => daysSheet(find(el)),
    'ch-today': el => {
      const c = find(el), t = today(), on = !isKept(c, t);
      popped = on ? c.id : '';
      toggle(c.id, t);
      if (on) toast(keptIn(c) >= c.days ? 'Ai terminat provocarea. Felicitări!' : `Bifat. ${keptIn(c) === 1 ? 'Prima zi e a ta!' : `${zile(keptIn(c))} ținute până acum.`}`);
    },
  },
};
