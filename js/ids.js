// Two lists used to be saved without an id: cycle periods and the focus-session log.
// Without one, the merge (merge.js) can't tell their items apart, so the whole list of one device won.
// Older items get an id made from what they contain, so two devices holding the same old list
// give the same ids and nothing is doubled. New items get theirs when they are created.

const hash = s => { let h = 0; for (const c of String(s)) h = (Math.imul(h, 31) + c.codePointAt(0)) | 0; return (h >>> 0).toString(36); };

function giveIds(list, keyOf) {
  if (!Array.isArray(list)) return;
  const used = new Set(list.map(x => x?.id).filter(Boolean));
  for (const x of list) {
    if (!x || typeof x !== 'object' || x.id) continue;
    const key = keyOf(x);
    let id = key, n = 1;
    while (used.has(id)) id = `${key}-${++n}`;   // identical entries (two equal sessions on one day)
    used.add(id);
    x.id = id;
  }
}

/** Adds the missing ids in place and returns the same object. Safe to call any number of times. */
export function withIds(d) {
  if (!d || typeof d !== 'object') return d;
  giveIds(d.cycle?.periods, p => `per-${p.start}`);
  giveIds(d.pomodoro?.log, l => `pl-${l.date}-${l.minutes}-${hash(l.subject || '')}`);
  return d;
}

/** Id for a new period: the start day, which is also what makes two devices adding the same period agree. */
export const periodId = (periods, start) => periods.some(p => p.id === `per-${start}`) ? `per-${start}-${Date.now().toString(36)}` : `per-${start}`;
