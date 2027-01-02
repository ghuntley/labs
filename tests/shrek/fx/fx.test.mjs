import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/shrek/vendor/three.module.min.js';
import { FX, EMITTERS, SURFACES } from '../../../games/shrek/engine/vocab.js';
import { World } from '../../../games/shrek/engine/world.js';
import { createFx, FX_NAMES, EMITTER_NAMES, TUNE } from '../../../games/shrek/fx/index.js';
import { SURF } from '../../../games/shrek/fx/bursts.js';
import { SPR } from '../../../games/shrek/fx/atlas.js';
import { CLOTHS } from '../../../games/shrek/fx/soft.js';
import { span } from '../../../games/shrek/fx/span.js';
import { sightClear } from '../../../games/shrek/fx/shared.js';
import { jetWidth } from '../../../games/shrek/fx/hero.js';
import { decalKind } from '../../../games/shrek/nature/decals.js';

async function rig(level = 3) {
  const lights = new Set(), decals = [];
  const camera = new THREE.PerspectiveCamera(50, 1.6, .1, 500); camera.position.set(0, 2, 8); camera.lookAt(0, 1, 0); camera.updateMatrixWorld();
  const R = {
    scene: new THREE.Scene(), camera, capture: true, settings: { flash: 1 }, time: 0, wind: new THREE.Vector2(1, .3),
    q: { level, particles: [.15, .4, .7, 1, 1.4][level], physics: [.15, .4, .7, 1, 1.4][level], cloth: level >= 2 },
    look: { key: .2, exposure: 1 }, lightDir: new THREE.Vector3(.3, .9, .2).normalize(),
    addLight(d) { const l = new THREE.PointLight(d.color, d.intensity, d.range); l.position.fromArray(d.pos); l.remove = () => lights.delete(l); lights.add(l); return l; },
    flash() {}, addHaze: () => () => {}, addShaft: () => ({ remove() {} }),
    material: (id, o = {}) => new THREE.MeshStandardMaterial({ vertexColors: !!o.vertexColors }), shade: m => m,
    nature: { waterAt: () => null, ripple() {}, decal(k) { assert.ok(decalKind(k), k); decals.push(k); const m = new THREE.Object3D(); m.userData.dispose = () => m.removeFromParent(); return m; } },
    g: { actors: new Map(), props: new Map() },
  };
  const fx = await createFx(R); fx.setWorld(new World({ floor: 0, surface: 'dirt' }), {});
  const run = s => { for (let t = 0; t < s; t += 1 / 30) { R.time += 1 / 30; fx.update(1 / 30, 1 / 30, camera); } };
  return { R, fx, run, lights, decals };
}
const sane = fx => { for (const p of fx.particles.list) { assert.ok(Number.isFinite(p.x + p.y + p.z + p.s0 + p.s1 + p.life + p.r + p.g + p.b + p.a), 'finite particle'); assert.ok(p.f !== undefined && p.life > 0, 'sprite'); } };
const finite = a => { for (const v of a) assert.ok(Number.isFinite(v)); };

test('every vocabulary id is provided', () => {
  for (const n of FX) assert.ok(FX_NAMES.includes(n), n);
  for (const n of EMITTERS) assert.ok(EMITTER_NAMES.includes(n), n);
  for (const s of SURFACES) { assert.ok(SURF[s], s); assert.ok(SPR[SURF[s].spr] !== undefined, s); }
});

for (const level of [0, 3]) {
  test(`bursts play and expire (level ${level})`, async () => {
    const { fx, run } = await rig(level);
    for (const n of FX_NAMES) {
      fx.spawn(n, { pos: [0, 1, 0] }); fx.spawn(n, { pos: [0, 0, 0], dir: [1, .2, 0], to: [3, 0, 0], from: [-5, 4, 0], color: 0x4080ff, surface: 'stone', scale: 1.5 });
      run(.07); assert.ok(fx.particles.list.length > 0, `${n} shows something`); run(.2); sane(fx);
      fx.clear();
    }
    for (const s of SURFACES) for (const n of ['step', 'land', 'dust', 'chips', 'debris']) fx.spawn(n, { pos: [0, 0, 0], surface: s });
    run(.1); sane(fx); run(14);
    assert.equal(fx.particles.list.length, 0); assert.equal(fx.physics.bodies.length, 0);
  });
  test(`emitters run and stop (level ${level})`, async () => {
    const { fx, run, lights } = await rig(level);
    for (const n of EMITTER_NAMES) {
      const h = fx.emit(n, { pos: [0, 1, 0], to: n === 'dragon_fire' ? [6, 0, 0] : undefined, fixed: true });
      let seen = 0; for (let i = 0; i < 20; i++) { run(.1); seen += fx.particles.list.length; } assert.ok(seen > 0, `${n} emits`); sane(fx);
      h.set({ pos: [1, 1, 0], scale: 1.2 }); run(.2); h.stop(); run(1);
      assert.equal(fx.emitters.length, 0, n); assert.equal(lights.size, 0, n);
      fx.clearSet(); fx.setWorld(new World({ floor: 0 }), {});
    }
    fx.emit('fireflies', { follow: true }); fx.emit('fire', { pos: [0, 0, 0], size: [4, 2, 1] }); run(.5); sane(fx);
  });
}

