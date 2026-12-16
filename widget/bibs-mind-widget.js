// Bib's mind: widget pentru iPhone, în aplicația Scriptable.
// Citește aceleași date ca aplicația (contul de sincronizare Supabase) și arată
// taskurile de azi, lentilele, ciclul și starea zilei. Doar citește: nu schimbă nimic.
//
// Prima dată: deschide scriptul în Scriptable (nu din widget). Îți cere emailul, îți trimite
// un cod, iar sesiunea se păstrează doar pe telefonul tău, în Keychain-ul iOS.
// Ca să ieși din cont: rulează scriptul din nou în Scriptable și alege „Ieși din cont”.

const SUPABASE_URL = 'https://gjqbqfrjdujmawweivag.supabase.co';
const SUPABASE_KEY = 'sb_publishable_l46kQ3hwJ_mmsCnQbmDmng_T7P9FrMt'; // publică, aceeași ca în aplicație
const APP_URL = 'https://bibs28-ux.github.io/bibs-mind/#/home';         // se deschide la atingere
const KC = 'bibsmind.widget.session';
const CACHE = 'bibsmind-widget-cache.json';

const MOODS = { joy: 'Bucurie', calm: 'Calm', content: 'Mulțumită', grateful: 'Recunoscătoare', loved: 'Iubită',
  excited: 'Entuziasmată', hopeful: 'Optimistă', confident: 'Încrezătoare', energetic: 'Energică', sensitive: 'Sensibilă',
  tired: 'Obosită', anx: 'Agitată', anxious: 'Anxioasă', stressed: 'Stresată', overwhelmed: 'Copleșită',
  irritable: 'Iritată', angry: 'Furioasă', sad: 'Tristă', lonely: 'Singură' };
const FROM_SYMPTOM = { 'Oboseală': 'tired', 'Iritabilitate': 'irritable', 'Tristețe': 'sad', 'Anxietate': 'anxious' };

/* ---------- Zile ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const between = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
const weekStart = (s = iso()) => { const d = parse(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); };
const word = n => n === 1 ? 'zi' : n === 0 || (n % 100 > 0 && n % 100 < 20) ? 'zile' : 'de zile';
const days = n => `${n} ${word(n)}`;

/* ---------- Supabase ---------- */
async function call(path, { method = 'GET', body, token } = {}) {
  const r = new Request(SUPABASE_URL + path);
  r.method = method;
  r.headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) };
  if (body) r.body = JSON.stringify(body);
  const text = await r.loadString();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  const status = r.response.statusCode;
  if (status >= 400) {
    const e = new Error(data?.msg || data?.message || data?.error_description || data?.error || `Eroare ${status}`);
    e.status = status;
    throw e;
  }
  return data;
}

const session = () => Keychain.contains(KC) ? JSON.parse(Keychain.get(KC)) : null;
const keep = d => Keychain.set(KC, JSON.stringify({ user_id: d.user?.id, refresh_token: d.refresh_token }));

async function accessToken() {
  const s = session();
  if (!s) throw Object.assign(new Error('Neconectat'), { login: true });
  try {
    const d = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } });
    keep(d);   // Supabase dă de fiecare dată un refresh token nou
    return { token: d.access_token, uid: d.user?.id || s.user_id };
  } catch (e) {
    if (e.status >= 400 && e.status < 500) { Keychain.remove(KC); e.login = true; }
    throw e;
  }
}

/** Doar părțile de care are nevoie widgetul (fără poze, rețete sau bani). */
async function fetchData() {
  const { token, uid } = await accessToken();
  const sel = 'tasks:data->tasks,lenses:data->lenses,cycle:data->cycle,moods:data->moods,updated_at';
  const rows = await call(`/rest/v1/app_state?user_id=eq.${uid}&select=${encodeURIComponent(sel)}`, { token });
  if (!rows?.length) throw new Error('Nu există încă date sincronizate');
  return rows[0];
}

