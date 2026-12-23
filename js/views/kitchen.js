import { state, update } from '../store.js';
import { remove } from '../undo.js';
import { esc, count, uid, openSheet, closeSheet, formData, toast, icon, readImage } from '../ui.js';
import { imageUrl, putImage } from '../images.js';
import { CATEGORY_RO, DIFFICULTY_RO } from '../data/lists.js';

const CAT_EMOJI = { 'Mic dejun': '🥞', 'Cină': '🍲', 'Carne': '🍗', 'Paste': '🍝', 'Desert': '🍰', 'Băuturi': '🥤', 'Garnituri': '🥗', 'Gustări': '🥨', 'Altele': '🍽️' };
const CAT_BG = ['g0', 'g1', 'g2', 'g3', 'g4'];

const AISLES = ['Legume și fructe', 'Carne și pește', 'Lactate și ouă', 'Panificație', 'Cămară', 'Băuturi', 'Casă și îngrijire', 'Altele'];
const GUESS = [
  [/roși|rosi|ceap|usturoi|ardei|morcov|cartof|salat|castrave|lămâ|lama|banan|măr|mar\b|broccoli|avocado|busuioc|mărar|ment|legum|fruct|ciuperc|spanac|dovleac/i, 'Legume și fructe'],
  [/pui|porc|vit|carne|somon|pește|peste|șunc|sunc|salam|ton|curcan/i, 'Carne și pește'],
  [/lapte|unt|brânz|branz|feta|mozarella|mozzarella|ricotta|iaurt|smântân|smantan|ou\b|ouă|oua|eggs|cașcaval|cascaval/i, 'Lactate și ouă'],
  [/pâine|paine|pita|lipie|chif|toast/i, 'Panificație'],
  [/făin|fain|zahăr|zahar|orez|paste|noodles|ovăz|ovaz|nuci|drojdie|ulei|oțet|otet|sos|condiment|oregano|scorțișoar|scortisoar|vanili|chilli|miere|cereale|proteina|maionez|sare|piper/i, 'Cămară'],
  [/apă|apa|suc|cafea|ceai|vin|bere/i, 'Băuturi'],
  [/detergent|hârtie|hartie|șampon|sampon|săpun|sapun|burete/i, 'Casă și îngrijire'],
];
const guessAisle = text => GUESS.find(([re]) => re.test(text))?.[1] || 'Altele';

