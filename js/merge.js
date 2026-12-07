// Three-way merge of two copies of the app data (this device and the online copy),
// given the copy both started from (`base`, the last synced state).
// Lists of items with an `id` are merged item by item, so an edit on the phone and
// another on the laptop both survive. Where the same value changed on both, this device wins.

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isIdList = v => Array.isArray(v) && v.every(x => isObj(x) && 'id' in x);
const byId = list => new Map((list || []).map(x => [x.id, x]));

export function merge(base, local, remote) {
  if (same(local, remote)) return local;
  if (base === undefined) return mergeNoBase(local, remote);
  if (same(local, base)) return remote;
  if (same(remote, base)) return local;

  if (isIdList(local) && isIdList(remote)) {
    const B = byId(isIdList(base) ? base : []), L = byId(local), R = byId(remote);
    const out = [];
    for (const r of remote) {
      if (L.has(r.id)) out.push(merge(B.get(r.id), L.get(r.id), r));
      else if (!B.has(r.id) || !same(B.get(r.id), r)) out.push(r);   // new online, or deleted here but edited there
    }
    for (const l of local) {
      if (R.has(l.id)) continue;
      if (!B.has(l.id) || !same(B.get(l.id), l)) out.push(l);       // new here, or deleted there but edited here
    }
    return out;
  }
  if (isObj(local) && isObj(remote)) {
    const out = {}, b = isObj(base) ? base : {};
    for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
      const v = merge(k in b ? b[k] : undefined, local[k], remote[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  return local;
}

/** First sync of a device that already has data: keep everything from both sides. */
export function mergeNoBase(local, remote) {
  if (local === undefined) return remote;
  if (remote === undefined) return local;
  if (isIdList(local) && isIdList(remote)) {
    const L = byId(local), R = byId(remote);
    return [...remote.map(r => (L.has(r.id) ? mergeNoBase(L.get(r.id), r) : r)), ...local.filter(l => !R.has(l.id))];
  }
  if (isObj(local) && isObj(remote)) {
    const out = {};
    for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
      const v = mergeNoBase(local[k], remote[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(remote) && !remote.length) return local;
  return remote;
}
