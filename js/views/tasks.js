import { state, update } from '../store.js';
import { remove } from '../undo.js';
import { esc, uid, today, addDays, parseISO, weekStart, shortDate, MONTHS, DAYS_SHORT, cap, icon, formData, toast } from '../ui.js';
import * as pomo from '../pomodoro.js';
import * as chores from './chores.js';
import * as habits from './habits.js';

let day = today();
let week = weekStart();

/** Used by the home page: the day to show when Taskuri opens. */
export function openDay(d) { day = d; }

const tasksFor = (scope, key) => state.tasks.filter(t => t.scope === scope && t.key === key);

function taskList(scope, key, placeholder) {
  const list = tasksFor(scope, key).sort((a, b) => a.done - b.done || a.createdAt - b.createdAt);
  const house = scope === 'day' ? chores.choresOn(key) : [];
  const total = list.length + house.length;
  const done = list.filter(t => t.done).length + house.filter(c => chores.choreDoneOn(c, key)).length;
  return `
    ${total ? `<div class="row small muted" style="margin:4px 4px 0"><span>${done} din ${total} gata</span><span class="spacer"></span></div>
    <div class="progress"><i style="width:${done / total * 100}%"></i></div>` : ''}
    <form class="add-row" data-submit="add-task" data-scope="${scope}" data-key="${key}">
      <input name="text" placeholder="${placeholder}" maxlength="140" autocomplete="off" aria-label="Task nou">
      <button aria-label="Adaugă">＋</button>
    </form>
    ${list.length || !house.length ? `<div class="list">
      ${list.map(t => `
        <div class="item ${t.done ? 'done' : ''}">
          <button class="check" data-act="toggle" data-id="${t.id}" aria-label="${t.done ? 'Marchează nefăcut' : 'Marchează făcut'}"></button>
          <span class="txt">${esc(t.text)}</span>
          <button class="del" data-act="del" data-id="${t.id}" aria-label="Șterge">×</button>
        </div>`).join('') || '<p class="empty">Nimic aici încă. Adaugă primul task.</p>'}
    </div>` : ''}
    ${house.length ? chores.dayGroup(key) : ''}`;
}

function daily() {
  const d = parseISO(day);
  const days = Array.from({ length: 7 }, (_, i) => addDays(day, i - 3));
  return `
    <section class="glass date-panel">
      <div class="date-hero"><div class="month">${cap(MONTHS[d.getMonth()])} ${d.getDate()}</div></div>
      <div class="row" style="padding:0 4px">
        <button class="icon-btn" data-act="shift-day" data-n="-7" aria-label="Săptămâna trecută">${icon.left}</button>
        <span class="spacer"></span>
        ${day !== today() ? '<button class="btn small soft" data-act="go-today">Azi</button>' : ''}
        <span class="spacer"></span>
        <button class="icon-btn" data-act="shift-day" data-n="7" aria-label="Săptămâna viitoare">${icon.right}</button>
      </div>
      <div class="week" style="margin-top:10px">
        ${days.map((x, i) => {
          const off = Math.abs(i - 3);
          const dd = parseISO(x);
          const has = tasksFor('day', x).length || chores.choresOn(x).length;
          return `<button class="${x === day ? 'sel' : ''} ${has ? 'has' : ''}" style="transform:translateY(${off * off * 3}px)" data-act="pick-day" data-d="${x}">
            <span class="dn">${DAYS_SHORT[(dd.getDay() + 6) % 7]}</span><span class="dd">${dd.getDate()}</span></button>`;
        }).join('')}
      </div>
    </section>
    <div class="stack" style="margin-top:14px">${taskList('day', day, 'Ce ai de făcut azi?')}</div>`;
}

function weekly() {
  const end = addDays(week, 6);
  return `
    <section class="dark-card">
      <div class="row">
        <button class="icon-btn" style="background:#2e2a31;border-color:#3a353d;color:#fff" data-act="shift-week" data-n="-7" aria-label="Săptămâna trecută">${icon.left}</button>
        <div class="spacer" style="text-align:center">
          <div style="font-size:calc(24 * var(--uh));font-weight:500">${shortDate(week)} – ${shortDate(end)}</div>
          <div class="muted small">${week === weekStart() ? 'Săptămâna aceasta' : 'Săptămâna ' + shortDate(week)}</div>
        </div>
        <button class="icon-btn" style="background:#2e2a31;border-color:#3a353d;color:#fff" data-act="shift-week" data-n="7" aria-label="Săptămâna viitoare">${icon.right}</button>
      </div>
    </section>
    <div class="stack" style="margin-top:14px">${taskList('week', week, 'Obiectiv pentru săptămâna asta')}</div>
    ${weekReview()}`;
}

