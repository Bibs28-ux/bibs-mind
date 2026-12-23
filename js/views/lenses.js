// Contact lenses: when the current pair was started and how many days are left until the next one.
import { state, update } from '../store.js';
import { remove } from '../undo.js';
import { esc, today, addDays, daysBetween, shortDate, longDate, icon, formData, openSheet, closeSheet, toast } from '../ui.js';
import { icsText, icsDate, icsStamp, openIcsFile } from '../ics.js';

const EVERY = [[14, '14 zile'], [30, '30 de zile'], [60, '60 de zile'], [90, '90 de zile']];
const REMIND_FROM = 3;   // days before the change when the reminders start

const sorted = () => [...state.lenses.changes].sort((a, b) => b.date.localeCompare(a.date));
/** Romanian count: 1 zi, 5 zile, 20 de zile. */
const days = n => `${n} ${word(n)}`;
const word = n => n === 1 ? 'zi' : n === 0 || (n % 100 > 0 && n % 100 < 20) ? 'zile' : 'de zile';

/** The pair in use, or null when none was noted yet. `left` is negative once the change is late. */
export function lensInfo() {
  const last = sorted()[0];
  if (!last) return null;
  const { every } = state.lenses;
  const due = addDays(last.date, every);
  return { start: last.date, due, every, left: daysBetween(today(), due) };
}
export const lensDue = () => { const i = lensInfo(); return !!i && i.left <= 0; };

const message = i => i.left > 1 ? `Mai ai ${days(i.left)} până schimbi lentilele`
  : i.left === 1 ? 'Mâine schimbi lentilele'
  : i.left === 0 ? 'Azi e ziua să schimbi lentilele' : `Lentilele trebuiau schimbate acum ${days(-i.left)}`;

/** Home page card, only when the change is close. */
export function lensCard() {
  const i = lensInfo();
  if (!i || i.left > REMIND_FROM) return '';
  return `
        <a class="glass card row" href="#/health/lenses">
          <span class="dot" style="width:34px;height:34px;border-radius:50%;flex:none;background:radial-gradient(circle at 35% 35%,#fff,#7cc5ea)"></span>
          <span style="flex:1;min-width:0"><span class="card-title">Lentile</span><br><b style="font-weight:500">${message(i)}</b></span>
          <span class="chev">${icon.right}</span>
        </a>`;
}

const R = 112, LEN = 2 * Math.PI * R;

