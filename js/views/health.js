import { state, update } from '../store.js';
import { remove } from '../undo.js';
import { esc, uid, today, addDays, daysBetween, parseISO, iso, shortDate, longDate, MONTHS, DAYS_SHORT, cap, formData, openSheet, closeSheet, toast, icon } from '../ui.js';
import * as lenses from './lenses.js';
import { periodId } from '../ids.js';
import { mountWheel } from '../wheel.js';
import * as journal from '../journal.js';
import { MOODS, moodOf, moodsOn, setMoods, moodCard, moodSheet, moodGradient, moodFromText, isMoodSymptom } from '../moods.js';

/* =========================================================
   Shared helpers (also used by the home page)
   ========================================================= */

const hoursBetween = (bed, wake) => {
  const [bh, bm] = bed.split(':').map(Number), [wh, wm] = wake.split(':').map(Number);
  let m = (wh * 60 + wm) - (bh * 60 + bm);
  if (m <= 0) m += 24 * 60;
  return m / 60;
};
const fmtH = h => `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}m`;

export function lastSleep() {
  return [...state.sleep].sort((a, b) => b.date.localeCompare(a.date))[0] || null;
}

function upsertSleep(s, entry) {
  const i = s.sleep.findIndex(x => x.date === entry.date);
  if (i >= 0) s.sleep[i] = { ...s.sleep[i], ...entry };
  else s.sleep.push({ id: uid(), ...entry });
}

/** Average cycle and period length from the logged history (defaults 28 / 5). */
function averages() {
  const ps = [...state.cycle.periods].sort((a, b) => a.start.localeCompare(b.start));
  const gaps = [];
  for (let i = 1; i < ps.length; i++) {
    const g = daysBetween(ps[i - 1].start, ps[i].start);
    if (g >= 18 && g <= 45) gaps.push(g);
  }
  const lens = ps.filter(p => p.end).map(p => daysBetween(p.start, p.end) + 1).filter(n => n > 0 && n < 12);
  const avg = (arr, def) => arr.length ? Math.round(arr.slice(-6).reduce((a, b) => a + b, 0) / Math.min(arr.length, 6)) : def;
  return { cycle: avg(gaps, state.cycle.avgCycle || 28), period: avg(lens, state.cycle.avgPeriod || 5), ps };
}

export function cycleInfo() {
  const { cycle, period, ps } = averages();
  if (!ps.length) return null;
  const last = ps[ps.length - 1];
  const t = today();
  const day = daysBetween(last.start, t) + 1;
  let next = addDays(last.start, cycle);
  while (next <= t && daysBetween(last.start, t) > cycle + 10) next = addDays(next, cycle);
  const ovu = addDays(next, -14);
  const lastEnd = last.end || addDays(last.start, period - 1);
  return {
    day, cycle, period, last, next, ovu,
    fertileStart: addDays(ovu, -5), fertileEnd: addDays(ovu, 1),
    inPeriod: t >= last.start && t <= lastEnd,
    open: !last.end && day <= 10,
    daysToNext: daysBetween(t, next),
  };
}

/* =========================================================
   Apple Health import — the iOS Shortcut opens #/import?...
   ========================================================= */
export function applyHealthImport(params) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '') ? params.get('date') : today();
  const got = [];
  update(s => {
    const sleep = parseFloat((params.get('sleep') || '').replace(',', '.'));
    const bed = params.get('bed'), wake = params.get('wake');
    if (sleep > 0 || (bed && wake)) {
      const hours = sleep > 0 ? (sleep > 24 ? sleep / 60 : sleep) : hoursBetween(bed, wake);
      upsertSleep(s, { date, hours, bed: bed || '', wake: wake || '', quality: s.sleep.find(x => x.date === date)?.quality || 0, source: 'Apple Health' });
      got.push('somn');
    }
    const steps = parseInt(params.get('steps'), 10);
    const kcal = parseInt(params.get('kcal'), 10);
    if (steps >= 0 || kcal >= 0) {
      s.fitness.days[date] = { ...s.fitness.days[date], ...(steps >= 0 && { steps }), ...(kcal >= 0 && { kcal }), source: 'Apple Health' };
      got.push('pași');
    }
    const wType = params.get('workout'), wMin = parseInt(params.get('wmin'), 10);
    if (wType && wMin > 0 && !s.fitness.workouts.some(w => w.date === date && w.type === wType && w.minutes === wMin)) {
      s.fitness.workouts.push({ id: uid(), date, type: wType, minutes: wMin, kcal: parseInt(params.get('wkcal'), 10) || 0, source: 'Apple Health' });
      got.push('antrenament');
    }
    const period = params.get('period');
    if (period === 'start' && !s.cycle.periods.some(p => p.start === date)) { s.cycle.periods.push({ id: periodId(s.cycle.periods, date), start: date, end: '' }); got.push('ciclu'); }
    if (period === 'end') {
      const open = [...s.cycle.periods].sort((a, b) => b.start.localeCompare(a.start)).find(p => !p.end && p.start <= date);
      if (open) { open.end = date; got.push('ciclu'); }
    }
  });
  return got.length ? `Importat din Apple Health: ${got.join(', ')}` : 'Nu am găsit date de importat';
}

