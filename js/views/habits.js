// Taskuri › Obiceiuri: a few habits, each with its own weekly target, ticked with one tap.
// Ticks are saved per day, { 'YYYY-MM-DD': { habitId: true } }, so two devices merge tick by tick.
import { state, update } from '../store.js';
import { remove } from '../undo.js';
import { esc, uid, today, addDays, parseISO, weekStart, shortDate, DAYS_LONG, openSheet, closeSheet, formData, toast, icon } from '../ui.js';
import { areaTag, areaOptions } from '../areas.js';

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
let shownWeek = weekStart();

const days7 = ws => Array.from({ length: 7 }, (_, i) => addDays(ws, i));
export const isChecked = (id, d) => !!state.habitChecks[d]?.[id];
const doneIn = (h, ws) => days7(ws).filter(d => isChecked(h.id, d)).length;
/** A habit counts for a week only from the week it was made in. */
const existed = (h, ws) => !h.since || h.since <= addDays(ws, 6);
const sorted = () => [...state.habits].sort((a, b) => a.createdAt - b.createdAt);

/** One habit in one week: ticks over its own target (3 of 3 is 100%, not 3 of 7). */
export function weekScoreOf(h, ws = weekStart()) {
  const done = doneIn(h, ws);
  return { done, target: h.perWeek, pct: Math.round(Math.min(done, h.perWeek) / h.perWeek * 100) };
}
/** All habits in one week. `any` is false when nothing was ticked, so that week stays neutral. */
export function weekScore(ws = weekStart()) {
  const hs = state.habits.filter(h => existed(h, ws));
  let done = 0, target = 0, ticks = 0;
  for (const h of hs) { const n = doneIn(h, ws); ticks += n; done += Math.min(n, h.perWeek); target += h.perWeek; }
  return { done, target, ticks, any: ticks > 0, pct: target ? Math.round(done / target * 100) : 0 };
}
/** Habits that still want a tick today: not done today and the weekly target not reached yet. */
export const habitsForToday = (d = today()) => sorted().filter(h => existed(h, weekStart(d)) && (isChecked(h.id, d) || doneIn(h, weekStart(d)) < h.perWeek));

export function toggleHabit(id, d) {
  update(s => {
    const day = s.habitChecks[d] ||= {};
    if (day[id]) delete day[id]; else day[id] = true;
    if (!Object.keys(day).length) delete s.habitChecks[d];
  });
}

/* ---------- The year in weeks (ISO weeks: week 1 is the one with 4 January) ---------- */
export const planYear = () => Math.max(2027, +today().slice(0, 4));
export function weeksOf(y) {
  const out = [];
  for (let ws = weekStart(`${y}-01-04`); addDays(ws, 3).startsWith(String(y)); ws = addDays(ws, 7)) out.push(ws);
  return out;
}
const level = sc => !sc.any ? 0 : sc.pct >= 100 ? 4 : sc.pct >= 70 ? 3 : sc.pct >= 40 ? 2 : 1;
const weekText = (i, ws) => {
  const sc = weekScore(ws);
  const when = `Săptămâna ${i + 1}, ${shortDate(ws)} – ${shortDate(addDays(ws, 6))}`;
  return ws > today() ? `${when}: urmează` : sc.any ? `${when}: ${sc.pct}% din ținte` : `${when}: fără bife`;
};

function yearCard() {
  const y = planYear(), weeks = weeksOf(y), cur = weekStart(), t = today();
  const withTicks = weeks.filter(ws => ws <= t && weekScore(ws).any).length;
  return `
    <section class="glass card year-card">
      <div class="row"><div class="card-title">${y} în săptămâni</div><span class="spacer"></span><span class="muted small">${withTicks} din ${weeks.length} cu bife</span></div>
      <div class="yw">${weeks.map((ws, i) => {
        const fut = ws > t;
        return `<button class="yw-cell l${fut ? 0 : level(weekScore(ws))} ${fut ? 'fut' : ''} ${ws === cur ? 'cur' : ''}" data-act="yw" data-w="${ws}" data-i="${i}" aria-label="${weekText(i, ws)}"></button>`;
      }).join('')}</div>
      <div class="yw-legend" aria-hidden="true"><span>fără bife</span><i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>toate țintele</span></div>
      <p class="muted small" style="margin-top:8px">${weeks[0] > t ? `Anul începe pe ${shortDate(weeks[0])}. Până atunci, bifele de acum se văd mai sus.` : 'Atinge un pătrățel ca să vezi săptămâna aceea.'}</p>
    </section>`;
}

/* ---------- Page ---------- */
function habitRow(h, ws) {
  const t = today(), sc = weekScoreOf(h, ws);
  const goal = h.goalId && state.goals.find(g => g.id === h.goalId);
  return `
    <div class="glass habit">
      <button class="habit-name" data-act="habit-edit" data-id="${h.id}">
        <b>${esc(h.name)}</b>
        <span class="meta">${areaTag(h.area)}<span>${h.perWeek === 7 ? 'zilnic' : `${h.perWeek}× pe săptămână`}</span>${goal ? `<span>· ${esc(goal.title)}</span>` : ''}</span>
      </button>
      <span class="habit-count ${sc.done >= h.perWeek ? 'full' : ''}">${sc.done}/${h.perWeek}</span>
      <div class="habit-days">${days7(ws).map((d, i) => {
        const on = isChecked(h.id, d);
        return `<button class="hd ${on ? 'on' : ''} ${d === t ? 'today' : ''}" data-act="habit-check" data-id="${h.id}" data-d="${d}" ${d > t ? 'disabled' : ''} aria-pressed="${on}" aria-label="${esc(h.name)}, ${DAYS_LONG[parseISO(d).getDay()]} ${shortDate(d)}">${LETTERS[i]}</button>`;
      }).join('')}</div>
    </div>`;
}

