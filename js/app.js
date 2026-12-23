import { state, subscribe, update, exportData, importData, resetAll } from './store.js';
import { openSheet, closeSheet, getSheetActions, formData, toast, esc, today } from './ui.js';
import * as pomo from './pomodoro.js';
import { choreReminder } from './views/chores.js';
import { twoColumns, wide } from './layout.js';
import { lensReminder } from './views/lenses.js';
import home from './views/home.js';
import vision from './views/vision.js';
import tasks from './views/tasks.js';
import health, { applyHealthImport } from './views/health.js';
import kitchen from './views/kitchen.js';
import bani from './views/money.js';
import provocari from './views/challenges.js';
import notite from './views/notes.js';
import proiecte from './views/projects.js';
import oameni from './views/people.js';
import calatorii from './views/travel.js';
import { seedFinance } from './data/finance.js';
import * as sync from './sync.js';
import { initImages } from './images.js';
import { playIntro } from './intro.js';
import { markNav } from './nav.js';
import { watch } from './motion.js';

playIntro(today());

const views = { home, vision, tasks, health, kitchen, bani, provocari, notite, proiecte, oameni, calatorii };
const root = document.getElementById('view');
let current = home;
let lastRoute = '';

function route() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [name = 'home', sub = ''] = path.split('/');
  return { name: views[name] ? name : (name === 'import' ? 'import' : 'home'), sub, params: new URLSearchParams(query) };
}

/* Updates can arrive at any moment (sync, a new photo, coming back to the app). They must not wipe what is
   being typed or swallow a tap: they wait until she is done, and half-filled fields are carried over. */
let acting = false;     // her own tap or submit is being handled
let pressing = false;   // a finger is on the page
let waiting = 0;
const FIELDS = 'input, textarea, select';
const typing = () => root.contains(document.activeElement) && document.activeElement.matches('textarea, select, input:not([type=checkbox], [type=radio], [type=file])');
function later() {
  clearTimeout(waiting);
  waiting = setTimeout(() => (pressing || typing() ? later() : render()), 400);
}
const changed = f => f.matches('select') ? [...f.options].some(o => o.selected !== o.defaultSelected)
  : f.matches('[type=checkbox], [type=radio]') ? f.checked !== f.defaultChecked : f.type !== 'file' && f.value !== f.defaultValue;
/** Remember fields she changed but did not send yet; returns a function that puts them back. */
function keepFields() {
  const old = [...root.querySelectorAll(FIELDS)].map(f => ({ name: f.name, type: f.type, value: f.value, checked: f.checked, changed: changed(f) }));
  return () => {
    const now = [...root.querySelectorAll(FIELDS)];
    if (now.length !== old.length) return;
    old.forEach((o, i) => {
      if (!o.changed || now[i].name !== o.name || now[i].type !== o.type) return;
      if (o.type === 'checkbox' || o.type === 'radio') now[i].checked = o.checked; else now[i].value = o.value;
    });
  };
}

function render() {
  const r = route();

  // Apple Health shortcut lands here: #/import?date=...&sleep=...&steps=...
  if (r.name === 'import') {
    // Leave the import address first, so the re-render after saving doesn't import twice.
    history.replaceState(null, '', '#/health');
    toast(applyHealthImport(r.params));
    return;
  }

  const key = `${r.name}/${r.sub}`;
  const onItsOwn = key === lastRoute && !acting;
  if (onItsOwn && (pressing || typing())) { later(); return; }
  clearTimeout(waiting);
  const restore = onItsOwn ? keepFields() : null;
  current = views[r.name];
  const scrollY = key === lastRoute ? window.scrollY : 0;
  // Things glide only when she did something; a sync in the background just updates what she sees.
  const glide = lastRoute && !onItsOwn ? watch(root, key !== lastRoute) : null;
  root.innerHTML = current.render(r.sub, r.params);
  restore?.();
  twoColumns(root, r.name, r.sub);
  current.after?.(root, r.sub, key !== lastRoute);
  window.scrollTo(0, scrollY);
  glide?.();
  markNav(r.name, r.sub, key !== lastRoute, !lastRoute);
  lastRoute = key;

  pomo.tick();
}