test('clear keeps lasting emitters and drops timed ones', async () => {
  const { fx, run } = await rig();
  fx.emit('campfire', { pos: [0, 0, 0] }); fx.spawn('transform', { pos: [3, 1, 0] }); run(.5);
  assert.equal(fx.emitters.length, 2); fx.clear(); assert.equal(fx.emitters.length, 1);
  fx.clearSet(); assert.equal(fx.emitters.length, 0); assert.equal(fx.root.children.length, 1);
});

test('a scene swirl replaces the automatic one', async () => {
  const { fx, run, R } = await rig();
  const a = { pos: [0, 0, 0], h: 1.8, r: .3, size: 1, visible: true, effects: {}, held: {}, eye: [0, 1.6, 0], yaw: 0 }; R.g.actors.set('a', a);
  fx.spawn('transform', { pos: [0, .9, 0], actor: a, up: .9 }); fx.emit('magic_swirl', { actor: a, pos: [0, .9, 0] }); run(.3);
  assert.equal(fx.emitters.length, 1);
});

test('capture is deterministic', async () => {
  const shot = async () => { const { fx, run } = await rig(); fx.spawn('explosion', { pos: [0, 0, 0] }); run(.3); return fx.particles.list.map(p => p.x.toFixed(4)).join(); };
  assert.equal(await shot(), await shot());
});

test('shatter, restore and bodies', async () => {
  const { fx, run } = await rig();
  for (const surface of ['wood', 'stone', 'glass', 'pottery', 'metal', 'straw']) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()); m.position.y = .5;
    fx.shatter(m, { surface, dir: [1, 0, 0] }); assert.equal(m.visible, false); assert.ok(fx.physics.bodies.length > 3);
    run(3);
    for (const b of fx.physics.bodies) { finite(b.p.toArray()); assert.ok(b.p.y > -.05 && b.p.y < 1.5, `${surface} rests on the floor (${b.p.y})`); }
    fx.restore(m); assert.equal(m.visible, true); run(.1); assert.equal(fx.physics.bodies.length, 0);
  }
  const o = new THREE.Group(); const c = new THREE.Mesh(new THREE.BoxGeometry(.5, .5, .5)); c.position.y = .25; o.add(c); o.position.set(0, 3, 0);
  const b = fx.body(o, { vel: [1, 0, 0], spin: 3 }); run(4);
  assert.ok(b.asleep); assert.ok(Math.abs(b.pos[1] - .25) < .05);
  b.push([0, 3, 0]); run(.1); assert.ok(b.pos[1] > .3); b.remove();
  for (let i = 0; i < 30; i++) fx.debris('stone', [0, 1, 0], { count: 20 });
  run(1); assert.ok(fx.physics.bodies.length <= TUNE.maxDebris[3] * 1.2);
});

test('ropes and cloth', async () => {
  const { fx, run } = await rig();
  const r = fx.rope({ from: [0, 3, 0], to: [6, 3, 0], sag: .8 }); run(2);
  const mid = r.at(.5)[1]; assert.ok(mid < 2.7 && mid > 1.5, `sag ${mid}`);
  r.set([0, 3, 0], [5, 3, 0]); run(.5); assert.ok(Math.abs(r.end[0] - 5) < 1e-3);
  const load = new THREE.Object3D(), c = fx.rope({ from: [0, 6, 0], length: 3, kind: 'chain', load }); c.push([3, 0, 0]); run(.5);
  assert.ok(Math.abs(Math.hypot(load.position.x, load.position.y - 6, load.position.z) - 3) < .3); assert.ok(load.position.x > .2);
  r.cut(); run(1); finite(r.sim.p); r.remove(); c.remove();
  for (const kind of CLOTHS) { const h = fx.cloth({ kind, pos: [0, kind === 'tablecloth' ? 1 : 4.5, 0] }); run(1); finite(h.sim.p); for (let i = 1; i < h.sim.p.length; i += 3) assert.ok(h.sim.p[i] > -.1 && h.sim.p[i] < 7, kind); h.set({ open: .5 }); run(.2); h.remove(); }
});

