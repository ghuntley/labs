// Joins the sets and chapters, with any refinements from the act folders.
import base from '../sets/index.js';
import a1 from './act1.js';
import a2 from './act2.js';
import a3 from './act3.js';
import a4 from './act4.js';
import r1 from '../acts/act1/index.js';
import r2 from '../acts/act2/index.js';
import r3 from '../acts/act3/index.js';
import r4 from '../acts/act4/index.js';
import r5 from '../acts/act5/index.js';
import r6 from '../acts/act6/index.js';
import r7 from '../acts/act7/index.js';
import r8 from '../acts/act8/index.js';
import r9 from '../acts/act9/index.js';
import r10 from '../acts/act10/index.js';
import r11 from '../acts/act11/index.js';
import r12 from '../acts/act12/index.js';
import r13 from '../acts/act13/index.js';
import r14 from '../acts/act14/index.js';
import { PICTURES, IMAGES } from '../view/art.js';
import shared from '../view/images.js';
import { district } from '../core/shift.js';

export const sets = { ...base, district };
export const story = {};
export const images = { ...shared };
for (const ch of [...a1, ...a2, ...a3, ...a4]) story[ch.id] = ch;
export const baseSets = base;
export const extra = new Set(['guidebook', 'bucket', 'transform']); // names beyond vocab.js that an act vouches for
for (const r of [r1, r2, r3, r4, r5, r6, r7, r8, r9, r10, r11, r12, r13, r14]) {
  for (const n of r.extra || []) extra.add(n);
  for (const [id, s] of Object.entries(r.sets || {})) sets[id] = typeof s === 'function' ? s(sets[id]) : s;
  for (const [id, fn] of Object.entries(r.dress || {})) { const s = sets[id]; if (s) sets[id] = { ...s, build: (k, o) => { s.build(k, o); fn(k, o); } }; }
  for (const [id, over] of Object.entries(r.defs || {})) if (sets[id]) sets[id] = { ...sets[id], ...over };
  for (const [key, fn] of Object.entries(r.scenes || {})) {
    const [c, s] = key.split('/'), ch = story[c], i = ch ? ch.scenes.findIndex(x => x.id === s) : -1;
    if (i >= 0) ch.scenes[i] = fn(ch.scenes[i]) || ch.scenes[i];
  }
  for (const [k, v] of Object.entries(r.images || {})) { images[k] = v; PICTURES[k] ||= PICTURES.painting; }
}
for (const k in images) { PICTURES[k] ||= PICTURES.painting; IMAGES[k] = images[k]; }