function healthSheet() {
  const base = `${location.origin}${location.pathname}#/import`;
  openSheet(`
    <h2>Conectează Apple Health</h2>
    <div class="stack recipe-body">
      <p>Aplicațiile web nu pot citi direct din Apple Health, așa că folosim o scurtătură (Shortcuts) care trimite datele în Bib's mind o dată pe zi.</p>
      <ol>
        <li>Deschide <b>Scurtături</b> → <b>Automatizare</b> → <b>Automatizare nouă</b> → <b>Ora din zi</b>, de exemplu 09:00, zilnic, <b>Rulează imediat</b>.</li>
        <li>Adaugă acțiuni <b>Găsește mostre de sănătate</b> pentru: <i>Analiză somn</i> (ultima zi), <i>Pași</i> (azi, suma), <i>Energie activă</i>, <i>Antrenamente</i> și <i>Flux menstrual</i>.</li>
        <li>La final adaugă <b>Deschide URL</b> cu adresa de mai jos, completată cu valorile găsite.</li>
      </ol>
      <label class="field"><span>Adresa pentru scurtătură</span>
        <textarea class="textarea" readonly style="min-height:120px;font-size:calc(13 * var(--u))">${esc(base)}?date=AAAA-LL-ZZ&sleep=7.5&bed=23:10&wake=06:40&steps=8400&kcal=420&workout=Alergare&wmin=30&period=start</textarea></label>
      <p class="muted small">Toate câmpurile sunt opționale: <code>sleep</code> în ore (sau <code>bed</code> + <code>wake</code>), <code>steps</code>, <code>kcal</code>, <code>workout</code> + <code>wmin</code>, <code>period=start</code> sau <code>period=end</code>. Când nu ai ceasul la tine, adaugi manual din fiecare secțiune.</p>
      <button class="btn block" data-act="copy-url">Copiază adresa</button>
    </div>`, {
    'copy-url': () => navigator.clipboard?.writeText(base).then(() => toast('Adresă copiată')),
  });
}

/* =========================================================
   Sleep
   ========================================================= */
function sleepView() {
  const t = today();
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
  const byDate = Object.fromEntries(state.sleep.map(s => [s.date, s]));
  const week = days.map(d => byDate[d]).filter(Boolean);
  const avg = week.length ? week.reduce((a, s) => a + s.hours, 0) / week.length : 0;
  const last = lastSleep();
  const max = Math.max(9, ...week.map(s => s.hours));
  const recent = [...state.sleep].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  const Q = ['', 'foarte prost', 'prost', 'așa și așa', 'bine', 'foarte bine'];

  return `
    <section class="glass card">
      <div class="card-title">Noaptea trecută</div>
      <div class="row" style="align-items:flex-end;margin-top:6px">
        ${last ? `<div class="stat">${fmtH(last.hours)}</div>` : '<p class="muted">Notează mai jos cum ai dormit și aici apare graficul săptămânii.</p>'}
        <span class="spacer"></span>
        <div class="muted small" style="text-align:right">${last ? `${last.bed && last.wake ? `${last.bed} → ${last.wake}<br>` : ''}${last.source === 'Apple Health' ? 'din Apple Health' : 'adăugat manual'}` : ''}</div>
      </div>
      <div class="bars" aria-label="Somn ultimele 7 nopți">
        ${days.map(d => `<div class="${d === t ? 'today' : ''}"><span>${byDate[d] ? byDate[d].hours.toFixed(1) : ''}</span><i style="height:${byDate[d] ? byDate[d].hours / max * 100 : 0}%"></i>${DAYS_SHORT[(parseISO(d).getDay() + 6) % 7]}</div>`).join('')}
      </div>
      ${avg ? `<p class="muted small" style="margin-top:10px">Media pe 7 nopți: <b>${fmtH(avg)}</b></p>` : ''}
    </section>

    <form class="glass card stack" style="margin-top:14px" data-submit="add-sleep">
      <div class="card-title">Adaugă manual</div>
      <div class="grid-2">
        <label class="field"><span>M-am culcat</span><input class="input" type="time" name="bed" value="23:00" required></label>
        <label class="field"><span>M-am trezit</span><input class="input" type="time" name="wake" value="07:00" required></label>
        <label class="field"><span>Dimineața zilei</span><input class="input" type="date" name="date" value="${t}" max="${t}" required></label>
        <label class="field"><span>Cum am dormit</span><select class="select" name="quality">${[5, 4, 3, 2, 1].map(q => `<option value="${q}">${cap(Q[q])}</option>`).join('')}</select></label>
      </div>
      <button class="btn">Salvează somnul</button>
    </form>

    ${recent.length ? `<div class="group-label">Istoric</div><div class="list">${recent.map(s => `
      <div class="item"><span class="txt">${shortDate(s.date)} · <b style="font-weight:500">${fmtH(s.hours)}</b>${Q[s.quality] ? ` · ${Q[s.quality]}` : ''}<div class="meta">${s.bed && s.wake ? `${s.bed} → ${s.wake} · ` : ''}${s.source === 'Apple Health' ? 'Apple Health' : 'manual'}</div></span>
      <button class="del" data-act="del-sleep" data-id="${s.id}" aria-label="Șterge">×</button></div>`).join('')}</div>` : ''}`;
}

