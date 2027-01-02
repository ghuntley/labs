import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpack } from '../../../games/trainspotting/js/gfx/assets.js';
import * as THREE from '../../../games/trainspotting/js/gfx/three.js';
import { Shape, PARTS } from '../../../games/trainspotting/js/cast/look/shape.js';

const A = new URL('../../../games/trainspotting/assets/cast/', import.meta.url);
const rig = JSON.parse(readFileSync(new URL('rig.json', A)));
const load = f => { const b = gunzipSync(readFileSync(new URL(f, A))); return unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

// A bare skeleton in the bind pose, wearing the solid parts of a model.
async function figure(id) {
  const d = await load(id + '.bin');
  const parts = d.parts.filter(p => d.v[p.k + '.p']).map(p => {
    const g = new THREE.BufferGeometry(), at = (n, a, k, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, k, norm));
    at('position', Float32Array.from(d.v[p.k + '.p'], v => v / 8000), 3); at('skinIndex', d.v[p.k + '.j'], 4); at('skinWeight', d.v[p.k + '.w'], 4, true);
    g.setIndex(new THREE.BufferAttribute(d.v[p.k + '.i'], 1)); return { g, kind: p.kind };
  });
  if (d.face) {
    const { readRig, readHead, plainHead } = await import('../../../games/trainspotting/js/cast/look/rig.js');
    const h = plainHead(readHead(readRig(await load('look/rig.bin')), await load(`look/${d.face}.bin`), d.v)), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(h.P, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(h.J, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(h.W, 4, true)); g.setIndex(new THREE.BufferAttribute(h.I, 1));
    parts.push({ g, kind: 'head' });
  }
  const root = new THREE.Group(), rest = d.joints.map(j => new THREE.Vector3(...j)), bones = rig.bones.map(n => Object.assign(new THREE.Bone(), { name: n }));
  bones.forEach((b, i) => { const p = rig.parent[i]; if (p < 0) { b.position.copy(rest[i]); root.add(b); } else { b.position.subVectors(rest[i], rest[p]); bones[p].add(b); } });
  const f = { asset: { d, parts }, bones, rest, root }; f.shape = new Shape(f); return f;
}

for (const id of ['renton', 'begbie', 'mum', 'cop']) test(`${id} has a surface to touch`, async () => {
  const f = await figure(id), S = f.shape, J = n => f.rest[rig.bones.indexOf(n)];
  for (const p of PARTS) {
    const r = S.at(p); assert.ok(r && Number.isFinite(r.point.x + r.point.y + r.point.z), p);
    assert.ok(Math.abs(r.normal.length() - 1) < 1e-3, p);
    const d = S.distance(r.point); assert.ok(Math.abs(d) < 0.09, `${p} lies ${d.toFixed(3)} from the surface`);
  }
  assert.ok(S.at('chest').point.z > J('chest').z + 0.05 && S.at('back').point.z < J('chest').z - 0.04);
  assert.ok(S.at('shoulderL').point.x > 0.05 && S.at('shoulderR').point.x < -0.05);
  assert.ok(S.at('shoulderL').point.y > J('upperArmL').y);
  assert.ok(S.at('head').point.y > f.asset.d.eye[1] + 0.06);
  assert.ok(S.distance(J('chest')) < -0.05, 'inside the trunk');
  assert.ok(Math.abs(S.distance(new THREE.Vector3(0, J('chest').y, 1)) - 0.85) < 0.15);
  assert.match(S.closest(new THREE.Vector3(0.35, J('upperArmL').y + 0.2, 0)).part, /ArmL$/);
  assert.ok(S.capsules.length >= 18 && S.capsules.every(c => c.r > 0.01 && c.r < 0.3), S.capsules.map(c => c.part + c.r.toFixed(2)).join());
  // it follows the body
  const was = S.at('chest').point; f.root.position.set(2, 0, 1); f.root.rotation.y = Math.PI / 2;
  const now = S.at('chest'); assert.ok(Math.abs(now.point.x - (2 + was.z)) < 1e-4 && now.normal.x > 0.99);
});
