// Keeps this device's data in step with one online copy (Supabase, table app_state: one row per user).
// Sign-in is with a code sent by email. Changes are pushed a moment after they happen and pulled
// when the app opens or comes back to the front; edits made on two devices are merged (merge.js).
import { state, subscribe, replaceState } from './store.js';
import { SUPABASE_URL, SUPABASE_KEY } from './sync-config.js';
import { merge } from './merge.js';
import { withIds } from './ids.js';
import { esc, toast, openSheet, closeSheet, formData } from './ui.js';

const AUTH_KEY = 'aura.sync';
export const configured = () => !!(SUPABASE_URL && SUPABASE_KEY);

let auth = (() => { try { return JSON.parse(localStorage.getItem(AUTH_KEY)) || null; } catch { return null; } })();
const saveAuth = a => { auth = a; a ? localStorage.setItem(AUTH_KEY, JSON.stringify(a)) : localStorage.removeItem(AUTH_KEY); };
export const signedIn = () => configured() && !!auth?.refresh_token;

export const status = { busy: false, at: 0, error: '' };

/* ---------- The last synced copy, kept in IndexedDB (it can be several MB with photos) ---------- */
function idb(mode, fn) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('aura-sync', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('kv', mode);
      const req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => { resolve(req?.result); open.result.close(); };
      tx.onerror = () => reject(tx.error);
    };
  });
}
const getBase = () => idb('readonly', s => s.get('base')).catch(() => undefined);
const setBase = v => idb('readwrite', s => s.put(v, 'base')).catch(() => {});
const clearBase = () => idb('readwrite', s => s.delete('base')).catch(() => {});