/** Three short lines at the end of the week. Nothing to fill in is required. */
function weekReview() {
  if (week > weekStart()) return '';
  const r = state.reviews[week] || {};
  const field = (name, label, ph) => `<label class="field"><span>${label}</span>
    <input class="input" name="${name}" maxlength="140" value="${esc(r[name] || '')}" placeholder="${ph}" autocomplete="off"></label>`;
  return `
    <section class="glass card review-card">
      <div class="card-title">Review-ul săptămânii</div>
      <p class="muted small" style="margin:4px 0 12px">Un minut, la final de săptămână. Câte un rând.</p>
      <form data-submit="review-save" class="review-form">
        ${field('good', 'Ce a mers', 'ex: am alergat de 3 ori')}
        ${field('drop', 'Ce las', 'ex: scrollatul seara')}
        <fieldset class="plain"><legend>3 priorități pentru săptămâna următoare</legend>
          ${[1, 2, 3].map(i => `<input class="input" name="p${i}" maxlength="80" value="${esc(r['p' + i] || '')}" placeholder="${i}." aria-label="Prioritatea ${i}" autocomplete="off">`).join('')}
        </fieldset>
        <button class="btn block">Salvează</button>
      </form>
    </section>`;
}

function focus() {
  const p = state.pomodoro;
  const R = 112, len = 2 * Math.PI * R;
  const sec = pomo.remaining(), total = pomo.durationOf(p.mode);
  const todayLog = p.log.filter(l => l.date === today());
  const mins = todayLog.reduce((a, l) => a + l.minutes, 0);
  const cycleDone = p.count % p.settings.every;

  return `
    <section class="glass pomo">
      <div class="segmented" style="width:100%;margin:0">
        ${Object.entries(pomo.MODE_LABEL).map(([k, v]) => `<button class="${p.mode === k ? 'on' : ''}" data-act="pomo-mode" data-m="${k}">${v}</button>`).join('')}
      </div>
      <div class="ring">
        <svg viewBox="0 0 250 250" aria-hidden="true">
          <defs><linearGradient id="pomoGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c2187a"/><stop offset="1" stop-color="#ff6f61"/></linearGradient></defs>
          <circle class="track" cx="125" cy="125" r="${R}"/>
          <circle class="bar" cx="125" cy="125" r="${R}" stroke-dasharray="${len}" style="stroke-dashoffset:${len * sec / total}" data-pomo-bar data-len="${len}"/>
        </svg>
        <div class="center"><div class="time" data-pomo-time>${pomo.fmt(sec)}</div><div class="mode">${pomo.MODE_LABEL[p.mode]}</div></div>
      </div>
      <div class="dots" aria-label="Sesiuni din ciclul curent">${Array.from({ length: p.settings.every }, (_, i) => `<i class="${i < cycleDone ? 'on' : ''}"></i>`).join('')}</div>
      <label class="add-row" style="width:100%;padding-right:18px">
        <input data-change="pomo-subject" value="${esc(p.subject)}" placeholder="Ce studiezi? (ex. Anatomie, cap. 3)" maxlength="60" aria-label="Materia">
      </label>
      <div class="row">
        <button class="btn soft" data-act="pomo-reset">Resetează</button>
        ${p.running ? '<button class="btn accent" data-act="pomo-pause">Pauză</button>' : `<button class="btn accent" data-act="pomo-start">${sec < total ? 'Continuă' : 'Start'}</button>`}
        <button class="btn soft" data-act="pomo-skip">Sari</button>
      </div>
    </section>

    <div class="stats" style="margin-top:14px">
      <div class="glass"><b>${todayLog.length}</b><span>sesiuni azi</span></div>
      <div class="glass"><b>${Math.floor(mins / 60)}h ${mins % 60}m</b><span>studiu azi</span></div>
      <div class="glass"><b>${p.log.filter(l => l.date >= weekStart()).length}</b><span>săptămâna asta</span></div>
    </div>

    <details class="glass card" style="margin-top:14px">
      <summary class="card-title" style="cursor:pointer">Durate (minute)</summary>
      <form class="grid-2" style="margin-top:12px" data-change="pomo-settings">
        <label class="field"><span>Focus</span><input class="input" type="number" inputmode="numeric" min="5" max="90" name="work" value="${p.settings.work}"></label>
        <label class="field"><span>Pauză scurtă</span><input class="input" type="number" inputmode="numeric" min="1" max="30" name="short" value="${p.settings.short}"></label>
        <label class="field"><span>Pauză lungă</span><input class="input" type="number" inputmode="numeric" min="5" max="60" name="long" value="${p.settings.long}"></label>
        <label class="field"><span>Pauză lungă după</span><input class="input" type="number" inputmode="numeric" min="2" max="8" name="every" value="${p.settings.every}"></label>
      </form>
    </details>`;
}