test('bridge', async () => {
  const { fx, run, lights } = await rig();
  const spec = { from: [0, 5, -15], to: [0, 7, 15], width: 2.4, sag: 2 }, S = span(spec);
  const w = new World({ floor: null, colliders: S.colliders() });
  for (const u of [.1, .3, .5, .8]) { const p = S.pointAt(u); assert.ok(Math.abs(w.ground(p[0], p[1] + 1, p[2]).y - p[1]) < .1, `collider at ${u}`); assert.ok(Math.abs(S.project(p).u - u) < 1e-6); }
  const b = fx.bridge(spec); assert.ok(Math.abs(b.heightAt(.5) - 4) < 1e-6);
  b.set({ loads: [{ u: .5, weight: 2 }] }); b.sway(1); run(1);
  const y = b.heightAt(.5); assert.ok(y < 4 && y > 4 - TUNE.bridgeMaxDipM * 3);
  b.burn(.3); run(2); assert.ok(b.burning(.3)); assert.ok(lights.size > 0);
  b.drop(); run(1.5); assert.ok(b.heightAt(.6) < 3);
  fx.clear(); assert.equal(b.dropped, false); assert.equal(lights.size, 0);
  b.remove();
  const f = fx.bridge({ ...spec, flimsy: 1 }); f.heave(.5, { y: -1, w: 6 }); run(.1);
  assert.ok(f.heightAt(.5) < 3.2 && f.heightAt(.05) > S.heightAt(.05) - .2, 'heave is local');
  f.heave(.5); f.drop(.5, { shed: 0, wall: 2 }); run(4);
  const low = f.pointAt(.4); assert.ok(low[1] < 0 && low[2] - spec.from[2] > 1.9, 'hangs off the wall'); f.remove();
});

test('lava', async () => {
  const { fx, run, lights, R } = await rig();
  const l = fx.lava({ y: -5, area: [-40, -40, 40, 40] }); run(3); sane(fx);
  assert.ok(R.underGlow); assert.equal(l.levelAt(0, 0), -5); assert.ok(fx.particles.list.length > 0);
  const d = fx.lava({ y: 0, disc: [0, 0, 3] }), p = fx.lava({ path: [[0, 5, 0], [10, 0, 0]], width: 3 }); run(.5);
  assert.equal(d.levelAt(5, 5), null); d.remove(); p.remove(); l.remove(); assert.equal(lights.size, 0); assert.equal(R.underGlow, null);
});

test('dragon fire keeps the hero in view during play', async () => {
  const { R, fx, run } = await rig();
  const hero = { pos: [0, 0, 0], h: 1.8, size: 1, visible: true }, D = { pos: [0, 0, -20], h: 8, size: 1, visible: true };
  R.g.player = hero; R.g.actors.set('h', hero); R.g.actors.set('d', D);
  assert.ok(jetWidth(80) <= TUNE.dragonWidthM);
  fx.emit('dragon_fire', { actor: D, pos: [0, 6, -20], to: [2, 0, 0] }); run(.5);
  assert.ok(fx.particles.uni.uClear.value.w > 0);
  assert.ok(fx.particles.list.some(p => p.clear === true));
  const n0 = fx.particles.list.length; fx.spawn('fire_burst', { pos: [2, 0, 0] }); const onJet = fx.particles.list.length - n0;
  const n1 = fx.particles.list.length; fx.spawn('fire_burst', { pos: [30, 0, 0] }); assert.ok(fx.particles.list.length - n1 > onJet);
  fx.emit('dragon_fire', { actor: D, pos: [0, 6, -20], to: [-3, 0, 0] }); run(.1);
  assert.equal(fx.emitters.filter(e => e.name === 'dragon_fire' && !e.dying).length, 1);
  R.g.cine = true; run(.1); assert.equal(fx.particles.uni.uClear.value.w, 0);
  sane(fx);
});

test('standing fires dim only when well in front of the hero', () => {
  const c = [0, 2, 10], h = [0, 1, 0];
  assert.ok(sightClear(c, h, 1.3, [0, 1.5, 5], 1) < .5);
  assert.equal(sightClear(c, h, 1.3, [0, 1, 1], 1), 1);
  assert.equal(sightClear(c, h, 1.3, [6, 1.5, 5], 1), 1);
  assert.equal(sightClear(c, h, 1.3, [0, 1, -5], 1), 1);
});

test('grand transformation and ground wave', async () => {
  const { fx, run, R } = await rig();
  const a = { pos: [0, 3, 0], h: 1.8, r: .3, size: 1, visible: true, effects: {}, held: {}, eye: [0, 4.6, 0], yaw: 0 }; R.g.actors.set('a', a);
  const h = fx.emit('magic_swirl', { actor: a, kind: 'grand', power: .3 }); run(1);
  assert.ok(h.E.grand); assert.ok(h.E.vol.position.y < .1, 'reaches the floor'); assert.ok(h.E.vol.material.uniforms.uV.value.y > 10);
  h.set({ power: 1 }); run(1); sane(fx);
  h.stop(); run(1);
  assert.equal(fx.emitters.filter(e => e.wave).length, 1);
  run(TUNE.magicWaveSec + 1); assert.equal(fx.emitters.length, 0);
  fx.spawn('magic_burst', { pos: [0, 0, 0], kind: 'wave', to: [0, 0, 30] }); run(.5); sane(fx);
  assert.equal(fx.emitters[0].wave.reach, 30);
  fx.spawn('shockwave', { pos: [0, 0, 0], kind: 'magic' }); run(.2); assert.equal(fx.emitters.length, 2);
  fx.clear();
  fx.spawn('transform', { pos: [0, 3.9, 0], actor: a, up: .9, kind: 'grand' }); run(TUNE.magicGrandSec * .9);
  assert.ok(fx.emitters.some(e => e.wave));
  fx.clear(); assert.equal(fx.emitters.length, 0);
});
