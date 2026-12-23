// Deleting with a way back: "Șters · Anulează" for a few seconds, instead of losing it on one tap.

import { state, update, replaceState } from './store.js';
import { merge } from './merge.js';
import { toast } from './ui.js';

const copy = x => JSON.parse(JSON.stringify(x));

/**
 * Delete with `fn` and offer to undo it. `after` runs once it is back (to redraw an open sheet).
 * Only the deleted thing returns: whatever was changed meanwhile, here or on the other device, stays.
 */
export function remove(msg, fn, after) {
  const before = copy(state);
  update(fn);
  const left = copy(state);
  toast(msg, () => {
    const now = copy(state);
    const same = JSON.stringify(now) === JSON.stringify(left);
    replaceState(same ? before : merge(left, before, now));
    after?.();
    toast('Am pus la loc');
  });
}
