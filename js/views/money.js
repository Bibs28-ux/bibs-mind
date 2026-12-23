// Finances: monthly plan with advice, savings, expenses, income sources and where the money sits.
import { state, update } from '../store.js';
import { esc, uid, today, addDays, parseISO, iso, daysBetween, shortDate, MONTHS, cap, icon, openSheet, closeSheet, formData, toast } from '../ui.js';
import { CATS, SOURCES } from '../data/finance.js';

/* =========================================================
   Helpers
   ========================================================= */
const F = () => state.fin;
const sum = (list, k = 'amount') => list.reduce((a, x) => a + (+x[k] || 0), 0);
/** Reads an amount as people type it: 1250, 1.250, 1 250, 1.250,50, 12,5 or 12.50. */
export const num = v => {
  let s = String(v ?? '').replace(/[^\d.,-]/g, '');
  const dec = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  // Exactly three digits after the last mark means thousands.
  const isThousands = dec > 0 && /^\d{3}$/.test(s.slice(dec + 1)) && !/^-?0*[.,]/.test(s);
  if (dec >= 0) s = s.slice(0, dec).replace(/[.,]/g, '') + (isThousands ? '' : '.') + s.slice(dec + 1);
  const n = parseFloat(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
};
export const lei = n => `${Math.round(n).toLocaleString('ro-RO')} lei`;
const cat = k => CATS.find(c => c[0] === k) || CATS[CATS.length - 1];
const sources = () => [...new Set([...SOURCES, ...F().incomes.map(x => x.src).filter(Boolean)])];
const startDay = () => Math.min(28, Math.max(1, +F().startDay || 1));

/** The budget month that contains a date, moved by `offset` months. */
export function period(date = today(), offset = 0) {
  const sd = startDay(), d = parseISO(date);
  let y = d.getFullYear(), m = d.getMonth();
  if (d.getDate() < sd) m -= 1;
  const start = new Date(y, m + offset, sd), next = new Date(y, m + offset + 1, sd);
  const s = iso(start), e = addDays(iso(next), -1);
  const label = sd === 1 ? `${cap(MONTHS[start.getMonth()])} ${start.getFullYear()}` : `${shortDate(s)} – ${shortDate(e)}`;
  return { start: s, end: e, label };
}
const inP = (p, d) => d >= p.start && d <= p.end;
const incomesIn = p => F().incomes.filter(x => inP(p, x.date));
const expensesIn = p => F().expenses.filter(x => inP(p, x.date));
const savedIn = p => {
  const sav = new Set(F().accounts.filter(a => a.savings).map(a => a.id));
  return F().transfers.filter(t => inP(p, t.date)).reduce((a, t) => a + (sav.has(t.to) ? t.amount : 0) - (sav.has(t.from) ? t.amount : 0), 0);
};

/** Income and spending for the last n budget months (oldest first). */
function history(n = 6, from = 0) {
  return Array.from({ length: n }, (_, i) => {
    const p = period(today(), from - (n - 1 - i));
    return { p, inc: sum(incomesIn(p)), exp: sum(expensesIn(p)) };
  });
}
function averages() {
  const full = history(12, -1).filter(h => h.inc > 0 && h.exp > 0);
  if (!full.length) return null;
  const inc = sum(full, 'inc') / full.length, exp = sum(full, 'exp') / full.length;
  return { inc, exp, months: full.length };
}
const round50 = n => Math.max(0, Math.round(n / 50) * 50);

/* ---------- Monthly plan: how to split what came in this month ---------- */
const FIXED_CATS = ['casa', 'rate', 'abonamente'];
export const BUCKETS = [
  { id: 'fixe', label: 'Fixe', hint: 'chirie, rate, abonamente', color: '#c8b4f2', cats: FIXED_CATS },
  { id: 'nec', label: 'Necesare', hint: 'mâncare, mașină, animale, sănătate, studii', color: '#9fd3f5', cats: ['mancare', 'masina', 'tofu', 'sanatate', 'dezvoltare'] },
  { id: 'tine', label: 'Pentru tine', hint: 'haine, beauty, cadouri, ieșiri, călătorii', color: '#f48fb1', cats: ['cumparaturi', 'frumusete', 'cadouri', 'calatorii', 'altele'] },
  { id: 'eco', label: 'Economii', hint: 'mutate în contul de economii', color: '#8fdcb4', cats: [] },
];
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };

/** What a typical month costs, per category (median of past months, so one-off spikes don't count). */
function typicalMonth() {
  const months = Array.from({ length: 12 }, (_, i) => period(today(), -1 - i)).map(expensesIn).filter(l => l.length);
  const out = {};
  for (const [k] of CATS) out[k] = round50(median(months.map(l => sum(l.filter(e => e.cat === k)))));
  return { cats: out, months: months.length };
}

const bucketOf = e => (e.fixedId || FIXED_CATS.includes(e.cat) ? 'fixe' : BUCKETS[1].cats.includes(e.cat) ? 'nec' : 'tine');

