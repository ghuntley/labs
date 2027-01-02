import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from '../../games/stormlight/js/three.js';
import { parsePack } from '../../games/stormlight/js/assets.js';
import { BEASTS, beastGeometry } from '../../games/stormlight/js/beasts.js';
import { Rig } from '../../games/stormlight/js/beast-motion.js';

const dir = new URL('../../games/stormlight/assets/beasts/', import.meta.url);
const load = n => { const b = readFileSync(new URL(n + '.slk', dir)); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const rig = (P, s = 1) => { const bones = P.bones.map(() => new THREE.Bone()); return { R: new Rig(P, bones, s), bones, root: new THREE.Group() }; };

test('every creature unpacks to a sound skinned mesh', async () => {
  for (const n of BEASTS) {
    const P = await load(n); for (const s of 'cno') assert.ok(existsSync(new URL(`${n}_${s}.webp`, dir)), n + s);
    const hi = beastGeometry(P), lo = beastGeometry(P, true), nv = hi.attributes.position.count;
    assert.ok(lo.index.count < hi.index.count && lo.index.count > 0, n);
    assert.ok(hi.index.array.every(i => i < nv) && lo.index.array.every(i => i < nv), n);
    assert.ok(hi.attributes.skinIndex.array.every(i => i < P.bones.length), n);
    assert.ok(hi.attributes.tangent.array.every(Number.isFinite), n);
    P.bones.forEach((b, i) => assert.ok(b[1] < i, b[0]));
  }
});

test('creatures walk, strike and fall without breaking', async () => {
  for (const n of BEASTS) {
    const { R, bones, root } = rig(await load(n), 0.8); let t = 0, peak = 0;
    for (let i = 0; i < 300; i++) {
      const dt = 1 / 30, v = i < 90 ? 3 : 0; t += dt; root.position.z += v * dt; if (i > 60 && i < 80) root.rotation.y += 0.05;
      R.update(dt, t, v, i > 110 && i < 150 ? 1 : 0, i > 200, root);
      if (i === 149) assert.ok(R.W > 0.9, n + ' winds up'); if (i >= 150) peak = Math.max(peak, R.hit);
    }
    assert.ok(peak > 0.8, n + ' strikes'); assert.equal(R.die, 1);
    for (const b of bones) { assert.ok(b.position.toArray().every(Number.isFinite), n); assert.ok(Math.abs(b.quaternion.length() - 1) < 1e-3, n); }
  }
});

test('a planted foot stays where it was put', async () => {
  const { R, root } = rig(await load('chasmfiend')); const world = l => root.localToWorld(l.foot.clone()); let held = 0;
  for (let i = 0; i < 120; i++) {
    const before = R.legs.map(l => [l.sw, world(l)]); root.position.z += 3 / 30; root.updateMatrixWorld(); R.update(1 / 30, i / 30, 3, 0, false, root);
    if (i > 10) R.legs.forEach((l, k) => { if (before[k][0] < 0 && l.sw < 0) { assert.ok(world(l).distanceTo(before[k][1]) < 1e-6); held++; } });
  }
  assert.ok(held > 300 && R.legs.some(l => l.sw >= 0));
});
