// A short journal: one gentle question a day, a few lines of answer. Lives under Sănătate › Jurnal.
import { state, update } from './store.js';
import { esc, today, shortDate, formData, toast } from './ui.js';

const QUESTIONS = [
  'Ce te-a făcut să zâmbești azi?',
  'Pentru ce ești recunoscătoare azi?',
  'Ce ai făcut bine azi, chiar și ceva mic?',
  'Ce ți-a dat energie azi?',
  'Ce te-a obosit azi?',
  'Ce ai învățat azi?',
  'Cu cine ți-a plăcut să vorbești azi?',
  'Ce ai vrea să-i spui celei de ieri?',
  'Ce ai lăsa deoparte mâine?',
  'Care a fost cel mai liniștit moment al zilei?',
  'Ce te-ar ajuta mâine să-ți fie mai ușor?',
  'Ce ai făcut azi doar pentru tine?',
  'Ce gând s-a tot întors azi?',
  'Unde ai fost curajoasă azi?',
  'Ce ți-a plăcut să mănânci azi?',
  'Ce ai observat frumos în jurul tău?',
  'Ce te-a surprins azi?',
  'Ce ți-ar plăcea să repeți mâine?',
  'Ce ai amânat și de ce?',
  'Cum ți-ai îngrijit corpul azi?',
  'Ce cuvânt descrie ziua de azi?',
  'Ce te face mândră săptămâna asta?',
  'Ce griji poți lăsa aici, pe hârtie?',
  'Cine ți-a fost de ajutor azi?',
  'Ce ai face dacă mâine ar fi o zi liberă?',
  'Ce ți-a amintit de visurile tale pentru 2027?',
  'Ce te-a liniștit azi?',
  'Ce pas mic ai făcut spre un obiectiv?',
  'Ce ai spus „nu” azi, ca să-ți spui „da” ție?',
  'Ce ai vrea să-ți amintești peste un an din ziua asta?',
];
const dayNo = d => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86400000);
export const questionOf = d => QUESTIONS[dayNo(d) % QUESTIONS.length];

export function journalCard(d = today()) {
  const e = state.journal[d], q = e?.q || questionOf(d);
  const past = Object.keys(state.journal).filter(k => k < d && state.journal[k]?.a).sort().reverse().slice(0, 5);
  return `
    <section class="glass card journal-card" style="margin-top:14px">
      <div class="card-title">Întrebarea zilei</div>
      <form data-submit="journal-save" data-d="${d}">
        <label class="journal-q" for="journal-a">${esc(q)}</label>
        <textarea class="textarea" id="journal-a" name="a" maxlength="400" rows="3" placeholder="Câteva cuvinte sunt de ajuns.">${esc(e?.a || '')}</textarea>
        <div class="row" style="margin-top:10px">
          <span class="muted small">${e?.a ? 'Salvat. Poți schimba oricând azi.' : 'Doar pentru tine.'}</span>
          <span class="spacer"></span>
          <button class="btn small">Salvează</button>
        </div>
      </form>
      ${past.length ? `<div class="group-label" style="margin-top:16px">Zilele trecute</div>
        <div class="journal-past">${past.map(k => `<div class="jp"><span class="muted small">${shortDate(k)} · ${esc(state.journal[k].q)}</span><p>${esc(state.journal[k].a)}</p></div>`).join('')}</div>` : ''}
    </section>`;
}

export const actions = {
  'journal-save': form => {
    const d = form.dataset.d, a = formData(form).a.trim().slice(0, 400);
    update(s => { if (a) s.journal[d] = { q: s.journal[d]?.q || questionOf(d), a }; else delete s.journal[d]; });
    toast(a ? 'Salvat în jurnal' : 'Răspunsul a fost șters');
  },
};