export function plan() {
  const f = F(), p = period();
  const incs = incomesIn(p);
  const got = sum(incs);
  const estimated = got <= 0;
  const income = estimated ? (+f.planIncome || 0) : got;
  const salary = sum(incs.filter(x => x.src === 'Salariu'));
  const vouchers = sum(incs.filter(x => x.src === 'Bonuri de masă'));
  const extra = got - salary - vouchers;
  const typ = typicalMonth();

  const fixed = sum(f.fixed);
  const room = income - fixed;
  const needTyp = sum(BUCKETS[1].cats.map(k => ({ amount: typ.cats[k] })));
  const wantTyp = sum(BUCKETS[2].cats.map(k => ({ amount: typ.cats[k] })));
  const needs = Math.min(needTyp, Math.max(0, room));
  const after = Math.max(0, room - needs);
  const saveIdeal = round50(income * 0.2), saveMin = round50(income * 0.1);
  const savings = f.saveGoal > 0 ? Math.min(after, f.saveGoal) : Math.min(after, Math.max(saveIdeal, after - wantTyp));
  const wants = after - savings;

  const share = (cats, total, typTotal) => Object.fromEntries(cats.map(k =>
    [k, typTotal ? round50(typ.cats[k] * total / typTotal) : round50(total / cats.length)]));
  const catPlan = { ...share(BUCKETS[1].cats, needs, needTyp), ...share(BUCKETS[2].cats, wants, wantTyp) };

  const exps = expensesIn(p);
  const spent = { fixe: 0, nec: 0, tine: 0, eco: savedIn(p) };
  const catSpent = {};
  for (const e of exps) { spent[bucketOf(e)] += e.amount; catSpent[e.cat] = (catSpent[e.cat] || 0) + e.amount; }

  const days = daysBetween(today(), p.end) + 1;
  return { p, income, got, estimated, salary, vouchers, extra, fixed, room, needs, wants, savings, saveIdeal, saveMin,
    needTyp, wantTyp, typ, catPlan, catSpent, spent, planned: { fixe: fixed, nec: needs, tine: wants, eco: savings },
    days, weeks: Math.max(1, Math.ceil(days / 7)) };
}

/** Plain advice for this month, from the plan and the history. */
function tips(pl) {
  const t = [], f = F();
  const pct = n => Math.round(n / pl.income * 100);
  if (pl.estimated) t.push(`Încă n-ai notat venituri pe ${pl.p.label.toLowerCase()}, așa că planul pornește de la venitul estimat de ${lei(pl.income)}. Când notezi salariul și banii extra, planul se reface singur.`);
  else if (pl.extra > 0) t.push(`Luna asta ai ${lei(pl.extra)} venituri extra pe lângă salariu. O regulă bună: jumătate din banii extra merg direct la economii, cealaltă jumătate e a ta.`);
  if (pl.room < 0) {
    t.push(`Costurile fixe (${lei(pl.fixed)}) trec de venitul lunii (${lei(pl.income)}). Luna asta prioritatea e să acoperi fixele; nu pune nimic deoparte până nu intră alți bani.`);
    return t;
  }
  t.push(pct(pl.fixed) > 50
    ? `Chiria, ratele și abonamentele iau ${pct(pl.fixed)}% din venit. Se recomandă sub 50%, așa că merită să verifici ce abonament poți opri.`
    : `Chiria, ratele și abonamentele iau ${pct(pl.fixed)}% din venit, sub pragul de 50%. E bine.`);
  if (pl.savings > 0) t.push(`Mută <b>${lei(pl.savings)}</b> (${pct(pl.savings)}%) în economii imediat ce intră salariul, nu la sfârșit de lună. Ce rămâne „pentru la final” de obicei se cheltuie.`);
  if (pl.savings < pl.saveMin) t.push(`Luna asta nu ies 10% pentru economii (${lei(pl.saveMin)}). Pune măcar cât poți, chiar și 100–200 lei, ca să păstrezi obiceiul.`);
  if (pl.wants > 0) t.push(`Pentru tine (haine, beauty, ieșiri) ai ${lei(pl.wants)}, adică ≈ ${lei(pl.wants / pl.weeks)} pe săptămână până la sfârșitul lunii.`);
  if (pl.wantTyp > pl.wants * 1.3 && pl.wantTyp > 0) {
    const top = BUCKETS[2].cats.map(k => [k, pl.typ.cats[k]]).sort((a, b) => b[1] - a[1])[0];
    t.push(`De obicei cheltui ≈ ${lei(pl.wantTyp)} pe lună pe lucruri pentru tine, cel mai mult pe ${cat(top[0])[1].toLowerCase()} (≈ ${lei(top[1])}). Luna asta ai mai puțin. Alege dinainte 1–2 lucruri care contează și amână restul 48 de ore înainte să cumperi.`);
  }
  for (const b of BUCKETS.slice(1, 3)) {
    const over = pl.spent[b.id] - pl.planned[b.id];
    if (over > 0 && pl.planned[b.id] >= 0) t.push(`La „${b.label}” ai trecut de plan cu ${lei(over)}. Recuperează din „${b.id === 'nec' ? 'Pentru tine' : 'Necesare'}”, nu din economii.`);
  }
  if (pl.vouchers > 0) t.push(`Bonurile de masă (${lei(pl.vouchers)}) acoperă o parte din mâncare. Folosește-le întâi pe ele, ca banii de pe card să rămână pentru restul.`);
  const sav = totalOf(f.accounts.filter(a => a.savings));
  const cushion = round50((pl.fixed + pl.needTyp) * 3);
  if (f.accounts.some(a => balanceOf(a)) && sav < cushion) t.push(`Fondul de urgență: ai ${lei(sav)} din ≈ ${lei(cushion)} (3 luni de fixe și necesare). Până îl completezi, economiile merg acolo.`);
  return t;
}

