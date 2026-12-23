// Small helpers shared by every view.
import { leave } from './motion.js';

export const esc = (s = '') => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Local date as YYYY-MM-DD (not UTC, so late evenings stay on the right day). */
export function iso(d = new Date()) {
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
export const today = () => iso();
export function parseISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export function addDays(s, n) { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); }
export function daysBetween(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 86400000); }

/** Monday of the week containing the date. */
export function weekStart(s = today()) {
  const d = parseISO(s);
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return iso(d);
}

export const MONTHS = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
export const DAYS_SHORT = ['Lun', 'Mar', 'Mie', 'Joi', 'Vin', 'Sâm', 'Dum'];
export const DAYS_LONG = ['duminică', 'luni', 'marți', 'miercuri', 'joi', 'vineri', 'sâmbătă'];

export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export function longDate(s = today()) {
  const d = parseISO(s);
  return `${cap(DAYS_LONG[d.getDay()])}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
export function shortDate(s) {
  const d = parseISO(s);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

/** "1 rețetă", "3 rețete", "20 de rețete" */
export const count = (n, one, many) => n === 1 ? `1 ${one}` : `${n} ${n === 0 || (n % 100 > 0 && n % 100 < 20) ? '' : 'de '}${many}`;
/** "1 zi", "19 zile", "75 de zile" */
export const zile = n => count(n, 'zi', 'zile');

/** A short message. With `undo` it also gets an "Anulează" button and stays longer. */
export function toast(msg, undo) {
  const el = document.getElementById('toast');
  const hide = () => { el.classList.remove('show'); const b = el.querySelector('button'); if (b) b.disabled = true; };
  el.textContent = msg;
  el.classList.toggle('with-undo', !!undo);
  if (undo) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Anulează';
    b.addEventListener('click', () => { hide(); undo(); }, { once: true });
    el.append(b);
  }
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(hide, undo ? 7000 : Math.max(2200, msg.length * 70));
}
window.addEventListener('aura:toast', e => toast(e.detail));

/* ---------- Sheet (bottom modal) ---------- */
let sheetActions = {};
let cameFrom = null;
/** The page behind an open sheet can't be reached with the keyboard or VoiceOver. */
const blockPage = on => document.querySelectorAll('#view, .tabbar').forEach(x => { x.inert = on; });
export function openSheet(html, actions = {}) {
  const host = document.getElementById('sheet'), swap = !host.hidden;
  if (host.hidden) cameFrom = document.activeElement;
  host.innerHTML = `<div class="sheet ${swap ? 'swap' : ''}" role="dialog" aria-modal="true" tabindex="-1"><div class="grabber"></div><button class="sheet-close" type="button" data-act="close-sheet" aria-label="Închide">✕</button>${html}</div>`;
  host.hidden = false;
  sheetActions = actions;
  blockPage(true);
  const sheet = host.querySelector('.sheet'), title = sheet.querySelector('h2');
  if (title) { title.id = 'sheet-title'; sheet.setAttribute('aria-labelledby', 'sheet-title'); }
  enableSwipeDown(sheet);
  const first = host.querySelector('input, textarea, select');
  if (first && matchMedia('(pointer: fine)').matches) first.focus();
  else sheet.focus({ preventScroll: true });
}
export function closeSheet() {
  const host = document.getElementById('sheet');
  if (!host.hidden) leave(host);
  host.hidden = true;
  host.innerHTML = '';
  sheetActions = {};
  blockPage(false);
  if (cameFrom?.isConnected) cameFrom.focus({ preventScroll: true });
  cameFrom = null;
}
export const getSheetActions = () => sheetActions;

/** Drag the sheet down (when it is scrolled to the top) to close it. */
function enableSwipeDown(sheet) {
  let startY = null, dy = 0, t0 = 0;
  sheet.addEventListener('touchstart', e => {
    if (sheet.scrollTop > 0 || e.target.closest('input, textarea, select')) { startY = null; return; }
    startY = e.touches[0].clientY; dy = 0; t0 = e.timeStamp;
    sheet.style.transition = 'none';
  }, { passive: true });
  sheet.addEventListener('touchmove', e => {
    if (startY === null) return;
    dy = e.touches[0].clientY - startY;
    if (dy > 0 && sheet.scrollTop <= 0) sheet.style.transform = `translateY(${dy}px)`;
    else { dy = 0; sheet.style.transform = ''; }
  }, { passive: true });
  sheet.addEventListener('touchend', e => {
    if (startY === null) return;
    startY = null;
    // Far enough, or a quick flick.
    if (dy > 110 || (dy > 24 && dy / (e.timeStamp - t0) > .5)) { closeSheet(); return; }
    sheet.style.transition = 'transform .35s cubic-bezier(.32, .72, 0, 1)';
    sheet.style.transform = '';
  });
}

/** Read a form into a plain object. */
export const formData = form => Object.fromEntries(new FormData(form).entries());

/** Shrink a picked image so it fits comfortably in local storage. */
export function readImage(file, max = 720, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = reject;
    img.src = url;
  });
}

export const icon = {
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  left: '<svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/></svg>',
  calendar: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/></svg>',
};
