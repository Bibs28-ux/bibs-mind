// Vision › Obiective: a dream with steps. Progress comes only from the steps that are ticked.
import { state, update } from '../store.js';
import { remove } from '../undo.js';
import { esc, uid, openSheet, closeSheet, formData, toast } from '../ui.js';
import { imageUrl } from '../images.js';
import { areaTag, areaOptions } from '../areas.js';
import { weekScoreOf } from './habits.js';

export function goalProgress(g) {
  const n = g.steps.length, d = g.steps.filter(s => s.done).length;
  return { n, d, pct: n ? Math.round(d / n * 100) : 0, reached: n > 0 && d === n };
}
const byId = id => state.goals.find(g => g.id === id);
const habitsOf = g => state.habits.filter(h => h.goalId === g.id);
const cardOf = g => (g.cardId && state.vision.cards.find(c => c.id === g.cardId)) || null;
const boardCards = () => state.vision.cards.filter(c => c.year === 2027).sort((a, b) => a.order - b.order);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function thumb(c) {
  if (!c) return '';
  const img = imageUrl(c.image);
  return `<span class="goal-thumb ${img ? '' : 'g' + (c.order % 5)}" ${img ? `style="background-image:url(${img})"` : ''} aria-hidden="true"></span>`;
}

function goalCard(g) {
  const p = goalProgress(g), c = cardOf(g), hs = habitsOf(g);
  const meta = [p.n ? `${p.d} din ${plural(p.n, 'pas', 'pași')}` : 'Niciun pas încă', hs.length ? plural(hs.length, 'obicei', 'obiceiuri') : ''].filter(Boolean).join(' · ');
  return `
    <button class="glass goal-card ${p.reached ? 'reached' : ''}" data-act="goal-open" data-id="${g.id}">
      <span class="goal-top">${areaTag(g.area)}${p.reached ? '<span class="badge-soft">Atins</span>' : ''}${thumb(c)}</span>
      <span class="goal-title">${esc(g.title)}</span>
      ${g.why ? `<span class="goal-why">${esc(g.why)}</span>` : ''}
      <span class="goal-bar"><span class="progress" aria-hidden="true"><i style="width:${p.pct}%"></i></span><b>${p.pct}%</b></span>
      <span class="goal-meta">${meta}</span>
    </button>`;
}

export function render() {
  if (!state.goals.length) return `
    <section class="glass card empty-hero">
      <p class="lead">Un vis devine obiectiv când îi scrii primul pas.</p>
      <p class="muted small">Alege un vis de pe board, scrie de ce contează și împarte-l în pași mici.</p>
      <button class="btn accent block" data-act="goal-new">Adaugă primul obiectiv</button>
    </section>`;
  const list = [...state.goals].sort((a, b) => a.createdAt - b.createdAt);
  const open = list.filter(g => !goalProgress(g).reached), done = list.filter(g => goalProgress(g).reached);
  return `
    ${open.length ? `<div class="goal-grid">${open.map(goalCard).join('')}</div>` : '<p class="empty">Toate obiectivele sunt atinse. Ce urmează?</p>'}
    <button class="btn soft block" style="margin-top:14px" data-act="goal-new">＋ Obiectiv nou</button>
    ${done.length ? `<div class="group-label" style="margin-top:22px">Atinse · ${done.length}</div><div class="goal-grid">${done.map(goalCard).join('')}</div>` : ''}`;
}