export default {
  render(sub) {
    const tab = sub || 'daily';
    return `
      <header class="topbar"><div><h1 class="page-title">Taskuri</h1></div></header>
      <nav class="segmented tasks-tabs five">
        <a href="#/tasks/daily" class="${tab === 'daily' ? 'on' : ''}">Zilnic</a>
        <a href="#/tasks/obiceiuri" class="${tab === 'obiceiuri' ? 'on' : ''}">Obiceiuri</a>
        <a href="#/tasks/weekly" class="${tab === 'weekly' ? 'on' : ''}">Săptămânal</a>
        <a href="#/tasks/casa" class="${tab === 'casa' ? 'on' : ''}">Casă</a>
        <a href="#/tasks/focus" class="${tab === 'focus' ? 'on' : ''}">Focus</a>
      </nav>
      ${tab === 'obiceiuri' ? habits.render() : tab === 'weekly' ? weekly() : tab === 'casa' ? chores.render() : tab === 'focus' ? focus() : daily()}`;
  },

  after(root) {
    const input = root.querySelector('.add-row input[name=text]');
    if (input && sessionStorage.getItem('aura.refocus')) { input.focus(); sessionStorage.removeItem('aura.refocus'); }
  },

  actions: {
    'review-save': form => {
      const f = formData(form), r = {};
      for (const k of ['good', 'drop', 'p1', 'p2', 'p3']) if (f[k]?.trim()) r[k] = f[k].trim();
      update(s => { if (Object.keys(r).length) s.reviews[week] = r; else delete s.reviews[week]; });
      toast(Object.keys(r).length ? 'Review salvat. Săptămână bună!' : 'Review gol, nimic de salvat');
    },
    ...chores.actions,
    ...habits.actions,
    'add-task': form => {
      const text = formData(form).text.trim();
      if (!text) return;
      update(s => s.tasks.push({ id: uid(), scope: form.dataset.scope, key: form.dataset.key, text, done: false, createdAt: Date.now() }));
      sessionStorage.setItem('aura.refocus', '1');
    },
    toggle: el => update(s => { const t = s.tasks.find(x => x.id === el.dataset.id); t.done = !t.done; }),
    del: el => remove('Task șters', s => { s.tasks = s.tasks.filter(x => x.id !== el.dataset.id); }),
    'pick-day': el => { day = el.dataset.d; update(() => {}); },
    'shift-day': el => { day = addDays(day, +el.dataset.n); update(() => {}); },
    'go-today': () => { day = today(); update(() => {}); },
    'shift-week': el => { week = addDays(week, +el.dataset.n); update(() => {}); },
    'pomo-mode': el => pomo.setMode(el.dataset.m),
    'pomo-reset': () => pomo.reset(),
    'pomo-skip': () => pomo.finish(true),
    'pomo-subject': el => update(s => { s.pomodoro.subject = el.value.trim(); }),
    'pomo-settings': (form, ev) => {
      const input = ev.target;
      const v = Math.max(+input.min, Math.min(+input.max, Math.round(+input.value || 0)));
      update(s => {
        s.pomodoro.settings[input.name] = v;
        if (!s.pomodoro.running) s.pomodoro.remaining = pomo.durationOf(s.pomodoro.mode);
      });
    },
  },
};