export function render() {
  if (!state.habits.length) return `
    <section class="glass card empty-hero">
      <p class="lead">Un obicei mic, repetat, face cât un an întreg.</p>
      <p class="muted small">Alege de câte ori pe săptămână vrei să-l faci. Progresul se măsoară față de ținta ta, nu față de 7 din 7.</p>
      <button class="btn accent block" data-act="habit-new">Adaugă primul obicei</button>
    </section>`;
  const ws = shownWeek, sc = weekScore(ws), isNow = ws === weekStart();
  const left = sc.target - sc.done;
  return `
    <section class="glass card week-card">
      <div class="row">
        <button class="icon-btn" data-act="habit-week" data-n="-7" aria-label="Săptămâna trecută">${icon.left}</button>
        <div class="spacer" style="text-align:center">
          <div style="font-weight:500">${isNow ? 'Săptămâna asta' : `${shortDate(ws)} – ${shortDate(addDays(ws, 6))}`}</div>
          ${isNow ? `<div class="muted small">${shortDate(ws)} – ${shortDate(addDays(ws, 6))}</div>` : '<button class="btn small soft" style="margin-top:4px" data-act="habit-now">Înapoi la azi</button>'}
        </div>
        <button class="icon-btn" data-act="habit-week" data-n="7" ${isNow ? 'disabled' : ''} aria-label="Săptămâna următoare">${icon.right}</button>
      </div>
      <div class="wk-score"><b>${sc.pct}%</b><span>${sc.done} din ${sc.target} bife din ținta ta</span></div>
      <div class="progress" aria-hidden="true"><i style="width:${sc.pct}%"></i></div>
      ${isNow ? `<p class="muted small" style="margin-top:10px">${sc.target && left <= 0 ? 'Ai atins toate țintele săptămânii.' : sc.done ? `Mai ${left === 1 ? "e o bifă" : `sunt ${left} bife`} până la țintă. Continuăm azi.` : 'O bifă azi e un început bun.'}</p>` : ''}
    </section>
    <div class="stack habits" style="margin-top:14px">${sorted().filter(h => existed(h, ws)).map(h => habitRow(h, ws)).join('') || '<p class="empty">În săptămâna aceea nu aveai încă obiceiuri.</p>'}</div>
    <button class="btn soft block" style="margin-top:14px" data-act="habit-new">＋ Obicei nou</button>
    ${yearCard()}`;
}

function habitSheet(h) {
  const isNew = !h;
  h = h || { name: '', area: '', perWeek: 3, goalId: '' };
  openSheet(`
    <h2>${isNew ? 'Obicei nou' : 'Editează obiceiul'}</h2>
    <form data-submit="habit-save">
      <label class="field"><span>Obiceiul</span>
        <input class="input" name="name" required maxlength="60" value="${esc(h.name)}" placeholder="ex. Citesc 20 de minute" autocomplete="off"></label>
      <label class="field"><span>Aria</span>
        <select class="select" name="area" required><option value="" disabled ${h.area ? '' : 'selected'}>Alege aria</option>${areaOptions(h.area)}</select></label>
      <fieldset class="field plain"><legend>De câte ori pe săptămână</legend>
        <div class="chips wrap">${[1, 2, 3, 4, 5, 6, 7].map(n => `<label class="chip pick"><input class="sr-only" type="radio" name="perWeek" value="${n}" ${n === h.perWeek ? 'checked' : ''}>${n === 7 ? 'Zilnic' : n + '×'}</label>`).join('')}</div></fieldset>
      ${state.goals.length ? `<label class="field"><span>Susține un obiectiv (opțional)</span>
        <select class="select" name="goalId"><option value="">— niciunul —</option>${state.goals.map(g => `<option value="${g.id}" ${g.id === h.goalId ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></label>` : ''}
      <button class="btn block">${isNew ? 'Adaugă obiceiul' : 'Salvează'}</button>
      ${isNew ? '' : '<button type="button" class="btn danger block" data-act="habit-delete">Șterge obiceiul</button>'}
    </form>`, {
    'habit-save': form => {
      const f = formData(form);
      const data = { name: f.name.trim(), area: f.area || '', perWeek: Math.min(7, Math.max(1, +f.perWeek || 3)), goalId: f.goalId || '' };
      if (!data.name) return;
      update(s => {
        if (isNew) s.habits.push({ id: uid(), ...data, since: weekStart(), createdAt: Date.now() });
        else Object.assign(s.habits.find(x => x.id === h.id), data);
      });
      closeSheet();
    },
    'habit-delete': () => {
      if (!confirm('Ștergi obiceiul? Bifele lui dispar și ele.')) return;
      remove('Obicei șters', s => {
        s.habits = s.habits.filter(x => x.id !== h.id);
        for (const d of Object.keys(s.habitChecks)) {
          delete s.habitChecks[d][h.id];
          if (!Object.keys(s.habitChecks[d]).length) delete s.habitChecks[d];
        }
      });
      closeSheet();
    },
  });
}

export const actions = {
  'habit-new': () => habitSheet(null),
  'habit-edit': el => habitSheet(state.habits.find(h => h.id === el.dataset.id)),
  'habit-check': el => toggleHabit(el.dataset.id, el.dataset.d),
  'habit-week': el => { const next = addDays(shownWeek, +el.dataset.n); if (next <= weekStart()) { shownWeek = next; update(() => {}); } },
  'habit-now': () => { shownWeek = weekStart(); update(() => {}); },
  yw: el => {
    toast(el.getAttribute('aria-label'));
    if (el.dataset.w <= today()) { shownWeek = el.dataset.w; update(() => {}); window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  },
};
