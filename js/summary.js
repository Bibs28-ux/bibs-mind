// The monthly review: a plain-text summary of a month, to paste into a chat with Claude.
// She ticks what goes in; the cycle, money and journal stay out unless she adds them.
import { state } from './store.js';
import { MONTHS, addDays, weekStart, parseISO, today } from './ui.js';
import { AREAS } from './areas.js';
import { moodsOn, moodOf } from './moods.js';
import { goalProgress } from './views/goals.js';
import { statusName } from './views/projects.js';

export const PARTS = [
  ['goals', 'Obiective', true], ['habits', 'Obiceiuri', true], ['challenges', 'Provocări', true], ['projects', 'Proiecte', true], ['tasks', 'Taskuri', true],
  ['wheel', 'Roata vieții', true], ['reviews', 'Review-urile săptămânale', true],
  ['moods', 'Stări', true], ['sleep', 'Somn', true], ['water', 'Apă', true],
  ['cycle', 'Ciclu', false], ['money', 'Bani', false], ['journal', 'Jurnal', false],
];

const daysOf = mk => { const n = new Date(+mk.slice(0, 4), +mk.slice(5, 7), 0).getDate(); return Array.from({ length: n }, (_, i) => `${mk}-${String(i + 1).padStart(2, '0')}`); };
const inMonth = (d, mk) => d?.slice(0, 7) === mk;
const num = n => Math.round(n).toLocaleString('ro-RO');
const zile = n => n === 1 ? 'o zi' : `${n} ${n % 100 > 0 && n % 100 < 20 ? 'zile' : 'de zile'}`;
const nopti = n => n === 1 ? 'o noapte' : `${n} ${n % 100 > 0 && n % 100 < 20 ? 'nopți' : 'de nopți'}`;

