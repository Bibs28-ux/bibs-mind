// Recurring chores (weekly, monthly, every N days): the "Casă" tab inside Taskuri.
import { state, update } from '../store.js';
import { remove } from '../undo.js';
import { esc, uid, today, addDays, daysBetween, shortDate, icon, toast, openSheet, closeSheet, formData } from '../ui.js';
import { ROOMS } from '../data/lists.js';
import { icsText, icsDate, icsStamp, openIcsFile } from '../ics.js';
import { lensDue } from './lenses.js';

const REPEAT = [
  [1, 'Zilnic'], [3, 'La 3 zile'], [7, 'Săptămânal'], [14, 'La 2 săptămâni'], [30, 'Lunar'],
  [60, 'La 2 luni'], [90, 'La 3 luni'], [180, 'La 6 luni'], [365, 'Anual'],
];
const REMIND = [[0, 'În ziua respectivă'], [1, 'Cu o zi înainte'], [2, 'Cu 2 zile înainte'], [3, 'Cu 3 zile înainte'], [7, 'Cu o săptămână înainte']];

let room = 'Toate';

export function repeatLabel(n) {
  if (n === 31) return 'lunar';
  const hit = REPEAT.find(([d]) => d === n);
  return hit ? hit[1].toLowerCase() : `la ${n} zile`;
}

/** Days until the chore is due: negative when late, null when it was never done. */
export function daysLeft(c, t = today()) {
  if (!c.lastDone) return null;
  return daysBetween(t, addDays(c.lastDone, c.every));
}
const doneToday = c => c.lastDone === today();
const isDue = c => !doneToday(c) && (daysLeft(c) === null || daysLeft(c) <= 0);

function status(c) {
  const n = daysLeft(c);
  if (doneToday(c)) return { text: 'făcut azi', cls: '' };
  if (n === null) return { text: 'încă nebifat', cls: 'warn' };
  if (n < 0) return { text: `întârziat ${-n === 1 ? 'o zi' : `${-n} zile`}`, cls: 'late' };
  if (n === 0) return { text: 'azi', cls: 'warn' };
  if (n === 1) return { text: 'mâine', cls: '' };
  return { text: `în ${n} zile · ${shortDate(addDays(c.lastDone, c.every))}`, cls: '' };
}

/** Chores that should be done now, or whose reminder window has started. */
export function upcoming() {
  return state.chores.filter(c => !doneToday(c) && (daysLeft(c) === null || daysLeft(c) <= (c.remind ?? 1)));
}
export const dueNow = () => state.chores.filter(isDue);

/** Chores that belong to a day: done then (past), due or late (today), or expected then (future, repeats included). */
export function choresOn(d) {
  const t = today();
  return state.chores.filter(c => {
    if (d < t) return c.lastDone === d || c.prev === d;
    if (d === t) return isDue(c) || doneToday(c);
    // A late chore sits on today, so its next turn is counted from today.
    const next = addDays(isDue(c) ? t : c.lastDone, c.every);
    return d >= next && daysBetween(next, d) % c.every === 0;
  });
}
export const choreDoneOn = (c, d) => d <= today() && (c.lastDone === d || c.prev === d);

/** The "Casă" part of a day in Taskuri › Zilnic. It can be ticked only today; other days just show the plan. */
export function dayGroup(d) {
  const list = choresOn(d).sort((a, b) => choreDoneOn(a, d) - choreDoneOn(b, d) || sortKey(a) - sortKey(b) || a.name.localeCompare(b.name, 'ro'));
  if (!list.length) return '';
  return `<div class="group-label">Casă</div><div class="list">${list.map(c => d === today() ? item(c) : `
    <div class="item ${choreDoneOn(c, d) ? 'done' : ''}">
      <span class="plan-dot" aria-hidden="true"></span>
      <button class="txt chore-txt" data-act="chore-edit" data-id="${c.id}">${esc(c.name)}
        <div class="meta">${esc(c.room)} · ${repeatLabel(c.every)} · ${choreDoneOn(c, d) ? 'făcut' : 'planificat'}</div>
      </button>
    </div>`).join('')}</div>`;
}

function item(c) {
  const st = status(c);
  return `
    <div class="item ${doneToday(c) ? 'done' : ''}">
      <button class="check" data-act="chore-done" data-id="${c.id}" aria-label="${doneToday(c) ? 'Anulează bifarea' : 'Marchează făcut azi'}"></button>
      <button class="txt chore-txt" data-act="chore-edit" data-id="${c.id}">${esc(c.name)}
        <div class="meta">${esc(c.room)} · ${repeatLabel(c.every)} · <span class="st ${st.cls}">${st.text}</span></div>
      </button>
    </div>`;
}

function group(title, list) {
  if (!list.length) return '';
  return `<div class="card-title" style="margin:18px 4px 8px">${title} · ${list.length}</div><div class="list">${list.map(item).join('')}</div>`;
}

