// Vision board pictures live in IndexedDB on the device (plenty of room) and in the `images` table online,
// so they no longer fill up localStorage (about 5 MB on iPhone) or get re-sent with every sync.
// A card keeps only a short reference, 'img:<id>'. Older cards that still hold the picture itself are moved over on start.
import { state, update } from './store.js';
import { uid } from './ui.js';
import * as sync from './sync.js';

const mem = new Map();        // id → data URL, for drawing
const loading = new Set();
let dbp = null;

function db() {
  return dbp ||= new Promise((resolve, reject) => {
    const open = indexedDB.open('aura-img', 1);
    open.onupgradeneeded = () => { open.result.createObjectStore('img'); open.result.createObjectStore('pending'); };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}
async function run(store, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}

const rerender = () => window.dispatchEvent(new Event('aura:render'));
const isRef = v => typeof v === 'string' && v.startsWith('img:');

/** Something an <img>/background can show, or '' while it is still being fetched. */
export function imageUrl(ref) {
  if (!ref) return '';
  if (!isRef(ref)) return ref;
  const id = ref.slice(4);
  if (mem.has(id)) return mem.get(id);
  fetchMissing(id);
  return '';
}

/** The picture itself, waiting for it if it is still on its way (used to draw the collage). */
export async function imageData(ref) {
  if (!ref) return '';
  if (!isRef(ref)) return ref;
  const id = ref.slice(4);
  if (mem.has(id)) return mem.get(id);
  try {
    let data = await run('img', 'readonly', s => s.get(id));
    if (!data && sync.signedIn()) data = (await sync.authed(`/rest/v1/images?id=eq.${encodeURIComponent(id)}&select=data`))?.[0]?.data;
    if (data) mem.set(id, data);
    return data || '';
  } catch { return ''; }
}

/** Store a picture and give back the reference to keep on the card. */
export async function putImage(dataUrl) {
  const id = uid();
  await run('img', 'readwrite', s => s.put(dataUrl, id));
  await run('pending', 'readwrite', s => s.put(1, id));
  mem.set(id, dataUrl);
  upload();
  return 'img:' + id;
}

async function fetchMissing(id) {
  if (loading.has(id)) return;
  loading.add(id);
  try {
    let data = await run('img', 'readonly', s => s.get(id));
    if (!data && sync.signedIn()) {
      const rows = await sync.authed(`/rest/v1/images?id=eq.${encodeURIComponent(id)}&select=data`);
      data = rows?.[0]?.data;
      if (data) await run('img', 'readwrite', s => s.put(data, id));
    }
    if (data) { mem.set(id, data); rerender(); }
  } catch (e) { console.warn('Image load failed', e); }
  finally { setTimeout(() => loading.delete(id), 30_000); }   // try again later if it wasn't there yet
}

let uploading = false;
export async function upload() {
  if (uploading || !sync.signedIn() || !navigator.onLine) return;
  uploading = true;
  try {
    const ids = await run('pending', 'readonly', s => s.getAllKeys());
    for (const id of ids) {
      const data = await run('img', 'readonly', s => s.get(id));
      if (data) await sync.authed('/rest/v1/images', { method: 'POST', prefer: 'resolution=ignore-duplicates,return=minimal', body: { id, data } });
      await run('pending', 'readwrite', s => s.delete(id));
    }
  } catch (e) { console.warn('Image upload failed (is the images table set up?)', e); }
  finally { uploading = false; }
}

export async function initImages() {
  try {
    const [keys, vals] = await Promise.all([run('img', 'readonly', s => s.getAllKeys()), run('img', 'readonly', s => s.getAll())]);
    keys.forEach((k, i) => mem.set(k, vals[i]));
    // Move pictures still stored inside the cards out of localStorage.
    const old = state.vision.cards.filter(c => c.image && !isRef(c.image));
    if (old.length) {
      const refs = {};
      for (const c of old) refs[c.id] = await putImage(c.image);
      update(s => s.vision.cards.forEach(c => { if (refs[c.id] && c.image && !isRef(c.image)) c.image = refs[c.id]; }));
    } else rerender();
  } catch (e) { console.warn('Images unavailable', e); }
  upload();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) upload(); });
  setInterval(upload, 60_000);
}