/** What has moved through an account since its starting amount (incomes, expenses, transfers). */
function flowOf(id, f = F()) {
  const amt = x => +x.amount || 0;
  return f.incomes.reduce((a, x) => a + (x.acc === id ? amt(x) : 0), 0)
    - f.expenses.reduce((a, x) => a + (x.acc === id ? amt(x) : 0), 0)
    + f.transfers.reduce((a, t) => a + (t.to === id ? amt(t) : 0) - (t.from === id ? amt(t) : 0), 0);
}
/** Balance is worked out from the starting amount and what was logged, so the phone and the laptop can't disagree on it. */
export const balanceOf = (a, f = F()) => Math.round(((+a.start || 0) + flowOf(a.id, f)) * 100) / 100;
const totalOf = list => list.reduce((s, a) => s + balanceOf(a), 0);

/* =========================================================
   Pieces
   ========================================================= */
let off = 0;   // month shown in Cheltuieli / Venituri

const bars = rows => {
  const max = Math.max(...rows.map(r => r.value), 1);
  return rows.map(r => `
    <div class="catrow"><span><i class="cdot" style="background:${r.color}"></i>${esc(r.label)}</span><b>${lei(r.value)}</b>
      <span class="track"><i style="width:${r.value / max * 100}%;background:${r.color}"></i></span></div>`).join('');
};

function txItem(x, kind) {
  const c = kind === 'exp' ? cat(x.cat) : null;
  const acc = x.acc && F().accounts.find(a => a.id === x.acc);
  return `
    <button class="tx" data-act="fin-edit" data-kind="${kind}" data-id="${x.id}">
      <i class="cdot" style="background:${kind === 'exp' ? c[2] : '#8fdcb4'}"></i>
      <span class="tx-txt">${esc(x.name)}<span class="meta">${shortDate(x.date)} · ${esc(kind === 'exp' ? c[1] : x.src)}${acc ? ' · ' + esc(acc.name) : ''}${x.fixedId ? ' · fix' : ''}</span></span>
      <b class="${kind === 'inc' ? 'plus' : ''}">${kind === 'inc' ? '+' : '−'}${lei(x.amount)}</b>
    </button>`;
}

function monthNav(p) {
  return `
    <div class="row" style="margin:2px 0 12px">
      <button class="icon-btn" data-act="fin-off" data-n="-1" aria-label="Luna trecută">${icon.left}</button>
      <b class="spacer" style="text-align:center;font-weight:500;font-size:calc(17 * var(--u))">${p.label}</b>
      <button class="icon-btn" data-act="fin-off" data-n="1" aria-label="Luna următoare" ${off >= 0 ? 'disabled style="opacity:.3"' : ''}>${icon.right}</button>
    </div>`;
}

/* =========================================================
   Tabs
   ========================================================= */