/* =========================================================
   Cycle
   ========================================================= */
let calMonth = today().slice(0, 7);
let calOpen = false;
let wheelDay = null;   // the day in front on the cycle wheel; null = today, so it moves on by itself
// Every visit starts on today, with the calendar tucked away.
window.addEventListener('hashchange', () => { wheelDay = null; calOpen = false; });

const FLOW = ['Nenotat', 'Pete', 'Puțin', 'Mediu', 'Mult'];   // index = level saved on the day
const SYMPTOMS = ['Crampe', 'Dureri de spate', 'Dureri de cap', 'Sâni sensibili', 'Balonare', 'Greață', 'Acnee', 'Pofte', 'Insomnie'];
const symptomsOn = d => (state.cycle.days[d]?.symptoms || []).filter(x => !isMoodSymptom(x));

/** Every day that counts as menstruation; a period without a last day runs to today or the usual length. */
function periodDays() {
  const { period, ps } = averages();
  const info = cycleInfo();
  const out = new Set();
  ps.forEach(p => {
    const end = p.end || (p === ps[ps.length - 1] && info?.open ? today() : addDays(p.start, period - 1));
    for (let d = p.start; d <= end; d = addDays(d, 1)) out.add(d);
  });
  return out;
}

/** What was noted on a day, in words. Flow only counts on menstruation days. */
function dayNotes(d, bleeding) {
  const n = state.cycle.days[d] || {};
  return [bleeding && n.flow ? `Flux: ${FLOW[n.flow].toLowerCase()}` : '', ...symptomsOn(d), ...moodsOn(d).map(id => moodOf(id).label)].filter(Boolean);
}

function daySheet(d) {
  const bleeding = periodDays().has(d);
  const n = state.cycle.days[d] || {};
  const mine = symptomsOn(d), moods = moodsOn(d);
  // Symptoms she typed herself on any day are offered again.
  const all = [...new Set([...SYMPTOMS, ...Object.keys(state.cycle.days).flatMap(symptomsOn)])];
  openSheet(`
    <h2>${d === today() ? 'Azi' : shortDate(d)}</h2>
    <form data-submit="save-day" class="stack">
      ${bleeding ? `
      <div class="field"><span>Cât de mult curge</span><div class="chips" style="flex-wrap:wrap">
        ${FLOW.map((l, i) => `<label class="chip pick"><input type="radio" name="flow" value="${i}" ${i === (n.flow || 0) ? 'checked' : ''} hidden>${i ? `<i class="fdot f${i}"></i>` : ''}${l}</label>`).join('')}
      </div></div>` : ''}
      <div class="field"><span>Simptome</span><div class="chips" style="flex-wrap:wrap">
        ${all.map(x => `<label class="chip pick"><input type="checkbox" name="sym" value="${esc(x)}" ${mine.includes(x) ? 'checked' : ''} hidden>${esc(x)}</label>`).join('')}
      </div></div>
      <label class="field"><span>Alt simptom</span><input class="input" name="other" maxlength="40" placeholder="opțional"></label>
      <div class="field"><span>Stări (aceleași ca pe prima pagină)</span><div class="chips" style="flex-wrap:wrap">
        ${MOODS.map(m => `<label class="chip pick"><input type="checkbox" name="mood" value="${m.id}" ${moods.includes(m.id) ? 'checked' : ''} hidden><i class="fdot" style="background:${m.color}"></i>${m.label}</label>`).join('')}
      </div></div>
      ${bleeding ? '' : '<p class="small muted">Fluxul se notează în zilele de menstruație. Dacă ziua asta e una, adaugă întâi perioada din pagina Ciclu.</p>'}
      <button class="btn block">Salvează</button>
    </form>`, {
    'save-day': form => {
      const fd = new FormData(form);
      const other = (fd.get('other') || '').trim();
      const known = all.find(x => x.toLowerCase() === other.toLowerCase());
      const asMood = other && moodFromText(other);   // a feeling typed as a symptom goes with the moods
      const symptoms = [...new Set([...fd.getAll('sym'), ...(other && !asMood ? [known || cap(other)] : [])])];
      const feel = [...new Set([...fd.getAll('mood'), ...(asMood ? [asMood] : [])])];
      const flow = bleeding ? +fd.get('flow') || 0 : n.flow || 0;
      update(s => {
        if (flow || symptoms.length) s.cycle.days[d] = { flow, symptoms };
        else delete s.cycle.days[d];
        setMoods(s, d, feel);
      });
      closeSheet();
      toast('Salvat');
    },
  });
}