/* ---------- One set of event listeners for the whole app ---------- */
function dispatch(ev, type) {
  const el = ev.target.closest(`[data-${type}]`);
  if (!el) return;
  const name = el.dataset[type];
  const inSheet = el.closest('#sheet');
  const handler = (inSheet && getSheetActions()[name]) || current.actions?.[name] || globalActions[name];
  if (!handler) return;
  if (type === 'submit') ev.preventDefault();
  acting = true;
  try { handler(el, ev); } finally { acting = false; }
}
root.addEventListener('pointerdown', () => { pressing = true; });
for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, () => setTimeout(() => { pressing = false; }));
// Safari only shows :active press feedback when the page listens for touches.
document.addEventListener('touchstart', () => {}, { passive: true });
for (const host of [root, document.getElementById('sheet')]) {
  host.addEventListener('click', e => dispatch(e, 'act'));
  host.addEventListener('change', e => dispatch(e, 'change'));
  host.addEventListener('input', e => dispatch(e, 'input'));
  host.addEventListener('submit', e => dispatch(e, 'submit'));
}
document.getElementById('sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

/* ---------- Actions available everywhere ---------- */
const globalActions = {
  'close-sheet': () => closeSheet(),
  'pomo-start': () => pomo.start(),
  'pomo-pause': () => pomo.pause(),
  settings: () => openSettings(),
};

function openSettings() {
  openSheet(`
    <h2>Setări</h2>
    <form data-submit="save-profile">
      <label class="field"><span>Cum să te salut?</span>
        <input class="input" name="name" value="${esc(state.profile.name)}" placeholder="Numele tău" autocomplete="given-name"></label>
      <button class="btn block">Salvează</button>
    </form>
    <div class="stack" style="margin-top:18px">
      <div class="card-title">Datele tale</div>
      <button class="btn block" data-act="open-sync">${sync.signedIn() ? 'Sincronizare: pornită ✓' : 'Sincronizează telefonul cu laptopul'}</button>
      <p class="muted small">${sync.signedIn() ? 'Datele se păstrează online și pe acest dispozitiv.' : 'Deocamdată datele stau doar pe acest dispozitiv.'} Fă din când în când o copie de siguranță.</p>
      <div class="grid-2">
        <button class="btn soft" data-act="export">Exportă copie</button>
        <label class="btn soft">Importă copie<input type="file" accept="application/json" data-change="import" hidden></label>
      </div>
      <button class="btn danger" data-act="reset">Șterge toate datele</button>
    </div>`, {
    'open-sync': () => sync.openSyncSheet(),
    'save-profile': form => { update(s => { s.profile.name = formData(form).name.trim(); }); closeSheet(); toast('Salvat'); },
    export: () => {
      const blob = new Blob([exportData()], { type: 'application/json' });
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `bibs-mind-${today()}.json` });
      a.click();
      URL.revokeObjectURL(a.href);
    },
    import: async input => {
      const file = input.files[0];
      if (!file) return;
      try { importData(await file.text()); closeSheet(); toast('Date importate'); }
      catch { toast('Fișierul nu e o copie Bib’s mind validă'); }
    },
    reset: async () => { if (confirm('Ștergi toate datele de pe acest dispozitiv? Nu se poate anula. Copia online (dacă e pornită sincronizarea) rămâne.')) { await sync.forget(); resetAll(); } },
  });
}

// One message at a time: the toast has room for a single one.
async function remind() {
  if (document.querySelector('#toast.show button')) { setTimeout(remind, 8000); return; }   // don't cover an "Anulează"
  if (await lensReminder()) setTimeout(choreReminder, 4000); else choreReminder();
}

/* ---------- Start ---------- */
seedFinance(state, update);
sync.startSync();
initImages();
navigator.storage?.persist?.().catch(() => {});   // ask the browser not to clear the saved data
subscribe(render);
window.addEventListener('aura:render', () => render());
window.addEventListener('hashchange', render);
wide.addEventListener('change', () => { lastRoute = ''; render(); });
setInterval(pomo.tick, 1000);
// Left open past midnight: show the new day.
let shownDay = today();
setInterval(() => { if (shownDay !== today()) { shownDay = today(); render(); } }, 60_000);
/** With a large text size on the phone, rows that sit side by side go one under the other (.big-text in the stylesheet). */
function checkTextSize() {
  const probe = document.createElement('i');
  probe.style.cssText = 'position:absolute;visibility:hidden;font-size:calc(100 * var(--u))';
  document.body.append(probe);
  document.documentElement.classList.toggle('big-text', parseFloat(getComputedStyle(probe).fontSize) >= 130);
  probe.remove();
}
checkTextSize();
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkTextSize(); render(); remind(); } });
render();
setTimeout(remind, 1200);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  // A home-screen app on iPhone stays open for days, so look for a new version each time it comes back
  // to the front, and reload once the new version has taken over (only if an older one was running).
  const hadOld = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadOld || reloading) return;
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.register('sw.js').then(reg => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
