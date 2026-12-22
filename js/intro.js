// The daily opening: Vise, Obiective, Obiceiuri and Azi drift into the orb and "2027" appears.
// Once a day per device, under 1.5 s, gone at the first touch, and never with reduced motion.
const KEY = 'aura.intro';
const WORDS = [['Vise', -1, -1], ['Obiective', 1, -1], ['Obiceiuri', -1, 1], ['Azi', 1, 1]];

export function playIntro(day) {
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem(KEY) === day) return;
    localStorage.setItem(KEY, day);
  } catch { return; }
  const el = document.createElement('div');
  el.className = 'intro';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<div class="intro-orb"></div>${WORDS.map(([w, x, y], i) =>
    `<span class="intro-word" style="--x:${x};--y:${y};--i:${i}">${w}</span>`).join('')}<b class="intro-year">2027</b>`;
  let gone = false;
  const close = () => {
    if (gone) return; gone = true;
    el.remove();
    removeEventListener('pointerdown', close, true); removeEventListener('keydown', close, true);
  };
  addEventListener('pointerdown', close, true);
  addEventListener('keydown', close, true);
  document.body.append(el);
  setTimeout(close, 1500);
}