/** What each day is in the cycle, for the wheel and the calendar. */
function cycleMarks() {
  const t = today(), info = cycleInfo();
  const { cycle, period, ps } = averages();
  const actual = periodDays();
  const predicted = new Set(), fertile = new Set(), ovu = new Set();
  if (info) {
    for (let k = 0; k < 4; k++) {
      const start = addDays(info.next, k * cycle);
      for (let i = 0; i < period; i++) predicted.add(addDays(start, i));
      const o = addDays(start, -14);
      ovu.add(o);
      for (let i = -5; i <= 1; i++) fertile.add(addDays(o, i));
    }
  }
  const kind = d => actual.has(d) ? 'period' : predicted.has(d) && d > t ? 'predicted' : ovu.has(d) ? 'ovu' : fertile.has(d) ? 'fertile' : '';

  /** Day number and a word for where that is in the cycle. */
  const describe = d => {
    const start = ps.filter(p => p.start <= d).pop()?.start;
    if (!start) return { title: shortDate(d), label: ps.length ? 'Înainte de prima perioadă notată' : 'Nicio perioadă notată' };
    // The next start still ahead; when the period is late, days keep counting up until it is noted.
    const next = info.next > t ? info.next : addDays(info.next, cycle);
    const n = d >= next ? daysBetween(next, d) % cycle + 1 : daysBetween(start, d) + 1;
    const label = { period: 'Menstruație', predicted: 'Menstruație estimată', ovu: 'Ovulație estimată', fertile: 'Zile fertile, estimat' }[kind(d)]
      || (start !== info.last.start ? `Ciclul din ${shortDate(start)}`
        : d >= info.next && d < next ? 'Întârziere'
        : [...ovu].some(o => o > d && daysBetween(d, o) < cycle - 14) ? 'Înainte de ovulație' : 'După ovulație');
    return { title: `Ziua ${n}`, label };
  };
  return { actual, kind, describe };
}

/** Texts on the wheel for one day. */
function wheelTexts(d, marks) {
  const t = today(), { title, label } = marks.describe(d), notes = dayNotes(d, marks.actual.has(d));
  return {
    date: d === t ? `Azi, ${longDate(d).toLowerCase()}` : longDate(d),
    title, label,
    notes: d > t ? '<p>Zi viitoare. Estimarea se schimbă pe măsură ce notezi.</p>'
      : notes.length ? `<div class="chips">${notes.map(x => `<span class="chip">${esc(x)}</span>`).join('')}</div>`
      : `<p>${marks.actual.has(d) ? 'Notează cât de mult curge, ce simptome ai și cum te simți.' : 'Notează ce simptome ai și cum te simți.'}</p>`,
    action: d > t ? '<button class="btn block" data-act="wheel-today">Înapoi la azi</button>'
      : `<button class="btn block" data-act="cycle-day" data-d="${d}">${notes.length ? 'Modifică' : 'Notează ziua'}</button>`,
  };
}

function startWheel(root) {
  const marks = cycleMarks(), t = today();
  const el = root.querySelector('.wheel');
  const first = averages().ps[0]?.start;
  mountWheel(el, {
    at: daysBetween(t, wheelDay || t),
    min: Math.min(-90, first ? daysBetween(t, first) - 7 : 0), max: 90,
    bead: n => {
      const d = addDays(t, n), bleeding = marks.actual.has(d), flow = state.cycle.days[d]?.flow;
      return {
        text: +d.slice(8),
        cls: [marks.kind(d), bleeding && flow ? 'f' + flow : '', symptomsOn(d).length ? 'noted' : '', n === 0 ? 'today' : ''].filter(Boolean),
        label: `${shortDate(d)}, ${marks.describe(d).label}`,
      };
    },
    onDay: n => {
      const d = addDays(t, n), x = wheelTexts(d, marks);
      wheelDay = n ? d : null;
      el.querySelector('.w-date').textContent = x.date;
      el.querySelector('.w-title').textContent = x.title;
      el.querySelector('.w-label').textContent = x.label;
      el.querySelector('.w-notes').innerHTML = x.notes;
      el.querySelector('.w-action').innerHTML = x.action;
      el.querySelector('.w-today').hidden = !n;
      el.querySelector('.w-top span').style.visibility = n ? 'hidden' : '';   // counted from today
    },
  });
}

