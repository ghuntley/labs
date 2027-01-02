import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TUNE, gunzip, parse, compose, packGrid, matchLamps, cellAt, reference } from '../../../games/the-hangover/js/bake/grid.js';
import { layout } from '../../../games/the-hangover/js/bake/sign.js';
import { liveLight } from '../../../games/the-hangover/js/bake/live.js';
import { BAKED } from '../../../games/the-hangover/js/bake/index-data.js';
import { PLACES } from '../../../games/the-hangover/js/core/registry.js';
import { LOOK } from '../../../games/the-hangover/js/render/looks.js';

const dir = new URL('../../../games/the-hangover/assets/bake/', import.meta.url);
const read = async n => parse(await gunzip(readFileSync(new URL(n + '.bin', dir))));
const light = (G, k = 1) => ({ amb: [0.6 * k, 0.6 * k, 0.6 * k], sun: [3, 3, 3], sunDir: G.head.sun.dir, lampGain: 1, bounce: 1, night: 0 });

test('every grid belongs to a place and a look', () => {
  assert.deepEqual(readdirSync(dir).filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)).sort(), [...BAKED].sort());
  for (const n of BAKED) {
    const p = n.split('.'), look = p.pop(), place = p.shift(), v = p[0];
    assert.ok(PLACES[place], n); assert.ok(LOOK[look], n); if (v) assert.ok(PLACES[place].variants?.[v], n);
  }
});

test('grids decode and compose to sane light', async () => {
  for (const n of BAKED.filter((_, i) => i % 4 === 0)) {
    const G = await read(n), C = compose(G, light(G));
    assert.ok(C.E.every(v => Number.isFinite(v) && v >= 0), n);
    assert.ok(C.mean > 0.05 && C.mean < 3, `${n}: mean ${C.mean}`);
    if (G.head.indoor) {
      assert.ok(C.level > 0.72 * TUNE.level * (1 - TUNE.trim) - 0.05 && C.level < 0.72 * TUNE.level + 0.05, `${n}: room level ${C.level}`);
      assert.ok(compose(G, light(G, 2)).level > C.level * 1.8, `${n} follows the ambient level`);
    } else assert.ok(C.level > 0.2 && C.level < 2, `${n}: outdoor level ${C.level}`);
    const pk = packGrid(G, C); assert.equal(pk.bytes.length, G.N * 12);
    assert.equal(cellAt(G.head, G.head.lo), 0);
  }
});

test('lamps are matched by position', () => {
  const head = { lamps: [[0, 3, 0, 2, 10], [5, 3, 0, 1, 10]] };
  const r = matchLamps(head, [{ p: [0.1, 3, 0], c: [1, 1, 1], k: 10, fixed: true, bake: true, on: true }, { p: [9, 3, 9], c: [1, 1, 1], k: 10, fixed: true, bake: true, on: true }]);
  assert.equal(Math.floor(r.tags.get(0)), 3); assert.equal(r.tags.has(1), false); assert.ok(Math.abs(r.gain - 0.5) < 0.01);
});

test('baked light keeps the level of the live light', async () => {
  const n = BAKED.find(k => k.startsWith('villa.')) || BAKED[0], G = await read(n), H = G.head;
  const place = { x0: H.lo[0], z0: H.lo[2], x1: H.lo[0] + H.size[0], z1: H.lo[2] + H.size[2], floor: H.lo[1], ceil: H.lo[1] + H.size[1], albedo: [0.5, 0.5, 0.5] };
  const lamps = H.lamps.map(l => ({ p: l.slice(0, 3), c: [l[4], l[4], l[4]], r: 10, d: null }));
  const live = liveLight({ def: PLACES[n.split('.')[0]], place, indoor: H.indoor, lamps, extra: [], budget: 14, ground: [0.3, 0.3, 0.3] });
  const L = light(G), ref = reference(G, live, L.amb);
  assert.ok(ref.E[1] > 0.3 && ref.E[1] < 5, `reference ${ref.E}`);
  const C = compose(G, { ...L, ref });
  if (H.indoor) assert.ok(C.level / ref.E[1] < TUNE.level + 0.08 && C.level / ref.E[1] > TUNE.level * (1 - TUNE.trim) - 0.08);
});

test('the layout fingerprint follows collision changes', () => {
  const a = { solids: [{ box: [0, 1, 0, 4, 2, 0.2] }] }, b = { solids: [{ box: [1, 1, 0, 4, 2, 0.2] }] };
  assert.equal(layout(a), layout(structuredClone(a))); assert.notEqual(layout(a), layout(b));
});