/* ---------- Ce arată ---------- */
function summarize(d) {
  const t = iso();
  const tasks = (d.tasks || []).filter(x => x.scope === 'day' && x.key === t)
    .sort((a, b) => a.done - b.done || a.createdAt - b.createdAt);
  const goals = (d.tasks || []).filter(x => x.scope === 'week' && x.key === weekStart(t))
    .sort((a, b) => a.done - b.done || a.createdAt - b.createdAt);

  let lens = null;
  const ch = [...(d.lenses?.changes || [])].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (ch) {
    const left = between(t, addDays(ch.date, d.lenses.every || 30));
    lens = left > 1 ? { big: String(left), text: `${word(left)} până schimbi lentilele`, late: false }
      : left === 1 ? { big: 'Mâine', text: 'schimbi lentilele', late: false }
      : left === 0 ? { big: 'Azi', text: 'schimbi lentilele', late: true }
      : { big: String(-left), text: `${word(-left)} întârziere la lentile`, late: true };
  }

  let cycle = null;
  const c = d.cycle || {};
  const ps = [...(c.periods || [])].sort((a, b) => a.start.localeCompare(b.start));
  if (ps.length) {
    const gaps = [], lens2 = [];
    for (let i = 1; i < ps.length; i++) { const g = between(ps[i - 1].start, ps[i].start); if (g >= 18 && g <= 45) gaps.push(g); }
    ps.filter(p => p.end).forEach(p => { const n = between(p.start, p.end) + 1; if (n > 0 && n < 12) lens2.push(n); });
    const avg = (a, def) => a.length ? Math.round(a.slice(-6).reduce((x, y) => x + y, 0) / Math.min(a.length, 6)) : def;
    const len = avg(gaps, c.avgCycle || 28), per = avg(lens2, c.avgPeriod || 5);
    const last = ps[ps.length - 1], day = between(last.start, t) + 1;
    let next = addDays(last.start, len);
    while (next <= t && between(last.start, t) > len + 10) next = addDays(next, len);
    const inPeriod = t >= last.start && t <= (last.end || addDays(last.start, per - 1));
    const toNext = between(t, next);
    cycle = { day, inPeriod,
      text: inPeriod ? 'Menstruație' : toNext > 0 ? `Menstruația în ~${days(toNext)}` : toNext === 0 ? 'Menstruația, estimat azi' : `Întârziere ${days(-toNext)}` };
  }

  const ids = new Set([].concat(d.moods?.[t] || [], (c.days?.[t]?.symptoms || []).map(x => FROM_SYMPTOM[x] || [])).flat());
  const mood = Object.keys(MOODS).filter(id => ids.has(id)).map(id => MOODS[id]);

  return { date: t, at: Date.now(), tasks: tasks.map(x => ({ text: x.text, done: !!x.done })),
    goals: goals.map(x => ({ text: x.text, done: !!x.done })), lens, cycle, mood };
}

/* ---------- Desen ---------- */
const C = {
  bg: Color.dynamic(new Color('#fbeff0'), new Color('#1f1b21')),
  ink: Color.dynamic(new Color('#2e2a31'), new Color('#f6eef0')),
  soft: Color.dynamic(new Color('#6f6670'), new Color('#b9afb6')),
  rose: Color.dynamic(new Color('#c2456b'), new Color('#f59ab5')),
  blue: Color.dynamic(new Color('#2f78a8'), new Color('#8cc8ee')),
  late: Color.dynamic(new Color('#b3261e'), new Color('#ff8a80')),
};
const font = (size, w = 'regular') => w === 'bold' ? Font.boldRoundedSystemFont(size) : w === 'medium' ? Font.mediumRoundedSystemFont(size) : Font.regularRoundedSystemFont(size);

