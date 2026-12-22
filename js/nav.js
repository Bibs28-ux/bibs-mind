// The menu: every page of the app, grouped by category. Phones swipe it left and right at the bottom,
// laptops show it as a list on the left. A new page only needs a line here.
import { esc } from './ui.js';

const MENU = [
  ['Azi', [
    ['home', 'Acasă', '<path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-5.5h-5V21H5a1 1 0 0 1-1-1z"/>'],
    ['tasks/daily', 'Taskuri', '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.3 4.6-4.8"/>'],
    ['tasks/obiceiuri', 'Obiceiuri', '<path d="M12 20.5V11M12 14c-4.5 0-7-2.3-7-6.5 4.5 0 7 2.3 7 6.5zM12 11c0-4.2 2.5-6.5 7-6.5 0 4.2-2.5 6.5-7 6.5z"/>'],
    ['provocari', 'Provocări', '<path d="M8 4h8v5a4 4 0 0 1-8 0zM12 13v4M8.5 20.5h7M10 20.5c0-2 .7-3.5 2-3.5s2 1.5 2 3.5M8 5.5H4.5c0 3 1.5 4.5 3.7 4.7M16 5.5h3.5c0 3-1.5 4.5-3.7 4.7"/>'],
    ['notite', 'Notițe', '<path d="M5 4.5h14v10L13.5 20H5zM19 14.5h-5.5V20M8.5 9h7M8.5 12.5h4"/>'],
    ['tasks/weekly', 'Săptămâna', '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h8"/>'],
    ['tasks/focus', 'Focus', '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 3h5"/>'],
  ]],
  ['Visuri', [
    ['vision', 'Vision', '<rect x="3.5" y="3.5" width="7" height="9" rx="2"/><rect x="13.5" y="3.5" width="7" height="6" rx="2"/><rect x="3.5" y="15.5" width="7" height="5" rx="2"/><rect x="13.5" y="12.5" width="7" height="8" rx="2"/>'],
    ['vision/goals', 'Obiective', '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12h.01"/>'],
    ['proiecte', 'Proiecte', '<path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2zM8 13.5h8"/>'],
    ['calatorii', 'Călătorii', '<rect x="4" y="8" width="16" height="12" rx="2.5"/><path d="M9 8V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V8M8.5 8v12M15.5 8v12"/>'],
    ['vision/anul', 'Anul', '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>'],
  ]],
  ['Sănătate', [
    ['health/sleep', 'Somn', '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>'],
    ['health/cycle', 'Ciclu', '<path d="M12 3.5s6.5 6.6 6.5 11a6.5 6.5 0 0 1-13 0c0-4.4 6.5-11 6.5-11z"/>'],
    ['health/moods', 'Jurnal', '<path d="M6 3.5h11a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6zM6 3.5v17M10 8.5h5M10 12h5"/>'],
    ['health/lenses', 'Lentile', '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'],
    ['health/fitness', 'Fitness', '<path d="M8 12h8M5.5 7.5v9M8 6v12M16 6v12M18.5 7.5v9M3 10.5v3M21 10.5v3"/>'],
  ]],
  ['Acasă la mine', [
    ['oameni', 'Oamenii mei', '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 19.5c0-3.5 2.8-5.5 6.5-5.5s6.5 2 6.5 5.5M15.5 5.3a3.5 3.5 0 0 1 0 6.4M17.8 14.6c2.3.8 3.7 2.5 3.7 4.9"/>'],
    ['tasks/casa', 'Casă', '<path d="M12 3v8M8 21l1-7h6l1 7zM9 14c0-2 1-3 3-3s3 1 3 3"/>'],
    ['kitchen/recipes', 'Rețete', '<path d="M5 11h14a7 7 0 0 1-14 0z"/><path d="M9 7.5c0-1.5 1-1.5 1-3M13 7.5c0-1.5 1-1.5 1-3"/>'],
    ['kitchen/grocery', 'Cumpărături', '<path d="M5 8.5h14l-1 11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1zM8.5 11V7a3.5 3.5 0 0 1 7 0v4"/>'],
  ]],
  ['Bani', [
    ['bani/buget', 'Buget', '<rect x="3.5" y="6.5" width="17" height="13" rx="3"/><path d="M3.5 10.5h13a4 4 0 0 1 4 4M16.5 15h.01"/><path d="M6 6.5 15.5 4a1.5 1.5 0 0 1 1.8 1.1l.3 1.4"/>'],
    ['bani/cheltuieli', 'Cheltuieli', '<path d="M6 3.5h12v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5zM9 8.5h6M9 12.5h6"/>'],
    ['bani/venituri', 'Venituri', '<path d="M4 17.5 10 11l3.5 3.5L20 7.5M15 7.5h5v5"/>'],
    ['bani/conturi', 'Conturi', '<rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="M3 10h18M7 14.5h3"/>'],
  ]],
];

const bar = document.querySelector('.tabbar');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
bar.innerHTML = `<div class="tab-scroll">${MENU.map(([group, pages]) => `
  <div class="tab-group" role="group" aria-label="${esc(group)}"><span class="tab-head" aria-hidden="true">${esc(group)}</span>
    ${pages.map(([to, label, svg]) => `<a href="#/${to}" data-to="${to}" draggable="false"><svg viewBox="0 0 24 24" aria-hidden="true">${svg}</svg><span>${esc(label)}</span></a>`).join('')}
  </div>`).join('')}</div>`;
const strip = bar.firstElementChild;
const links = [...strip.querySelectorAll('a')];

// A mouse press opens the page at once. A finger may be starting a swipe, so there the tap decides.
bar.addEventListener('pointerdown', e => {
  const a = e.target.closest('a');
  if (!a || e.pointerType !== 'mouse' || e.button > 0) return;
  if (location.hash !== a.hash) location.hash = a.hash;
});

/** Highlight the open page and, when it was just opened, bring its button to the middle of the menu. */
export function markNav(name, sub, moved, first) {
  const on = links.find(a => a.dataset.to === (sub ? `${name}/${sub}` : name)) || links.find(a => a.dataset.to.split('/')[0] === name);
  for (const a of links) {
    a.classList.toggle('on', a === on);
    a === on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  }
  if (!moved || !on) return;
  const s = strip.getBoundingClientRect(), b = on.getBoundingClientRect();
  strip.scrollBy({
    left: b.left + b.width / 2 - s.left - s.width / 2,
    top: b.top < s.top || b.bottom > s.bottom ? b.top + b.height / 2 - s.top - s.height / 2 : 0,
    behavior: first || calm.matches ? 'auto' : 'smooth',
  });
}
