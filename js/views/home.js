import { state, update } from '../store.js';
import { imageUrl } from '../images.js';
import { esc, count, uid, today, addDays, weekStart, parseISO, longDate, DAYS_SHORT, icon, openSheet, closeSheet, formData, toast } from '../ui.js';
import { quoteOfDay } from '../data/quotes.js';
import { cycleInfo, lastSleep } from './health.js';
import * as pomo from '../pomodoro.js';
import { dueNow, upcoming, choresOn, choreDoneOn } from './chores.js';
import { lensCard } from './lenses.js';
import { plan, lei } from './money.js';
import { moodCard, moodSheet } from '../moods.js';
import { habitsForToday, isChecked, toggleHabit } from './habits.js';
import { goalProgress } from './goals.js';
import { openDay } from './tasks.js';
import { areaColor } from '../areas.js';
import { readyLetters } from './year.js';
import { birthdayCard } from './people.js';
import { tripCard } from './travel.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const GLASS = 250;   // ml added or taken away with one tap

function greeting() {
  const h = new Date().getHours();
  const base = h < 5 ? 'Noapte liniștită' : h < 12 ? 'Bună dimineața' : h < 18 ? 'Bună ziua' : 'Bună seara';
  return state.profile.name ? `${base}, ${esc(state.profile.name)}!` : `${base}!`;
}

/** An intention from the current year's vision board, different each day. */
function intentionOfDay() {
  const year = new Date().getMonth() === 11 ? new Date().getFullYear() + 1 : new Date().getFullYear();
  const cards = state.vision.cards.filter(c => c.year === year && c.title);
  if (!cards.length) return null;
  const n = Math.floor(Date.now() / 86400000);
  return { card: cards[n % cards.length], year };
}

/* ---------- Today: tasks, habits, goals ---------- */
function dayTasks(d) {
  const tasks = state.tasks.filter(t => t.scope === 'day' && t.key === d), house = choresOn(d);
  return { tasks, done: tasks.filter(x => x.done).length + house.filter(c => choreDoneOn(c, d)).length, total: tasks.length + house.length };
}

/** The current week, Monday to Sunday. A day opens in Taskuri; a dot means something is planned, a tick that all of it is done. */
function weekStrip() {
  const t = today(), start = weekStart(t);
  return `
    <nav class="glass week-strip" aria-label="Săptămâna asta">${DAYS_SHORT.map((name, i) => {
      const d = addDays(start, i), x = dayTasks(d), all = x.total && x.done === x.total;
      return `<button class="${d === t ? 'now' : ''}" data-act="home-day" data-d="${d}" ${d === t ? 'aria-current="date"' : ''} aria-label="${longDate(d)}: ${x.total ? `${x.done} din ${x.total} făcute` : 'nimic planificat'}">
        <span>${name}</span><b>${parseISO(d).getDate()}</b><i class="${all ? 'all' : x.total ? 'some' : ''}"></i></button>`;
    }).join('')}</nav>`;
}

function todayNumbers(d = today()) {
  const { tasks, ...t } = dayTasks(d);
  const hs = habitsForToday(d);
  const h = { done: hs.filter(x => isChecked(x.id, d)).length, total: hs.length };
  const open = state.goals.filter(g => !goalProgress(g).reached && g.steps.length);
  const steps = open.reduce((a, g) => a + g.steps.length, 0), stepsDone = open.reduce((a, g) => a + goalProgress(g).d, 0);
  const g = { done: stepsDone, total: steps, count: open.length };
  const parts = [t, h, g].filter(x => x.total);
  const pct = parts.length ? Math.round(parts.reduce((a, x) => a + x.done / x.total, 0) / parts.length * 100) : 0;
  return { t, h, g, pct, any: parts.length > 0, tasks, hs };
}

const RINGS = [['t', 88, '#e8577e'], ['h', 70, '#8f6fe0'], ['g', 52, '#f08a4b']];
function rings(n) {
  return `<svg class="rings" viewBox="0 0 200 200" aria-hidden="true">${RINGS.map(([k, r, c]) => {
    const len = 2 * Math.PI * r, f = n[k].total ? n[k].done / n[k].total : 0;
    return `<circle cx="100" cy="100" r="${r}" fill="none" stroke="${c}" stroke-opacity=".16" stroke-width="13"/>
      <circle class="ring-fg" cx="100" cy="100" r="${r}" fill="none" stroke="${c}" stroke-width="13" stroke-linecap="round"
        stroke-dasharray="${len.toFixed(1)}" style="--len:${len.toFixed(1)};stroke-dashoffset:${(len * (1 - f)).toFixed(1)}" transform="rotate(-90 100 100)" ${f ? '' : 'visibility="hidden"'}/>`;
  }).join('')}</svg>`;
}

