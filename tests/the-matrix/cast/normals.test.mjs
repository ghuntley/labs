// A zero or non-finite normal becomes NaN in the shader and blooms across the frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAST, HAND_PROPS } from '../../../games/the-matrix/core/vocab.js';
import { load } from './harness.mjs';

const checked = new WeakSet();

/** Count vertices referenced by `index` whose vec3 attribute is not a finite unit vector. */
function bad(attr, index) {
  const seen = new Uint8Array(attr.count); let n = 0;
  const count = index ? index.length : attr.count;
  for (let i = 0; i < count; i++) {
    const v = index ? index[i] : i; if (seen[v]) continue; seen[v] = 1;
    const l = Math.hypot(attr.getX(v), attr.getY(v), attr.getZ(v));
    if (!(l > 0.9 && l < 1.1)) n++;
  }
  return n;
}
function finite(attr) { const a = attr.array; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true; }

function check(root, what) {
  const out = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry, idx = g.index ? g.index.array : null, tag = `${what} ${o.name}`;
    if (idx && checked.has(idx)) return;
    assert.ok(g.attributes.normal, `${tag}: has normals`);
    for (const k of ['normal', 'aTan']) if (g.attributes[k]) { const n = bad(g.attributes[k], idx); if (n) out.push(`${tag}: ${n} invalid ${k}`); }
    if (!finite(g.attributes.position)) out.push(`${tag}: non-finite position`);
    const w = g.attributes.skinWeight;
    if (w && idx) { let z = 0; for (const v of new Set(idx)) if (w.getX(v) + w.getY(v) + w.getZ(v) + w.getW(v) < 0.9) z++; if (z) out.push(`${tag}: ${z} unweighted vertices`); }
    if (idx && !/^(head|mouth)$/.test(o.name)) checked.add(idx);
  });
  return out;
}

test('every vertex drawn at any LOD has a valid normal', async () => {
  const cast = await load(3), errs = [], done = new Set();
  for (const [id, def] of Object.entries(CAST)) for (const c of def[3]) {
    const f = cast.create(`${id}:${c}`, { seed: 3, hero: true });
    if (done.has(f.asm.key)) { f.dispose(); continue; }
    done.add(f.asm.key);
    for (const lod of [0, 1, 2, 1, 0]) {
      f.setLod(lod); f.setFace({ smile: 0.5 + lod * 0.2, blink: 0.3 }); f.setMouth(0.6, 'A');
      f.update(1 / 30, { dist: 1 }); f.update(1 / 30, { dist: 1 });
      errs.push(...check(f.root, `${id}:${c} lod${lod}`));
    }
    f.dispose();
  }
  assert.deepEqual(errs, []);
  cast.dispose();
});

test('lower tiers build valid normals', async () => {
  const errs = [];
  for (const d of [0, 1, 2]) {
    const cast = await load(d);
    for (const id of ['neo', 'trinity', 'morpheus', 'smith', 'civilian']) {
      const f = cast.create(id, { seed: 1 }); f.update(1 / 30, { dist: 30 });
      errs.push(...check(f.root, `${id} detail${d}`)); f.dispose();
    }
    cast.dispose();
  }
  assert.deepEqual(errs, []);
});

test('props and crowds have valid normals', async () => {
  const cast = await load(3), errs = [];
  for (const p of HAND_PROPS) { const o = cast.prop(p); assert.ok(o, p); errs.push(...check(o, p)); }
  for (const kind of ['city', 'business', 'market', 'club']) { const c = cast.crowd(40, { kind }); errs.push(...check(c.object, 'crowd ' + kind)); c.dispose(); }
  assert.deepEqual(errs, []);
});