function budgetTab() {
  const f = F(), pl = plan();
  const fixedPaid = fx => expensesIn(pl.p).some(e => e.fixedId === fx.id);
  const today_ = expensesIn(pl.p).filter(e => e.date === today());
  const total = Math.max(pl.income, 1);
  const bar = (spent, planned) => {
    const over = planned > 0 ? spent > planned : spent > 0;
    return `<div class="progress"><i style="width:${planned > 0 ? Math.min(100, spent / planned * 100) : spent > 0 ? 100 : 0}%;${over ? 'background:#e8577e' : ''}"></i></div>`;
  };
  const catLines = b => b.cats.map(k => ({ k, plan: pl.catPlan[k] || 0, spent: pl.catSpent[k] || 0 }))
    .filter(r => r.plan || r.spent)
    .map(r => `<div class="row small"><span><i class="cdot" style="background:${cat(r.k)[2]}"></i>${cat(r.k)[1]}</span><span class="spacer"></span><span class="${r.plan && r.spent > r.plan ? 'st late' : 'muted'}">${lei(r.spent)} / ${lei(r.plan)}</span></div>`).join('');

  const bucketCard = b => {
    const planned = pl.planned[b.id], spent = pl.spent[b.id];
    const left = planned - spent;
    return `
    <section class="glass card stack" style="margin-top:14px">
      <div class="row"><i class="cdot" style="background:${b.color};width:12px;height:12px"></i><div class="card-title" style="margin-left:-2px">${b.label}</div><span class="spacer"></span><b style="font-weight:500">${lei(planned)}</b></div>
      <div class="small muted" style="margin-top:-8px">${b.hint}</div>
      ${bar(spent, planned)}
      <div class="row small"><span class="muted">${b.id === 'eco' ? 'Pus deoparte' : 'Cheltuit'} ${lei(spent)}</span><span class="spacer"></span>
        <span class="${left < 0 && b.id !== 'eco' ? 'st late' : 'muted'}">${b.id === 'eco' ? (left > 0 ? `mai ai de pus ${lei(left)}` : 'gata ✨') : left >= 0 ? `mai ai ${lei(left)}` : `peste plan cu ${lei(-left)}`}</span></div>
      ${b.id === 'fixe' ? `
      <div class="list">
        ${f.fixed.map(fx => `
          <div class="item ${fixedPaid(fx) ? 'done' : ''}">
            <button class="check" data-act="fin-fixed-paid" data-id="${fx.id}" aria-label="${fixedPaid(fx) ? 'Anulează plata' : 'Marchează plătit luna asta'}"></button>
            <button class="txt chore-txt" data-act="fin-fixed" data-id="${fx.id}">${esc(fx.name)}<div class="meta">${fixedPaid(fx) ? 'plătit luna asta' : 'de plătit'}</div></button>
            <b style="font-weight:500">${lei(fx.amount)}</b>
          </div>`).join('')}
        <button class="btn soft block small" data-act="fin-fixed" data-id="">＋ Cost fix</button>
      </div>` : b.id === 'eco' ? (left > 0 && pl.savings > 0 ? `<button class="btn block" data-act="fin-save-now">Am pus deoparte ${lei(left)}</button>` : '') : catLines(b)}
    </section>`;
  };

  if (pl.income <= 0) return `
    <section class="dark-card">
      <div class="muted small">Planul pentru ${pl.p.label.toLowerCase()}</div>
      <div class="fin-big" style="font-size:calc(30 * var(--uh))">Hai să-l facem</div>
      <div class="muted small">Notează ce ai câștigat luna asta, sau cât câștigi de obicei, și îți arăt cum să împarți banii: costuri fixe, necesare, pentru tine și economii.</div>
    </section>
    <div class="grid-2" style="margin-top:14px">
      <button class="btn" data-act="fin-new" data-kind="inc">＋ Venit</button>
      <button class="btn soft" data-act="fin-settings">Venit estimat</button>
    </div>
    <section class="glass card stack" style="margin-top:14px">
      <div class="card-title">Costuri fixe</div>
      <p class="small muted">Chirie, rate, abonamente: ce plătești în fiecare lună.</p>
      <div class="list">${f.fixed.map(fx => `<button class="tx" data-act="fin-fixed" data-id="${fx.id}"><span class="tx-txt">${esc(fx.name)}</span><b>${lei(fx.amount)}</b></button>`).join('')}
        <button class="btn soft block small" data-act="fin-fixed" data-id="">＋ Cost fix</button></div>
    </section>`;

  return `
    <section class="dark-card">
      <div class="muted small">Planul pentru ${pl.p.label.toLowerCase()}</div>
      <div class="fin-big">${lei(pl.income)}</div>
      <div class="muted small">${pl.estimated ? 'venit estimat · încă n-ai notat venituri luna asta'
        : `ai câștigat luna asta${pl.salary ? ` · salariu ${lei(pl.salary)}` : ''}${pl.vouchers ? ` · bonuri ${lei(pl.vouchers)}` : ''}${pl.extra > 0 ? ` · extra ${lei(pl.extra)}` : ''}`}</div>
      <div class="split">
        ${BUCKETS.map(b => `<i style="width:${Math.max(0, pl.planned[b.id]) / total * 100}%;background:${b.color}"></i>`).join('')}
      </div>
      <div class="fin-legend">
        ${BUCKETS.map(b => `<div><span><i class="cdot" style="background:${b.color}"></i>${b.label}</span><b>${lei(pl.planned[b.id])}</b><small>${Math.round(pl.planned[b.id] / total * 100)}%</small></div>`).join('')}
      </div>
    </section>

    <div class="grid-2" style="margin-top:14px">
      <button class="btn" data-act="fin-new" data-kind="exp">＋ Cheltuială</button>
      <button class="btn soft" data-act="fin-new" data-kind="inc">＋ Venit</button>
    </div>

    ${f.reviewed || !f.expenses.some(x => x.notion) ? '' : `
    <section class="glass card stack" style="margin-top:14px">
      <div class="card-title">Din Notion</div>
      <p style="font-size:calc(15 * var(--u))">Am adus ${f.incomes.filter(x => x.notion).length} venituri și ${f.expenses.filter(x => x.notion).length} cheltuieli din Financial Tracker (martie–decembrie 2026). Din ele știu cât cheltui de obicei pe fiecare categorie, iar planul de mai jos pornește de acolo.</p>
      <p class="small muted">Verifică costurile fixe și notează veniturile lunii (salariu, bani extra): planul se reface după fiecare.</p>
      <button class="btn soft" data-act="fin-reviewed">Am înțeles</button>
    </section>`}

    <section class="glass card stack" style="margin-top:14px">
      <div class="card-title">Sfaturi pentru luna asta</div>
      <ul class="tips">${tips(pl).map(x => `<li>${x}</li>`).join('')}</ul>
    </section>

    ${BUCKETS.map(bucketCard).join('')}

    ${today_.length ? `
    <div class="card-title" style="margin:18px 4px 8px">Azi · ${lei(sum(today_))}</div>
    <div class="list">${today_.map(x => txItem(x, 'exp')).join('')}</div>` : ''}

    <p class="small muted" style="margin:16px 4px 0">Cum fac planul: din venit scad costurile fixe, apoi pun pentru necesare cât cheltui de obicei pe ele (după lunile trecute). Din ce rămâne, 20% merg la economii, plus tot ce trece de cât cheltui de obicei pe tine. Restul e pentru tine.</p>
    <button class="btn soft block small" style="margin-top:12px" data-act="fin-settings">Luna începe pe ${startDay()} · venit estimat ${lei(f.planIncome)}${f.saveGoal ? ` · economii fixe ${lei(f.saveGoal)}` : ''}</button>`;
}