function text(stack, s, size, w, color = C.ink, lines = 1) {
  const t = stack.addText(s);
  t.font = font(size, w); t.textColor = color; t.lineLimit = lines; t.minimumScaleFactor = 0.8;
  return t;
}
function symbol(stack, name, color, size = 13) {
  const i = stack.addImage(SFSymbol.named(name).image);
  i.tintColor = color; i.imageSize = new Size(size, size);
  return i;
}
function infoRow(stack, sym, color, main, sub, size = 13) {
  const r = stack.addStack(); r.centerAlignContent(); r.spacing = 6;
  symbol(r, sym, color, size);
  const t = r.addText(main); t.font = font(size, 'bold'); t.textColor = color; t.lineLimit = 1;
  if (sub) { const s = r.addText(sub); s.font = font(size); s.textColor = C.soft; s.lineLimit = 1; s.minimumScaleFactor = 0.7; }
}
function taskRows(stack, list, max, size) {
  if (!list.length) { text(stack, 'Nimic notat pentru azi', size, 'regular', C.soft); return; }
  list.slice(0, max).forEach(x => {
    const r = stack.addStack(); r.centerAlignContent(); r.spacing = 6;
    symbol(r, x.done ? 'checkmark.circle.fill' : 'circle', x.done ? C.rose : C.soft, size);
    text(r, x.text, size, 'regular', x.done ? C.soft : C.ink);
  });
  if (list.length > max) text(stack, `și încă ${list.length - max}`, size - 2, 'regular', C.soft);
}

function build(s, family, note) {
  const w = new ListWidget();
  w.backgroundColor = C.bg; w.url = APP_URL;
  w.setPadding(14, 16, 14, 16);
  w.refreshAfterDate = new Date(Date.now() + 30 * 60000);

  if (!s) {
    text(w, "Bib's mind", 15, 'bold', C.rose);
    w.addSpacer(6);
    text(w, note || 'Deschide scriptul în Scriptable ca să te conectezi.', 13, 'regular', C.soft, 4);
    return w;
  }
  const left = s.tasks.filter(x => !x.done).length;
  const head = left ? `${left} ${left === 1 ? 'task rămas' : 'taskuri rămase'}` : s.tasks.length ? 'Gata pe azi' : 'Azi';

  const extras = (stack, size) => {
    if (s.lens) infoRow(stack, 'eye', s.lens.late ? C.late : C.blue, s.lens.big, s.lens.text, size);
    if (s.cycle) infoRow(stack, 'drop.fill', C.rose, `Ziua ${s.cycle.day}`, s.cycle.text, size);
    infoRow(stack, 'heart', C.rose, s.mood.length ? s.mood.slice(0, 2).join(', ') : 'Cum te simți?', '', size);
  };

  if (family === 'small') {
    text(w, left ? String(left) : '✓', 34, 'bold', C.rose);
    text(w, left ? (left === 1 ? 'task rămas azi' : 'taskuri rămase azi') : s.tasks.length ? 'gata pe azi' : 'nimic notat azi', 13, 'medium', C.soft);
    w.addSpacer();
    const col = w.addStack(); col.layoutVertically(); col.spacing = 4;
    if (s.lens) infoRow(col, 'eye', s.lens.late ? C.late : C.blue, s.lens.big, s.lens.late ? '' : 'zile lentile', 13);
    if (s.cycle) infoRow(col, 'drop.fill', C.rose, `Ziua ${s.cycle.day}`, 'ciclu', 13);
  } else if (family === 'medium') {
    const row = w.addStack(); row.spacing = 14; row.topAlignContent();
    const a = row.addStack(); a.layoutVertically(); a.spacing = 5;
    text(a, head, 15, 'bold', C.rose);
    taskRows(a, s.tasks, 4, 13);
    a.addSpacer();
    row.addSpacer();
    const b = row.addStack(); b.layoutVertically(); b.spacing = 8; b.size = new Size(130, 0);
    extras(b, 13);
    b.addSpacer();
  } else {
    text(w, head, 17, 'bold', C.rose);
    w.addSpacer(8);
    const a = w.addStack(); a.layoutVertically(); a.spacing = 6;
    taskRows(a, s.tasks, 7, 15);
    if (s.goals.length) {
      w.addSpacer(12);
      text(w, 'Săptămâna asta', 15, 'bold', C.rose);
      w.addSpacer(6);
      const g = w.addStack(); g.layoutVertically(); g.spacing = 6;
      taskRows(g, s.goals, 3, 15);
    }
    w.addSpacer();
    const e = w.addStack(); e.layoutVertically(); e.spacing = 8;
    extras(e, 15);
  }
  if (note) { w.addSpacer(4); text(w, note, 11, 'regular', C.soft); }
  return w;
}

