import test from 'node:test';
import assert from 'node:assert/strict';
import { allowance, plan, crowd, shadowProxy } from '../../../games/the-matrix/acts/rescue/view/budget.js';
import { THREE, batch } from '../../../games/the-matrix/acts/rescue/view/kit.js';
import { TUNE } from '../../../games/the-matrix/acts/rescue/tuning.js';
import { load } from '../cast/harness.mjs';

const A = allowance({ detail: 2 });
const who = (o = {}) => ({ hero: false, alive: true, dist: 5, seen: true, floor: 1, was: 0, age: 0, ...o });

test('high tiers keep every detail', () => {
  assert.equal(allowance({ detail: 3 }), null);
  assert.ok(allowance({ detail: 1 }).bodies < A.bodies);
});

test('a crowded fight spends detail on the nearest few', () => {
  const hero = who({ hero: true, lead: true, floor: 0, dist: 3.5 });
  const foes = [3, 4, 5, 6, 15].map(dist => who({ dist }));
  const dead = Array.from({ length: 12 }, (_, i) => who({ alive: false, age: 10, dist: 4 + i }));
  plan([hero, ...foes, ...dead], A, false);
  assert.equal(hero.lod, 1);
  assert.equal(foes.filter(f => f.lod === 1).length, TUNE.crowdNearCount);
  assert.equal(foes[0].lod, 1); assert.equal(foes[4].lod, 2);
  assert.ok(foes.every(f => f.show), 'nobody still fighting is hidden');
  assert.equal(dead.filter(d => d.show).length, TUNE.crowdBodies);
  assert.ok(dead[0].show && !dead[11].show);
  assert.ok(dead.every(d => !d.cast && !d.mirror && d.lod === 2));
  assert.ok(hero.cast && hero.mirror);
});

test('close-ups and cutscenes keep full detail, and a falling body is never hidden', () => {
  const hero = who({ hero: true, floor: 0, dist: 4 });
  plan([hero], A, true); assert.equal(hero.lod, null); assert.ok(hero.gun);
  const near = who({ hero: true, floor: 0, dist: 1.5 });
  plan([near], A, false); assert.equal(near.lod, null);
  const dead = Array.from({ length: 10 }, () => who({ alive: false, age: 0.2, dist: 30 }));
  plan(dead, A, false); assert.ok(dead.every(d => d.show));
  const hidden = who({ alive: false, age: 9, dist: 2, seen: false }), shown = Array.from({ length: A.bodies }, () => who({ alive: false, age: 9, dist: 12 }));
  plan([hidden, ...shown], A, false); assert.ok(!hidden.show, 'bodies in view win over nearer ones behind the camera');
});

test('the mirrored pass draws less and puts everything back', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1.7, 0.1, 100), mirror = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.6, 4); camera.lookAt(0, 1, 0); camera.updateMatrixWorld(); mirror.position.set(0, -1.6, 4);
  const root = new THREE.Group(), junk = new THREE.Mesh(); root.add(junk); scene.add(root);
  const fine = new THREE.Uint16BufferAttribute([0, 1, 2, 0, 2, 1], 1), low = new THREE.Uint16BufferAttribute([0, 1, 2], 1);
  const geo = new THREE.BufferGeometry().setIndex(fine), wear = new THREE.Mesh(geo), eyes = new THREE.Mesh();
  wear.name = 'wear'; wear.castShadow = true; eyes.name = 'eyes';
  const fig = { root: new THREE.Group(), meshes: [wear, eyes], lods: [{ geo, idx: [fine, fine, low] }], fixedLod: null, minLod: 0, setLod(n) { this.fixedLod = n; } };
  fig.root.add(wear, eyes); scene.add(fig.root);
  const a = { alive: true, visible: true, team: 'hero', data: {} };
  const g = { player: a, cam: { cuts: 0 }, combat: { enc: {} } };
  const V = { R: { q: { detail: 2 }, scene, camera }, figs: new Map([[a, { fig, held: {} }]]), g };
  const C = crowd(V, root, { hide: [junk] });
  C.update(0.1, g);
  assert.equal(fig.fixedLod, 1);
  scene.onBeforeRender(null, scene, camera); assert.ok(junk.visible);
  scene.onBeforeRender(null, scene, mirror);
  assert.ok(!junk.visible && !eyes.visible && wear.visible); assert.equal(geo.index, low);
  scene.onAfterRender(null, scene, mirror);
  assert.ok(junk.visible && eyes.visible); assert.equal(geo.index, fine);
  wear.onBeforeShadow(); assert.equal(geo.index, low); wear.onAfterShadow(); assert.equal(geo.index, fine);
  C.dispose(); scene.onBeforeRender(null, scene, mirror); assert.ok(junk.visible);
});