/** Minimal Markdown for recipe text: headings, lists, bold, links. */
function md(src = '') {
  const inline = s => esc(s)
    .replace(/&lt;(\/?)(b|i|strong|em)&gt;/g, '<$1$2>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\\([~*_\[\]])/g, '$1');
  const out = [];
  let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of src.split('\n')) {
    const line = raw.trim();
    let m;
    if (!line) { close(); continue; }
    if ((m = line.match(/^(#{1,3})\s+(.*)/))) { close(); out.push(`<h${Math.min(3, m[1].length + 1)}>${inline(m[2])}</h${Math.min(3, m[1].length + 1)}>`); continue; }
    if ((m = line.match(/^[-*]\s+\[( |x)\]\s+(.*)/i))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li class="chk">${m[1].trim() ? '☑' : '☐'}${inline(m[2])}</li>`); continue; }
    if ((m = line.match(/^[-*]\s+(.*)/))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); continue; }
    if ((m = line.match(/^\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inline(m[1])}</li>`); continue; }
    close();
    out.push(`<p>${inline(line)}</p>`);
  }
  close();
  return out.join('');
}

let filter = 'Toate';
let query = '';

function addToGrocery(s, names) {
  let added = 0;
  for (const raw of names) {
    const text = raw.trim();
    if (!text) continue;
    if (s.grocery.some(g => !g.done && g.text.toLowerCase() === text.toLowerCase())) continue;
    s.grocery.push({ id: uid(), text, cat: guessAisle(text), done: false });
    added++;
  }
  return added;
}

function recipeSheet(r) {
  const photo = imageUrl(r.image);
  openSheet(`
    ${photo ? `<div class="recipe-photo" style="background-image:url(${photo})"></div>` : ''}
    <div class="card-title">${esc(r.category)}${r.difficulty ? ` · ${esc(r.difficulty)}` : ''}</div>
    <h2 style="margin-top:6px">${esc(r.name)}</h2>
    ${r.ingredients.length ? `<div class="chips" style="flex-wrap:wrap;margin-bottom:12px">${r.ingredients.map(i => `<span class="chip">${esc(i)}</span>`).join('')}</div>` : ''}
    <div class="grid-2" style="margin-bottom:8px">
      ${r.ingredients.length ? '<button class="btn" data-act="to-grocery">În lista de cumpărături</button>' : '<span></span>'}
      <button class="btn soft" data-act="edit-recipe">Editează</button>
    </div>
    <div class="recipe-body">${r.body ? md(r.body) : '<p class="muted">Rețeta nu are încă pași scriși. Apasă „Editează” ca să-i adaugi.</p>'}</div>
    ${!r.own && r.notionUrl ? `<a class="btn soft block" style="margin-top:16px" href="${esc(r.notionUrl)}" target="_blank" rel="noopener">Vezi în Notion</a>` : ''}
    ${r.own ? '<button class="btn danger block" style="margin-top:16px" data-act="delete-recipe">Șterge rețeta</button>' : ''}`, {
    'to-grocery': () => {
      let n = 0;
      update(s => { n = addToGrocery(s, r.ingredients); });
      toast(n ? `Am adăugat ${n} ${n === 1 ? 'produs' : 'produse'}` : 'Sunt deja pe listă');
    },
    'edit-recipe': () => editRecipe(r),
    'delete-recipe': () => {
      remove('Rețetă ștearsă', s => { s.recipes = s.recipes.filter(x => x.id !== r.id); });
      closeSheet();
    },
  });
}

function editRecipe(r) {
  const isNew = !r;
  r = r || { name: '', category: 'Cină', difficulty: '', ingredients: [], body: '', image: '' };
  let picked = r.image || '';
  const shown = imageUrl(picked);
  openSheet(`
    <h2>${isNew ? 'Rețetă nouă' : 'Editează rețeta'}</h2>
    <form data-submit="save-recipe">
      <label class="img-pick ${shown ? '' : 'g1'}" style="${shown ? `background-image:url(${shown})` : ''}">
        <span>${shown ? '' : 'Pune o poză'}</span>
        <input type="file" accept="image/*" data-change="pick-recipe-image" aria-label="Poza rețetei">
      </label>
      <button type="button" class="btn soft small block" data-act="drop-recipe-image" style="margin-top:8px;${shown ? '' : 'display:none'}">Scoate poza</button>
      <label class="field"><span>Nume</span><input class="input" name="name" required maxlength="80" value="${esc(r.name)}"></label>
      <div class="grid-2">
        <label class="field"><span>Categorie</span><select class="select" name="category">${Object.values(CATEGORY_RO).filter((v, i, a) => a.indexOf(v) === i).map(c => `<option ${c === r.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label class="field"><span>Dificultate</span><select class="select" name="difficulty"><option value="">—</option>${Object.values(DIFFICULTY_RO).map(d => `<option ${d === r.difficulty ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>Ingrediente (separate prin virgulă)</span><input class="input" name="ingredients" value="${esc(r.ingredients.join(', '))}"></label>
      <label class="field"><span>Pași (poți folosi „1.” pentru pași și „-” pentru liste)</span><textarea class="textarea" name="body" style="min-height:180px">${esc(r.body)}</textarea></label>
      <button class="btn block">Salvează</button>
    </form>`, {
    'pick-recipe-image': async input => {
      const file = input.files[0];
      if (!file) return;
      try {
        picked = await readImage(file);
        const lab = input.closest('.img-pick');
        lab.classList.remove('g1');
        lab.style.backgroundImage = `url(${picked})`;
        lab.querySelector('span').textContent = '';
        lab.parentElement.querySelector('[data-act=drop-recipe-image]').style.display = '';
      } catch { toast('Nu am putut citi poza'); }
    },
    'drop-recipe-image': el => {
      picked = '';
      const lab = el.parentElement.querySelector('.img-pick');
      lab.classList.add('g1');
      lab.style.backgroundImage = '';
      lab.querySelector('span').textContent = 'Pune o poză';
      el.style.display = 'none';
    },
    'save-recipe': async form => {
      const f = formData(form);
      let image = picked;
      if (image && image.startsWith('data:')) {
        try { image = await putImage(image); } catch { toast('Nu am putut salva poza'); return; }
      }
      const data = { image, name: f.name.trim(), category: f.category, difficulty: f.difficulty, ingredients: f.ingredients.split(',').map(x => x.trim()).filter(Boolean), body: f.body };
      update(s => {
        if (isNew) s.recipes.push({ id: uid(), own: true, notionUrl: '', ...data });
        else Object.assign(s.recipes.find(x => x.id === r.id), data);
      });
      closeSheet();
    },
  });
}

function recipesView() {
  const cats = ['Toate', ...new Set(state.recipes.map(r => r.category))];
  const q = query.toLowerCase();
  const list = state.recipes
    .filter(r => filter === 'Toate' || r.category === filter)
    .filter(r => !q || r.name.toLowerCase().includes(q) || r.ingredients.some(i => i.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name, 'ro'));

  return `
    <label class="add-row" style="padding-right:6px">
      <input type="search" data-input="search" value="${esc(query)}" placeholder="Caută rețetă sau ingredient" aria-label="Caută">
      <button type="button" data-act="new-recipe" aria-label="Rețetă nouă">＋</button>
    </label>
    <div class="chips" style="margin:12px 0">
      ${cats.map(c => `<button class="chip ${c === filter ? 'on' : ''}" data-act="filter" data-c="${esc(c)}">${esc(c)}</button>`).join('')}
    </div>
    <div class="rgrid">
      ${list.map((r, i) => `
        <button class="rcard" data-act="open-recipe" data-id="${r.id}">
          ${imageUrl(r.image) ? `<span class="blobimg photo" style="background-image:url(${imageUrl(r.image)})"></span>` : `<span class="blobimg ${CAT_BG[i % 5]}">${CAT_EMOJI[r.category] || '🍽️'}</span>`}
          <b>${esc(r.name)}</b>
          <span class="meta">${esc(r.category)}${r.difficulty ? ` · ${esc(r.difficulty)}` : ''}</span>
        </button>`).join('') || (state.recipes.length ? '<p class="empty">Nicio rețetă găsită. Încearcă alt cuvânt.</p>' : '')}
    </div>
    ${state.recipes.length ? '' : `<section class="glass card empty-hero">
      <p class="lead">Rețetele tale preferate, la un loc.</p>
      <p class="muted small">Adaugă una cu poză și ingrediente, apoi trimite ingredientele direct în lista de cumpărături.</p>
      <button class="btn" data-act="new-recipe">Adaugă prima rețetă</button>
    </section>`}`;
}

function groceryView() {
  const items = state.grocery;
  const open = items.filter(g => !g.done);
  const done = items.filter(g => g.done);
  const groups = AISLES.map(a => [a, open.filter(g => g.cat === a)]).filter(([, l]) => l.length);
  const row = g => `
    <div class="item ${g.done ? 'done' : ''}">
      <button class="check" data-act="g-toggle" data-id="${g.id}" aria-label="${g.done ? 'Pune înapoi' : 'Am luat'}"></button>
      <span class="txt">${esc(g.text)}</span>
      <button class="del" data-act="g-del" data-id="${g.id}" aria-label="Șterge">×</button>
    </div>`;

  return `
    <form class="add-row" data-submit="g-add">
      <input name="text" placeholder="Adaugă produs (ex. lapte, 2 avocado)" maxlength="80" autocomplete="off" aria-label="Produs nou">
      <button aria-label="Adaugă">＋</button>
    </form>
    ${groups.map(([a, l]) => `<div class="group-label">${a}</div><div class="list">${l.map(row).join('')}</div>`).join('') || (done.length ? '' : '<p class="empty">Lista e goală. Adaugă produse sau trimite ingredientele dintr-o rețetă.</p>')}
    ${done.length ? `
      <div class="row" style="margin-top:14px"><div class="group-label" style="margin:0">În coș · ${done.length}</div><span class="spacer"></span><button class="btn small soft" data-act="g-clear">Golește</button></div>
      <div class="list" style="margin-top:6px">${done.map(row).join('')}</div>` : ''}`;
}

export default {
  render(sub) {
    const tab = sub === 'grocery' ? 'grocery' : 'recipes';
    return `
      <header class="topbar"><div><h1 class="page-title">Bucătărie</h1>
        <p class="page-sub">${tab === 'recipes' ? count(state.recipes.length, 'rețetă', 'rețete') : `${count(state.grocery.filter(g => !g.done).length, 'produs', 'produse')} de luat`}</p></div></header>
      <nav class="segmented">
        <a href="#/kitchen/recipes" class="${tab === 'recipes' ? 'on' : ''}">Rețete</a>
        <a href="#/kitchen/grocery" class="${tab === 'grocery' ? 'on' : ''}">Cumpărături</a>
      </nav>
      ${tab === 'grocery' ? groceryView() : recipesView()}`;
  },

  after(root) {
    const s = root.querySelector('[data-input=search]');
    if (s && sessionStorage.getItem('aura.searchFocus')) {
      s.focus(); s.setSelectionRange(s.value.length, s.value.length);
      sessionStorage.removeItem('aura.searchFocus');
    }
    const g = root.querySelector('[data-submit=g-add] input');
    if (g && sessionStorage.getItem('aura.refocus')) { g.focus(); sessionStorage.removeItem('aura.refocus'); }
  },

  actions: {
    search: el => { query = el.value; sessionStorage.setItem('aura.searchFocus', '1'); update(() => {}); },
    filter: el => { filter = el.dataset.c; update(() => {}); },
    'open-recipe': el => recipeSheet(state.recipes.find(r => r.id === el.dataset.id)),
    'new-recipe': () => editRecipe(null),
    'g-add': form => {
      const text = formData(form).text.trim();
      if (!text) return;
      update(s => addToGrocery(s, [text]));
      sessionStorage.setItem('aura.refocus', '1');
    },
    'g-toggle': el => update(s => { const g = s.grocery.find(x => x.id === el.dataset.id); g.done = !g.done; }),
    'g-del': el => remove('Produs șters', s => { s.grocery = s.grocery.filter(x => x.id !== el.dataset.id); }),
    'g-clear': () => remove('Coș golit', s => { s.grocery = s.grocery.filter(x => !x.done); }),
  },
};