function spendTab() {
  const p = period(today(), off);
  const list = expensesIn(p).sort((a, b) => b.date.localeCompare(a.date));
  const byCat = CATS.map(([k, l, c]) => ({ label: l, color: c, value: sum(list.filter(x => x.cat === k)) })).filter(r => r.value).sort((a, b) => b.value - a.value);
  const fixed = sum(list.filter(x => x.fixedId || x.cat === 'casa' || x.cat === 'rate'));
  return `
    ${monthNav(p)}
    <section class="dark-card">
      <div class="muted small">Cheltuit</div>
      <div class="fin-big">${lei(sum(list))}</div>
      <div class="muted small">${list.length} cheltuieli${fixed ? ` · ${lei(fixed)} chirie și rate` : ''}</div>
    </section>
    <button class="btn block" style="margin-top:14px" data-act="fin-new" data-kind="exp">＋ Cheltuială</button>
    ${byCat.length ? `<section class="glass card" style="margin-top:14px"><div class="card-title" style="margin-bottom:6px">Unde se duc banii</div>${bars(byCat)}</section>` : ''}
    ${list.length ? `<div class="list" style="margin-top:14px">${list.map(x => txItem(x, 'exp')).join('')}</div>`
      : `<p class="empty">${off < -2 ? 'Nu sunt cheltuieli notate pe luna asta.' : 'Nicio cheltuială notată în luna asta.'}</p>`}`;
}

function incomeTab() {
  const p = period(today(), off);
  const list = incomesIn(p).sort((a, b) => b.date.localeCompare(a.date));
  const bySrc = rows => sources().map((s, i) => ({ label: s, color: ['#8fdcb4', '#ffd36e', '#f48fb1', '#a98cf0', '#9fd3f5', '#ffb38a', '#c8b4f2', '#cfc4d4'][i % 8], value: sum(rows.filter(x => x.src === s)) }))
    .filter(r => r.value).sort((a, b) => b.value - a.value);
  const year = new Date().getFullYear();
  const yearRows = F().incomes.filter(x => x.date.startsWith(String(year)));
  const h = history(6, Math.min(0, off));
  const max = Math.max(...h.map(x => Math.max(x.inc, x.exp)), 1);
  return `
    ${monthNav(p)}
    <section class="dark-card">
      <div class="muted small">Ai primit</div>
      <div class="fin-big">${lei(sum(list))}</div>
      <div class="muted small">${list.length} intrări</div>
    </section>
    <button class="btn block" style="margin-top:14px" data-act="fin-new" data-kind="inc">＋ Venit</button>
    ${list.length ? `<section class="glass card" style="margin-top:14px"><div class="card-title" style="margin-bottom:6px">De unde vin</div>${bars(bySrc(list))}</section>` : ''}

    <section class="glass card" style="margin-top:14px">
      <div class="card-title">Intrat vs. cheltuit</div>
      <div class="chart">
        ${h.map(x => `
          <div class="col">
            <div class="bars2"><i style="height:${x.inc / max * 100}%;background:#8fdcb4"></i><i style="height:${x.exp / max * 100}%;background:#f48fb1"></i></div>
            <span>${MONTHS[parseISO(x.p.start).getMonth()].slice(0, 3)}</span>
            <small class="${x.inc - x.exp < 0 ? 'neg' : ''}">${x.exp ? (x.inc - x.exp >= 0 ? '+' : '−') + Math.abs(Math.round((x.inc - x.exp) / 100) / 10).toLocaleString('ro-RO') + 'k' : '—'}</small>
          </div>`).join('')}
      </div>
      <div class="row small muted" style="justify-content:center;gap:16px"><span><i class="cdot" style="background:#8fdcb4"></i>venit</span><span><i class="cdot" style="background:#f48fb1"></i>cheltuieli</span></div>
    </section>

    ${yearRows.length ? `<section class="glass card" style="margin-top:14px"><div class="card-title" style="margin-bottom:6px">De unde vin banii în ${year}</div>${bars(bySrc(yearRows))}</section>` : ''}
    ${list.length ? `<div class="list" style="margin-top:14px">${list.map(x => txItem(x, 'inc')).join('')}</div>` : '<p class="empty">Niciun venit notat în luna asta.</p>'}`;
}