/* ---------- Supabase REST ---------- */
async function call(path, { method = 'GET', body, token, prefer } = {}) {
  const res = await fetch(SUPABASE_URL.replace(/\/$/, '') + path, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(prefer && { Prefer: prefer }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const err = new Error(data?.msg || data?.message || data?.error_description || data?.error || `Eroare ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function keepSession(d) {
  saveAuth({ email: d.user?.email || auth?.email, user_id: d.user?.id || auth?.user_id,
    access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Date.now() + (d.expires_in || 3600) * 1000 });
}

async function token() {
  if (auth.expires_at - Date.now() > 60_000) return auth.access_token;
  try {
    keepSession(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: auth.refresh_token } }));
  } catch (e) {
    if (e.status >= 400 && e.status < 500) { saveAuth(null); toast('Sesiunea de sincronizare a expirat. Intră din nou din Setări.'); }
    throw e;
  }
  return auth.access_token;
}

/** A request to the online database as the signed-in person. */
export async function authed(path, opts = {}) { return call(path, { ...opts, token: await token() }); }

export const sendCode = email => call('/auth/v1/otp', { method: 'POST', body: { email, create_user: true } });
/** Accepts the code from the email, or the link from it (copied, not opened). */
export async function verifyCode(email, input) {
  const text = input.trim();
  let body;
  if (/^\d[\d\s]{4,}$/.test(text)) body = { type: 'email', email, token: text.replace(/\D/g, '') };
  else {
    let url;
    try { url = new URL(text.match(/https?:\/\/\S+/)?.[0] || text); } catch { throw new Error('bad'); }
    const hash = url.searchParams.get('token') || url.searchParams.get('token_hash');
    if (!hash) throw new Error('bad');
    body = { type: url.searchParams.get('type') || 'magiclink', token_hash: hash };
  }
  keepSession(await call('/auth/v1/verify', { method: 'POST', body }));
  await clearBase();   // first sync on this device keeps data from both sides
  syncNow();
}

export async function signInPassword(email, password) {
  keepSession(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }));
  await clearBase();
  syncNow();
}

/** Sign out here and forget the synced copy (the online copy stays). */
export async function forget() { saveAuth(null); await clearBase(); }

/* ---------- Sync ---------- */
const snapshot = () => JSON.parse(JSON.stringify(state));
let running = null, again = false, applying = false;

async function syncOnce() {
  const t = await token();
  const uid = auth.user_id;
  const rows = await call(`/rest/v1/app_state?user_id=eq.${uid}&select=data,updated_at`, { token: t });
  const remote = rows?.[0] || null;
  const local = snapshot();
  const base = await getBase();   // { at, data }

  if (!remote) {
    const made = await call('/rest/v1/app_state', { method: 'POST', token: t, prefer: 'return=representation', body: { user_id: uid, data: local, updated_at: new Date().toISOString() } });
    await setBase({ at: made[0].updated_at, data: local });
    return;
  }

  const merged = remote.updated_at === base?.at
    ? local                                              // nothing new online: just send ours if it changed
    : merge(base?.at ? withIds(base.data) : undefined, local, withIds(remote.data));

  if (JSON.stringify(merged) !== JSON.stringify(local)) {
    applying = true;
    try { replaceState(merged); } finally { applying = false; }
  }
  if (JSON.stringify(merged) === JSON.stringify(remote.data)) {
    await setBase({ at: remote.updated_at, data: merged });
    return;
  }
  // Only overwrite the online copy if nobody changed it since we read it; otherwise go round again.
  const done = await call(`/rest/v1/app_state?user_id=eq.${uid}&updated_at=eq.${encodeURIComponent(remote.updated_at)}`,
    { method: 'PATCH', token: t, prefer: 'return=representation', body: { data: merged, updated_at: new Date().toISOString() } });
  if (!done?.length) { again = true; return; }
  await setBase({ at: done[0].updated_at, data: merged });
}

export function syncNow() {
  if (!signedIn() || !navigator.onLine) return Promise.resolve();
  if (running) { again = true; return running; }
  status.busy = true;
  running = (async () => {
    let tries = 0;
    do {
      again = false;
      try { await syncOnce(); status.error = ''; status.at = Date.now(); }
      catch (e) { status.error = e.message; console.warn('Sync failed', e); break; }
    } while (again && ++tries < 4);
  })().finally(() => { running = null; status.busy = false; });
  return running;
}

let timer = 0;
export function startSync() {
  subscribe(() => {
    if (applying || !signedIn()) return;
    clearTimeout(timer);
    timer = setTimeout(syncNow, 1500);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
  window.addEventListener('online', () => syncNow());
  setInterval(() => { if (!document.hidden) syncNow(); }, 60_000);
  syncNow();
}

/* ---------- Settings sheet ---------- */
let pendingEmail = '', useLink = false;
export function openSyncSheet() {
  const when = status.at ? new Date(status.at).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' }) : '';
  const body = !configured() ? `
      <p class="small muted">Sincronizarea nu e încă legată la baza de date online.</p>`
    : signedIn() ? `
      <p>Sincronizat ca <b>${esc(auth.email)}</b>.</p>
      <p class="small muted">${status.error ? `Ultima încercare n-a mers: ${esc(status.error)}` : when ? `Ultima sincronizare: ${when}` : 'Se sincronizează…'}</p>
      <p class="small muted">Pe celălalt dispozitiv intră cu același email și datele apar și acolo.</p>
      <button class="btn block" data-act="sync-now">Sincronizează acum</button>
      <button class="btn soft block" data-act="sync-out">Ieși de pe acest dispozitiv</button>`
    : pendingEmail ? `
      <p class="small">Ți-am trimis un email pe <b>${esc(pendingEmail)}</b> (verifică și Spam).</p>
      <p class="small muted"><b>Nu apăsa pe linkul din email.</b> Ține degetul pe el, alege „Copiază linkul” și lipește-l aici. Dacă emailul are un cod din cifre, poți scrie codul.</p>
      <form data-submit="sync-verify" class="stack">
        <input class="input" name="code" required autocomplete="one-time-code" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Lipește linkul sau scrie codul">
        <button class="btn block">Intră</button>
      </form>
      <button class="btn soft block" data-act="sync-back">Alt email</button>`
    : useLink ? `
      <p class="small muted">Primești un email cu un link de intrare.</p>
      <form data-submit="sync-send" class="stack">
        <input class="input" type="email" name="email" required autocomplete="email" placeholder="emailul tău" value="${esc(auth?.email || '')}">
        <button class="btn block">Trimite-mi linkul</button>
      </form>
      <button class="btn soft block" data-act="sync-mode">Intru cu parolă</button>`
    : `
      <p class="small muted">Intră cu același email și aceeași parolă pe telefon și pe laptop, iar ce notezi pe unul apare și pe celălalt.</p>
      <form data-submit="sync-login" class="stack">
        <input class="input" type="email" name="email" required autocomplete="username" autocapitalize="off" placeholder="emailul tău" value="${esc(auth?.email || '')}">
        <input class="input" type="password" name="password" required autocomplete="current-password" placeholder="parola">
        <button class="btn block">Intră</button>
      </form>
      <button class="btn soft block" data-act="sync-mode">Intru cu link pe email</button>`;
  openSheet(`<h2>Sincronizare</h2><div class="stack">${body}</div>`, {
    'sync-send': async form => {
      const email = formData(form).email.trim().toLowerCase();
      const btn = form.querySelector('button'); btn.disabled = true; btn.textContent = 'Trimit…';
      try { await sendCode(email); pendingEmail = email; openSyncSheet(); }
      catch (e) { toast(e.status === 429 ? 'Prea multe emailuri. Mai încearcă peste o oră.' : e.message); btn.disabled = false; btn.textContent = 'Trimite-mi linkul'; }
    },
    'sync-verify': async form => {
      const btn = form.querySelector('button'); btn.disabled = true; btn.textContent = 'Verific…';
      try {
        await verifyCode(pendingEmail, formData(form).code);
        pendingEmail = '';
        closeSheet();
        toast('Gata! Datele se sincronizează');
      } catch (e) { toast('Linkul nu e bun sau a expirat. Cere altul.'); btn.disabled = false; btn.textContent = 'Intră'; }
    },
    'sync-login': async form => {
      const f = formData(form);
      const btn = form.querySelector('button'); btn.disabled = true; btn.textContent = 'Intru…';
      try { await signInPassword(f.email.trim().toLowerCase(), f.password); closeSheet(); toast('Gata! Datele se sincronizează'); }
      catch (e) { toast(e.status === 400 ? 'Email sau parolă greșită' : e.message); btn.disabled = false; btn.textContent = 'Intră'; }
    },
    'sync-mode': () => { useLink = !useLink; openSyncSheet(); },
    'sync-back': () => { pendingEmail = ''; openSyncSheet(); },
    'sync-now': async () => { await syncNow(); openSyncSheet(); toast(status.error ? 'Nu s-a putut sincroniza' : 'Sincronizat'); },
    'sync-out': async () => {
      if (!confirm('Ieși din sincronizare pe acest dispozitiv? Datele rămân și aici, și online.')) return;
      await forget(); closeSheet(); toast('Ai ieșit');
    },
  });
}