function cycleView() {
  const info = cycleInfo();
  const { cycle, period, ps } = averages();
  const [y, m] = calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const count = new Date(y, m, 0).getDate();
  const t = today();
  const { actual, kind } = cycleMarks();

  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span></span>');
  for (let dd = 1; dd <= count; dd++) {
    const d = iso(new Date(y, m - 1, dd));
    const cls = kind(d);
    if (d > t) { cells.push(`<span class="d ${cls}">${dd}</span>`); continue; }
    const n = state.cycle.days[d] || {}, notes = dayNotes(d, actual.has(d));
    cells.push(`<button class="d ${cls} ${actual.has(d) && n.flow ? 'f' + n.flow : ''} ${symptomsOn(d).length ? 'noted' : ''} ${d === t ? 'today' : ''}" data-act="cycle-day" data-d="${d}" aria-label="${esc([shortDate(d), actual.has(d) ? 'menstruație' : '', ...notes].filter(Boolean).join(', '))}">${dd}</button>`);
  }

  let headline = 'Începe prin a nota prima zi a ultimei menstruații.';
  if (info) {
    headline = info.inPeriod ? 'Ești la menstruație'
      : info.daysToNext > 0 ? `Următoarea menstruație în ~${info.daysToNext} ${info.daysToNext === 1 ? 'zi' : 'zile'}`
      : info.daysToNext === 0 ? 'Menstruația e estimată azi' : `Întârziere de ${-info.daysToNext} ${info.daysToNext === -1 ? 'zi' : 'zile'}`;
  }

  return `
    <section class="wheel">
      <div class="w-ring" aria-hidden="true"></div>
      <div class="w-disc" aria-hidden="true"></div>
      <button class="btn small w-today" data-act="wheel-today" hidden>Azi</button>
      <button class="icon-btn w-cal ${calOpen ? 'on' : ''}" data-act="cal-toggle" aria-expanded="${calOpen}" aria-label="${calOpen ? 'Ascunde calendarul' : 'Arată calendarul'}">${icon.calendar}</button>
      <div class="w-top"><b class="w-date"></b><span>${headline}</span></div>
      <div class="w-beads"></div>
      <div class="w-mid"><b class="w-title"></b><span class="w-label"></span></div>
      <div class="w-notes"></div>
      <div class="w-action"></div>
    </section>

    ${calOpen ? `
    <section class="glass card" id="cycle-cal" style="margin-top:14px">
      <div class="row" style="margin-bottom:12px">
        <button class="icon-btn" data-act="cal-shift" data-n="-1" aria-label="Luna trecută">${icon.left}</button>
        <b class="spacer" style="text-align:center;font-weight:500;font-size:calc(18 * var(--u))">${cap(MONTHS[m - 1])} ${y}</b>
        <button class="icon-btn" data-act="cal-shift" data-n="1" aria-label="Luna viitoare">${icon.right}</button>
      </div>
      <div class="cal">${DAYS_SHORT.map(d => `<span class="h">${d}</span>`).join('')}${cells.join('')}</div>
      <div class="legend"><span><i style="background:#f48fb1"></i>Menstruație</span><span><i style="border:1.5px dashed #f48fb1"></i>Estimată</span><span><i style="background:rgba(200,180,242,.8)"></i>Fertilă</span><span><i style="background:#a98cf0"></i>Ovulație</span><span><i class="sdot"></i>Simptome</span></div>
      <div class="legend"><span>Flux:</span>${[1, 2, 3, 4].map(i => `<span><i class="f${i}"></i>${FLOW[i]}</span>`).join('')}</div>
      <p class="small muted" style="margin-top:10px">Atinge o zi ca să notezi simptomele și fluxul.</p>
    </section>` : ''}

    <section class="row period-row">
      ${info?.open
        ? `<button class="btn accent" data-act="period-end">S-a terminat azi</button>`
        : `<button class="btn accent" data-act="period-start">A început azi</button>`}
      <button class="btn soft" data-act="period-past">Perioadă trecută</button>
    </section>

    <div class="stats" style="margin-top:14px">
      <div class="glass"><b>${cycle} zile</b><span>ciclu mediu</span></div>
      <div class="glass"><b>${period} zile</b><span>menstruație medie</span></div>
      <div class="glass"><b>${info ? shortDate(info.next) : '—'}</b><span>următoarea, estimat</span></div>
    </div>

    ${ps.length ? `<div class="group-label">Istoric</div><div class="list">${[...ps].reverse().slice(0, 8).map(p => `
      <div class="item"><span class="txt">${shortDate(p.start)} – ${p.end ? shortDate(p.end) : 'în curs'}<div class="meta">${p.end ? daysBetween(p.start, p.end) + 1 + ' zile' : ''}</div></span>
      <button class="del" data-act="del-period" data-id="${p.id}" aria-label="Șterge">×</button></div>`).join('')}</div>` : ''}

    <p class="muted small" style="margin:14px 4px">Estimările se bazează pe istoricul tău și devin mai precise după 3–4 cicluri. Nu sunt o metodă de contracepție.</p>`;
}

