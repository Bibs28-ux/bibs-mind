// How she feels, per day. One list for the whole app: the home page, Sănătate → Stări and the cycle page
// all read and write state.moods, so a mood is only ever noted once.
import { state, update } from './store.js';
import { esc, today, shortDate, openSheet, closeSheet, toast } from './ui.js';

export const MOODS = [
  { id: 'joy', label: 'Bucurie', color: '#ffd977' },
  { id: 'calm', label: 'Calm', color: '#a9d8f5' },
  { id: 'content', label: 'Mulțumită', color: '#b5e6c4' },
  { id: 'grateful', label: 'Recunoscătoare', color: '#f9c6a8' },
  { id: 'loved', label: 'Iubită', color: '#f9a8c4' },
  { id: 'excited', label: 'Entuziasmată', color: '#ffb38a' },
  { id: 'hopeful', label: 'Optimistă', color: '#cdeaa0' },
  { id: 'confident', label: 'Încrezătoare', color: '#e3b8f2' },
  { id: 'energetic', label: 'Energică', color: '#ffc46b' },
  { id: 'sensitive', label: 'Sensibilă', color: '#f6cfe3' },
  { id: 'tired', label: 'Obosită', color: '#c8b4f2' },
  { id: 'anx', label: 'Agitată', color: '#f7b7a0' },
  { id: 'anxious', label: 'Anxioasă', color: '#e6cfa6' },
  { id: 'stressed', label: 'Stresată', color: '#f2a59b' },
  { id: 'overwhelmed', label: 'Copleșită', color: '#b9b5e8' },
  { id: 'irritable', label: 'Iritată', color: '#f59a8a' },
  { id: 'angry', label: 'Furioasă', color: '#ee8585' },
  { id: 'sad', label: 'Tristă', color: '#9dbfe6' },
  { id: 'lonely', label: 'Singură', color: '#b3c3dd' },
];
const byId = new Map(MOODS.map(m => [m.id, m]));
export const moodOf = id => byId.get(id);

// The cycle page first listed these feelings as symptoms. They count as moods now.
const FROM_SYMPTOM = { 'Oboseală': 'tired', 'Iritabilitate': 'irritable', 'Tristețe': 'sad', 'Anxietate': 'anxious' };
export const isMoodSymptom = x => x in FROM_SYMPTOM;
/** The mood a typed word stands for, if there is one. */
export const moodFromText = text => {
  const t = text.trim().toLowerCase();
  return Object.entries(FROM_SYMPTOM).find(([k]) => k.toLowerCase() === t)?.[1] || MOODS.find(m => m.label.toLowerCase() === t)?.id;
};

/** Mood ids for a day, in list order. Days from before several moods were possible hold a single id. */
export function moodsOn(d) {
  const ids = new Set([].concat(state.moods[d] || [], (state.cycle.days[d]?.symptoms || []).map(x => FROM_SYMPTOM[x] || [])).flat());
  return MOODS.filter(m => ids.has(m.id)).map(m => m.id);
}

/** Call inside update(). */
export function setMoods(s, d, ids) {
  if (ids.length) s.moods[d] = ids; else delete s.moods[d];
  const day = s.cycle.days[d];
  if (day?.symptoms?.some(isMoodSymptom)) {
    day.symptoms = day.symptoms.filter(x => !isMoodSymptom(x));
    if (!day.flow && !day.symptoms.length) delete s.cycle.days[d];
  }
}

const SPOTS = ['15% 20%', '88% 40%', '25% 95%', '75% 100%', '60% 0%'];
/** Soft colour field made from the chosen moods. */
export function moodGradient(ids) {
  const colors = ids.length ? ids.map(id => byId.get(id).color) : ['#fde6c8', '#fbd3e0', '#e6d8fb'];
  const at = colors.length === 1 ? [colors[0], colors[0] + '99', colors[0] + 'cc'] : colors.slice(0, 5);
  return `radial-gradient(circle at 50% 50%, rgba(255,255,255,.85), transparent 42%), ${at.map((c, i) => `radial-gradient(circle at ${SPOTS[i]}, ${c}, transparent 62%)`).join(', ')}, #fff3ec`;
}

const names = ids => ids.slice(0, 3).map(id => byId.get(id).label).join(' · ') + (ids.length > 3 ? ` +${ids.length - 3}` : '');

/** Card that shows a day's moods and opens the picker. */
export function moodCard(d = today()) {
  const ids = moodsOn(d);
  return `
    <button class="mood-card" data-act="mood-open" data-d="${d}" style="background:${moodGradient(ids)}">
      <span class="card-title">Cum te simți azi?</span>
      <b>${ids.length ? names(ids) : 'Alege stările tale'}</b>
      <span class="small">${ids.length ? 'Atinge ca să modifici' : 'Poți alege mai multe'}</span>
    </button>`;
}

export function moodSheet(d = today()) {
  let picked = moodsOn(d);
  const word = () => picked.length ? names(picked) : 'Alege una sau mai multe';
  openSheet(`
    <div class="mood-stage" style="background:${moodGradient(picked)}">
      <span class="small">${d === today() ? 'Azi' : shortDate(d)}</span>
      <b aria-live="polite">${word()}</b>
    </div>
    <form data-submit="save-moods">
      <h2 class="mood-q">${d === today() ? 'Cum te simți?' : 'Cum te-ai simțit?'}</h2>
      <div class="mood-chips">
        ${MOODS.map(m => `<label class="mood-chip" style="--c:${m.color}"><input class="sr-only" type="checkbox" name="mood" value="${m.id}" data-change="mood-pick" ${picked.includes(m.id) ? 'checked' : ''}><span>${esc(m.label)}</span></label>`).join('')}
      </div>
      <button class="btn block">Salvează</button>
    </form>`, {
    'mood-pick': el => {
      const on = new Set(new FormData(el.form).getAll('mood'));
      picked = MOODS.filter(m => on.has(m.id)).map(m => m.id);
      const stage = document.querySelector('.mood-stage');
      stage.style.background = moodGradient(picked);
      stage.querySelector('b').textContent = word();
    },
    'save-moods': () => {
      update(s => setMoods(s, d, picked));
      closeSheet();
      toast('Salvat');
    },
  });
}
