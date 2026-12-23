// The app redraws a page by replacing its HTML, so on its own everything would jump. This compares the page before
// and after a redraw and lets things travel: a new page eases in, the white tab slides, ticked items and bars move.
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
const OUT = 'cubic-bezier(.22, 1, .36, 1)';
const KEYED = '.list > .item, .ch-list > *, .memories > *, .note, .rgrid > *, .vgrid > *';

const idOf = el => el.dataset.id || el.querySelector('[data-id]')?.dataset.id || '';
const tabsOf = nav => [...nav.children].map(a => a.textContent.trim()).join('|');
const bars = root => [...root.querySelectorAll('.progress i')];
const rings = root => [...root.querySelectorAll('.ring-fg')];
const offsetOf = r => getComputedStyle(r).strokeDashoffset;

/** Look at the page as it is now. Call the result once the new HTML is in place. */
export function watch(root, moved) {
  if (calm.matches || document.hidden || !root.firstElementChild) return () => {};
  const title = root.querySelector('.page-title')?.textContent;
  const navs = [...root.querySelectorAll('.segmented')].map(n => {
    const on = n.querySelector('.on');
    return { tabs: tabsOf(n), box: on?.getBoundingClientRect(), left: n.getBoundingClientRect().left, at: [...n.children].indexOf(on) };
  });
  const items = new Map(), old = { bars: [], rings: [] };
  if (!moved) {
    for (const el of root.querySelectorAll(KEYED)) {
      const id = idOf(el);
      if (id) items.set(id, { box: el.getBoundingClientRect(), done: el.classList.contains('done') });
    }
    old.bars = bars(root).map(b => b.getBoundingClientRect().width);
    old.rings = rings(root).map(offsetOf);
  }

  return () => {
    let side = 0;
    root.querySelectorAll('.segmented').forEach((n, i) => {
      const was = navs[i], on = n.querySelector('.on');
      if (!was?.box || !on || was.tabs !== tabsOf(n)) return;
      const at = [...n.children].indexOf(on);
      if (at === was.at) return;
      if (!i) side = Math.sign(at - was.at);
      const now = on.getBoundingClientRect(), dx = (was.box.left - was.left) - (now.left - n.getBoundingClientRect().left);
      on.animate([{ transform: `translateX(${dx}px)`, width: `${was.box.width}px` }, { transform: 'none', width: `${now.width}px` }], { duration: 320, easing: OUT, pseudoElement: '::before' });
    });
    if (moved) enter(root, side, title === root.querySelector('.page-title')?.textContent);
    else settle(root, items, old);
  };
}

/** A new page settles into place. It is readable from the first frame (never an empty screen), and between tabs
    of the same page the title stays put. */
function enter(root, side, sameTitle) {
  const blocks = [...root.children].flatMap(el => el.matches('.cols') ? [...el.children].flatMap(c => [...c.children]) : [el])
    .filter(el => !(sameTitle && el.matches('.topbar, .segmented')) && el.getBoundingClientRect().top < innerHeight);
  const from = side ? `translateX(${side * 14}px)` : 'translateY(9px)';
  for (const el of blocks) el.animate([{ opacity: .45, transform: from }, { opacity: 1, transform: 'none' }], { duration: 300, easing: OUT });
}

/** The same page after a tap: what moved glides to its new place, what is new fades in. */
function settle(root, items, old) {
  if (items.size) {
    const all = [...root.querySelectorAll(KEYED)].filter(idOf), news = all.filter(el => !items.has(idOf(el)));
    for (const el of all) {
      const was = items.get(idOf(el));
      if (!was) { if (news.length < 12) el.animate([{ opacity: 0, transform: 'scale(.97)' }, {}], { duration: 260, easing: OUT }); continue; }
      const now = el.getBoundingClientRect(), dx = was.box.left - now.left, dy = was.box.top - now.top;
      if ((Math.abs(dx) > 1 || Math.abs(dy) > 1) && Math.abs(dy) < innerHeight) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 340, easing: OUT });
      if (!was.done && el.classList.contains('done')) el.querySelector('.check')?.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.15)', offset: .55 }, { transform: 'none' }], { duration: 360, easing: 'ease-out' });
    }
  }
  const b = bars(root);
  if (b.length === old.bars.length) b.forEach((el, i) => {
    const w = el.getBoundingClientRect().width;
    if (Math.abs(w - old.bars[i]) > 1) el.animate([{ width: `${old.bars[i]}px` }, { width: `${w}px` }], { duration: 480, easing: OUT });
  });
  const r = rings(root);
  if (r.length === old.rings.length) r.forEach((el, i) => {
    const now = offsetOf(el);
    if (now !== old.rings[i]) el.animate([{ strokeDashoffset: old.rings[i] }, { strokeDashoffset: now }], { duration: 600, easing: OUT });
  });
}

/** A closed window slides away: a still copy leaves while the page is already usable. */
export function leave(host) {
  document.querySelector('.sheet-ghost')?.remove();
  if (calm.matches || document.hidden) return;
  const sheet = host.querySelector('.sheet');
  if (!sheet) return;
  const ghost = host.cloneNode(true), copy = ghost.querySelector('.sheet');
  ghost.className = 'sheet-ghost';
  ghost.inert = true;
  ghost.setAttribute('aria-hidden', 'true');
  for (const el of [ghost, ...ghost.querySelectorAll('[id]')]) el.removeAttribute('id');
  const fields = sheet.querySelectorAll('input, textarea, select');
  copy.querySelectorAll('input, textarea, select').forEach((f, i) => { if (f.type !== 'file') f.value = fields[i].value; });
  document.body.append(ghost);
  copy.scrollTop = sheet.scrollTop;
  const wide = matchMedia('(min-width: 1000px)').matches, start = sheet.style.transform || 'none';
  copy.animate(wide ? [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.97)' }] : [{ transform: start }, { transform: 'translateY(100%)' }],
    { duration: wide ? 160 : 300, easing: wide ? 'ease-out' : 'cubic-bezier(.32, .72, 0, 1)', fill: 'forwards' });
  ghost.animate([{ backgroundColor: getComputedStyle(host).backgroundColor }, { backgroundColor: 'transparent' }], { duration: wide ? 160 : 260, easing: 'ease-out', fill: 'forwards' });
  setTimeout(() => ghost.remove(), wide ? 170 : 310);
}
