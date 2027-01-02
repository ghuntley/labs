// act2's replacements keep what the base sets and scenes promise.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import base from '../../../games/dark-city/js/sets/index.js';
import act2 from '../../../games/dark-city/js/acts/act2/index.js';
import story from '../../../games/dark-city/js/story/act2.js';
import { lines } from '../../../games/dark-city/js/story/index.js';
import { buildSet } from '../../../games/dark-city/js/core/kit.js';

const VARIANTS = {
  chamber: [{}, { table: true }, { slab: true }, { slab: true, open: true }, { slab: true, open: true, arena: true }, { open: true, ruin: true, still: true }, { knife: true }],
  home: [{}, { bare: true }], goodwin: [{}, { rich: true }], baths: [{}, { noLadder: true }],
};

test('replacement sets keep every mark, thing, shot and path', () => {
  for (const id in act2.sets) for (const o of VARIANTS[id] || [{}]) {
    const a = buildSet(base[id], o), b = buildSet(act2.sets[id](base[id]), o);
    for (const k of ['marks', 'things', 'shots', 'paths']) assert.deepEqual(Object.keys(a[k]).filter(n => !b[k][n]), [], `${id} ${JSON.stringify(o)} ${k}`);
  }
});

// Every dialogue group mentioned anywhere in a scene.
function groups(x, known, out = new Set()) {
  if (typeof x === 'string') { const g = x.split(':')[0]; if (known.has(g)) out.add(g); }
  else if (x && typeof x === 'object') for (const v of Object.values(x)) groups(v, known, out);
  return out;
}

test('restaged scenes keep their beats and dialogue', () => {
  const seen = [];
  for (const c of story) for (const s of c.scenes) {
    const key = `${c.id}/${s.id}`, f = act2.scenes[key]; if (!f) continue;
    seen.push(key);
    const t = f(s), known = new Set(Object.keys(lines(c.id)));
    assert.equal(t.id, s.id); assert.equal(t.set, s.set);
    for (const k of new Set(s.beats.map(b => b.k))) assert.ok(t.beats.some(b => b.k === k), `${key} lost ${k}`);
    const now = groups(t, known);
    assert.deepEqual([...groups(s, known)].filter(g => !now.has(g)), [], key);
  }
  assert.deepEqual(seen.sort(), Object.keys(act2.scenes).sort());
});

test('assets stay within 10 MB', () => {
  const dir = new URL('../../../games/dark-city/assets/act2/', import.meta.url);
  const size = fs.readdirSync(dir).reduce((n, f) => n + fs.statSync(new URL(f, dir)).size, 0);
  assert.ok(size < 10e6, `${size} bytes`);
});
