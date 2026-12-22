// The 2027 vision board drawn as one picture: a wallpaper for the phone or the laptop.
// Cards are grouped by area; every card is a tile with its photo (or its gradient) and its title.
import { imageData } from './images.js';

export const SIZES = {
  phone: { w: 1179, h: 2556, top: .30, bottom: .9, name: 'telefon' },   // the lock-screen clock sits above `top`
  laptop: { w: 2560, h: 1440, top: .2, bottom: .93, name: 'laptop' },
};
const SERIF = '"New York", "Iowan Old Style", Georgia, "Times New Roman", serif';
const SANS = '-apple-system, "SF Pro Text", "Segoe UI", system-ui, sans-serif';
const GRADS = [
  [[.3, .2], '#ffd3c4', '#f48fb1', '#c86dd7'], [[.7, .3], '#fff0b3', '#ffb38a', '#f06f8f'], [[.3, .7], '#d9f1ff', '#9fd3f5', '#a98cf0'],
  [[.5, .3], '#e7ffe9', '#8fdcb4', '#5fb6c9'], [[.6, .6], '#f6e7ff', '#c8b4f2', '#f48fb1'],
];

const loadImg = src => new Promise(res => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

function roundRect(x, c, y, w, h, r) { x.beginPath(); x.roundRect ? x.roundRect(c, y, w, h, r) : x.rect(c, y, w, h); }

function background(x, W, H) {
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#fdf5f2'); g.addColorStop(.55, '#fbeaf0'); g.addColorStop(1, '#f6ecfb');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (const [cx, cy, r, col] of [[-.1, -.05, .75, '255,198,176'], [1.1, .45, .65, '246,165,198'], [.1, 1.05, .6, '217,198,255']]) {
    const R = r * Math.max(W, H), rg = x.createRadialGradient(cx * W, cy * H, 0, cx * W, cy * H, R);
    rg.addColorStop(0, `rgba(${col},.85)`); rg.addColorStop(.4, `rgba(${col},.35)`); rg.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = rg; x.fillRect(0, 0, W, H);
  }
}

/** Lines of `text` that fit in `max` px, at most `lines` of them (the last one ends in … when cut). */
function wrap(x, text, max, lines) {
  const words = text.split(/\s+/), out = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (x.measureText(t).width <= max) { line = t; continue; }
    if (line) out.push(line);
    line = w;
    if (out.length === lines) break;
  }
  if (out.length < lines && line) out.push(line);
  if (out.length > lines || (out.length === lines && words.join(' ') !== out.join(' '))) {
    let last = out[lines - 1];
    while (last && x.measureText(last + '…').width > max) last = last.slice(0, -1);
    out.length = lines; out[lines - 1] = last + '…';
  }
  return out;
}

function tile(x, c, img, X, Y, w, h) {
  const r = w * .09;
  x.save(); roundRect(x, X, Y, w, h, r); x.clip();
  if (img) {
    const s = Math.max(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s;
    x.drawImage(img, X + (w - iw) / 2, Y + (h - ih) / 2, iw, ih);
  } else {
    const [[px, py], a, b, d] = GRADS[(c.order || 0) % 5];
    const g = x.createRadialGradient(X + px * w, Y + py * h, 0, X + px * w, Y + py * h, Math.max(w, h));
    g.addColorStop(0, a); g.addColorStop(.5, b); g.addColorStop(1, d);
    x.fillStyle = g; x.fillRect(X, Y, w, h);
  }
  const shade = x.createLinearGradient(0, Y + h * .45, 0, Y + h);
  shade.addColorStop(0, 'rgba(30,10,25,0)'); shade.addColorStop(1, 'rgba(30,10,25,.6)');
  x.fillStyle = shade; x.fillRect(X, Y, w, h);
  const fs = Math.max(14, w * .1);
  x.font = `500 ${fs}px ${SANS}`; x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
  const lines = wrap(x, c.title, w * .84, 2);
  lines.forEach((l, i) => x.fillText(l, X + w * .08, Y + h - w * .08 - (lines.length - 1 - i) * fs * 1.2));
  x.restore();
}

/** Draws the collage and returns it as a PNG Blob. `groups` is [[area, cards]]. */
export async function makeCollage(kind, groups, words, year) {
  const S = SIZES[kind], W = S.w, H = S.h;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  background(x, W, H);
  const imgs = new Map();
  await Promise.all(groups.flatMap(([, cs]) => cs).map(async c => imgs.set(c.id, await loadImg(await imageData(c.image)))));

  const m = W * (kind === 'phone' ? .07 : .06);
  let y = H * S.top;
  // Title and the words for the year
  x.fillStyle = '#1f1a22'; x.textAlign = 'center';
  const ts = kind === 'phone' ? W * .15 : H * .1;
  x.font = `400 ${ts}px ${SERIF}`; x.fillText(String(year), W / 2, y);
  y += ts * .45;
  if (words.length) {
    const ws = kind === 'phone' ? W * .045 : H * .032;
    x.font = `italic 400 ${ws}px ${SERIF}`; x.fillStyle = '#4a4250';
    for (const l of wrap(x, words.join(' · '), W - 2 * m, 2)) { y += ws * 1.35; x.fillText(l, W / 2, y); }
  }
  y += H * .03;
  x.textAlign = 'left';

  // Sections flow side by side and wrap like words; the tiles get as big as the space allows.
  const room = H * S.bottom - y, gap = W * (kind === 'phone' ? .022 : .01), sgap = gap * 3;
  const labelH = kind === 'phone' ? W * .06 : H * .045, full = W - 2 * m;
  const layout = tw => {
    const th = tw * 4 / 3, per = Math.max(1, Math.floor((full + gap) / (tw + gap)));
    const lines = []; let line = null;
    for (const [area, cs] of groups) {
      const n = Math.min(cs.length, per), rows = Math.ceil(cs.length / per);
      const w = n * (tw + gap) - gap, h = labelH + rows * (th + gap);
      if (!line || line.w + sgap + w > full) { line = { w: 0, h: 0, items: [] }; lines.push(line); } else line.w += sgap;
      line.items.push({ area, cs, x: line.w, per }); line.w += w; line.h = Math.max(line.h, h);
    }
    return { th, lines, height: lines.reduce((a, l) => a + l.h, 0) + (lines.length - 1) * gap };
  };
  let tw = full * (kind === 'phone' ? .31 : .16), L = layout(tw);
  while (L.height > room && tw > 40) { tw *= .95; L = layout(tw); }
  y += Math.max(0, (room - L.height) / 2) * (kind === 'phone' ? .5 : .35);   // a little air when there are few cards
  for (const line of L.lines) {
    const x0 = m + (full - line.w) / 2;   // each line centred
    for (const it of line.items) {
      x.font = `600 ${labelH * .4}px ${SANS}`; x.fillStyle = '#6f6472';
      x.fillText(it.area.toUpperCase().split('').join(String.fromCharCode(8202)), x0 + it.x, y + labelH * .6);
      it.cs.forEach((c, i) => tile(x, c, imgs.get(c.id), x0 + it.x + (i % it.per) * (tw + gap), y + labelH + Math.floor(i / it.per) * (L.th + gap), tw, L.th));
    }
    y += line.h + gap;
  }
  return new Promise(res => cv.toBlob(res, 'image/png'));
}

/** Phone: the share sheet ("Salvează imaginea"). Laptop: a normal download. */
export async function saveImage(blob, name) {
  const file = new File([blob], name, { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared'; }
    catch (e) { if (e.name === 'AbortError') return 'cancel'; }
    return 'fallback';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return 'downloaded';
}