function accountsTab() {
  const f = F(), total = totalOf(f.accounts);
  const savings = totalOf(f.accounts.filter(a => a.savings));
  const avg = averages();
  const cushion = avg ? round50(avg.exp * 3) : 0;
  const recent = [...f.transfers].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  const name = id => f.accounts.find(a => a.id === id)?.name || '—';
  return `
    <section class="dark-card">
      <div class="muted small">Ai acum, în total</div>
      <div class="fin-big">${lei(total)}</div>
      <div class="muted small">din care ${lei(savings)} puși deoparte</div>
    </section>
    <div class="grid-2" style="margin-top:14px">
      <button class="btn" data-act="fin-transfer">Mută bani</button>
      <button class="btn soft" data-act="fin-acc" data-id="">＋ Cont</button>
    </div>
    <div class="card-title" style="margin:18px 4px 8px">Unde sunt banii</div>
    <div class="list">
      ${f.accounts.map(a => `
        <button class="tx" data-act="fin-acc" data-id="${a.id}">
          <i class="cdot" style="background:${a.savings ? '#8fdcb4' : '#c8b4f2'}"></i>
          <span class="tx-txt">${esc(a.name)}<span class="meta">${a.savings ? 'economii' : 'de cheltuit'}</span></span>
          <b>${lei(balanceOf(a))}</b>
        </button>`).join('')}
    </div>
    <p class="small muted" style="margin:10px 4px 0">Atinge un cont ca să-i scrii soldul. Când notezi o cheltuială sau un venit și alegi contul, soldul se actualizează singur.</p>

    ${cushion ? `
    <section class="glass card stack" style="margin-top:18px">
      <div class="card-title">Fond de urgență</div>
      <p class="small muted">De obicei se recomandă cheltuielile pe 3 luni: la tine ≈ ${lei(cushion)}.</p>
      <div class="row"><b style="font-size:calc(22 * var(--uh));font-weight:400">${lei(savings)}</b><span class="muted">din ${lei(cushion)}</span></div>
      <div class="progress"><i style="width:${Math.min(100, savings / cushion * 100)}%"></i></div>
    </section>` : ''}

    ${recent.length ? `
    <div class="card-title" style="margin:18px 4px 8px">Mutări recente</div>
    <div class="list">${recent.map(t => `
      <button class="tx" data-act="fin-del-transfer" data-id="${t.id}">
        <i class="cdot" style="background:#9fd3f5"></i>
        <span class="tx-txt">${esc(name(t.from))} → ${esc(name(t.to))}<span class="meta">${shortDate(t.date)}${t.note ? ' · ' + esc(t.note) : ''}</span></span>
        <b>${lei(t.amount)}</b>
      </button>`).join('')}</div>` : ''}

    ${f.notionUrl ? `<a class="btn soft block" style="margin-top:18px" href="${esc(f.notionUrl)}" target="_blank" rel="noopener">Financial Tracker în Notion</a>` : ''}`;
}

/* =========================================================
   Sheets
   ========================================================= */
const accOptions = sel => `<option value="">— niciunul —</option>` + F().accounts.map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');

