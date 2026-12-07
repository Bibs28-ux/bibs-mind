import { state, update } from '../store.js';
import { imageUrl } from '../images.js';
import { esc, today, longDate, shortDate, icon } from '../ui.js';
import { quoteOfDay } from '../data/quotes.js';
import { cycleInfo, lastSleep } from './health.js';
import * as pomo from '../pomodoro.js';
import { dueNow, upcoming } from './chores.js';
import { plan, lei } from './money.js';

export const MOODS = [
  { id: 'joy', label: 'Bucurie', color: '#ffd36e', face: 'M9 10.5h.01M15 10.5h.01|M8.5 14.5c1.8 2 5.2 2 7 0' },
  { id: 'calm', label: 'Calm', color: '#9fd3f5', face: 'M8 10.5c.6-.6 1.4-.6 2 0M14 10.5c.6-.6 1.4-.6 2 0|M9.5 15c1.5.8 3.5.8 5 0' },
  { id: 'tired', label: 'Obosită', color: '#c8b4f2', face: 'M8 11h2.2M13.8 11H16|M10 15.5h4' },
  { id: 'anx', label: 'Agitată', color: '#ffb38a', face: 'M9 10.5h.01M15 10.5h.01|M8.5 15.5l1.4-1 1.4 1 1.4-1 1.4 1 1.4-1' },
  { id: 'sad', label: 'Tristă', color: '#8fc0e8', face: 'M9 10.5h.01M15 10.5h.01|M9 16c1.8-1.6 4.2-1.6 6 0' },
];

function face(m) {
  const [eyes, mouth] = m.face.split('|');
  return `<svg viewBox="0 0 24 24" fill="none" stroke="#1f1a22" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${eyes}" stroke-width="${eyes.includes('h.01') ? 3.2 : 1.9}"/><path d="${mouth}"/></svg>`;
}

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

/** Shown only when something around the house is due or about to be. */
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

/** This month's plan from the Bani page. */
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

export default {
  render() {
    const d = today();
    const off = state.quoteOffset.date === d ? state.quoteOffset.n : 0;
    const [quote, author] = quoteOfDay(d, off);
    const intent = intentionOfDay();
    const mood = state.moods[d];

    const dayTasks = state.tasks.filter(t => t.scope === 'day' && t.key === d);
    const doneTasks = dayTasks.filter(t => t.done).length;
    const sleep = lastSleep();
    const cyc = cycleInfo();
    const steps = state.fitness.days[d]?.steps;
    const shopping = state.grocery.filter(g => !g.done).length;

    const tile = (href, color, value, label) =>
      `<a class="tile" href="${href}"><span class="dot" style="background:radial-gradient(circle at 35% 35%,#fff,${color})"></span><div><b>${value}</b><span>${label}</span></div></a>`;

    return `
      <header class="topbar">
        <a class="icon-btn" href="#/tasks" aria-label="Calendar">${icon.calendar}</a>
        <button class="icon-btn" data-act="settings" aria-label="Setări">${icon.gear}</button>
      </header>

      <section class="hero">
        <div class="orb" aria-hidden="true"></div>
        <h1 class="greeting">${greeting()}</h1>
        <p class="date">${longDate(d)}</p>
      </section>

      <div class="stack" style="margin-top:22px">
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
          <span><b style="font-size:20px;font-weight:500">Vision board 2027</b><br><span class="muted">Adaugă intențiile tale și apar aici, câte una pe zi.</span></span>
        </a>`}

        <section class="glass card">
          <div class="card-title">Cum te simți azi?</div>
          <div class="moods">
            ${MOODS.map(m => `
              <button class="mood ${mood === m.id ? 'on' : ''}" data-act="mood" data-id="${m.id}" aria-pressed="${mood === m.id}">
                <span class="ball" style="background:radial-gradient(circle at 35% 30%,#fff 0%,${m.color} 55%);color:${m.color}">${face(m)}</span>${m.label}
              </button>`).join('')}
          </div>
        </section>

        ${moneyCard()}
        ${choresCard()}

        <section class="tiles">
          ${tile('#/tasks', '#f48fb1', dayTasks.length ? `${doneTasks}/${dayTasks.length}` : '—', 'Taskuri azi')}
          ${tile('#/tasks/focus', '#ff8a65', `<span data-pomo-time>${pomo.fmt(pomo.remaining())}</span>`, `${pomo.todayCount()} sesiuni focus`)}
          ${tile('#/health/sleep', '#a98cf0', sleep ? `${sleep.hours.toFixed(1)}h` : '—', 'Somn')}
          ${tile('#/health/cycle', '#e8577e', cyc ? `Ziua ${cyc.day}` : '—', 'Ciclu')}
          ${tile('#/health/fitness', '#8fdcb4', steps ? steps.toLocaleString('ro-RO') : '—', 'Pași azi')}
          ${tile('#/kitchen/grocery', '#ffd36e', shopping || '—', 'De cumpărat')}
        </section>
      </div>`;
  },

  actions: {
    'next-quote': () => update(s => {
      const d = today();
      s.quoteOffset = { date: d, n: (s.quoteOffset.date === d ? s.quoteOffset.n : 0) + 1 };
    }),
    mood: el => update(s => {
      const d = today();
      s.moods[d] = s.moods[d] === el.dataset.id ? undefined : el.dataset.id;
    }),
  },
};