/* =========================================================
   Moods
   ========================================================= */
/** The moods noted most often on the given days: [{ id, n }], and how many of those days have a mood. */
function topMoods(days) {
  const count = {};
  let noted = 0;
  for (const d of days) {
    const ids = moodsOn(d);
    if (ids.length) noted++;
    ids.forEach(id => { count[id] = (count[id] || 0) + 1; });
  }
  return { noted, top: Object.entries(count).map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n) };
}

/** What tends to come up before and during menstruation, once there is enough to go on. */
function moodsInCycle() {
  const t = today();
  const during = topMoods([...periodDays()].filter(d => d <= t));
  const before = topMoods(new Set(state.cycle.periods.flatMap(p => [5, 4, 3, 2, 1].map(k => addDays(p.start, -k)))));
  const often = x => x.top.filter(m => m.n > 1).slice(0, 3);
  const line = (label, x) => x.noted < 3 || !often(x).length ? '' : `<p>${label}: <b style="font-weight:500">${often(x).map(m => moodOf(m.id).label.toLowerCase()).join(', ')}</b> <span class="muted small">(din ${x.noted} zile notate)</span></p>`;
  return line('În cele 5 zile dinainte', before) + line('La menstruație', during);
}

function moodView() {
  const t = today();
  const [y, m] = calMonth.split('-').map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const cells = Array(lead).fill('<span></span>');
  for (let dd = 1; dd <= new Date(y, m, 0).getDate(); dd++) {
    const d = iso(new Date(y, m - 1, dd));
    if (d > t) { cells.push(`<span class="d muted">${dd}</span>`); continue; }
    const ids = moodsOn(d);
    cells.push(`<button class="d ${d === t ? 'today' : ''}" data-act="mood-open" data-d="${d}" ${ids.length ? `style="background:${moodGradient(ids)}"` : ''} aria-label="${esc([shortDate(d), ...ids.map(id => moodOf(id).label)].join(', '))}">${dd}</button>`);
  }
  const month = topMoods(Array.from({ length: 30 }, (_, i) => addDays(t, -i)));
  const cyc = moodsInCycle();

  return `
    ${moodCard(t)}
    ${journal.journalCard(t)}

    <section class="glass card" style="margin-top:14px">
      <div class="row" style="margin-bottom:12px">
        <button class="icon-btn" data-act="cal-shift" data-n="-1" aria-label="Luna trecută">${icon.left}</button>
        <b class="spacer" style="text-align:center;font-weight:500;font-size:calc(18 * var(--u))">${cap(MONTHS[m - 1])} ${y}</b>
        <button class="icon-btn" data-act="cal-shift" data-n="1" aria-label="Luna viitoare">${icon.right}</button>
      </div>
      <div class="cal">${DAYS_SHORT.map(d => `<span class="h">${d}</span>`).join('')}${cells.join('')}</div>
      <p class="small muted" style="margin-top:12px">Culorile zilei sunt stările notate. Atinge o zi ca s-o completezi.</p>
    </section>

    <section class="glass card" style="margin-top:14px">
      <div class="card-title">Cel mai des, în ultimele 30 de zile</div>
      ${month.top.length ? month.top.slice(0, 6).map(x => `
        <div class="catrow"><span>${moodOf(x.id).label}</span><b>${x.n} ${x.n === 1 ? 'zi' : 'zile'}</b><span class="track"><i style="width:${x.n / month.top[0].n * 100}%;background:${moodOf(x.id).color}"></i></span></div>`).join('')
        : '<p class="small muted" style="margin-top:8px">Încă n-ai notat nicio stare.</p>'}
    </section>

    <section class="glass card stack" style="margin-top:14px">
      <div class="card-title">Stările și ciclul</div>
      ${cyc || '<p class="small muted">După ce notezi stările în câteva zile dinainte și din timpul menstruației, aici vezi ce se repetă.</p>'}
    </section>`;
}

