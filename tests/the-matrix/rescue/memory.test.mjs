// Cached models, materials and textures of the rescue sets go away once a chapter or two has passed without them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Residency, followTrim } from '../../../games/the-matrix/acts/rescue/view/cache.js';
import * as K from '../../../games/the-matrix/acts/rescue/view/kit.js';

const { THREE } = K;

function fakeRenderer() {
  const store = new Map(), log = { loads: [], released: [], trims: 0 };
  const once = (k, make) => { if (!store.has(k)) { log.loads.push(k); store.set(k, Promise.resolve(make())); } return store.get(k); };
  const mesh = (name) => {
    const g = new THREE.BoxGeometry(); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(0.5), 3));
    const m = new THREE.MeshStandardMaterial({ name }); m.userData.vc = 1;
    const o = new THREE.Mesh(g, m); o.name = name; return o;
  };
  const parts = { lobby: ['tx_granite', 'pal_satin'], office: ['tx_carpet', 'pal_satin', 'lib_brick'] };
  const assets = {
    gltf: p => once('g:' + p, () => { const scene = new THREE.Group(); scene.add(...parts[p.split('/').pop().replace('.glb', '')].map(mesh)); return { scene, asset: { extras: { gammaColor: 1 } } }; }),
    texture: (p, o) => once(`t:${p}:${o.srgb ? 1 : 0}`, () => new THREE.Texture()),
    release: pre => { for (const k of [...store.keys()]) if (k.includes(pre)) { store.delete(k); log.released.push(k); } },
    trim: () => { log.trims++; },
  };
  const lib = new THREE.MeshStandardMaterial(); lib.userData.mx = {}; lib.disposed = false; lib.addEventListener('dispose', () => { lib.disposed = true; });
  return { R: { assets, q: { detail: 2, keep: 1 }, material: () => lib, cloneMaterial: m => m }, log, store, lib };
}

test('sets unused for a chapter give back their models, materials and textures', async () => {
  const { R, log, store, lib } = fakeRenderer();
  const lobby = await K.load(R, 'lobby'); await K.load(R, 'office');
  const before = K.residency();
  assert.equal(before.models, 2); assert.equal(before.materials, 4); assert.equal(before.textures, 8);
  const granite = lobby.parts.tx_granite.material, satin = lobby.parts.pal_satin.material;
  let freed = 0; granite.map.addEventListener('dispose', () => freed++);
  let kept = true; satin.addEventListener('dispose', () => { kept = false; });

  R.assets.trim(1);                       // next chapter: the last one's sets stay warm
  assert.equal(log.trims, 1); assert.deepEqual(K.residency(), before);
  await K.load(R, 'office');
  R.assets.trim(1);                       // the lobby has now sat out a whole chapter
  assert.deepEqual(K.residency(), { models: 1, materials: 3, textures: 5, other: 0 });
  assert.equal(freed, 1); assert.ok(kept, 'a material both sets share survives');
  assert.ok(log.released.includes('g:assets/rescue/lobby.glb') && log.released.some(k => k.includes('granite_c')));

  R.assets.trim(1); R.assets.trim(1);     // the act is over
  assert.deepEqual(K.residency(), { models: 0, materials: 0, textures: 0, other: 0 });
  assert.equal(store.size, 0); assert.equal(lib.disposed, false);

  // Coming back rebuilds everything, with vertex colours decoded once.
  const again = await K.load(R, 'lobby');
  assert.equal(again.parts.tx_granite.geometry.attributes.color.getX(0), 0.25);
  assert.ok(again.parts.tx_granite.material.map);
  R.assets.trim(0);
  assert.equal(K.residency().models, 0);
});

test('loads in flight survive a trim and failures are retried', async () => {
  const C = new Residency(); let done;
  const p = C.load('g:a', () => new Promise(r => { done = r; }));
  await null; C.trim(0); done(5);
  assert.equal(await p, 5); assert.equal(C.peek('g:a'), 5);
  await assert.rejects(C.load('g:b', () => { throw new Error('offline'); }));
  assert.equal(await C.load('g:b', () => 7), 7);
});

test('following the shared trim call is optional and stacks once', () => {
  assert.equal(followTrim({}, () => {}), false);
  assert.equal(followTrim(Object.freeze({ trim() {} }), () => {}), false);
  const seen = [], A = { trim(k) { seen.push('inner' + k); return k; } };
  followTrim(A, k => seen.push('a' + k)); followTrim(A, k => seen.push('b' + k));
  assert.equal(A.trim(2), 2); assert.deepEqual(seen, ['a2', 'b2', 'inner2']);
});

test('the public trim hook is used when the shell offers it', () => {
  const hooks = [], trim = k => hooks.forEach(f => f(k)), A = { trim, onTrim: f => hooks.push(f) }, seen = [];
  assert.equal(followTrim(A, k => seen.push(k)), true);
  assert.equal(A.trim, trim); A.trim(1); assert.deepEqual(seen, [1]);
});