/* ---------- Adding and editing ---------- */
function goalForm(g) {
  const isNew = !g;
  g = g || { title: '', area: '', why: '', cardId: '' };
  const cards = boardCards();
  openSheet(`
    <h2>${isNew ? 'Obiectiv nou' : 'Editează obiectivul'}</h2>
    <form data-submit="goal-save">
      <label class="field"><span>Obiectivul</span>
        <input class="input" name="title" required maxlength="90" value="${esc(g.title)}" placeholder="ex. Termin licența cu 9+" autocomplete="off"></label>
      <label class="field"><span>Aria</span>
        <select class="select" name="area" required><option value="" disabled ${g.area ? '' : 'selected'}>Alege aria</option>${areaOptions(g.area)}</select></label>
      <label class="field"><span>De ce contează</span>
        <textarea class="textarea" name="why" maxlength="300" placeholder="Ce se schimbă pentru mine când îl ating?">${esc(g.why)}</textarea></label>
      ${cards.length ? `<label class="field"><span>Legat de un card din vision board (opțional)</span>
        <select class="select" name="cardId"><option value="">— niciunul —</option>${cards.map(c => `<option value="${c.id}" ${c.id === g.cardId ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select></label>` : ''}
      ${isNew ? `<label class="field"><span>Primii pași (câte unul pe rând)</span>
        <textarea class="textarea" name="steps" maxlength="1200" placeholder="Aleg tema\nVorbesc cu profesorul\nScriu primul capitol"></textarea></label>` : ''}
      <button class="btn block">${isNew ? 'Adaugă obiectivul' : 'Salvează'}</button>
      ${isNew ? '' : '<button type="button" class="btn danger block" data-act="goal-delete">Șterge obiectivul</button>'}
    </form>`, {
    'goal-save': form => {
      const f = formData(form);
      const data = { title: f.title.trim(), area: f.area || '', why: (f.why || '').trim(), cardId: f.cardId || '' };
      if (!data.title) return;
      let id = g.id;
      update(s => {
        if (isNew) {
          id = uid();
          const steps = (f.steps || '').split('\n').map(t => t.trim()).filter(Boolean).slice(0, 30).map(text => ({ id: uid(), text: text.slice(0, 140), done: false }));
          s.goals.push({ id, ...data, steps, createdAt: Date.now() });
        } else Object.assign(s.goals.find(x => x.id === id), data);
      });
      goalDetail(id);
    },
    'goal-delete': () => {
      remove('Obiectiv șters', s => {
        s.goals = s.goals.filter(x => x.id !== g.id);
        s.habits.forEach(h => { if (h.goalId === g.id) h.goalId = ''; });
      });
      closeSheet();
    },
  });
}

/* ---------- One goal: tick steps, add steps ---------- */
function detailBody(g) {
  const p = goalProgress(g), c = cardOf(g), hs = habitsOf(g);
  return `
    <h2 id="sheet-title" class="goal-h">${esc(g.title)}</h2>
    <div class="goal-top" style="margin:-6px 0 12px">${areaTag(g.area)}${p.reached ? '<span class="badge-soft">Atins</span>' : ''}</div>
    ${g.why ? `<p class="goal-why-full">${esc(g.why)}</p>` : ''}
    <div class="goal-bar" style="margin:14px 0 6px"><span class="progress" role="progressbar" aria-valuenow="${p.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progres"><i style="width:${p.pct}%"></i></span><b>${p.pct}%</b></div>
    <p class="muted small">${p.n ? `${p.d} din ${plural(p.n, 'pas', 'pași')} făcuți` : 'Scrie primul pas. Unul mic e destul.'}</p>
    <div class="group-label" style="margin-top:16px">Pași</div>
    <div class="list">${g.steps.map(s => `
      <div class="item ${s.done ? 'done' : ''}">
        <button class="check" data-act="step-toggle" data-s="${s.id}" aria-pressed="${s.done}" aria-label="${s.done ? 'Marchează nefăcut' : 'Marchează făcut'}: ${esc(s.text)}"></button>
        <span class="txt">${esc(s.text)}</span>
        <button class="del" data-act="step-del" data-s="${s.id}" aria-label="Șterge pasul ${esc(s.text)}">×</button>
      </div>`).join('')}</div>
    <form class="add-row" data-submit="step-add" style="margin-top:8px">
      <input name="text" placeholder="Pasul următor" maxlength="140" autocomplete="off" aria-label="Pas nou">
      <button aria-label="Adaugă pasul">＋</button>
    </form>
    ${hs.length ? `<div class="group-label" style="margin-top:16px">Obiceiuri care îl susțin</div>
      <div class="list">${hs.map(h => `<div class="item"><span class="txt">${esc(h.name)}<div class="meta">${weekScoreOf(h).done} din ${h.perWeek} săptămâna asta</div></span></div>`).join('')}</div>` : ''}
    ${c ? `<div class="group-label" style="margin-top:16px">Din vision board</div><div class="item">${thumb(c)}<span class="txt">${esc(c.title)}</span></div>` : ''}
    <button class="btn soft block" style="margin-top:18px" data-act="goal-edit">Editează obiectivul</button>`;
}

function goalDetail(id) {
  const g = byId(id);
  if (!g) { closeSheet(); return; }
  const refresh = focusAdd => {
    const body = document.getElementById('goal-body'), now = byId(id);
    if (!body || !now) return;
    body.innerHTML = detailBody(now);
    if (focusAdd) body.querySelector('.add-row input')?.focus();
  };
  const step = (el, fn) => update(s => { const x = s.goals.find(q => q.id === id); const st = x?.steps.find(q => q.id === el.dataset.s); if (x && st) fn(x, st); });
  openSheet(`<div id="goal-body">${detailBody(g)}</div>`, {
    'step-toggle': el => {
      const before = goalProgress(byId(id)).reached;
      step(el, (x, st) => { st.done = !st.done; });
      refresh();
      if (!before && goalProgress(byId(id)).reached) toast('Obiectiv atins. Felicitări!');
    },
    'step-del': el => {
      remove('Pas șters', s => { const x = s.goals.find(q => q.id === id); if (x) x.steps = x.steps.filter(q => q.id !== el.dataset.s); }, () => refresh());
      refresh();
    },
    'step-add': form => {
      const text = formData(form).text.trim();
      if (!text) return;
      update(s => s.goals.find(q => q.id === id)?.steps.push({ id: uid(), text, done: false }));
      refresh(true);
    },
    'goal-edit': () => goalForm(byId(id)),
  });
}

export const actions = {
  'goal-new': () => goalForm(null),
  'goal-open': el => goalDetail(el.dataset.id),
};
