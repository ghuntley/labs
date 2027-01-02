// Guards the last steps taken before a page closes.
// The shared save slot writes one checkpoint at a time. When a second follows at
// once and the page closes between the two writes, the slot keeps the first. This
// remembers that short run of checkpoints in synchronous storage and, on return,
// finishes it, but only when the slot still holds one of this device's own steps.
import { validSave } from './save.js';

const canon = d => d ? JSON.stringify(d, Object.keys(d).sort()) : '';
export const same = (a, b) => canon(a) === canon(b);
const mark = d => { let h = 2166136261; const s = canon(d); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
const ours = v => v && v.durable !== false && v.data && (v.status === 'local' || v.status === 'pending');

// store: { get(key), set(key, value), del(key) }
export class Keeper {
  constructor(store, key = 'foundation.owed-v1') {
    this.store = store; this.key = key; this.run = []; this.owner = null;
    const o = store.get(key);
    this.left = o && validSave(o.data) && Array.isArray(o.run) && o.run.every(m => typeof m === 'string') ? o : null;
  }
  // A checkpoint was handed to the slot, replacing `prev`.
  wrote(prev, next) {
    if (same(prev, next)) return;
    if (this.left && same(prev, this.left.data)) { this.run = this.left.run.slice(); this.owner = this.left.owner ?? null; }
    this.run.push(mark(prev)); if (this.run.length > 8) this.run.shift();
    const o = { data: next, run: this.run.slice(), owner: this.owner };
    if (this.left) this.left = o;
    this.store.set(this.key, o);
  }
  // The slot now holds `view`; `now` is what the game holds.
  seen(view, now) {
    this.owner = view?.ownerId ?? null;
    if (view && same(view.data, now)) this.drop();
  }
  drop() { this.run = []; this.left = null; this.store.del(this.key); }
  // What is still owed to a slot found in state `view`, or null.
  owed(view) {
    const o = this.left; this.left = null; this.run = [];
    this.owner = view?.ownerId ?? null;
    if (!o) return null;
    this.store.del(this.key);
    if (!ours(view) || (o.owner ?? null) !== this.owner || same(view.data, o.data) || !o.run.includes(mark(view.data))) return null;
    return o.data;
  }
}
