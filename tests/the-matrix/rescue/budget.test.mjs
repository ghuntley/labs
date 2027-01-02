import test from 'node:test';
import assert from 'node:assert/strict';
import { allowance, plan, crowd, shadowProxy } from '../../../games/the-matrix/acts/rescue/view/budget.js';
import { THREE, batch } from '../../../games/the-matrix/acts/rescue/view/kit.js';
import { TUNE } from '../../../games/the-matrix/acts/rescue/tuning.js';
import { load } from '../cast/harness.mjs';
import { createFigures } from '../../../games/the-matrix/gfx/figures.js';
import { findOptedOut } from '../../../games/the-matrix/gfx/reflect.js';
import { qualityFor } from '../../../games/the-matrix/gfx/tiers.js';

const A = allowance({ detail: 2 });
const who = (o = {}) => ({ hero: false, alive: true, dist: 5, seen: true, floor: 1, was: 0, age: 0, ...o });

test('ultra keeps every detail and high is generous', () => {
  assert.equal(allowance({ detail: 4 }), null);
  const H = allowance({ detail: 3 }), hero = who({ hero: true, lead: true, floor: 0, dist: 6 }), near = who({ floor: 0, dist: 3 }), mid = who({ floor: 0, dist: 12 });
  plan([hero, near, mid], H, false);
  assert.equal(hero.lod, null); assert.equal(near.lod, null); assert.equal(mid.lod, 1); assert.ok(mid.gun && H.bodies > A.bodies);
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

// A hero and a foe in a fight, with a mirrored camera below the floor and the renderer's own figure handling.
function stage(fig, o = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1.7, 0.1, 100), mirror = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.6, 4); camera.lookAt(0, 1, 0); camera.updateMatrixWorld(); mirror.position.set(0, -1.6, 4); mirror.updateMatrixWorld();
  const root = new THREE.Group(), junk = new THREE.Mesh(); root.add(junk); scene.add(root, fig.root);
  const fx = new THREE.Group(), debris = new THREE.Group(), sprites = new THREE.Group(); fx.name = 'fx'; debris.name = 'debris'; sprites.name = 'sprites'; fx.add(debris, sprites); scene.add(fx);
  const a = { alive: true, visible: true, team: o.team || 'hero', data: {} };
  const g = { player: o.team ? null : a, cam: { cuts: 0 }, combat: { enc: {} } };
  const R = { q: qualityFor('medium'), scene, camera, debug: {} }, figs = new Map([[a, { fig, held: {} }]]);
  let around = null, swaps = 0;
  const F = createFigures(R, fn => { around = fn; });
  const C = crowd({ R, figs, g }, root, { hide: [junk], mirror: on => { swaps += on ? 1 : -1; } });
  C.update(0.1, g);
  // Indices one pass draws of each mesh.
  const drawn = shadow => {
    const out = new Map();
    scene.traverseVisible(m => {
      if (!m.isMesh || (shadow && !m.castShadow)) return;
      const next = (c, s, geo) => out.set(m, Math.min(geo.drawRange.count, geo.index ? geo.index.count - geo.drawRange.start : 0));
      if (shadow) m.onBeforeShadow(null, m, camera, camera, m.geometry, null, null);
      if (around) around(next, null, camera, scene, m.geometry, m.material, m, null); else next(camera, scene, m.geometry);
      if (shadow) m.onAfterShadow(null, m, camera, camera, m.geometry, null, null);
    });
    return out;
  };
  const shadowed = () => { F.update(figs, g, camera, false); F.shadow({ texel: 0.08, light: new THREE.DirectionalLight(), rect: [0, 0, 1024] }); const d = drawn(true); F.end(); return d; };
  const mirrored = () => {
    const out = findOptedOut(scene); for (const x of out) x.visible = false;
    F.update(figs, g, camera, false); F.mirror(mirror, false);
    scene.onBeforeRender(null, scene, mirror); assert.equal(swaps, 1);
    const d = drawn(false);
    scene.onAfterRender(null, scene, mirror); assert.equal(swaps, 0);
    F.end(); for (const x of out) x.visible = true;
    return d;
  };
  return { C, F, scene, root, junk, debris, sprites, camera, mirror, drawn, shadowed, mirrored };
}
const stand = () => {
  const wear = new THREE.Mesh(), fig = { root: new THREE.Group(), meshes: [wear], lods: [], fixedLod: null, minLod: 0, setLod(n) { this.fixedLod = n; } };
  wear.name = 'wear'; wear.castShadow = true; fig.root.add(wear); return fig;
};

test('the floor leaves out what need not be mirrored, and shared things get their reflection back', () => {
  const s = stage(stand());
  assert.deepEqual(new Set(findOptedOut(s.scene)), new Set([s.junk, s.debris]));
  s.mirrored();
  s.root.removeFromParent();
  assert.deepEqual(findOptedOut(s.scene), [], 'leaving the set lifts the flags');
  s.C.dispose();
  const far = stand(); far.root.position.z = -40;
  const t = stage(far, { team: 'foe' });
  assert.ok(findOptedOut(t.scene).includes(far.root), 'distant figures are not mirrored');
  t.C.dispose();
  assert.deepEqual(far.root.userData, {}); assert.deepEqual(findOptedOut(t.scene), [t.junk]);
  t.scene.onBeforeRender(null, t.scene, t.mirror);
});

test('a real figure casts and reflects more coarsely through the renderer, with its casters chosen here', async () => {
  const cast = await load(2);
  await cast.preload?.(['neo:coat']);
  const fig = cast.create('neo:coat', { hero: true });
  const s = stage(fig);
  assert.equal(fig.lod, 1);
  const parts = [fig.headPart, ...fig.lods].filter(p => p?.idx?.length);
  assert.ok(parts.length >= 2);
  const main = s.drawn(false), shade = s.shadowed(), refl = s.mirrored();
  assert.ok(s.F.info.managed, 'the renderer leaves the choice of casters to the set');
  for (const p of parts) {
    const m = fig.meshes.find(o => o.geometry === p.geo), low = p.idx[p.idx.length - 1].count;
    assert.ok(low > 0 && main.get(m) > low);
    if (m.castShadow) assert.equal(shade.get(m), low, `${m.name} shadow`);
    assert.ok(refl.get(m) > 0 && refl.get(m) <= main.get(m), `${m.name} in the mirror`);
    const shared = p.geo.userData.part;
    if (shared && p.L && m.castShadow) assert.ok(shared.drawn?.includes(p.geo), `${m.name}: the cast recorded the draw`);
  }
  assert.deepEqual(s.drawn(false), main, 'the main view is untouched');
  s.C.dispose(); fig.dispose(); cast.dispose?.();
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