/* =========================================================
   Fitness
   ========================================================= */
const WORKOUTS = ['Mers', 'Alergare', 'Sală', 'Pilates', 'Yoga', 'Ciclism', 'Înot', 'Dans', 'Stretching', 'Altul'];

function fitnessView() {
  const t = today();
  const f = state.fitness;
  const todayData = f.days[t] || {};
  const steps = todayData.steps || 0;
  const pct = Math.min(100, steps / f.stepGoal * 100);
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
  const max = Math.max(f.stepGoal, ...days.map(d => f.days[d]?.steps || 0));
  const weekW = f.workouts.filter(w => w.date >= addDays(t, -6));
  const recent = [...f.workouts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);

  return `
    <section class="glass card">
      <div class="card-title">Pași azi</div>
      <div class="row" style="align-items:flex-end;margin:6px 0 10px">
        <div class="stat">${steps.toLocaleString('ro-RO')}<small>/ ${f.stepGoal.toLocaleString('ro-RO')}</small></div>
        <span class="spacer"></span>
        <span class="muted small">${todayData.kcal ? `${todayData.kcal} kcal active` : ''}</span>
      </div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <div class="bars" aria-label="Pași ultimele 7 zile">
        ${days.map(d => `<div class="${d === t ? 'today' : ''}"><span>${f.days[d]?.steps ? (f.days[d].steps / 1000).toFixed(1) + 'k' : ''}</span><i style="height:${(f.days[d]?.steps || 0) / max * 100}%"></i>${DAYS_SHORT[(parseISO(d).getDay() + 6) % 7]}</div>`).join('')}
      </div>
    </section>

    <div class="stats" style="margin-top:14px">
      <div class="glass"><b>${weekW.length}</b><span>antrenamente / 7 zile</span></div>
      <div class="glass"><b>${weekW.reduce((a, w) => a + w.minutes, 0)} min</b><span>activ / 7 zile</span></div>
      <div class="glass"><b>${Math.round(days.reduce((a, d) => a + (f.days[d]?.steps || 0), 0) / 7).toLocaleString('ro-RO')}</b><span>pași / zi, medie</span></div>
    </div>

    <form class="glass card stack" style="margin-top:14px" data-submit="add-workout">
      <div class="card-title">Antrenament nou</div>
      <div class="grid-2">
        <label class="field"><span>Tip</span><select class="select" name="type">${WORKOUTS.map(w => `<option>${w}</option>`).join('')}</select></label>
        <label class="field"><span>Minute</span><input class="input" type="number" inputmode="numeric" name="minutes" min="1" max="600" value="30" required></label>
        <label class="field"><span>Data</span><input class="input" type="date" name="date" value="${t}" max="${t}" required></label>
        <label class="field"><span>kcal (opțional)</span><input class="input" type="number" inputmode="numeric" name="kcal" min="0" max="5000"></label>
      </div>
      <button class="btn">Adaugă antrenament</button>
    </form>

    <form class="glass card stack" style="margin-top:14px" data-submit="add-steps">
      <div class="card-title">Pași manual</div>
      <div class="grid-2">
        <label class="field"><span>Pași</span><input class="input" type="number" inputmode="numeric" name="steps" min="0" max="100000" value="${steps || ''}" required></label>
        <label class="field"><span>Data</span><input class="input" type="date" name="date" value="${t}" max="${t}" required></label>
        <label class="field" style="grid-column:1/-1"><span>Obiectiv zilnic</span><input class="input" type="number" inputmode="numeric" name="goal" min="1000" max="50000" step="500" value="${f.stepGoal}"></label>
      </div>
      <button class="btn soft">Salvează</button>
    </form>

    ${recent.length ? `<div class="group-label">Antrenamente recente</div><div class="list">${recent.map(w => `
      <div class="item"><span class="txt"><b style="font-weight:500">${esc(w.type)}</b> · ${w.minutes} min${w.kcal ? ` · ${w.kcal} kcal` : ''}<div class="meta">${shortDate(w.date)} · ${w.source === 'Apple Health' ? 'Apple Health' : 'manual'}</div></span>
      <button class="del" data-act="del-workout" data-id="${w.id}" aria-label="Șterge">×</button></div>`).join('')}</div>` : ''}`;
}

/* =========================================================
   Page
   ========================================================= */