// One hero in a fight, four metres off, with a mirrored camera below the floor.
function stage(fig) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1.7, 0.1, 100), mirror = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.6, 4); camera.lookAt(0, 1, 0); camera.updateMatrixWorld(); mirror.position.set(0, -1.6, 4);
  const root = new THREE.Group(); scene.add(root, fig.root);
  const a = { alive: true, visible: true, team: 'hero', data: {} };
  const g = { player: a, cam: { cuts: 0 }, combat: { enc: {} } };
  const C = crowd({ R: { q: { detail: 2 }, scene, camera }, figs: new Map([[a, { fig, held: {} }]]), g }, root);
  C.update(0.1, g);
  const mirrored = fn => { scene.onBeforeRender(null, scene, mirror); try { fn(); } finally { scene.onAfterRender(null, scene, mirror); } };
  const shadowed = (m, fn) => { m.onBeforeShadow(null, m, camera, camera, m.geometry, null, null); try { fn(); } finally { m.onAfterShadow(null, m, camera, camera, m.geometry, null, null); } };
  return { C, mirrored, shadowed };
}
// The indices three.js would draw.
const drawn = geo => { const { start, count } = geo.drawRange; return Array.from(geo.index.array.subarray(start, Math.min(geo.index.count, start + count))); };

test('packed levels of detail switch by draw range, and the cast still sees its shadow draws', () => {
  const all = Uint16Array.from([0, 1, 2, 2, 1, 0, 1, 2, 0, 3, 4, 5, 5, 4, 3, 6, 7, 8]);
  const range = [[0, 9], [9, 6], [15, 3]], index = new THREE.BufferAttribute(all, 1);
  const L = { index, range, idx: range.map(([s, n]) => new THREE.BufferAttribute(all.subarray(s, s + n), 1)) };
  const part = () => { const geo = new THREE.BufferGeometry().setIndex(index); geo.setDrawRange(0, 9); return { geo, idx: L.idx, L }; };
  const head = part(), body = part(), wear = new THREE.Mesh(body.geo), face = new THREE.Mesh(head.geo);
  wear.name = 'wear'; face.name = 'head'; wear.castShadow = face.castShadow = true;
  const seen = [], noop = () => {};
  wear.onBeforeShadow = function (...x) { seen.push(x); wear.onBeforeShadow = noop; };   // as the cast does on its first draw
  let afters = 0; face.onAfterShadow = () => { afters++; };
  const fig = { root: new THREE.Group(), meshes: [wear, face], headPart: head, lods: [body], fixedLod: null, minLod: 0,
    setLod(n) { this.fixedLod = n; for (const p of [head, body]) p.geo.setDrawRange(...range[n ?? 0]); } };
  fig.root.add(wear, face);
  const { C, mirrored, shadowed } = stage(fig);
  const mid = [3, 4, 5, 5, 4, 3], low = [6, 7, 8];
  assert.deepEqual(drawn(body.geo), mid);
  mirrored(() => { for (const p of [head, body]) { assert.equal(p.geo.index, index); assert.deepEqual(drawn(p.geo), low); } });
  for (let i = 0; i < 2; i++) for (const m of [wear, face]) {
    shadowed(m, () => { assert.equal(m.geometry.index, index); assert.deepEqual(drawn(m.geometry), low); });
    assert.deepEqual(drawn(m.geometry), mid);
  }
  assert.equal(seen.length, 1); assert.equal(seen[0][4], body.geo); assert.equal(afters, 2);
  C.dispose(); assert.equal(wear.onBeforeShadow, noop);
});

test('a real figure keeps its shadow and reflection at every level of detail', async () => {
  const cast = await load(2);
  await cast.preload?.(['neo:coat']);
  const fig = cast.create('neo:coat', { hero: true });
  const { C, mirrored, shadowed } = stage(fig);
  assert.equal(fig.lod, 1);
  const parts = [fig.headPart, ...fig.lods].filter(p => p?.idx?.length);
  assert.ok(parts.length >= 2);
  for (const p of parts) {
    const m = fig.meshes.find(o => o.geometry === p.geo), was = drawn(p.geo), low = Array.from(p.idx[p.idx.length - 1].array);
    assert.ok(low.length > 0);
    mirrored(() => assert.deepEqual(drawn(p.geo), low, `${m.name} in the mirror`));
    assert.deepEqual(drawn(p.geo), was);
    for (let i = 0; i < 2; i++) shadowed(m, () => assert.deepEqual(drawn(p.geo), low, `${m.name} shadow`));
    assert.deepEqual(drawn(p.geo), was);
    const shared = p.geo.userData.part;
    if (shared && p.L) assert.ok(shared.drawn?.includes(p.geo), `${m.name}: the cast recorded the draw`);
  }
  C.dispose(); fig.dispose(); cast.dispose?.();
});

test('shadow proxies and lighter twins', () => {
  const box = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)); m.castShadow = true; return m; };
  const a = box(), b = box(); b.position.z = -20;
  const p = shadowProxy([{ obj: a }, { obj: b }], (x, y, z) => z > -5);
  assert.equal(p.geometry.attributes.position.count, 36); assert.ok(!a.castShadow && !b.castShadow && p.castShadow);
  const B = batch({ s: box() }, [{ pos: [0, 0, 0] }, { pos: [3, 0, 0] }], { coarse: { s: box() }, mirror: true });
  const [fine, twin, ghost] = B.group.children;
  B.set(0, 's'); B.set(1, 's'); B.far(1, true);
  assert.deepEqual([fine, twin, ghost].map(o => o.children[0].count), [1, 1, 2]);
  B.mirror(true); assert.ok(!fine.visible && !twin.visible && ghost.visible);
  B.mirror(false); assert.ok(fine.visible && twin.visible && !ghost.visible);
});
