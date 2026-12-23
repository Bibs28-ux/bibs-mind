// All app data lives in one object, saved to localStorage on every change.
// A later sync layer (online account) can replace load/save without touching the views.

import { withIds } from './ids.js';

const KEY = 'aura.v1';
const listeners = new Set();

const defaults = () => ({
  profile: { name: '' },
  quoteOffset: { date: '', n: 0 },
  moods: {},                       // { 'YYYY-MM-DD': ['joy', 'calm'] } (older days: just 'joy')
  vision: {
    boards: [
      { year: 2027, retro: false },
      { year: 2026, retro: true },
    ],
    cards: [],                     // { id, year, title, category, note, image, status, order }
  },
  goals: [],                       // { id, title, area, why, cardId, steps: [{ id, text, done }], createdAt }
  habits: [],                      // { id, name, area, perWeek (1–7), goalId, since (week it started), createdAt }
  habitChecks: {},                 // { 'YYYY-MM-DD': { habitId: true } }: objects per day, so ticks merge one by one
  challenges: [],                  // { id, name, note, days (length), start, icon, createdAt }
  challengeDays: {},               // { 'YYYY-MM-DD': { challengeId: true } }: like habitChecks
  notes: [],                       // { id, title, text, color, pin, createdAt }
  projects: [],                    // { id, title, note, area, pct (0–100, gives the status), image, createdAt }
  people: [],                      // { id, name, relation, bday: 'MM-DD', year (0 = unknown), gift, createdAt }
  peopleSeen: {},                  // { 'YYYY-MM-DD' (Monday): { personId: true } }: talked that week
  trips: [],                       // { id, dest, from, start, end, time, by, seat, budget, image, been, year, country (ISO code), pin: [lat, lon] | null, deposits: [{ id, date, amount }], createdAt }
  water: { goal: 2000, days: {} }, // days: { 'YYYY-MM-DD': ml }
  feelWords: [],                   // [{ id, text }]: how 2027 should feel
  lifeWheel: {},                   // { 'YYYY-MM': { 'Carieră': 7, … } }: her own 1–10 per area, once a month
  letters: [],                     // { id, text, written, openOn, opened }: sealed in the app until openOn
  journal: {},                     // { 'YYYY-MM-DD': { q, a } }: the day's question and a short answer
  reviews: {},                     // { 'YYYY-MM-DD' (Monday): { good, drop, p1, p2, p3 } }: the weekly review
  tasks: [],                       // { id, scope: 'day'|'week', key: date or week id, text, done, createdAt }
  pomodoro: {
    settings: { work: 25, short: 5, long: 15, every: 4 },
    mode: 'work', running: false, endAt: 0, remaining: 25 * 60, subject: '', count: 0,
    log: [],                       // { id, date, minutes, subject }
  },
  sleep: [],                       // { id, date, bed, wake, hours, quality, source }
  cycle: {
    periods: [],                   // { id, start, end }
    days: {},                      // { date: { flow: 0–4, symptoms: ['Crampe'] } }
    avgCycle: 28, avgPeriod: 5,
  },
  lenses: { every: 30, changes: [], notified: '' },     // changes: { id: date, date }, the day a new pair was started
  fitness: { stepGoal: 8000, days: {}, workouts: [] },  // days: { date: { steps, kcal, source } }
  grocery: [],                     // { id, text, cat, done }
  recipes: [],                     // { id, name, category, difficulty, ingredients[], body, notionUrl, own }
  recipesSeeded: 0,
  chores: [],                      // { id, name, room, every (days), lastDone, prev, remind (days before), notionUrl }
  choresSeeded: 0,
  choresReviewed: false,           // the "Notion dates are old" prompt was answered
  choreNotified: '',               // date of the last reminder, so it shows once a day
  fin: {
    seeded: 0,
    notionUrl: '',                 // link to the person's own Notion tracker, if they have one
    reviewed: false,               // the "imported from Notion, set things up" card was dismissed
    startDay: 1,                   // the budget month starts on this day (e.g. payday)
    planIncome: 0,                    // used until this month's income is logged
    saveGoal: 0,                   // lei set aside each month
    accounts: [],                  // { id, name, start, savings } — balance = start + what was logged
    fixed: [],                     // monthly fixed costs { id, name, amount, cat }
    incomes: [],                   // { id, date, name, amount, src, acc, notion }
    expenses: [],                  // { id, date, name, amount, cat, acc, fixedId, notion }
    transfers: [],                 // { id, date, from, to, amount, note }
  },
});

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    return withIds(deepMerge(defaults(), JSON.parse(raw)));
  } catch {
    return defaults();
  }
}

function deepMerge(base, saved) {
  for (const k of Object.keys(saved)) {
    const b = base[k], s = saved[k];
    base[k] = b && s && typeof b === 'object' && !Array.isArray(b) && typeof s === 'object' && !Array.isArray(s)
      ? deepMerge(b, s) : s;
  }
  return base;
}

export const state = load();

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Save failed', e);
    window.dispatchEvent(new CustomEvent('aura:toast', { detail: 'Nu am putut salva: memoria dispozitivului e plină.' }));
  }
  listeners.forEach(fn => fn());
}

/** Change state and re-render. */
export function update(fn) {
  fn(state);
  save();
}

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function exportData() { return JSON.stringify(state, null, 2); }

export function importData(json) {
  const parsed = JSON.parse(json);
  const fresh = withIds(deepMerge(defaults(), parsed));
  Object.keys(state).forEach(k => delete state[k]);
  Object.assign(state, fresh);
  save();
}

/** Swap in a whole state object (used by sync). */
export function replaceState(obj) {
  const fresh = withIds(deepMerge(defaults(), JSON.parse(JSON.stringify(obj))));
  Object.keys(state).forEach(k => delete state[k]);
  Object.assign(state, fresh);
  save();
}

export function resetAll() {
  localStorage.removeItem(KEY);
  location.reload();
}
