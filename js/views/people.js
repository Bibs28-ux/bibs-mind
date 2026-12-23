// Oamenii mei: birthdays, gift ideas and a weekly "am vorbit" tick.
// The ticks are kept per week, { 'YYYY-MM-DD' (Monday): { personId: true } }, so two devices merge tick by tick.
import { state, update } from '../store.js';
import { remove } from '../undo.js';
import { esc, uid, today, daysBetween, weekStart, zile, MONTHS, openSheet, closeSheet, formData, toast, icon } from '../ui.js';

const RELATIONS = ['Mama', 'Tata', 'Soră', 'Frate', 'Iubit', 'Iubită', 'Prietenă', 'Prieten', 'Bunica', 'Bunicul', 'Colegă', 'Coleg'];
const COLORS = ['roz', 'lila', 'piersica', 'cer', 'menta', 'unt'];
const colorOf = p => COLORS[[...p.id].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
const leap = y => new Date(y, 1, 29).getMonth() === 1;

/** The next time the birthday comes, today included. 29 February is kept on the 28th in other years. */
function nextBirthday(p, t = today()) {
  if (!p.bday) return null;
  for (let y = +t.slice(0, 4); ; y++) {
    const d = `${y}-${p.bday === '02-29' && !leap(y) ? '02-28' : p.bday}`;
    if (d >= t) return { date: d, days: daysBetween(t, d), age: p.year ? y - p.year : 0 };
  }
}
const byBirthday = () => state.people.map(p => ({ p, next: nextBirthday(p) }))
  .sort((a, b) => (a.next?.days ?? 999) - (b.next?.days ?? 999) || a.p.createdAt - b.p.createdAt);
const inDays = n => n === 0 ? 'azi' : n === 1 ? 'mâine' : `peste ${zile(n)}`;
const years = n => `${n} ${n === 1 ? 'an' : n % 100 > 0 && n % 100 < 20 ? 'ani' : 'de ani'}`;
const bdayText = p => `${+p.bday.slice(3)} ${MONTHS[+p.bday.slice(0, 2) - 1]}`;
const talked = (p, w = weekStart()) => !!state.peopleSeen[w]?.[p.id];
const initial = s => ([...s.trim()][0] || '?').toLocaleUpperCase('ro');
const avatar = p => `<span class="avatar n-${colorOf(p)}" aria-hidden="true">${esc(initial(p.name))}</span>`;
const cake = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20.5h16M5 20.5V13a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7.5M5 15.5c1.2 1.2 2.3 1.2 3.5 0s2.3-1.2 3.5 0 2.3 1.2 3.5 0 2.3-1.2 3.5 0M12 11V7.5M12 4.5v.01"/></svg>';
const gift = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16v3.5H4zM5.5 12.5h13V20h-13zM12 9v11M12 9c-4 0-5-1.5-5-3s2.5-2 3.5-.5S12 9 12 9zM12 9c4 0 5-1.5 5-3s-2.5-2-3.5-.5S12 9 12 9z"/></svg>';

/** For the home page: birthdays today or in the next seven days. */
export function birthdayCard() {
  const soon = byBirthday().filter(x => x.next && x.next.days <= 7);
  if (!soon.length) return '';
  const [first, ...rest] = soon;
  return `
        <a class="glass card row birthday-soon" href="#/oameni">
          ${avatar(first.p)}
          <span style="flex:1;min-width:0"><span class="card-title">Zi de naștere</span><br>
            <b style="font-weight:500">${esc(first.p.name)}, ${inDays(first.next.days)}</b>
            ${first.p.gift ? `<br><span class="muted small">Idee de cadou: ${esc(first.p.gift)}</span>` : ''}
            ${rest.length ? `<br><span class="muted small">Apoi ${rest.map(x => `${esc(x.p.name)}, ${inDays(x.next.days)}`).join(' · ')}</span>` : ''}</span>
          <span class="chev">${icon.right}</span>
        </a>`;
}

function hero(list) {
  const first = list.find(x => x.next);
  if (!first) return `
    <section class="glass card"><p class="muted small">Atinge o persoană și scrie-i ziua de naștere. Aici vei vedea mereu cine urmează.</p></section>`;
  const same = list.filter(x => x.next?.days === first.next.days), n = first.next.days;
  const gifts = same.filter(x => x.p.gift);
  return `
    <section class="dark-card next-bday">
      <span class="next-icon">${cake}</span>
      <div>
        <div class="muted small">${n === 0 ? 'Azi e ziua de naștere' : 'Următoarea zi de naștere'}</div>
        <h2>${same.map(x => esc(x.p.name)).join(' și ')}${n === 0 ? '' : `, ${inDays(n)}`}</h2>
        ${gifts.length ? `<p class="muted small">Idee de cadou: ${gifts.map(x => (same.length > 1 ? `${esc(x.p.name)}, ` : '') + esc(x.p.gift)).join(' · ')}</p>` : n <= 30 ? '<p class="muted small">Atinge cardul de mai jos ca să notezi o idee de cadou.</p>' : ''}
      </div>
    </section>`;
}

function card({ p, next }) {
  const on = talked(p);
  return `
    <section class="glass card person">
      <button class="person-open" data-act="pp-edit" data-id="${p.id}">
        ${avatar(p)}
        <span class="person-name"><b>${esc(p.name)}</b>${p.relation ? `<span class="muted small">${esc(p.relation)}</span>` : ''}</span>
        <span class="sr-only">Editează</span>
      </button>
      <div class="person-lines">
        ${next ? `<div>${cake}<span>${bdayText(p)}${next.age > 0 ? ` · împlinește ${years(next.age)}` : ''}</span><b class="${next.days <= 7 ? 'soon' : ''}">${inDays(next.days)}</b></div>` : ''}
        ${p.gift ? `<div>${gift}<span>${esc(p.gift)}</span></div>` : ''}
      </div>
      <button class="person-seen ${on ? 'on' : ''}" data-act="pp-seen" data-id="${p.id}" aria-pressed="${on}"><i aria-hidden="true"></i>Am vorbit săptămâna asta<span class="sr-only"> cu ${esc(p.name)}</span></button>
    </section>`;
}

function render() {
  const list = byBirthday(), n = list.filter(x => talked(x.p)).length;
  const head = `
    <header class="topbar">
      <div><h1 class="page-title">Oamenii mei</h1><p class="page-sub">${n ? `Ai vorbit cu ${n} din ${list.length} săptămâna asta` : 'Cei dragi, zilele lor și idei de cadouri'}</p></div>
      <button class="icon-btn" data-act="pp-new" aria-label="Persoană nouă">${icon.plus}</button>
    </header>`;
  if (!list.length) return `${head}
    <section class="glass card empty-hero">
      <p class="lead">Cine contează pentru tine?</p>
      <p class="muted small">Pui zilele de naștere o singură dată și le vezi din timp, cu tot cu ideile de cadouri.</p>
      <button class="btn accent block" data-act="pp-new">Adaugă prima persoană</button>
    </section>`;
  return `${head}${hero(list)}<div class="people">${list.map(card).join('')}</div>`;
}

function sheet(p) {
  const isNew = !p;
  p = p || { name: '', relation: '', bday: '', year: 0, gift: '' };
  const [m, d] = p.bday ? p.bday.split('-').map(Number) : [0, 0];
  openSheet(`
    <h2>${isNew ? 'Persoană nouă' : 'Editează'}</h2>
    <form data-submit="pp-save">
      <label class="field"><span>Numele</span>
        <input class="input" name="name" required maxlength="50" value="${esc(p.name)}" autocomplete="off"></label>
      <label class="field"><span>Cine e pentru tine (opțional)</span>
        <input class="input" name="relation" list="pp-rel" maxlength="40" value="${esc(p.relation)}" placeholder="ex. Prietenă din liceu" autocomplete="off">
        <datalist id="pp-rel">${RELATIONS.map(r => `<option value="${r}">`).join('')}</datalist></label>
      <fieldset class="field plain"><legend>Ziua de naștere (anul e opțional)</legend>
        <div class="bday-row">
          <select class="select" name="day" aria-label="Ziua"><option value="">Ziua</option>${Array.from({ length: 31 }, (_, i) => `<option ${i + 1 === d ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
          <select class="select" name="month" aria-label="Luna"><option value="">Luna</option>${MONTHS.map((x, i) => `<option value="${i + 1}" ${i + 1 === m ? 'selected' : ''}>${x}</option>`).join('')}</select>
          <input class="input" name="year" type="number" inputmode="numeric" min="1900" max="${today().slice(0, 4)}" value="${p.year || ''}" placeholder="Anul" aria-label="Anul nașterii">
        </div></fieldset>
      <label class="field"><span>Idee de cadou (opțional)</span>
        <input class="input" name="gift" maxlength="120" value="${esc(p.gift)}" placeholder="ex. eșarfa pe care a văzut-o în oraș" autocomplete="off"></label>
      <button class="btn block">${isNew ? 'Adaugă' : 'Salvează'}</button>
      ${isNew ? '' : '<button type="button" class="btn danger block" data-act="pp-delete">Șterge persoana</button>'}
    </form>`, {
    'pp-save': form => {
      const f = formData(form), day = +f.day, month = +f.month;
      const data = { name: f.name.trim(), relation: f.relation.trim(), gift: f.gift.trim(), year: +f.year || 0, bday: '' };
      if (!data.name) return;
      if (!day !== !month) { toast('Alege și ziua, și luna de naștere'); return; }
      if (day) {
        if (day > new Date(2024, month, 0).getDate()) { toast(`În ${MONTHS[month - 1]} nu există ziua ${day}`); return; }
        data.bday = `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
      update(s => {
        const cur = s.people.find(x => x.id === p.id);
        if (cur) Object.assign(cur, data); else if (isNew) s.people.push({ id: uid(), ...data, createdAt: Date.now() });
      });
      closeSheet();
    },
    'pp-delete': () => {
      remove('Persoană ștearsă din listă', s => {
        s.people = s.people.filter(x => x.id !== p.id);
        for (const w of Object.keys(s.peopleSeen)) {
          delete s.peopleSeen[w][p.id];
          if (!Object.keys(s.peopleSeen[w]).length) delete s.peopleSeen[w];
        }
      });
      closeSheet();
    },
  });
}

export default {
  render,
  actions: {
    'pp-new': () => sheet(null),
    'pp-edit': el => sheet(state.people.find(p => p.id === el.dataset.id)),
    'pp-seen': el => update(s => {
      const w = weekStart(), week = s.peopleSeen[w] ||= {};
      if (week[el.dataset.id]) delete week[el.dataset.id]; else week[el.dataset.id] = true;
      if (!Object.keys(week).length) delete s.peopleSeen[w];
    }),
  },
};