function legendRow(color, label, value, href) {
  return `<a class="legend-row" href="${href}"><i style="background:${color}" aria-hidden="true"></i><span>${label}</span><b>${value}</b></a>`;
}

function todayCard(n) {
  const head = `<div class="today-head"><h1 class="greeting">${greeting()}</h1><p class="date">${longDate()}</p></div>`;
  if (!n.any && !state.habits.length && !state.goals.length) return `
    <section class="glass today-card empty">
      ${head}
      <div class="orb small" aria-hidden="true"></div>
      <p class="lead">Ziua ta începe cu un singur lucru mic.</p>
      <p class="muted small">Alege un obicei pe care vrei să-l ții în 2027. Restul se adaugă pe drum.</p>
      <a class="btn accent block" href="#/tasks/obiceiuri" data-act="first-habit">Alege primul obicei</a>
    </section>`;
  const val = (x, unit) => x.total ? `${x.done}/${x.total}${unit || ''}` : '—';
  return `
    <section class="glass today-card" aria-label="Azi: ${n.pct}% din ziua ta">
      ${head}
      <div class="today-body">
        <div class="rings-wrap">
          <div class="orb small" aria-hidden="true"></div>
          ${rings(n)}
          <div class="rings-mid"><b>${n.pct}%</b><span>${n.pct >= 100 ? 'ziua e completă' : 'din ziua ta'}</span></div>
        </div>
        <div class="legend">
          ${legendRow('#e8577e', 'Taskuri', n.t.total ? `${n.t.done}/${n.t.total}` : 'niciunul', '#/tasks')}
          ${legendRow('#8f6fe0', 'Obiceiuri', n.h.total ? `${n.h.done}/${n.h.total}` : state.habits.length ? 'ținte atinse' : 'adaugă', '#/tasks/obiceiuri')}
          ${legendRow('#f08a4b', 'Obiective', n.g.total ? `${Math.round(n.g.done / n.g.total * 100)}%` : 'adaugă', '#/vision/goals')}
        </div>
      </div>
    </section>`;
}

function todayList(n) {
  const d = today();
  const tasks = [...n.tasks].sort((a, b) => a.done - b.done || a.createdAt - b.createdAt);
  const shown = tasks.slice(0, 6);
  return `
    <section class="today-list">
      ${n.hs.length ? `<div class="group-label">Obiceiuri azi</div>
      <div class="list">${n.hs.map(h => {
        const on = isChecked(h.id, d);
        return `<div class="item ${on ? 'done' : ''}">
          <button class="check" data-act="home-habit" data-id="${h.id}" aria-pressed="${on}" aria-label="${on ? 'Debifează' : 'Bifează'}: ${esc(h.name)}"></button>
          <span class="txt">${esc(h.name)}<div class="meta"><i class="adot" style="background:${areaColor(h.area)}" aria-hidden="true"></i>${esc(h.area || '')}</div></span>
        </div>`;
      }).join('')}</div>` : ''}
      <div class="group-label">Taskuri azi</div>
      <form class="add-row" data-submit="home-task">
        <input name="text" placeholder="Adaugă un task" maxlength="140" autocomplete="off" enterkeyhint="done" aria-label="Task nou pentru azi">
        <button aria-label="Adaugă">＋</button>
      </form>
      ${shown.length ? `<div class="list" style="margin-top:8px">${shown.map(t => `
        <div class="item ${t.done ? 'done' : ''}">
          <button class="check" data-act="home-toggle" data-id="${t.id}" aria-pressed="${t.done}" aria-label="${t.done ? 'Marchează nefăcut' : 'Marchează făcut'}: ${esc(t.text)}"></button>
          <span class="txt">${esc(t.text)}</span>
        </div>`).join('')}</div>` : ''}
      ${tasks.length > shown.length ? `<a class="more-link" href="#/tasks">Vezi toate cele ${tasks.length}</a>` : ''}
    </section>`;
}

/* ---------- Water ---------- */
const waterToday = () => state.water.days[today()] || 0;
function waterCard() {
  const ml = waterToday(), goal = state.water.goal, pct = Math.min(100, Math.round(ml / goal * 100));
  const fmt = v => v.toLocaleString('ro-RO');
  return `
    <section class="glass water-card">
      <div class="glass-jar" role="img" aria-label="Apă: ${fmt(ml)} din ${fmt(goal)} ml, ${pct}%">
        <div class="water-fill" style="transform:translateY(${100 - pct}%)" data-pct="${pct}">
          <svg class="wave" viewBox="0 0 240 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0 10 Q 30 0 60 10 T 120 10 T 180 10 T 240 10 V20 H0 Z"/></svg>
        </div>
      </div>
      <div class="water-info">
        <div class="card-title">Apă</div>
        <div class="water-ml"><b>${fmt(ml)}</b> ml</div>
        <button class="link-btn" data-act="water-goal">din ${fmt(goal)} ml · ${pct}%</button>
        <div class="water-btns">
          <button class="icon-btn" data-act="water" data-n="-1" ${ml ? '' : 'disabled'} aria-label="Scoate un pahar (${GLASS} ml)">−</button>
          <button class="btn small" data-act="water" data-n="1" aria-label="Adaugă un pahar (${GLASS} ml)">＋ ${GLASS} ml</button>
        </div>
      </div>
    </section>`;
}
let lastWater = null;   // fill level drawn last time, so a tap moves the water from there