function txSheet(kind, x) {
  const isNew = !x;
  const list = kind === 'exp' ? 'expenses' : 'incomes';
  x = x || { date: today(), name: '', amount: '', cat: 'mancare', src: 'Salariu', acc: F().accounts[0]?.id || '' };
  openSheet(`
    <h2>${isNew ? (kind === 'exp' ? 'Cheltuială nouă' : 'Venit nou') : 'Editează'}</h2>
    <form data-submit="tx-save" class="stack">
      <label class="field"><span>Suma (lei)</span><input class="input" name="amount" inputmode="decimal" required value="${x.amount}" placeholder="0"></label>
      <label class="field"><span>${kind === 'exp' ? 'Pe ce' : 'Ce'}</span><input class="input" name="name" maxlength="60" value="${esc(x.name)}" placeholder="${kind === 'exp' ? 'ex. Cafea, Lidl' : 'ex. Salariu'}"></label>
      ${kind === 'exp' ? `
      <div class="field"><span>Categorie</span><div class="chips" style="flex-wrap:wrap">
        ${CATS.map(([k, l, c]) => `<label class="chip pick"><input type="radio" name="cat" value="${k}" ${k === x.cat ? 'checked' : ''} hidden><i class="cdot" style="background:${c}"></i>${l}</label>`).join('')}
      </div></div>` : `
      <label class="field"><span>De unde</span><select class="select" name="src">${[...new Set([...sources(), x.src])].map(s => `<option ${s === x.src ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>`}
      <div class="grid-2">
        <label class="field"><span>Data</span><input class="input" type="date" name="date" required value="${x.date}"></label>
        <label class="field"><span>${kind === 'exp' ? 'Din contul' : 'În contul'}</span><select class="select" name="acc">${accOptions(x.acc)}</select></label>
      </div>
      <button class="btn block">Salvează</button>
    </form>
    ${isNew ? '' : `<button class="btn danger block" style="margin-top:10px" data-act="tx-del">Șterge</button>`}`, {
    'tx-save': form => {
      const f = formData(form);
      const amount = num(f.amount);
      if (amount <= 0) { toast('Scrie o sumă'); return; }
      const label = kind === 'exp' ? cat(f.cat)[1] : f.src;
      const data = { amount, name: f.name.trim() || label, date: f.date, acc: f.acc, ...(kind === 'exp' ? { cat: f.cat || 'altele' } : { src: f.src }) };
      update(s => {
        if (isNew) { const tx = { id: uid(), fixedId: '', ...data }; s.fin[list].push(tx); }
        else {
          const tx = s.fin[list].find(y => y.id === x.id);
          Object.assign(tx, data);
        }
      });
      closeSheet();
      toast(isNew ? 'Notat' : 'Salvat');
    },
    'tx-del': () => {
      if (!confirm(`Ștergi „${x.name}” (${lei(x.amount)})?`)) return;
      update(s => { s.fin[list] = s.fin[list].filter(y => y.id !== x.id); });
      closeSheet();
    },
  });
}

function fixedSheet(fx) {
  const isNew = !fx;
  fx = fx || { name: '', amount: '', cat: 'casa' };
  openSheet(`
    <h2>${isNew ? 'Cost fix nou' : 'Editează costul fix'}</h2>
    <p class="small muted" style="margin:-4px 0 12px">Se scade din buget la începutul fiecărei luni. Bifează-l când îl plătești.</p>
    <form data-submit="fixed-save" class="stack">
      <label class="field"><span>Ce</span><input class="input" name="name" required maxlength="60" value="${esc(fx.name)}" placeholder="ex. Chirie"></label>
      <div class="grid-2">
        <label class="field"><span>Suma pe lună</span><input class="input" name="amount" inputmode="decimal" required value="${fx.amount}"></label>
        <label class="field"><span>Categorie</span><select class="select" name="cat">${CATS.map(([k, l]) => `<option value="${k}" ${k === fx.cat ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <button class="btn block">Salvează</button>
    </form>
    ${isNew ? '' : '<button class="btn danger block" style="margin-top:10px" data-act="fixed-del">Șterge</button>'}`, {
    'fixed-save': form => {
      const f = formData(form);
      const data = { name: f.name.trim(), amount: num(f.amount), cat: f.cat };
      update(s => { if (isNew) s.fin.fixed.push({ id: uid(), ...data }); else Object.assign(s.fin.fixed.find(y => y.id === fx.id), data); });
      closeSheet();
    },
    'fixed-del': () => {
      if (!confirm(`Ștergi „${fx.name}” din costurile fixe?`)) return;
      update(s => { s.fin.fixed = s.fin.fixed.filter(y => y.id !== fx.id); });
      closeSheet();
    },
  });
}

function accSheet(a) {
  const isNew = !a;
  a = a || { id: '', name: '', start: '', savings: false };
  openSheet(`
    <h2>${isNew ? 'Cont nou' : esc(a.name)}</h2>
    <form data-submit="acc-save" class="stack">
      <label class="field"><span>Nume</span><input class="input" name="name" required maxlength="40" value="${esc(a.name)}" placeholder="ex. Revolut"></label>
      <label class="field"><span>Cât ai acum (lei)</span><input class="input" name="balance" inputmode="decimal" value="${isNew ? '' : balanceOf(a)}"></label>
      <label class="row" style="gap:10px;padding:4px"><input type="checkbox" name="savings" ${a.savings ? 'checked' : ''} style="width:20px;height:20px"> <span>E cont de economii</span></label>
      <button class="btn block">Salvează</button>
    </form>
    ${isNew ? '' : '<button class="btn danger block" style="margin-top:10px" data-act="acc-del">Șterge contul</button>'}`, {
    'acc-save': form => {
      const f = formData(form);
      // "How much is there now": keep the starting amount that makes the worked-out balance match it.
      const data = { name: f.name.trim(), start: Math.round((num(f.balance) - (isNew ? 0 : flowOf(a.id))) * 100) / 100, savings: !!f.savings };
      update(s => { if (isNew) s.fin.accounts.push({ id: uid(), ...data }); else Object.assign(s.fin.accounts.find(y => y.id === a.id), data); });
      closeSheet();
    },
    'acc-del': () => {
      if (!confirm(`Ștergi contul „${a.name}”? Cheltuielile notate rămân.`)) return;
      update(s => { s.fin.accounts = s.fin.accounts.filter(y => y.id !== a.id); });
      closeSheet();
    },
  });
}

function transferSheet(pre = {}) {
  const accs = F().accounts;
  const from = pre.from || accs.find(a => !a.savings)?.id || '', to = pre.to || accs.find(a => a.savings)?.id || '';
  const opts = sel => accs.map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
  openSheet(`
    <h2>Mută bani</h2>
    <form data-submit="transfer-save" class="stack">
      <label class="field"><span>Suma (lei)</span><input class="input" name="amount" inputmode="decimal" required value="${pre.amount || ''}"></label>
      <div class="grid-2">
        <label class="field"><span>Din</span><select class="select" name="from">${opts(from)}</select></label>
        <label class="field"><span>În</span><select class="select" name="to">${opts(to)}</select></label>
      </div>
      <label class="field"><span>Notă</span><input class="input" name="note" maxlength="60" value="${esc(pre.note || '')}" placeholder="opțional"></label>
      <button class="btn block">Mută</button>
    </form>`, {
    'transfer-save': form => {
      const f = formData(form), amount = num(f.amount);
      if (amount <= 0 || f.from === f.to) { toast(f.from === f.to ? 'Alege două conturi diferite' : 'Scrie o sumă'); return; }
      update(s => { const t = { id: uid(), date: today(), from: f.from, to: f.to, amount, note: f.note.trim() }; s.fin.transfers.push(t); });
      closeSheet();
      toast('Am mutat banii');
    },
  });
}

function settingsSheet() {
  const f = F();
  openSheet(`
    <h2>Setări buget</h2>
    <form data-submit="fin-settings-save" class="stack">
      <label class="field"><span>Luna de buget începe pe ziua</span><input class="input" type="number" inputmode="numeric" name="startDay" min="1" max="28" value="${startDay()}"></label>
      <p class="small muted" style="margin-top:-6px">Pune ziua în care îți intră salariul, dacă vrei ca bugetul să meargă de la salariu la salariu.</p>
      <label class="field"><span>Venit estimat pe lună (lei)</span><input class="input" name="planIncome" inputmode="decimal" value="${f.planIncome}"></label>
      <p class="small muted" style="margin-top:-6px">Îl folosesc până notezi veniturile lunii. Dacă notezi mai mult, socotesc cu ce ai notat.</p>
      <label class="field"><span>Pun deoparte pe lună (lei)</span><input class="input" name="saveGoal" inputmode="decimal" value="${f.saveGoal || ''}" placeholder="gol = îți sugerez eu, după venit"></label>
      <button class="btn block">Salvează</button>
    </form>`, {
    'fin-settings-save': form => {
      const v = formData(form);
      update(s => { s.fin.startDay = Math.min(28, Math.max(1, Math.round(+v.startDay || 1))); s.fin.planIncome = num(v.planIncome); s.fin.saveGoal = num(v.saveGoal); });
      closeSheet();
      toast('Salvat');
    },
  });
}

/* =========================================================
   Page
   ========================================================= */
const TABS = [['buget', 'Buget'], ['cheltuieli', 'Cheltuieli'], ['venituri', 'Venituri'], ['conturi', 'Conturi']];

export default {
  render(sub) {
    const tab = TABS.some(t => t[0] === sub) ? sub : 'buget';
    return `
      <header class="topbar"><div><h1 class="page-title">Bani</h1></div>
        <button class="icon-btn" data-act="fin-settings" aria-label="Setări buget">${icon.gear}</button></header>
      <nav class="segmented tasks-tabs">${TABS.map(([k, l]) => `<a href="#/bani/${k}" class="${tab === k ? 'on' : ''}">${l}</a>`).join('')}</nav>
      ${tab === 'cheltuieli' ? spendTab() : tab === 'venituri' ? incomeTab() : tab === 'conturi' ? accountsTab() : budgetTab()}`;
  },

  actions: {
    'fin-new': el => txSheet(el.dataset.kind, null),
    'fin-edit': el => {
      const kind = el.dataset.kind;
      txSheet(kind, F()[kind === 'exp' ? 'expenses' : 'incomes'].find(x => x.id === el.dataset.id));
    },
    'fin-off': el => { off = Math.min(0, off + +el.dataset.n); update(() => {}); },
    'fin-reviewed': () => update(s => { s.fin.reviewed = true; }),
    'fin-settings': () => settingsSheet(),
    'fin-save-now': () => {
      const left = plan().savings - savedIn(period());
      transferSheet({ amount: Math.max(0, Math.round(left)), note: 'Economii lunare' });
    },
    'fin-fixed': el => fixedSheet(F().fixed.find(x => x.id === el.dataset.id) || null),
    'fin-fixed-paid': el => update(s => {
      const fx = s.fin.fixed.find(x => x.id === el.dataset.id), p = period();
      const paid = s.fin.expenses.find(e => e.fixedId === fx.id && inP(p, e.date));
      if (paid) { s.fin.expenses = s.fin.expenses.filter(e => e !== paid); }
      else {
        const tx = { id: uid(), date: today(), name: fx.name, amount: fx.amount, cat: fx.cat, acc: s.fin.accounts.find(a => !a.savings)?.id || '', fixedId: fx.id };
        s.fin.expenses.push(tx);
      }
    }),
    'fin-acc': el => accSheet(F().accounts.find(a => a.id === el.dataset.id) || null),
    'fin-transfer': () => transferSheet(),
    'fin-del-transfer': el => {
      const t = F().transfers.find(x => x.id === el.dataset.id);
      if (!confirm(`Anulezi mutarea de ${lei(t.amount)}? Soldurile revin.`)) return;
      update(s => { s.fin.transfers = s.fin.transfers.filter(x => x.id !== t.id); });
    },
  },
};