/* ---------- Conectare (doar în aplicația Scriptable) ---------- */
async function ask(title, message, placeholder, okLabel = 'Mai departe') {
  const a = new Alert(); a.title = title; a.message = message;
  a.addTextField(placeholder); a.addAction(okLabel); a.addCancelAction('Renunță');
  if (await a.presentAlert() === -1) return null;
  return a.textFieldValue(0).trim();
}
async function info(title, message) { const a = new Alert(); a.title = title; a.message = message; a.addAction('OK'); await a.presentAlert(); }

async function login() {
  const email = await ask("Conectare la Bib's mind", 'Emailul cu care intri în aplicație. Îți trimitem un cod.', 'email');
  if (!email) return false;
  await call('/auth/v1/otp', { method: 'POST', body: { email, create_user: false } });
  const input = await ask('Codul din email', 'Scrie codul primit. Dacă ai primit doar un link, copiază linkul (nu-l deschide) și lipește-l aici.', 'cod sau link', 'Conectează');
  if (!input) return false;
  let body;
  if (/^\d[\d\s]{4,}$/.test(input)) body = { type: 'email', email, token: input.replace(/\D/g, '') };
  else {
    const m = input.match(/[?&](token|token_hash)=([^&#\s]+)/), type = input.match(/[?&]type=([^&#\s]+)/);
    if (!m) throw new Error('Nu recunosc codul sau linkul.');
    body = { type: type?.[1] || 'magiclink', token_hash: decodeURIComponent(m[2]) };
  }
  keep(await call('/auth/v1/verify', { method: 'POST', body }));
  return true;
}

/* ---------- Pornire ---------- */
const fm = FileManager.local();
const cachePath = fm.joinPath(fm.documentsDirectory(), CACHE);
const readCache = () => fm.fileExists(cachePath) ? JSON.parse(fm.readString(cachePath)) : null;

async function current() {
  try {
    const s = summarize(await fetchData());
    fm.writeString(cachePath, JSON.stringify(s));
    return { s };
  } catch (e) {
    if (e.login) { if (fm.fileExists(cachePath)) fm.remove(cachePath); return { s: null, error: e }; }
    const old = readCache();
    return { s: old && old.date === iso() ? old : null, error: e, note: 'Fără conexiune' };
  }
}

if (config.runsInWidget) {
  const { s, note } = await current();
  Script.setWidget(build(s, config.widgetFamily, s ? note : note && 'Nu s-au putut citi datele.'));
} else {
  try {
    if (!session()) {
      if (!await login()) return Script.complete();
      await info('Gata', 'Ești conectată. Adaugă acum un widget Scriptable pe ecran și alege acest script.');
    } else {
      const a = new Alert(); a.title = "Bib's mind"; a.message = 'Ești conectată.';
      a.addAction('Arată widgetul'); a.addDestructiveAction('Ieși din cont'); a.addCancelAction('Închide');
      const i = await a.presentAlert();
      if (i === 1) { Keychain.remove(KC); if (fm.fileExists(cachePath)) fm.remove(cachePath); await info('Gata', 'Ai ieșit din cont pe acest telefon.'); }
      if (i !== 0) return Script.complete();
    }
    const { s, error } = await current();
    if (!s && error) await info('Nu merge', error.message);
    else await build(s, 'medium').presentMedium();
  } catch (e) {
    await info('Nu merge', e.message);
  }
}
Script.complete();
