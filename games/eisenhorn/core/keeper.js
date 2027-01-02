// Keeps the newest checkpoint safe while the shared progress store writes it.
// The store commits asynchronously, so closing the page mid-write can leave an older checkpoint
// behind. Every checkpoint is first noted here, synchronously, with the ones it descends from.
// On return the note wins only when the store still holds one of those ancestors: a reset or
// progress from another device is never overwritten.
import { hash } from './util.js';

const KEEP = 24;
const canon = d => JSON.stringify(d, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));
export const print = d => (d ? hash(canon(d)).toString(36) : '0');

export function createKeeper(inner, { initial, valid, read, write }) {
  const blank = print(initial);
  const id = d => (d ? print(d) : blank);
  let note = read();
  if (!note || !valid(note.data) || !Array.isArray(note.past)) note = null;
  let data = inner.data, open = !inner.mount, board = null, held = false, pending = false, apart = false, apply = () => {};

  const solo = !inner.mount;
  const record = (d, past) => { note = d && id(d) !== blank ? { data: d, past: past.slice(-KEEP), ...(solo ? { solo: 1 } : {}) } : null; write(note); };
  // A note kept while the store was unreachable may seed an empty store.
  const descends = d => !!note && (solo || note.past.includes(id(d)) || (!!note.solo && id(d) === blank));
  // Which copy to trust when the store reports `d`.
  function settle(d, reset = false) {
    if (!reset && descends(d) && id(d) !== id(note.data)) { data = note.data; pending = true; return true; }
    data = d; pending = false;
    if (reset || !note || id(d) !== id(note.data)) record(d, []);
    return false;
  }
  settle(inner.data);

  function flush() {
    if (!open || apart) return;
    if (pending) { pending = false; inner.checkpoint(data); }
  }
  function jot(d) {
    if (!valid(d) || id(d) === id(data)) return false;
    const past = (note && id(note.data) === id(data) ? note.past : []).filter(h => h !== id(d) && h !== id(data));
    record(d, [...past, id(data)]);
    data = d; return true;
  }
  function checkpoint(d) { if (jot(d)) { pending = true; flush(); } }
  // The store has finished loading (or will never load).
  function ready() {
    if (open) return;
    open = true;
    const d = inner.data;
    if (id(d) !== id(data)) {
      if (descends(d)) pending = true;
      else if (!held) { settle(d); apply(d, false); }
      else apart = true; // something else arrived after play began; leave it alone until the menu
    }
    if (board && !apart) inner.start(board); else if (held) inner.hold();
    flush();
  }

  const keeper = {
    get data() { return data; },
    checkpoint,
    ready,
    // The store confirms a checkpoint is durable; older ancestors are no longer needed.
    confirm(d) {
      if (!note) return;
      if (id(d) === id(note.data)) { if (note.past.length) record(note.data, []); return; }
      const i = note.past.indexOf(id(d));
      if (i > 0) record(note.data, note.past.slice(i));
    },
    hold() { held = true; if (open) inner.hold(); },
    start(b) { held = true; board = b; if (open && !apart) inner.start(b); },
    finish(score, d) {
      if (open && !apart) { if (d) jot(d); inner.finish(score, d); } else if (d) checkpoint(d);
      board = null;
    },
    menu() {
      held = false; board = null;
      if (!open) return;
      if (apart) { apart = false; pending = false; data = inner.data; record(data, []); apply(data, false); }
      inner.menu();
    },
    mount: inner.mount && (o => {
      apply = o.apply;
      inner.mount({ ...o,
        apply: (d, reset) => {
          if (!open) return; // ready() settles this
          if (settle(d, reset)) flush();
          apply(data, reset);
        },
        ready: (client, panel) => {
          client.saves?.onChange(v => { if (v.slot === 'auto' && v.durable && v.data) keeper.confirm(v.data); });
          ready(); o.ready?.(client, panel);
        } });
    }),
  };
  return keeper;
}