export function render() {
  const i = lensInfo(), list = sorted();
  const { every } = state.lenses;
  const part = i ? Math.max(0, Math.min(1, i.left / i.every)) : 0;

  return `
    <section class="glass card lens">
      <div class="ring">
        <svg viewBox="0 0 250 250" aria-hidden="true">
          <defs><linearGradient id="lensGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f9fd0"/><stop offset="1" stop-color="#a98cf0"/></linearGradient></defs>
          <circle class="track" cx="125" cy="125" r="${R}"/>
          ${part ? `<circle class="bar" cx="125" cy="125" r="${R}" stroke-dasharray="${LEN}" style="stroke:url(#lensGrad);stroke-dashoffset:${LEN * (1 - part)}"/>` : ''}
        </svg>
        <div class="center">${!i ? '<div class="time">—</div><div class="mode">nicio pereche notată</div>'
          : i.left === 0 ? '<div class="time">Azi</div><div class="mode">le schimbi</div>'
          : `<div class="time">${Math.abs(i.left)}</div><div class="mode">${word(Math.abs(i.left))} ${i.left > 0 ? 'rămase' : 'întârziere'}</div>`}</div>
      </div>
      <p class="lens-due">${i ? `${i.left >= 0 ? 'Le schimbi' : 'Trebuiau schimbate'} <b>${longDate(i.due).toLowerCase()}</b>` : 'Apasă butonul în ziua în care pui lentile noi.'}</p>
      ${i?.start === today()
        ? '<p class="muted">Pereche nouă de azi ✓</p>'
        : '<button class="btn accent block" data-act="lens-new">Am pus lentile noi azi</button>'}
      <button class="btn soft block" data-act="lens-past">Le-am schimbat în altă zi</button>
    </section>

    <section class="glass card stack" style="margin-top:14px">
      <div class="card-title">Reminder</div>
      <label class="field"><span>Le schimb la fiecare</span>
        <select class="select" data-change="lens-every">${(EVERY.some(([n]) => n === every) ? EVERY : [...EVERY, [every, days(every)]]).map(([n, l]) => `<option value="${n}" ${n === every ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <p class="small muted">Cu ${days(REMIND_FROM)} înainte, aplicația îți amintește când o deschizi. Ca să te anunțe telefonul și cu aplicația închisă, pune data în Calendar.</p>
      ${i && i.left > 0 ? '<button class="btn soft block" data-act="lens-ics">Pune în Calendar</button>' : ''}
    </section>

    ${list.length ? `<div class="group-label">Istoric</div><div class="list">${list.slice(0, 12).map((c, n) => `
      <div class="item"><span class="txt">${longDate(c.date)} ${c.date.slice(0, 4)}<div class="meta">${n ? `purtate ${days(daysBetween(c.date, list[n - 1].date))}` : 'perechea de acum'}</div></span>
      <button class="del" data-act="lens-del" data-id="${esc(c.id)}" aria-label="Șterge ${shortDate(c.date)}">×</button></div>`).join('')}</div>` : ''}`;
}

/** One change per day: the date is the id, so two devices can't add the same one twice. */
function addChange(date) {
  update(s => {
    if (!s.lenses.changes.some(c => c.id === date)) s.lenses.changes.push({ id: date, date });
    s.lenses.notified = '';
  });
  const i = lensInfo();
  toast(i.start === date ? `Salvat. Le schimbi pe ${shortDate(i.due)}` : 'Adăugat în istoric');
}

export const actions = {
  'lens-new': () => addChange(today()),
  'lens-past': () => openSheet(`
    <h2>Când ai pus lentilele noi?</h2>
    <form data-submit="lens-save">
      <label class="field"><span>Ziua</span><input class="input" type="date" name="date" max="${today()}" value="${today()}" required></label>
      <button class="btn block">Salvează</button>
    </form>`, {
    'lens-save': form => {
      const { date } = formData(form);
      if (!date || date > today()) { toast('Alege o zi până azi'); return; }
      closeSheet();
      addChange(date);
    },
  }),
  'lens-every': sel => update(s => { s.lenses.every = +sel.value; s.lenses.notified = ''; }),
  'lens-del': el => remove('Schimbare ștearsă', s => { s.lenses.changes = s.lenses.changes.filter(c => c.id !== el.dataset.id); }),
  'lens-ics': () => {
    const { due } = lensInfo(), title = icsText('Schimbă lentilele');
    const alarm = trigger => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, `TRIGGER:${trigger}`, 'END:VALARM'];
    openIcsFile([[
      'BEGIN:VEVENT', `UID:lentile-${due}@aura`, `DTSTAMP:${icsStamp()}`,
      `DTSTART;VALUE=DATE:${icsDate(due)}`, `DTEND;VALUE=DATE:${icsDate(addDays(due, 1))}`, `SUMMARY:${title}`,
      ...alarm('-PT6H'), ...alarm('PT9H'),   // 18:00 the day before, 9:00 on the day
      'END:VEVENT',
    ].join('\r\n')], 'lentile.ics');
  },
};

/** Once a day while the change is close or late. Returns true when it showed something. */
export async function lensReminder() {
  const i = lensInfo();
  if (!i || i.left > REMIND_FROM || state.lenses.notified === today()) return false;
  update(s => { s.lenses.notified = today(); });
  const msg = message(i);
  if ('Notification' in window && Notification.permission === 'granted') {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg) reg.showNotification("Bib's mind · Lentile", { body: msg, tag: 'lenses', data: { url: '#/health/lenses' } });
    else new Notification("Bib's mind · Lentile", { body: msg });
  } else toast(msg);
  return true;
}
