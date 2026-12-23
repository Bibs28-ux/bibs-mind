import { state, update } from '../store.js';
import { remove } from '../undo.js';
import { imageUrl, putImage } from '../images.js';
import { esc, uid, openSheet, closeSheet, formData, readImage, toast, icon } from '../ui.js';
import { AREAS } from '../areas.js';
import * as goals from './goals.js';
import * as yearPage from './year.js';

const STATUS = {
  planned: 'Intenție',
  achieved: 'Realizat',
  partial: 'Parțial',
  missed: 'Neatins',
  carried: 'Mutat în anul următor',
};
const CATEGORIES = AREAS;

let year = 2027;
const board = () => state.vision.boards.find(b => b.year === year) || { year, retro: false };
const cardsOf = y => state.vision.cards.filter(c => c.year === y).sort((a, b) => a.order - b.order);

function cardSheet(card) {
  const isNew = !card;
  card = card || { id: '', title: '', category: '', note: '', image: '', status: 'planned', year };
  const retro = state.vision.boards.find(b => b.year === card.year)?.retro;
  let picked = card.image;
  const shown = imageUrl(picked);

  openSheet(`
    <h2>${isNew ? 'Card nou' : 'Editează cardul'}</h2>
    <form data-submit="save-card">
      <label class="img-pick ${shown ? '' : 'g0'}" style="${shown ? `background-image:url(${shown})` : ''}">
        <span>${shown ? '' : 'Alege o imagine'}</span>
        <input type="file" accept="image/*" data-change="pick-image" aria-label="Imagine">
      </label>
      <label class="field"><span>Intenția</span>
        <input class="input" name="title" required maxlength="80" value="${esc(card.title)}" placeholder="ex. Să alerg un semimaraton"></label>
      <label class="field"><span>Categorie</span>
        <input class="input" name="category" list="vcats" value="${esc(card.category)}" placeholder="ex. Sănătate">
        <datalist id="vcats">${CATEGORIES.map(c => `<option value="${c}">`).join('')}</datalist></label>
      <label class="field"><span>${retro ? 'Ce a ieșit, ce ai învățat' : 'De ce contează / cum arată reușita'}</span>
        <textarea class="textarea" name="note" maxlength="400">${esc(card.note)}</textarea></label>
      ${retro ? `<label class="field"><span>Status</span>
        <select class="select" name="status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${card.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>` : ''}
      <button class="btn block">${isNew ? 'Adaugă pe board' : 'Salvează'}</button>
      ${isNew ? '' : `
        <div class="grid-2">
          ${retro && card.status !== 'achieved' ? `<button type="button" class="btn soft" data-act="carry">Duc în ${card.year + 1}</button>` : '<span></span>'}
          <button type="button" class="btn danger" data-act="delete-card">Șterge</button>
        </div>`}
    </form>`, {
    'pick-image': async input => {
      const f = input.files[0];
      if (!f) return;
      try {
        picked = await readImage(f, 1600, 0.82);
        const lab = input.closest('.img-pick');
        lab.classList.remove('g0');
        lab.style.backgroundImage = `url(${picked})`;
        lab.querySelector('span').textContent = '';
      } catch { toast('Nu am putut citi imaginea'); }
    },
    'save-card': async form => {
      const f = formData(form);
      let image = picked;
      if (image && image.startsWith('data:')) {
        try { image = await putImage(image); } catch { toast('Nu am putut salva imaginea'); return; }
      }
      update(s => {
        if (isNew) {
          const order = Math.max(-1, ...cardsOf(year).map(c => c.order)) + 1;
          s.vision.cards.push({ id: uid(), year, order, title: f.title.trim(), category: f.category.trim(), note: f.note.trim(), image, status: f.status || 'planned' });
        } else {
          Object.assign(s.vision.cards.find(c => c.id === card.id), { title: f.title.trim(), category: f.category.trim(), note: f.note.trim(), image, status: f.status || card.status });
        }
      });
      closeSheet();
    },
    'delete-card': () => {
      remove('Card șters', s => { s.vision.cards = s.vision.cards.filter(c => c.id !== card.id); });
      closeSheet();
    },
    carry: () => {
      update(s => {
        const next = card.year + 1;
        const order = Math.max(-1, ...cardsOf(next).map(c => c.order)) + 1;
        s.vision.cards.find(c => c.id === card.id).status = 'carried';
        s.vision.cards.push({ ...card, id: uid(), year: next, order, status: 'planned', note: '' });
      });
      closeSheet();
      toast(`Adăugat pe board-ul ${card.year + 1}`);
    },
  });
}

export default {
  render(sub) {
    const tabs = `
      <nav class="segmented">
        <a href="#/vision" class="${!sub ? 'on' : ''}">Board</a>
        <a href="#/vision/goals" class="${sub === 'goals' ? 'on' : ''}">Obiective</a>
        <a href="#/vision/anul" class="${sub === 'anul' ? 'on' : ''}">Anul</a>
        <a href="#/vision/2026" class="${sub === '2026' ? 'on' : ''}">2026</a>
      </nav>`;
    if (sub === 'goals') return `
      <header class="topbar">
        <div><h1 class="page-title">Obiective</h1><p class="page-sub">Pașii spre visele din 2027</p></div>
        <button class="icon-btn" data-act="goal-new" aria-label="Obiectiv nou">${icon.plus}</button>
      </header>${tabs}${goals.render()}`;
    if (sub === 'anul') return `
      <header class="topbar">
        <div><h1 class="page-title">Anul 2027</h1><p class="page-sub">Cum vreau să se simtă și cum stau</p></div>
      </header>${tabs}${yearPage.render()}`;
    year = sub === '2026' ? 2026 : 2027;
    const b = board();
    const cards = cardsOf(year);
    const achieved = cards.filter(c => c.status === 'achieved').length;
    const partial = cards.filter(c => c.status === 'partial').length;

    return `
      <header class="topbar">
        <div><h1 class="page-title">Vision ${year}</h1>
        <p class="page-sub">${b.retro ? 'Ce am realizat anul acesta' : 'Intențiile mele pentru anul care vine'}</p></div>
        <button class="icon-btn" data-act="add" aria-label="Adaugă card">${icon.plus}</button>
      </header>

      ${tabs}

      ${b.retro ? `
        <div class="glass summary">
          <span class="big">${achieved}<span class="muted" style="font-size:calc(22 * var(--uh))">/${cards.length}</span></span>
          <div><b style="font-weight:500">intenții realizate</b>${partial ? `<div class="muted small">${partial} parțial</div>` : ''}
          <div class="progress" style="width:160px;margin-top:8px"><i style="width:${cards.length ? (achieved + partial / 2) / cards.length * 100 : 0}%"></i></div></div>
        </div>` : ''}

      <div class="vgrid">
        ${cards.map(c => `
          <button class="vcard ${c.image ? '' : 'g' + (c.order % 5)}" data-act="edit" data-id="${c.id}">
            ${c.image ? `<span class="bg" style="background-image:url(${imageUrl(c.image)})"></span>` : ''}
            ${b.retro ? `<span class="badge">${STATUS[c.status] || STATUS.planned}</span>` : ''}
            <span class="txt">${c.category ? `<span class="cat">${esc(c.category)}</span>` : ''}<span class="ttl">${esc(c.title)}</span></span>
          </button>`).join('')}
        <button class="vcard add" data-act="add"><span>＋<br>Adaugă card</span></button>
      </div>`;
  },

  /** The wheel grows in only when the page is opened, not after every change. */
  after(root, sub, entering) {
    if (entering && sub === 'anul' && !matchMedia('(prefers-reduced-motion: reduce)').matches) root.querySelector('.wheel-card')?.classList.add('enter');
  },

  actions: {
    ...goals.actions,
    ...yearPage.actions,
    add: () => cardSheet(null),
    edit: el => cardSheet(state.vision.cards.find(c => c.id === el.dataset.id)),
  },
};