const BUILD = {
  goals() {
    if (!state.goals.length) return '';
    return state.goals.map(g => { const p = goalProgress(g); return `- ${g.title} (${g.area}): ${p.reached ? 'atins' : `${p.d} din ${p.n} pași, ${p.pct}%`}`; }).join('\n');
  },
  habits(mk, ds) {
    if (!state.habits.length) return '';
    const weeks = new Set(ds.map(d => weekStart(d))).size;
    return state.habits.map(h => {
      const n = ds.filter(d => state.habitChecks[d]?.[h.id]).length;
      return `- ${h.name}: ${n === 1 ? 'o bifă' : `${n} bife`} (ținta: ${h.perWeek === 7 ? 'zilnic' : `${h.perWeek}× pe săptămână`}, cam ${h.perWeek * weeks} în ${weeks} săptămâni)`;
    }).join('\n');
  },
  challenges(mk, ds) {
    return state.challenges.map(c => {
      const on = ds.filter(d => d >= c.start && d < addDays(c.start, c.days) && d <= today());
      return on.length && `- ${c.name}: ${zile(on.filter(d => state.challengeDays[d]?.[c.id]).length)} din ${on.length} în luna asta`;
    }).filter(Boolean).join('\n');
  },
  projects() {
    return state.projects.map(p => `- ${p.title}: ${p.pct}%, ${statusName(p).toLowerCase()}`).join('\n');
  },
  tasks(mk) {
    const ts = state.tasks.filter(t => t.scope === 'day' && inMonth(t.key, mk));
    return ts.length ? `${ts.filter(t => t.done).length} din ${ts.length} taskuri zilnice făcute` : '';
  },
  wheel(mk) {
    const cur = state.lifeWheel[mk]; if (!cur) return '';
    const prevK = Object.keys(state.lifeWheel).filter(k => k < mk).sort().at(-1), prev = prevK && state.lifeWheel[prevK];
    return AREAS.filter(a => cur[a]).map(a => `- ${a}: ${cur[a]}/10${prev?.[a] ? ` (luna trecută ${prev[a]})` : ''}`).join('\n');
  },
  reviews(mk) {
    const ks = Object.keys(state.reviews).filter(k => inMonth(k, mk) || inMonth(addDays(k, 6), mk)).sort();
    return ks.map(k => { const r = state.reviews[k], p = [r.p1, r.p2, r.p3].filter(Boolean);
      return `Săptămâna din ${+k.slice(8)} ${MONTHS[+k.slice(5, 7) - 1]}:${r.good ? `\n  a mers: ${r.good}` : ''}${r.drop ? `\n  las: ${r.drop}` : ''}${p.length ? `\n  priorități: ${p.join('; ')}` : ''}`; }).join('\n');
  },
  moods(mk, ds) {
    const n = {}; let days = 0;
    for (const d of ds) { const ids = moodsOn(d); if (ids.length) days++; ids.forEach(id => { n[id] = (n[id] || 0) + 1; }); }
    if (!days) return '';
    return `${zile(days)} cu stări notate; cele mai dese: ${Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, c]) => `${moodOf(id)?.label || id} (${c})`).join(', ')}`;
  },
  sleep(mk) {
    const s = state.sleep.filter(x => inMonth(x.date, mk) && x.hours);
    return s.length ? `în medie ${(s.reduce((a, x) => a + x.hours, 0) / s.length).toFixed(1)} ore pe noapte (${nopti(s.length)} notate)` : '';
  },
  water(mk, ds) {
    const v = ds.map(d => state.water.days[d]).filter(Boolean);
    return v.length ? `în medie ${num(v.reduce((a, x) => a + x, 0) / v.length)} ml pe zi (${zile(v.length)} cu apă notată); ținta de ${num(state.water.goal)} ml atinsă: ${zile(v.filter(x => x >= state.water.goal).length).replace(/^0 de zile$/, 'încă nu')}` : '';
  },
  cycle(mk) {
    const ps = state.cycle.periods.filter(p => inMonth(p.start, mk));
    return ps.length ? ps.map(p => `menstruația a început pe ${+p.start.slice(8)}${p.end ? `, a durat ${zile(Math.round((parseISO(p.end) - parseISO(p.start)) / 864e5) + 1)}` : ''}`).join('; ') + `; ciclul mediu: ${state.cycle.avgCycle} zile` : '';
  },
  money(mk) {
    const ex = state.fin.expenses.filter(e => inMonth(e.date, mk)), inc = state.fin.incomes.filter(e => inMonth(e.date, mk));
    if (!ex.length && !inc.length) return '';
    const by = {}; ex.forEach(e => { by[e.cat || 'Altele'] = (by[e.cat || 'Altele'] || 0) + (+e.amount || 0); });
    const sum = a => a.reduce((t, e) => t + (+e.amount || 0), 0);
    return `venituri ${num(sum(inc))} lei, cheltuieli ${num(sum(ex))} lei; cele mai mari categorii: ${Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, v]) => `${c} ${num(v)} lei`).join(', ')}`;
  },
  journal(mk, ds) {
    return ds.filter(d => state.journal[d]?.a).map(d => `- ${+d.slice(8)}: ${state.journal[d].q} ${state.journal[d].a}`).join('\n');
  },
};

export function monthSummary(mk, parts) {
  const ds = daysOf(mk), name = `${MONTHS[+mk.slice(5, 7) - 1]} ${mk.slice(0, 4)}`;
  const body = PARTS.filter(([k]) => parts.has(k)).map(([k, label]) => {
    const t = BUILD[k](mk, ds);
    return t ? `${label}:\n${t}` : '';
  }).filter(Boolean);
  return `Rezumatul meu pentru ${name}, din aplicația de planificare.
Te rog ajută-mă cu review-ul lunii: ce a mers, ce las deoparte și 3 priorități pentru luna următoare. Fii blând și concret.

${body.length ? body.join('\n\n') : 'Nu am notat nimic din ce am bifat pentru luna asta.'}`;
}