const sortKey = c => (daysLeft(c) === null ? -9999 : daysLeft(c));

/* ---------- Rooms ---------- */
const HOUSE = '<path d="M4 11.5 12 4.5l8 7M6 10v9.5h12V10M10 19.5v-5h4v5"/>';
const ROOM_LOOK = {
  'Bucătărie': ['piersica', '<path d="M4 10.5h16v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2.5 10.5h19M9 7.5c0-1.5 1-1.5 1-3M14 7.5c0-1.5 1-1.5 1-3"/>'],
  'Baie': ['cer', '<path d="M3 12.5h18v1.5a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM5.5 12.5V6.5a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2"/>'],
  'Dormitor': ['lila', '<path d="M3.5 18.5v-5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v5M3.5 16h17M6 11.5V7.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4"/>'],
  'Living': ['roz', '<path d="M6 11V8a2.5 2.5 0 0 1 2.5-2.5h7A2.5 2.5 0 0 1 18 8v3M3.5 12.5a1.8 1.8 0 0 1 3.5 0V14h10v-1.5a1.8 1.8 0 0 1 3.5 0v5h-17zM6 17.5v2M18 17.5v2"/>'],
  'Sufragerie': ['unt', '<path d="M3.5 9.5h17M6 9.5 5 19.5M18 9.5l1 10M12 9.5v6M9 15.5h6"/>'],
  'Spălătorie': ['cer', '<rect x="5" y="3.5" width="14" height="17" rx="2.5"/><circle cx="12" cy="13" r="4"/><path d="M8 6.5h.01M11 6.5h5"/>'],
  'Animale': ['menta', '<circle cx="7" cy="11" r="1.5"/><circle cx="10" cy="7" r="1.5"/><circle cx="14" cy="7" r="1.5"/><circle cx="17" cy="11" r="1.5"/><path d="M12 11.5c-2.5 0-4.5 2.5-4.5 4.5 0 1.5 1 2.5 2.3 2.5.9 0 1.4-.5 2.2-.5s1.3.5 2.2.5c1.3 0 2.3-1 2.3-2.5 0-2-2-4.5-4.5-4.5z"/>'],
  'Mașină': ['menta', '<path d="M4 16.5v-4l2-5.5a2 2 0 0 1 1.9-1.5h8.2A2 2 0 0 1 18 7l2 5.5v4zM4 12.5h16M6 16.5v2M18 16.5v2"/>'],
  'Toată casa': ['roz', HOUSE],
};
function roomInfo(r) {
  const list = state.chores.filter(c => c.room === r), due = list.filter(isDue).length;
  const pct = list.length ? Math.round((list.length - due) / list.length * 100) : 0;
  const [color, path] = ROOM_LOOK[r] || ['unt', HOUSE];
  return { due, pct, text: !list.length ? 'nicio treabă' : due ? `${due} de făcut` : 'totul e la zi', count: `${list.length - due} din ${list.length} la zi`,
    pic: `<span class="room-pic n-${color}" aria-hidden="true"><svg viewBox="0 0 24 24">${path}</svg></span>`,
    bar: `<span class="progress slide" aria-hidden="true"><i style="transform:translateX(${pct - 100}%)"></i></span>` };
}
function roomCards(rooms) {
  return `<div class="rooms">${rooms.map(r => {
    const x = roomInfo(r);
    return `<button class="glass room" data-act="chore-room" data-r="${esc(r)}">
      ${x.pic}<b>${esc(r)}</b><span class="small ${x.due ? 'due' : 'muted'}">${x.text}</span>${x.bar}<span class="muted small">${x.count}</span></button>`;
  }).join('')}</div>`;
}
function roomHead(r) {
  const x = roomInfo(r);
  return `<section class="glass card room-head">
    <button class="btn small soft" data-act="chore-room" data-r="Toate">${icon.left} Toate camerele</button>
    <div class="room-title">${x.pic}<div><h2>${esc(r)}</h2><span class="muted small">${x.count}</span></div></div>
    ${x.bar}
  </section>`;
}