/* ---------- Secondary cards ---------- */
function choresCard() {
  const now = dueNow(), soon = upcoming().filter(c => !now.includes(c));
  if (!now.length && !soon.length) return '';
  const names = [...now, ...soon].slice(0, 3).map(c => esc(c.name)).join(' · ');
  return `
        <a class="glass card row" href="#/tasks/casa">
          <span class="dot" style="width:34px;height:34px;border-radius:50%;flex:none;background:radial-gradient(circle at 35% 35%,#fff,#9fd3f5)"></span>
          <span style="flex:1;min-width:0"><span class="card-title">Casă</span><br>
            <b style="font-weight:500">${now.length ? `${now.length} de făcut` : ''}${now.length && soon.length ? ' · ' : ''}${soon.length ? `${soon.length} în curând` : ''}</b><br>
            <span class="muted small">${names}</span></span>
          <span class="chev">${icon.right}</span>
        </a>`;
}

function moneyCard() {
  if (!state.fin.incomes.length && !state.fin.expenses.length) return '';
  const pl = plan();
  const left = pl.wants - pl.spent.tine, toSave = pl.savings - pl.spent.eco;
  return `
        <a class="glass card row" href="#/bani">
          <span class="dot" style="width:34px;height:34px;border-radius:50%;flex:none;background:radial-gradient(circle at 35% 35%,#fff,#8fdcb4)"></span>
          <span style="flex:1;min-width:0"><span class="card-title">Planul lunii</span><br>
            <b style="font-weight:500">${left >= 0 ? `Pentru tine: mai ai ${lei(left)}` : `Pentru tine: peste plan cu ${lei(-left)}`}</b><br>
            <span class="muted small">${toSave > 0 ? `de pus deoparte: ${lei(toSave)}` : pl.savings > 0 ? 'economiile lunii sunt puse ✨' : 'vezi sfaturile pentru luna asta'}</span></span>
          <span class="chev">${icon.right}</span>
        </a>`;
}

/** Small tiles, only for what has something to show. */
function tiles() {
  const d = today();
  const sleep = lastSleep(), cyc = cycleInfo(), steps = state.fitness.days[d]?.steps;
  const shopping = state.grocery.filter(g => !g.done).length;
  const tile = (href, color, value, label) =>
    `<a class="tile" href="${href}"><span class="dot" style="background:radial-gradient(circle at 35% 35%,#fff,${color})"></span><div><b>${value}</b><span>${label}</span></div></a>`;
  const list = [
    tile('#/tasks/focus', '#ff8a65', `<span data-pomo-time>${pomo.fmt(pomo.remaining())}</span>`, `${count(pomo.todayCount(), 'sesiune', 'sesiuni')} focus`),
    sleep && tile('#/health/sleep', '#a98cf0', `${sleep.hours.toFixed(1)}h`, 'Somn'),
    cyc && tile('#/health/cycle', '#e8577e', `Ziua ${cyc.day}`, 'Ciclu'),
    steps && tile('#/health/fitness', '#8fdcb4', steps.toLocaleString('ro-RO'), 'Pași azi'),
    shopping && tile('#/kitchen/grocery', '#ffd36e', shopping, 'De cumpărat'),
  ].filter(Boolean);
  return `<section class="tiles">${list.join('')}</section>`;
}