export default {
  render(sub) {
    const tab = ['sleep', 'cycle', 'moods', 'lenses', 'fitness'].includes(sub) ? sub : 'sleep';
    return `
      <header class="topbar">
        <div><h1 class="page-title">Sănătate</h1></div>
        <button class="btn small soft" data-act="health-connect">${icon.heart.replace('<svg', '<svg width="16" height="16" fill="none" stroke="#e8577e" stroke-width="2"')} Apple Health</button>
      </header>
      <nav class="segmented five">
        <a href="#/health/sleep" class="${tab === 'sleep' ? 'on' : ''}">Somn</a>
        <a href="#/health/cycle" class="${tab === 'cycle' ? 'on' : ''}">Ciclu</a>
        <a href="#/health/moods" class="${tab === 'moods' ? 'on' : ''}">Jurnal</a>
        <a href="#/health/lenses" class="${tab === 'lenses' ? 'on' : ''}">Lentile</a>
        <a href="#/health/fitness" class="${tab === 'fitness' ? 'on' : ''}">Fitness</a>
      </nav>
      ${tab === 'cycle' ? cycleView() : tab === 'moods' ? moodView() : tab === 'lenses' ? lenses.render() : tab === 'fitness' ? fitnessView() : sleepView()}`;
  },

  after(root, sub) { if (sub === 'cycle') startWheel(root); },

  actions: {
    ...lenses.actions,
    ...journal.actions,
    'health-connect': () => healthSheet(),

    'add-sleep': form => {
      const f = formData(form);
      update(s => upsertSleep(s, { date: f.date, bed: f.bed, wake: f.wake, hours: hoursBetween(f.bed, f.wake), quality: +f.quality, source: 'manual' }));
      toast('Somn salvat');
    },
    'del-sleep': el => remove('Noapte ștearsă', s => { s.sleep = s.sleep.filter(x => x.id !== el.dataset.id); }),

    'period-start': () => update(s => {
      const t = today();
      if (!s.cycle.periods.some(p => p.start === t)) s.cycle.periods.push({ id: periodId(s.cycle.periods, t), start: t, end: '' });
    }),
    'period-end': () => update(s => {
      const open = [...s.cycle.periods].sort((a, b) => b.start.localeCompare(a.start)).find(p => !p.end);
      if (open) open.end = today();
    }),
    'period-past': () => openSheet(`
      <h2>Perioadă trecută</h2>
      <form data-submit="save-past">
        <div class="grid-2">
          <label class="field"><span>Prima zi</span><input class="input" type="date" name="start" max="${today()}" required></label>
          <label class="field"><span>Ultima zi</span><input class="input" type="date" name="end" max="${today()}"></label>
        </div>
        <button class="btn block">Adaugă</button>
      </form>`, {
      'save-past': form => {
        const f = formData(form);
        if (f.end && f.end < f.start) { toast('Ultima zi e înainte de prima'); return; }
        update(s => {
          const same = s.cycle.periods.find(p => p.start === f.start);   // the same period again: keep its id, change the end
          if (same) same.end = f.end || '';
          else s.cycle.periods.push({ id: periodId(s.cycle.periods, f.start), start: f.start, end: f.end || '' });
        });
        closeSheet();
      },
    }),
    'del-period': el => remove('Perioadă ștearsă', s => { s.cycle.periods = s.cycle.periods.filter(p => p.id !== el.dataset.id); }),
    'mood-open': el => moodSheet(el.dataset.d),
    'cycle-day': el => {
      const d = el.dataset.d;
      // Picked in the calendar: bring the wheel to that day too.
      if (d !== (wheelDay || today())) { wheelDay = d === today() ? null : d; startWheel(document.getElementById('view')); }
      daySheet(d);
    },
    'wheel-today': el => el.closest('.wheel').dispatchEvent(new CustomEvent('wheel-go', { detail: 0 })),
    'cal-toggle': () => {
      calOpen = !calOpen;
      calMonth = (wheelDay || today()).slice(0, 7);
      update(() => {});
    },
    'cal-shift': el => {
      const [y, m] = calMonth.split('-').map(Number);
      const d = new Date(y, m - 1 + +el.dataset.n, 1);
      calMonth = iso(d).slice(0, 7);
      update(() => {});
    },

    'add-workout': form => {
      const f = formData(form);
      update(s => s.fitness.workouts.push({ id: uid(), date: f.date, type: f.type, minutes: +f.minutes, kcal: +f.kcal || 0, source: 'manual' }));
      toast('Antrenament adăugat');
    },
    'del-workout': el => remove('Antrenament șters', s => { s.fitness.workouts = s.fitness.workouts.filter(w => w.id !== el.dataset.id); }),
    'add-steps': form => {
      const f = formData(form);
      update(s => {
        s.fitness.days[f.date] = { ...s.fitness.days[f.date], steps: +f.steps, source: 'manual' };
        if (+f.goal) s.fitness.stepGoal = +f.goal;
      });
      toast('Salvat');
    },
  },
};
