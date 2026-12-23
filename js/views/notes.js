// Notițe: a quick place for thoughts and lists, shown as pastel cards.
import { state, update } from '../store.js';
import { remove } from '../undo.js';
import { esc, uid, iso, shortDate, openSheet, closeSheet, formData, toast } from '../ui.js';

const COLORS = [['piersica', 'Piersică'], ['roz', 'Roz'], ['lila', 'Lila'], ['cer', 'Albastru'], ['menta', 'Mentă'], ['unt', 'Galben']];
const IDEAS = ['Idei de cadouri', 'M-a făcut să zâmbesc', 'Afirmații', 'Wishlist', 'Idei de ieșiri', 'Cărți de citit'];

let draft = { title: '', text: '' };   // what is being written stays there if she looks at another page first
let query = '';
let fresh = '';                        // the note just saved gets a soft entrance

const sorted = () => [...state.notes].sort((a, b) => !!b.pin - !!a.pin || b.createdAt - a.createdAt);
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const pinSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3.5h6l-.7 6.5 3.2 3.5h-11l3.2-3.5zM12 13.5v7"/></svg>';

const card = n => `
  <button class="note n-${esc(n.color)} ${n.id === fresh ? 'fresh' : ''}" data-act="note-open" data-id="${n.id}">
    ${n.pin ? `<span class="note-pin">${pinSvg}<span class="sr-only">Fixată sus. </span></span>` : ''}
    ${n.title ? `<b>${esc(n.title)}</b>` : ''}
    ${n.text ? `<span class="note-text">${esc(n.text)}</span>` : ''}
    <span class="note-date">${shortDate(iso(new Date(n.createdAt)))}</span>
  </button>`;

function render() {
  const notes = sorted();
  const html = `
    <header class="topbar"><div><h1 class="page-title">Notițe</h1><p class="page-sub">Tot ce vrei să ții minte</p></div></header>
    <div class="notes-page">
      <form class="glass card note-form" data-submit="note-add">
        <input class="input" name="title" data-input="note-draft" maxlength="80" value="${esc(draft.title)}" placeholder="Titlu" aria-label="Titlu" autocomplete="off">
        <textarea class="textarea" name="text" data-input="note-draft" maxlength="5000" placeholder="Scrie orice…" aria-label="Notița">${esc(draft.text)}</textarea>
        <div class="chips" role="group" aria-label="Idei de titluri">${IDEAS.map(t => `<button type="button" class="chip" data-act="note-idea">${t}</button>`).join('')}</div>
        <button class="btn accent block">Salvează notița</button>
      </form>
      <div>
        ${notes.length > 5 ? `<input class="input note-search" type="search" data-input="note-search" value="${esc(query)}" placeholder="Caută în notițe" aria-label="Caută în notițe" autocomplete="off">` : ''}
        ${notes.length ? `<div class="notes">${notes.map(card).join('')}</div><p class="empty" data-none role="status" hidden>Nu am găsit nicio notiță cu acest cuvânt.</p>`
          : '<p class="empty">Prima ta notiță apare aici, ca un bilețel colorat.</p>'}
      </div>
    </div>`;
  fresh = '';
  return html;
}

function filter(root) {
  if (state.notes.length <= 5) query = '';
  const q = plain(query.trim());
  let shown = 0;
  root.querySelectorAll('.note').forEach(el => {
    const n = state.notes.find(x => x.id === el.dataset.id);
    el.hidden = !!q && !plain(`${n.title} ${n.text}`).includes(q);
    if (!el.hidden) shown++;
  });
  const none = root.querySelector('[data-none]');
  if (none) none.hidden = shown > 0;
}

/** The whole note, to read and change. It saves by itself while she writes. */
function noteSheet(n) {
  let timer = 0, gone = false;
  const save = form => {
    clearTimeout(timer); timer = 0;
    const f = formData(form), data = { title: f.title.trim(), text: f.text.trim(), color: f.color, pin: !!f.pin };
    if (gone || (!data.title && !data.text)) return;
    const cur = state.notes.find(x => x.id === n.id);
    if (cur && Object.keys(data).some(k => (cur[k] || '') !== (data[k] || ''))) update(s => Object.assign(s.notes.find(x => x.id === n.id), data));
  };
  const soon = el => { const form = el.closest('form'); clearTimeout(timer); timer = setTimeout(() => save(form), 400); };
  openSheet(`
    <h2>Notița ta</h2>
    <form data-submit="note-done">
      <label class="field"><span>Titlu</span><input class="input" name="title" data-input="note-live" maxlength="80" value="${esc(n.title)}" autocomplete="off"></label>
      <label class="field"><span>Text</span><textarea class="textarea note-edit" name="text" data-input="note-live" maxlength="5000">${esc(n.text)}</textarea></label>
      <fieldset class="field plain"><legend>Culoare</legend>
        <div class="note-colors">${COLORS.map(([k, label]) => `<label class="n-${k}"><input class="sr-only" type="radio" name="color" data-change="note-live" value="${k}" ${k === n.color ? 'checked' : ''}><span class="sr-only">${label}</span></label>`).join('')}</div></fieldset>
      <div class="chips wrap"><label class="chip pick"><input class="sr-only" type="checkbox" name="pin" data-change="note-live" ${n.pin ? 'checked' : ''}>Ține-o sus</label></div>
      <button class="btn block">Gata</button>
      <button type="button" class="btn danger block" data-act="note-del">Șterge notița</button>
    </form>`, {
    'note-live': soon,
    'note-done': form => { save(form); closeSheet(); },
    'note-del': () => {
      gone = true; clearTimeout(timer);
      remove('Notiță ștearsă', s => { s.notes = s.notes.filter(x => x.id !== n.id); });
      closeSheet();
    },
  });
}

export default {
  render,
  after: filter,
  actions: {
    'note-draft': el => { draft[el.name] = el.value; },
    'note-idea': el => {
      const f = el.closest('form').elements;
      f.title.value = draft.title = el.textContent;
      f.text.focus();
    },
    'note-add': form => {
      const f = formData(form), title = f.title.trim(), text = f.text.trim();
      if (!title && !text) { form.elements.text.focus(); toast('Scrie ceva mic și apoi salvează'); return; }
      const last = [...state.notes].sort((a, b) => b.createdAt - a.createdAt)[0];
      const color = COLORS[(COLORS.findIndex(c => c[0] === last?.color) + 1) % COLORS.length][0];
      draft = { title: '', text: '' };
      query = '';
      fresh = uid();
      const id = fresh;
      form.reset();
      document.activeElement?.blur();
      update(s => s.notes.push({ id, title, text, color, pin: false, createdAt: Date.now() }));
      toast('Notiță salvată');
    },
    'note-search': el => { query = el.value; filter(document.getElementById('view')); },
    'note-open': el => noteSheet(state.notes.find(n => n.id === el.dataset.id)),
  },
};