export default {
  render() {
    const d = today();
    const off = state.quoteOffset.date === d ? state.quoteOffset.n : 0;
    const [quote, author] = quoteOfDay(d, off);
    const intent = intentionOfDay();
    const n = todayNumbers(d);
    const started = n.any || state.habits.length || state.goals.length;

    return `
      <header class="topbar">
        <a class="icon-btn" href="#/tasks" aria-label="Calendar">${icon.calendar}</a>
        <button class="icon-btn" data-act="settings" aria-label="Setări">${icon.gear}</button>
      </header>

      <div class="stack home-main">
        ${started ? weekStrip() : ''}
        ${todayCard(n)}
        ${started ? todayList(n) : ''}
        ${waterCard()}
      </div>
      <div class="stack home-side" style="margin-top:14px">
        ${readyLetters().length ? `<a class="glass card row letter-ready" href="#/vision/anul"><span class="env" aria-hidden="true"></span>
          <span style="flex:1;min-width:0"><span class="card-title">Scrisoare către mine</span><br><b style="font-weight:500">A sosit ziua în care s-o deschizi</b></span><span class="chev">${icon.right}</span></a>` : ''}
        ${birthdayCard()}
        ${tripCard()}
        ${moodCard(d)}
        <article class="glass quote-card">
          <div class="card-title">Citatul zilei</div>
          <blockquote>„${esc(quote)}”</blockquote>
          <div class="row">
            <cite>${esc(author)}</cite>
            <span class="spacer"></span>
            <button class="icon-btn" data-act="next-quote" aria-label="Alt citat">${icon.refresh}</button>
          </div>
        </article>
        ${intent ? `
        <a class="glass intent-card" href="#/vision">
          <span class="thumb ${intent.card.image ? '' : 'g' + (intent.card.order % 5)}" ${intent.card.image ? `style="background-image:url(${imageUrl(intent.card.image)})"` : ''}></span>
          <span><span class="card-title">Intenția zilei · ${intent.year}</span><b>${esc(intent.card.title)}</b>${intent.card.note ? `<span class="muted small">${esc(intent.card.note)}</span>` : ''}</span>
        </a>` : `
        <a class="dark-card row" href="#/vision">
          <span><b style="font-size:calc(20 * var(--uh));font-weight:500">Vision board 2027</b><br><span class="muted">Adaugă intențiile tale și apar aici, câte una pe zi.</span></span>
        </a>`}
        ${lensCard()}
        ${moneyCard()}
        ${choresCard()}
        ${tiles()}
      </div>`;
  },

  /** Rings fill only when the page is opened; a tick later just redraws them in place. */
  after(root, sub, entering) {
    if (entering && !still.matches) root.querySelector('.today-card')?.classList.add('enter');
    const fill = root.querySelector('.water-fill');
    if (fill) {
      const pct = +fill.dataset.pct, from = entering ? 0 : lastWater;
      if (from !== null && from !== pct && !still.matches) {
        fill.animate([{ transform: `translateY(${100 - from}%)` }, { transform: `translateY(${100 - pct}%)` }], { duration: entering ? 900 : 500, easing: 'cubic-bezier(.22,1,.36,1)' });
      }
      lastWater = pct;
    }
    if (sessionStorage.getItem('aura.refocus-home')) {
      sessionStorage.removeItem('aura.refocus-home');
      root.querySelector('[data-submit="home-task"] input')?.focus();
    }
  },

  actions: {
    'next-quote': () => update(s => {
      const d = today();
      s.quoteOffset = { date: d, n: (s.quoteOffset.date === d ? s.quoteOffset.n : 0) + 1 };
    }),
    'home-day': el => { openDay(el.dataset.d); location.hash = '#/tasks/daily'; },
    'mood-open': el => moodSheet(el.dataset.d),
    'home-habit': el => toggleHabit(el.dataset.id, today()),
    'home-toggle': el => update(s => { const t = s.tasks.find(x => x.id === el.dataset.id); if (t) t.done = !t.done; }),
    'home-task': form => {
      const text = formData(form).text.trim();
      if (!text) return;
      sessionStorage.setItem('aura.refocus-home', '1');
      update(s => s.tasks.push({ id: uid(), scope: 'day', key: today(), text, done: false, createdAt: Date.now() }));
    },
    'first-habit': () => setTimeout(() => document.querySelector('[data-act="habit-new"]')?.click(), 60),
    water: el => update(s => {
      const d = today();
      const v = Math.max(0, Math.min(10000, (s.water.days[d] || 0) + GLASS * +el.dataset.n));
      if (v) s.water.days[d] = v; else delete s.water.days[d];
    }),
    'water-goal': () => openSheet(`
      <h2>Ținta de apă</h2>
      <form data-submit="water-goal-save">
        <label class="field"><span>Cât vrei să bei pe zi (ml)</span>
          <input class="input" type="number" name="goal" inputmode="numeric" min="500" max="5000" step="250" value="${state.water.goal}" required></label>
        <p class="muted small">Un pahar e ${GLASS} ml. ${state.water.goal / GLASS} pahare pe zi acum.</p>
        <button class="btn block">Salvează</button>
      </form>`, {
      'water-goal-save': form => {
        const v = Math.round(+formData(form).goal / 50) * 50;
        if (!(v >= 500 && v <= 5000)) { toast('Alege între 500 și 5.000 ml'); return; }
        update(s => { s.water.goal = v; });
        closeSheet();
      },
    }),
  },
};
