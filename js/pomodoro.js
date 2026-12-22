// Pomodoro timer. It stores the end time rather than counting down,
// so it stays correct when the phone locks or the tab sleeps.
import { state, update } from './store.js';
import { today, toast, uid } from './ui.js';

const p = () => state.pomodoro;

export const MODE_LABEL = { work: 'Focus', short: 'Pauză scurtă', long: 'Pauză lungă' };

export const durationOf = mode => p().settings[mode] * 60;

export function remaining() {
  const s = p();
  return s.running ? Math.max(0, Math.round((s.endAt - Date.now()) / 1000)) : s.remaining;
}

export const fmt = sec => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

export function start() {
  update(s => { s.pomodoro.running = true; s.pomodoro.endAt = Date.now() + s.pomodoro.remaining * 1000; });
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
}
export function pause() {
  update(s => { s.pomodoro.remaining = remaining(); s.pomodoro.running = false; });
}
export function reset() {
  update(s => { s.pomodoro.running = false; s.pomodoro.remaining = durationOf(s.pomodoro.mode); });
}
export function setMode(mode) {
  update(s => { s.pomodoro.mode = mode; s.pomodoro.running = false; s.pomodoro.remaining = durationOf(mode); });
}

/** Called when a session ends (or is skipped). */
export function finish(skipped = false) {
  const s = p();
  const wasWork = s.mode === 'work';
  update(st => {
    const pm = st.pomodoro;
    if (wasWork && !skipped) {
      pm.log.push({ id: uid(), date: today(), minutes: pm.settings.work, subject: pm.subject });
      pm.count += 1;
    }
    pm.mode = wasWork ? (pm.count > 0 && pm.count % pm.settings.every === 0 ? 'long' : 'short') : 'work';
    pm.running = false;
    pm.remaining = durationOf(pm.mode);
  });
  if (!skipped) {
    const msg = wasWork ? 'Sesiune gata. Ia o pauză!' : 'Pauza s-a terminat. Înapoi la studiu.';
    toast(msg);
    chime();
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification("Bib's mind", { body: msg });
  }
}

export const todayCount = () => p().log.filter(l => l.date === today()).length;

function chime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [660, 880, 990].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.6);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.18); o.stop(ctx.currentTime + i * 0.18 + 0.65);
    });
  } catch { /* no audio */ }
}

/** Runs every second from app.js: refreshes on-screen time and ends finished sessions. */
export function tick() {
  const s = p();
  if (s.running && remaining() <= 0) { finish(); return; }
  const sec = remaining();
  document.querySelectorAll('[data-pomo-time]').forEach(el => { el.textContent = fmt(sec); });
  const bar = document.querySelector('[data-pomo-bar]');
  if (bar) {
    const total = durationOf(s.mode), len = +bar.dataset.len;
    bar.style.strokeDashoffset = String(len * (sec / total));
  }
}
