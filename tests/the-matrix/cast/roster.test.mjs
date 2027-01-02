import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CAST } from '../../../games/the-matrix/core/vocab.js';
import { ROSTER, resolve } from '../../../games/the-matrix/cast/roster.js';
import { MATERIALS, FABRICS } from '../../../games/the-matrix/cast/materials.js';
import { rng } from '../../../games/the-matrix/cast/figure.js';
import { load, GAME } from './harness.mjs';

const has = p => existsSync(join(GAME, 'assets/cast', p));

test('every cast id and costume has its own recipe built from real parts', async () => {
  const cast = await load(1), { K, W } = cast, errs = new Set();
  for (const [id, def] of Object.entries(CAST)) {
    assert.ok(ROSTER[id], `no recipe for ${id}`);
    for (const c of def[3]) assert.ok(ROSTER[id].wear[c], `no costume ${id}:${c}`);
  }
  for (const [id, R] of Object.entries(ROSTER)) for (const c of Object.keys(R.wear)) for (let s = 1; s <= (R.vary ? 60 : 1); s++) {
    const r = resolve(id, c, CAST[id], s, rng(s * 31 + 17)), tag = `${id}:${c}`;
    if (!K.bodies[r.body]) errs.add(`${tag} body ${r.body}`);
    if (!K.heads[r.head]) errs.add(`${tag} head ${r.head}`);
    if (!K.skins[r.skin.tex] || !has(`skin/${r.skin.tex}.webp`)) errs.add(`${tag} skin ${r.skin.tex}`);
    if (!r.wear?.length) errs.add(`${tag} wears nothing`);
    for (const w of r.wear) {
      if (!W.has(w.g)) errs.add(`${tag} garment ${w.g}`);
      for (const m of w.m || []) { const t = typeof m === 'string' ? m.split(':')[0] : m.t; if (!MATERIALS[t]) errs.add(`${tag} material ${t}`); }
    }
    for (const h of [].concat(r.hair || [], r.beard || [])) if (!W.has(h)) errs.add(`${tag} hair ${h}`);
  }
  for (const it of Object.values(W.items)) for (const p of [it.raw.map, it.raw.tex]) if (p && !has(p)) errs.add(`missing ${p}`);
  for (const f in FABRICS) if (!has(`fabric/${f}.webp`)) errs.add(`missing fabric ${f}`);
  assert.deepEqual([...errs], []);
  cast.dispose();
});

test('glasses can be put on at runtime', async () => {
  const cast = await load(2), f = cast.create('civilian:old', { seed: 2 });
  assert.ok(!f.meshes.some(m => m.userData.glasses && m.visible));
  f.setGlasses(true);
  assert.ok(f.meshes.some(m => m.userData.glasses && m.visible));
  f.setGlasses(false);
  assert.ok(!f.meshes.some(m => m.userData.glasses && m.visible));
  f.dispose(); cast.dispose();
});

test('held props keep the hooks the animator uses', async () => {
  const cast = await load(2), f = cast.create('neo:casual');
  for (const id of ['glass_drink', 'mug', 'bottle']) {
    const p = cast.prop(id); f.attach('handR', p);
    assert.equal(p.userData.hold, 'upright'); assert.ok(p.userData.inner.quaternion);
    assert.equal(typeof f.held.find(h => h.obj === p)?.up, 'function');
    p.removeFromParent(); f.update(1 / 30, { dist: 1 });
  }
  const p = cast.prop('handset'); f.attach('handR', p);
  assert.equal(p.userData.hold, 'fist');
  for (let i = 0; i < 90; i++) f.update(1 / 30, { dist: 1 });
  // the cord hangs down whichever way the receiver points
  const cord = p.userData.cord.mesh; f.root.updateMatrixWorld(true); const a = cord.geometry.attributes.position, v = i => f.root.position.clone().fromBufferAttribute(a, i).applyMatrix4(cord.matrixWorld);
  assert.ok(v(0).y - v(a.count - 1).y > 0.3);
  f.dispose(); cast.dispose();
});
