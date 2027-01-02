// node --test tests/shrek-2/folk/folk.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as THREE from '../../../games/shrek-2/vendor/three.module.min.js';
import { CHARACTERS, FACES, BODY_FX, who } from '../../../games/shrek-2/core/ids.js';
import { RIGS, SOCKETS, required } from '../../../games/shrek-2/core/rig.js';
import { createFolk, variantsOf, defOf } from '../../../games/shrek-2/folk/index.js';
import { RECIPES } from '../../../games/shrek-2/folk/recipes.js';
import { PARTS } from '../../../games/shrek-2/folk/looks.js';
import { MOODS, CROWD_KINDS, moodIndex } from '../../../games/shrek-2/folk/crowd.js';
import { readPack } from '../../../games/shrek-2/folk/runtime/pack.js';

const GAME = resolve(import.meta.dirname, '../../../games/shrek-2'), DIR = join(GAME, 'assets/folk');
const buf = p => { const b = readFileSync(join(GAME, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const R = { q: { level: 3 }, settings: {}, assets: { buffer: async p => buf(p), texture: async p => { assert.ok(existsSync(join(GAME, p)), p); return new THREE.Texture(); }, url: p => 'file://' + join(GAME, p) } };
const warnings = []; console.warn = (...a) => { if (a[0] !== 'folk detail') warnings.push(a.map(String).join(' ')); };
const folk = await createFolk(R);
const refs = folk.looks();
await folk.preload(refs);
const packs = {};
for (const f of readdirSync(DIR)) if (f.endsWith('.glb')) packs[f.slice(0, -4)] = await readPack(buf('assets/folk/' + f));
const finite = v => Number.isFinite(v.x + v.y + v.z);
const all = Object.entries(CHARACTERS).filter(([, c]) => c.owner === 'folk').flatMap(([id, c]) => c.looks.map(l => `${id}:${l}`));

test('every folk look is covered', () => {
  assert.deepEqual(all.filter(r => !refs.includes(r)), []);
});

test('assets fit the budget and nothing failed to load', () => {
  const size = readdirSync(DIR).reduce((s, f) => s + statSync(join(DIR, f)).size, 0);
  assert.ok(size < 12 * 2 ** 20, `${(size / 2 ** 20).toFixed(1)} MB`);
  assert.deepEqual(warnings, []);
  assert.deepEqual(Object.keys(RECIPES).sort(), [...refs].sort());
  const used = new Set(refs.flatMap(r => variantsOf(r).flat().map(p => p.split('/')[0])));
  for (const p in packs) assert.ok(used.has(p), `unused pack ${p}`);
});

test('every pack holds sound geometry', () => {
  for (const pk in packs) for (const P of Object.values(packs[pk].parts)) {
    for (let i = 0; i < P.n; i++) {
      const s = P.weights[i * 4] + P.weights[i * 4 + 1] + P.weights[i * 4 + 2] + P.weights[i * 4 + 3]; if (Math.abs(s - 255) > 2) assert.fail(`${pk}/${P.name} weights sum ${s}`);
      if (P.dye && (P.dye[i * 4] > packs[pk].dyes.length || P.dye[i * 4 + 1] > packs[pk].dyes.length)) assert.fail('dye index');
    }
    for (const I of [P.index, ...P.lods]) { assert.ok(I.length <= P.index.length); if (I.some(i => i >= P.n)) assert.fail('index'); }
    for (const k in P.morphs || {}) assert.ok(P.morphs[k].idx.every(i => i < P.n));
  }
});

for (const ref of refs) test(ref, () => {
  const w = who(ref); assert.ok(w.known && w.def.owner === 'folk');
  variantsOf(ref).forEach((v, vi) => {
    for (const p of v) assert.ok(PARTS[p], `missing ${p}`);
    const [id, L] = defOf(ref, vi), names = new Set();
    assert.equal(L.height, w.height);
    for (const [n, p, ...xyz] of L.bones) {
      assert.ok(!p || names.has(p), `${n} after its parent`); assert.ok(!names.has(n), `twice ${n}`); names.add(n); assert.ok(xyz.every(Number.isFinite), n);
      if (n in RIGS.biped.parent) assert.equal(p, RIGS.biped.parent[n], `parent of ${n}`); else assert.ok(L.helpers[n], `${n} is a helper`);
    }
    for (const n of required('biped')) assert.ok(names.has(n), `bone ${n}`);
    for (const s in SOCKETS.biped) assert.ok(L.sockets[s] && names.has(L.sockets[s].bone), `socket ${s}`);
    for (const k of ['armDown', 'girth', 'armLen', 'legLen', 'hipY', 'faceSize']) assert.ok(L.body[k] !== undefined, `body.${k}`);
    let lo = 1e9, hi = -1e9; const morphs = new Set();
    for (const part of L.parts) {
      const [pk, pt] = part.split('/'), P = packs[pk]?.parts[pt]; assert.ok(P, part);
      for (const j of P.bones) assert.ok(names.has(j), `${part} joint ${j}`);
      for (let i = 1; i < P.pos.length; i += 3) { lo = Math.min(lo, P.pos[i] * L.k); hi = Math.max(hi, P.pos[i] * L.k); }
      for (const k in P.morphs || {}) morphs.add(k);
    }
    assert.ok(Math.abs(lo) < w.height * 0.04, `feet at ${lo}`);
    assert.ok(hi > w.height * (RECIPES[ref].top || 0.92), `top at ${hi}`);
    if (L.eyes) for (const k of ['jawOpen', 'blinkL', 'smileL', 'frownL', 'browUpL', 'wide', 'pucker']) assert.ok(morphs.has(k), `shape ${k}`);
    const st = folk.lib.stats()[id]; assert.ok(st, 'loaded');
    assert.ok(st.tris[0] > 1500 && st.tris[0] < 16000, `${st.tris[0]} triangles`);
    assert.ok(st.tris[1] < st.tris[0] * 0.75 && st.tris[2] < st.tris[0] * 0.4, `lods ${st.tris}`);
    assert.ok(st.draws <= 5, `${st.draws} draws`);
  });
});

test('figures run faces, effects and motion', () => {
  const cam = new THREE.PerspectiveCamera(40, 1.7, 0.1, 100); cam.position.set(0, 1.5, 4);
  for (const ref of refs) {
    const f = folk.create(ref, { seed: 2 });
    assert.ok(f.loaded, ref);
    for (const k of ['socket', 'attach', 'face', 'mouth', 'effect', 'update', 'reset', 'detail', 'dispose']) assert.equal(typeof f[k], 'function');
    f.root.updateMatrixWorld(true);
    for (const s in SOCKETS[f.rig]) { const p = f.socket(s).getWorldPosition(new THREE.Vector3()); assert.ok(finite(p) && p.y > 0 && p.y < f.height * 1.4, `${ref} ${s}`); }
    const ctx = { camera: cam, dist: f.height * 1.5, wind: 0.5 };
    FACES.forEach((e, i) => { f.face({ [e]: 1 }); f.mouth(0.7, 'AEIOUMF'[i % 7]); f.update(1 / 30, ctx); });
    for (const e of BODY_FX) { f.effect(e, 0.8); f.update(1 / 30, ctx); f.effect(e, 0); }
    for (let i = 0; i < 30; i++) { f.root.position.z += 0.2; f.root.rotation.y = i * 0.1; f.update(1 / 30, ctx); }
    f.root.position.x += 50; f.update(1 / 30, ctx); f.update(0, ctx); f.update(1.5, ctx); f.update(1 / 20, { camera: cam, dist: 80 });
    for (const b of Object.values(f.all)) assert.ok(finite(b.position) && Math.abs(b.quaternion.length() - 1) < 1e-3, `${ref} ${b.name}`);
    for (const m of f.meshes) if (m.userData.own) assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
    f.detail(0); assert.equal(f.lod, 2); f.detail(null); f.reset(); f.dispose();
  }
});

test('seeds vary a look and repeat exactly', () => {
  const mk = seed => { const f = folk.create('townsman:gala', { seed }); const r = JSON.stringify([f.variant, f.dye]); f.dispose(); return r; };
  assert.equal(mk(5), mk(5)); assert.equal(mk('peer-1'), mk('peer-1'));
  assert.ok(new Set([1, 2, 3, 4, 5, 6].map(mk)).size >= 5);
});

test('a look that was not preloaded still builds', async () => {
  const c2 = await createFolk(R); const f = c2.create(refs[0]); assert.ok(f.bones.hips); await c2.ready(); await null; assert.ok(f.loaded);
  f.dispose(); c2.trim(); c2.trim(); c2.trim(); assert.deepEqual(c2.lib.stats(), {});
});

test('crowds fill their area, move and change mood', () => {
  for (const k of ['town', 'gala', 'elves', 'mob', 'guards', 'tavern']) assert.ok(CROWD_KINDS.includes(k));
  MOODS.forEach((m, i) => assert.equal(moodIndex(m), i));
  const m = new THREE.Matrix4(), p = new THREE.Vector3();
  const spots = c => c.object.children.flatMap(o => Array.from({ length: o.count }, (_, i) => { o.getMatrixAt(i, m); return p.setFromMatrixPosition(m).toArray(); }));
  for (const kind of CROWD_KINDS) {
    const c = folk.crowd(40, { kind, area: [10, -4, 20, 0], y: 2, face: [0, 0, 0] });
    assert.equal(c.count, 40); assert.ok(c.object.isObject3D);
    const s0 = spots(c); assert.equal(s0.length, 40);
    for (const [x, y, z] of s0) assert.ok(x >= 10 && x <= 20 && z >= -4 && z <= 0 && y === 2);
    for (const mood of MOODS) { c.mood(mood); assert.equal(c.moodName, mood); for (let i = 0; i < 20; i++) c.update(1 / 30); }
    const s1 = spots(c); assert.ok(s1.every(v => v.every(Number.isFinite))); assert.notDeepEqual(s0, s1);
    c.set(0, [1, 2, 3], 1); assert.deepEqual(spots(c)[0], [1, 2, 3]); c.set(999, [0, 0, 0]);
    c.dispose(); c.update(0.1);
  }
  for (const [n, o] of [[0, {}], [1, undefined], [160, { kind: 'nope', mood: 'nope', face: 1.2 }]]) { const c = folk.crowd(n, o); c.mood(undefined); c.update(0.1); c.dispose(); }
});