export function render() {
  const rooms = [...ROOMS.filter(r => state.chores.some(c => c.room === r)),
    ...new Set(state.chores.map(c => c.room).filter(r => !ROOMS.includes(r)))];
  const list = state.chores.filter(c => room === 'Toate' || c.room === room).sort((a, b) => sortKey(a) - sortKey(b) || a.name.localeCompare(b.name, 'ro'));
  const now = list.filter(isDue);
  const soon = list.filter(c => !isDue(c) && !doneToday(c) && daysLeft(c) <= 7);
  const later = list.filter(c => !isDue(c) && !doneToday(c) && daysLeft(c) > 7);
  const done = list.filter(doneToday);
  const stale = !state.choresReviewed && state.chores.some(c => c.notionUrl);
  const canNotify = 'Notification' in window;
  const perm = canNotify ? Notification.permission : 'unsupported';

  return `
    <section class="dark-card">
      <div class="row" style="align-items:flex-end">
        <div><div style="font-size:calc(40 * var(--uh));font-weight:300;line-height:1">${dueNow().length}</div><div class="muted small" style="margin-top:6px">de făcut acum</div></div>
        <span class="spacer"></span>
        <div style="text-align:right"><div style="font-size:calc(22 * var(--uh));font-weight:400">${state.chores.filter(c => !isDue(c) && !doneToday(c) && daysLeft(c) <= 7).length}</div><div class="muted small">în următoarele 7 zile</div></div>
      </div>
    </section>

    ${stale ? `
    <section class="glass card" style="margin-top:14px">
      <div class="card-title">Din Notion</div>
      <p style="margin-top:8px;font-size:calc(15 * var(--u))">Am adus ${state.chores.filter(c => c.notionUrl).length} treburi din Cleaning Schedule. Ultimele bifări din Notion sunt din vară, așa că aproape totul apare întârziat.</p>
      <div class="grid-2" style="margin-top:12px">
        <button class="btn" data-act="chores-fresh">Pornesc de azi</button>
        <button class="btn soft" data-act="chores-keep">Păstrez datele</button>
      </div>
    </section>` : ''}

    ${room !== 'Toate' ? roomHead(room) : rooms.length ? roomCards(rooms) : ''}

    <button class="btn block soft" style="margin-top:${room === 'Toate' ? 0 : 12}px" data-act="chore-new">＋ Adaugă o treabă${room === 'Toate' ? '' : ' aici'}</button>

    ${group('De făcut', now)}
    ${group('În curând', soon)}
    ${group('Mai târziu', later)}
    ${group('Făcute azi', done)}
    ${list.length ? '' : '<p class="empty">Nimic aici. Adaugă prima treabă.</p>'}

    <section class="glass card stack" style="margin-top:18px">
      <div class="card-title">Memento-uri</div>
      <p class="small muted">Când deschizi aplicația îți spune ce se apropie, iar pe iconiță apare câte treburi ai de făcut. Pentru alerte și când aplicația e închisă, adaugă treburile în Calendarul iPhone-ului.</p>
      ${perm === 'granted' ? '<p class="small">Notificările sunt pornite.</p>'
        : perm === 'denied' ? '<p class="small muted">Notificările sunt blocate din Setări → Bib’s mind.</p>'
        : canNotify ? '<button class="btn soft block" data-act="chore-notify">Pornește notificările</button>'
        : '<p class="small muted">Notificările merg după ce aplicația e pe GitHub și adăugată pe ecranul principal.</p>'}
      <button class="btn block" data-act="chore-ics-all">Adaugă toate în Calendar</button>
    </section>`;
}

/* ---------- Calendar export (.ics), so iOS reminds even when the app is closed ---------- */
function icsEvent(c) {
  const n = daysLeft(c);
  const start = n === null || n < 0 ? today() : addDays(c.lastDone, c.every);
  const before = c.remind ?? 1;
  return [
    'BEGIN:VEVENT', `UID:${c.id}@aura`, `DTSTAMP:${icsStamp()}`,
    `DTSTART;VALUE=DATE:${icsDate(start)}`, `DTEND;VALUE=DATE:${icsDate(addDays(start, 1))}`,
    `RRULE:FREQ=DAILY;INTERVAL=${c.every}`, `SUMMARY:${icsText(c.name)}`, `DESCRIPTION:${icsText(`${c.room} · ${repeatLabel(c.every)} · din Bib's mind`)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(c.name)}`,
    `TRIGGER:${before ? `-P${before - 1 ? before - 1 + 'D' : ''}T15H` : 'PT9H'}`, 'END:VALARM',
    'END:VEVENT',
  ].join('\r\n');
}
const openIcs = chores => openIcsFile(chores.map(icsEvent), 'aura-casa.ics');

