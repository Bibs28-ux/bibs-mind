// Proiecte: bigger things with a photo and a progress bar. The status follows from the progress
// (0% = în plan, 100% = gata), so the two can never disagree, not even after a sync.
import { state, update } from '../store.js';
import { remove } from '../undo.js';
import { esc, uid, openSheet, closeSheet, formData, toast, icon } from '../ui.js';
import { areaTag, areaOptions } from '../areas.js';
import { imageUrl } from '../images.js';
import { photoField } from '../photo.js';

const STATUS = { lucru: 'În lucru', plan: 'În plan', gata: 'Gata' };
export const statusOf = p => p.pct >= 100 ? 'gata' : p.pct > 0 ? 'lucru' : 'plan';
export const statusName = p => STATUS[statusOf(p)];

let filter = '';
let moved = null;   // { id, from }: the bar that has just changed slides from its old value

const sorted = () => [...state.projects].sort((a, b) => b.createdAt - a.createdAt);
const look = p => 'g' + [...p.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 5;

const card = p => `
  <section class="glass project">
    <button class="project-open" data-act="pr-edit" data-id="${p.id}">
      <span class="project-img ${p.image ? '' : look(p)}" ${p.image ? `style="background-image:url(${imageUrl(p.image)})"` : ''}><span class="badge">${statusName(p)}</span></span>
      <span class="project-txt"><b>${esc(p.title)}</b>${p.note ? `<span class="muted">${esc(p.note)}</span>` : ''}${areaTag(p.area)}</span>
      <span class="sr-only">Editează</span>
    </button>
    <div class="project-foot">
      <div class="row small"><span>${p.pct >= 100 ? 'Terminat. Bravo!' : 'Progres'}</span><span class="spacer"></span><b>${p.pct}%</b></div>
      <div class="progress slide" aria-hidden="true"><i data-bar="${p.id}" style="transform:translateX(${p.pct - 100}%)"></i></div>
      <div class="row">
        <button class="btn soft project-minus" data-act="pr-step" data-id="${p.id}" data-n="-10" ${p.pct <= 0 ? 'disabled' : ''} aria-label="Scade 10%, ${esc(p.title)}">−</button>
        ${p.pct >= 100 ? '<span class="muted small">Dacă mai e ceva de făcut, scade progresul.</span>' : `<button class="btn spacer" data-act="pr-step" data-id="${p.id}" data-n="10" aria-label="Adaugă 10%, ${esc(p.title)}">+10% progres</button>`}
      </div>
    </div>
  </section>`;

function render() {
  const all = sorted(), count = k => all.filter(p => statusOf(p) === k).length;
  const list = all.filter(p => !filter || statusOf(p) === filter);
  return `
    <header class="topbar">
      <div><h1 class="page-title">Proiecte</h1><p class="page-sub">Pas cu pas, până la capăt</p></div>
      <button class="icon-btn" data-act="pr-new" aria-label="Proiect nou">${icon.plus}</button>
    </header>
    ${all.length ? `
      <div class="chips project-filter" role="group" aria-label="Arată">${[['', 'Toate'], ...Object.entries(STATUS)].map(([k, label]) => `<button class="chip ${filter === k ? 'on' : ''}" data-act="pr-filter" data-k="${k}" aria-pressed="${filter === k}">${label} · ${k ? count(k) : all.length}</button>`).join('')}</div>
      ${list.length ? `<div class="ch-list">${list.map(card).join('')}</div>` : `<p class="empty">Niciun proiect „${STATUS[filter]}” acum.</p>`}`
    : `
      <section class="glass card empty-hero">
        <p class="lead">Ce ai vrea să duci la capăt?</p>
        <p class="muted small">Biroul visat, dulapul organizat, un curs. Pui o poză și crești progresul câte puțin.</p>
        <button class="btn accent block" data-act="pr-new">Adaugă primul proiect</button>
      </section>`}`;
}

function sheet(p) {
  const isNew = !p;
  p = p || { title: '', note: '', area: '', pct: 0, image: '' };
  const photo = photoField(p.image);
  openSheet(`
    <h2>${isNew ? 'Proiect nou' : 'Editează proiectul'}</h2>
    <form data-submit="pr-save">
      ${photo.html}
      <label class="field"><span>Proiectul</span>
        <input class="input" name="title" required maxlength="80" value="${esc(p.title)}" placeholder="ex. Biroul visat" autocomplete="off"></label>
      <label class="field"><span>Detalii (opțional)</span>
        <textarea class="textarea" name="note" maxlength="300" placeholder="ex. Birou alb, lampă caldă, plante">${esc(p.note)}</textarea></label>
      <label class="field"><span>Aria</span>
        <select class="select" name="area"><option value="">Fără arie</option>${areaOptions(p.area)}</select></label>
      <label class="field"><span>Progres: <output id="pr-out">${p.pct}%</output></span>
        <input class="slider" type="range" name="pct" min="0" max="100" step="5" value="${p.pct}" data-input="pr-pct"></label>
      <button class="btn block">${isNew ? 'Adaugă proiectul' : 'Salvează'}</button>
      ${isNew ? '' : '<button type="button" class="btn danger block" data-act="pr-delete">Șterge proiectul</button>'}
    </form>`, {
    ...photo.actions,
    'pr-pct': el => { document.getElementById('pr-out').textContent = el.value + '%'; },
    'pr-save': async form => {
      const f = formData(form), btn = form.querySelector('.btn.block');
      const data = { title: f.title.trim(), note: f.note.trim(), area: f.area, pct: +f.pct };
      if (!data.title || btn.disabled) return;
      btn.disabled = true;
      try { data.image = await photo.save(); } catch { btn.disabled = false; toast('Nu am putut salva poza'); return; }
      if (isNew) filter = '';
      update(s => {
        const cur = s.projects.find(x => x.id === p.id);
        if (cur) Object.assign(cur, data); else if (isNew) s.projects.push({ id: uid(), ...data, createdAt: Date.now() });
      });
      closeSheet();
    },
    'pr-delete': () => {
      remove('Proiect șters', s => { s.projects = s.projects.filter(x => x.id !== p.id); });
      closeSheet();
    },
  });
}

const find = el => state.projects.find(p => p.id === el.dataset.id);

export default {
  render,
  after(root) {
    const bar = moved && root.querySelector(`[data-bar="${moved.id}"]`);
    if (bar && !matchMedia('(prefers-reduced-motion: reduce)').matches) bar.animate([{ transform: `translateX(${moved.from - 100}%)` }, {}], { duration: 450, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    moved = null;
  },
  actions: {
    'pr-new': () => sheet(null),
    'pr-edit': el => sheet(find(el)),
    'pr-filter': el => { filter = el.dataset.k; update(() => {}); },
    'pr-step': el => {
      const p = find(el), next = Math.min(100, Math.max(0, p.pct + +el.dataset.n));
      moved = { id: p.id, from: p.pct };
      if (next === 100) toast('Proiect terminat. Felicitări!');
      update(s => { s.projects.find(x => x.id === p.id).pct = next; });
    },
  },
};
