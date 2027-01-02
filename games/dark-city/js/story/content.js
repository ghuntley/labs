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

export const sets = { ...base };
export const story = {};
for (const ch of [...a1, ...a2, ...a3, ...a4]) story[ch.id] = ch;
for (const r of [r1, r2, r3, r4]) {
  Object.assign(sets, r.sets || {});
  for (const [id, fn] of Object.entries(r.dress || {})) { const s = sets[id]; if (s) sets[id] = { ...s, build: (k, o) => { s.build(k, o); fn(k, o); } }; }
  for (const [key, fn] of Object.entries(r.scenes || {})) {
    const [c, s] = key.split('/'), ch = story[c], i = ch ? ch.scenes.findIndex(x => x.id === s) : -1;
    if (i >= 0) ch.scenes[i] = fn(ch.scenes[i]) || ch.scenes[i];
  }
}