/* ---------- Add / edit ---------- */
function editChore(c) {
  const isNew = !c;
  c = c || { name: '', room: room !== 'Toate' ? room : 'Toată casa', every: 7, lastDone: '', remind: 1 };
  const preset = REPEAT.some(([d]) => d === c.every);
  openSheet(`
    <h2>${isNew ? 'Treabă nouă' : 'Editează'}</h2>
    <form data-submit="chore-save">
      <label class="field"><span>Ce e de făcut</span><input class="input" name="name" required maxlength="80" value="${esc(c.name)}" placeholder="ex. Udă florile"></label>
      <div class="grid-2">
        <label class="field"><span>Unde</span><select class="select" name="room">${[...new Set([...ROOMS, c.room])].map(r => `<option ${r === c.room ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
        <label class="field"><span>Se repetă</span><select class="select" name="repeat" data-change="chore-repeat">
          ${REPEAT.map(([d, l]) => `<option value="${d}" ${preset && d === c.every ? 'selected' : ''}>${l}</option>`).join('')}
          <option value="custom" ${preset ? '' : 'selected'}>Altă perioadă…</option></select></label>
      </div>
      <label class="field" data-custom ${preset ? 'hidden' : ''}><span>La câte zile</span><input class="input" type="number" inputmode="numeric" name="days" min="1" max="730" value="${c.every}"></label>
      <div class="grid-2">
        <label class="field"><span>Ultima dată făcut</span><input class="input" type="date" name="lastDone" value="${c.lastDone}" max="${today()}"></label>
        <label class="field"><span>Amintește-mi</span><select class="select" name="remind">${REMIND.map(([d, l]) => `<option value="${d}" ${d === (c.remind ?? 1) ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <button class="btn block">Salvează</button>
    </form>
    ${isNew ? '' : `
    <div class="grid-2" style="margin-top:12px">
      <button class="btn soft" data-act="chore-ics">În Calendar</button>
      <button class="btn danger" data-act="chore-delete">Șterge</button>
    </div>
    ${c.notionUrl ? `<a class="btn soft block" style="margin-top:10px" href="${esc(c.notionUrl)}" target="_blank" rel="noopener">Vezi în Notion</a>` : ''}`}`, {
    'chore-repeat': sel => {
      const box = sel.form.querySelector('[data-custom]');
      box.hidden = sel.value !== 'custom';
    },
    'chore-save': form => {
      const f = formData(form);
      const every = f.repeat === 'custom' ? Math.max(1, Math.min(730, Math.round(+f.days || 7))) : +f.repeat;
      const data = { name: f.name.trim(), room: f.room, every, lastDone: f.lastDone, remind: +f.remind };
      update(s => {
        if (isNew) s.chores.push({ id: uid(), prev: '', notionUrl: '', ...data });
        else Object.assign(s.chores.find(x => x.id === c.id), data);
      });
      closeSheet();
      toast(isNew ? 'Am adăugat treaba' : 'Salvat');
    },
    'chore-ics': () => openIcs([c]),
    'chore-delete': () => {
      remove('Treabă ștearsă', s => { s.chores = s.chores.filter(x => x.id !== c.id); });
      closeSheet();
    },
  });
}

export const actions = {
  'chore-room': el => {
    const back = room;
    room = el.dataset.r;
    update(() => {});
    const next = document.querySelector(room === 'Toate' ? `.room[data-r="${CSS.escape(back)}"]` : '.room-head .btn');
    next?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: 'nearest', inline: 'center' });
  },
  'chore-new': () => editChore(null),
  'chore-edit': el => editChore(state.chores.find(c => c.id === el.dataset.id)),
  'chore-done': el => update(s => {
    const c = s.chores.find(x => x.id === el.dataset.id);
    if (c.lastDone === today()) { c.lastDone = c.prev || ''; c.prev = ''; }
    else { c.prev = c.lastDone; c.lastDone = today(); }
  }),
  'chores-fresh': () => update(s => {
    // Count from yesterday, so the schedule starts now without showing everything as "done today".
    for (const c of s.chores) if (c.notionUrl) { c.prev = ''; c.lastDone = addDays(today(), -1); }
    s.choresReviewed = true;
  }),
  'chores-keep': () => update(s => { s.choresReviewed = true; }),
  'chore-ics-all': () => openIcs(state.chores),
  'chore-notify': async () => {
    const p = await Notification.requestPermission();
    toast(p === 'granted' ? 'Notificările sunt pornite' : 'Notificările nu au fost permise');
    update(() => {});
  },
};

/* ---------- Reminder when the app opens (once a day) and the icon badge ---------- */
export async function choreReminder() {
  const now = dueNow().length + (lensDue() ? 1 : 0);
  try { if (navigator.setAppBadge) now ? navigator.setAppBadge(now) : navigator.clearAppBadge(); } catch {}

  const list = upcoming();
  if (!list.length || state.choreNotified === today()) return;
  update(s => { s.choreNotified = today(); });

  const names = list.slice(0, 3).map(c => c.name).join(', ') + (list.length > 3 ? ` și încă ${list.length - 3}` : '');
  const msg = list.length === 1 ? `${list[0].name}: ${status(list[0]).text}` : `${list.length} treburi prin casă: ${names}`;

  if ('Notification' in window && Notification.permission === 'granted') {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg) reg.showNotification("Bib's mind · Casă", { body: msg, tag: 'chores', data: { url: '#/tasks/casa' } });
    else new Notification("Bib's mind · Casă", { body: msg });
  } else {
    toast(msg);
  }
}
