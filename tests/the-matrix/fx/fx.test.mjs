// node --test tests/the-matrix/fx/fx.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { makeFx, DEF } from './harness.mjs';
import { FX, EMITTERS, SURFACES, MATERIALS } from '../../../games/the-matrix/core/vocab.js';
import { TUNE } from '../../../games/the-matrix/fx/tuning.js';
import { makeRng, surfaceOf, color, toHex } from '../../../games/the-matrix/fx/util.js';
import { boxHull, cylHull, voronoi, seedsIn, measure, glassPattern, area2 } from '../../../games/the-matrix/fx/fracture.js';
import { Body, Physics } from '../../../games/the-matrix/fx/physics.js';
import { Collide } from '../../../games/the-matrix/fx/collide.js';
import { RopeSim } from '../../../games/the-matrix/fx/soft.js';
import { World } from '../../../games/the-matrix/core/world.js';
import { BONES, PARENT, REST } from '../../../games/the-matrix/core/rig.js';
import { discharge, strike, strikeLevel } from '../../../games/the-matrix/fx/bolts.js';
import { crackLayout, crackField } from '../../../games/the-matrix/fx/cracks.js';

const actor = (p = [0, 0, 0], o = {}) => ({ id: 'a', pos: [...p], yaw: 0, height: 1.8, chest: [p[0], p[1] + 1.3, p[2]], fx: {}, base: 'idle', mode: 'ground', at(r, u, f) { return [p[0] - r, p[1] + u, p[2] + f]; }, ...o });
const finite = (arr, n, what) => { for (let i = 0; i < n; i++) if (!Number.isFinite(arr[i])) assert.fail(`${what}: non-finite value at ${i}`); };
function sane(fx, what) {
  const c = fx.ctx;
  for (const B of [c.vol.batch, c.spr.batch, c.dist.batch, c.bullets.wake, c.eruption.cards, c.eruption.shards, c.wreck.dust.batch, c.wreck.grit.batch]) for (const k in B.a) finite(B.a[k], B.n * 4, `${what} ${k}`);
  finite(c.rib.P, c.rib.n * 3, `${what} ribbons`); finite(c.rib.C, c.rib.n * 4, `${what} ribbons`); finite(c.bolts.P, c.bolts.n * 3, `${what} bolts`); finite(c.bolts.A, c.bolts.n * 4, `${what} bolts`);
  for (const b of c.phys.bodies) finite([...b.p, ...b.q, ...b.v], 10, `${what} body`);
}
const box = (T, R, s = [1, 1, 1], p = [0, s[1] / 2, 0]) => { const m = new T.Mesh(new T.BoxGeometry(...s), new T.MeshStandardMaterial()); m.position.fromArray(p); R.scene.add(m); return m; };

test('keeps the placeholder interface', async () => {
  const { fx } = await makeFx();
  for (const k of ['preload', 'setWorld', 'spawn', 'emit', 'bullets', 'shatter', 'restore', 'body', 'rope', 'cloth', 'decal', 'codeRain', 'update', 'clear', 'dispose']) assert.equal(typeof fx[k], 'function', k);
  assert.ok(fx.group && fx.world);
  const e = fx.emit('smoke', { pos: [0, 0, 0] }); assert.ok(e.object && e.set && e.stop);
  const c = fx.codeRain(); assert.ok(c.object && c.material && c.set && c.dispose);
  const r = fx.rope(); r.set([0, 0, 0], [1, 1, 1]); assert.ok(r.object); r.remove();
  const cl = fx.cloth({ w: 1, h: 1, pos: [0, 1, 0] }); assert.ok(cl.object); cl.remove();
  const b = fx.body(null, { vel: [1, 0, 0] }); assert.deepEqual(b.vel, [1, 0, 0]); b.remove();
  fx.dispose();
});

test('every vocabulary effect runs with bare, full and actor options', async () => {
  const { fx, run } = await makeFx({ q: { particles: 0.5, debris: 0.5 } });
  for (const n of FX) {
    assert.ok(fx.names.fx.includes(n), `missing ${n}`);
    fx.spawn(n, { pos: [0, 1, 0] }); run(0.3, 1 / 30); sane(fx, n); fx.clear();
    fx.spawn(n, { pos: [0, 1, -3.8], dir: [0, 0, -1], normal: [0, 0, 1], to: [2, 1, 0], scale: 2, color: '#ff0000', surface: 'metal' }); run(4.5, 1 / 15); sane(fx, n);
    assert.equal(fx.stats().tasks, 0, `${n} left a task running`); fx.clear();
    fx.spawn(n, {}); run(0.1, 1 / 30); sane(fx, n); fx.clear();
    const a = actor(); fx.spawn(n, { actor: a, pos: [...a.pos], onActor: true }); run(0.4, 1 / 30); sane(fx, n); fx.clear();
    assert.equal(fx.ctx.light.held.length, 0, `${n} leaked a light`);
  }
});

test('variants and extreme scales stay finite', async () => {
  const { fx, run } = await makeFx({ q: { particles: 0.4, debris: 0.4 } });
  const V = { explosion: ['default', 'elevator', 'crash', 'ground', 'air'], electric: ['arc', 'rifle', 'body'], shockwave: ['ground', 'air', 'wall'], ripple: ['water', 'mirror'], goo: ['goo', 'chrome', 'water'], blood: ['pool'], light_burst: ['pulse', 'full', 'release'], jack_in: ['chair', 'arrive'], lightning: ['sky'] };
  for (const [n, ks] of Object.entries(V)) for (const kind of ks) { fx.spawn(n, { pos: [0, 0.5, 0], kind, dir: [0, 0, 1] }); run(1, 1 / 20); sane(fx, `${n}/${kind}`); fx.clear(); }
  for (const [n, scale] of [['explosion', 6], ['fireball', 6], ['glass_shatter', 8], ['splash', 8], ['lightning', 10], ['shockwave', 6], ['debris', 0.2]]) { fx.spawn(n, { pos: [0, 20, 0], scale, kind: 'crash' }); run(0.5, 1 / 20); sane(fx, n); fx.clear(); }
  fx.spawn('shatter_body', { pos: [0, 1.3, 0], actor: actor() }); fx.spawn('light_burst', { pos: [0, 1.3, 0], scale: 2 }); run(2.5, 1 / 20);
  assert.equal(fx.stats().tasks, 0);
});

test('every surface and library material takes an impact', async () => {
  const { fx, run } = await makeFx();
  for (const m of MATERIALS) assert.ok(SURFACES.includes(surfaceOf(m)), m);
  assert.equal(surfaceOf('marble_dark'), 'stone'); assert.equal(surfaceOf('paper_screen'), 'paper');
  for (const s of SURFACES) { fx.spawn('impact', { pos: [0, 1, -3.8], normal: [0, 0, 1], dir: [0, 0, -1], surface: s }); run(0.1, 1 / 30); sane(fx, s); }
  fx.clear();
  fx.spawn('impact', { pos: [0, 1, -3.8], dir: [0, 0, -1] }); // surface and normal inferred from the world
  assert.equal(fx.stats().decals, 1);
  fx.spawn('bullet_hole', { pos: [0, 1, -3.8], normal: [0, 0, 1] });
  assert.equal(fx.stats().decals, 1, 'duplicate hole in the same frame is merged');
});

test('onActor anchors body effects at the chest and ground effects at the feet', async () => {
  const { fx } = await makeFx(); const seen = [];
  for (const n of ['hit', 'land_dust']) fx.register(n, e => seen.push(e));
  const a = actor([1, 0, 1]);
  fx.spawn('hit', { actor: a, pos: [1, 0, 1], onActor: true });
  fx.spawn('land_dust', { actor: a, pos: [1, 0, 1], onActor: true });
  fx.spawn('hit', { actor: a, pos: [1, 0.5, 1] });
  fx.spawn('hit', { actor: a });
  fx.spawn('hit', { at: a, pos: [1, 0, 1] });
  assert.deepEqual(seen.map(e => e.pos[1]), [1.3, 0, 0.5, 1.3, 1.3]);
});

test('every emitter runs, updates and stops cleanly', async () => {
  const { fx, run } = await makeFx({ q: { particles: 0.5 } });
  fx.clear(); const base = fx.group.children.length;
  for (const n of [...EMITTERS, 'snow']) {
    assert.ok(fx.names.emitters.includes(n), `missing ${n}`);
    const hs = [fx.emit(n, { pos: [0, 2, 0] }), fx.emit(n, { pos: [0, 1, 0], size: [4, 3, 4], to: [1, 1, 1], dir: [1, 0, 0], prewarm: true }), fx.emit(n, {})];
    run(0.8, 1 / 30); sane(fx, n);
    hs[0].set({ pos: [1, 2, 0], intensity: 0.5 }); assert.equal(hs[0].object.position.x, 1);
    hs[1].set({ on: false }); run(0.2, 1 / 30); hs.forEach(h => h.stop()); run(0.6, 1 / 30);
    assert.equal(fx.stats().emitters, 0, n); assert.equal(fx.ctx.light.held.length, 0, n);
    assert.equal(fx.group.children.filter(c => !/^fx:(rock|flake|chip|slab|lump|splinter|shell|shard|paper)$/.test(c.name)).length, base, `${n} leaked objects`);
    fx.clear();
  }
});

test('lifetimes: set-built and persistent things survive clear()', async () => {
  const { fx, run, world } = await makeFx();
  fx.setWorld(world, DEF);
  const built = fx.rope({ a: [0, 3, 0], b: [2, 3, 0] }); run(0.1);
  const temp = fx.rope({ a: [0, 3, 0], b: [2, 3, 0] }), kept = fx.emit('fire', { pos: [0, 0, 0], persistent: true }), e = fx.emit('fire', { pos: [1, 0, 0] });
  fx.decal('crack', [0, 0, 0], [0, 1, 0], { persist: true }); fx.decal('crack', [1, 0, 0]);
  fx.clear();
  assert.ok(built.object.parent && !temp.object.parent && kept.object.parent && !e.object.parent);
  assert.equal(fx.stats().decals, 1);
  fx.setWorld(world, DEF);
  assert.ok(!built.object.parent); assert.equal(fx.stats().emitters, 0); assert.equal(fx.stats().decals, 0);
});

test('output is deterministic and never touches Math.random', async () => {
  const dir = new URL('../../../games/the-matrix/fx/', import.meta.url);
  for (const f of readdirSync(dir)) if (f.endsWith('.js')) assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /Math\.random|Date\.now|performance\.now/, f);
  const shot = async () => {
    const { fx, run, R, THREE } = await makeFx({ q: { particles: 0.5, debris: 0.5 } });
    fx.clear();
    fx.spawn('explosion', { pos: [0, 0.5, 0] }); fx.spawn('impact', { pos: [0, 1, -3.8], normal: [0, 0, 1], surface: 'metal' }); fx.emit('fire', { pos: [2, 0, 2] });
    const h = fx.shatter(box(THREE, R, [1, 2, 1], [-1, 1, 1]), { dir: [1, 0, 0] }); run(0.6, 1 / 30);
    return [Array.from(fx.ctx.spr.batch.a.iPos.slice(0, fx.ctx.spr.batch.n * 4)), Array.from(fx.ctx.vol.batch.a.iPos.slice(0, fx.ctx.vol.batch.n * 4)), h.bodies.map(b => b.p)];
  };
  assert.deepEqual(await shot(), await shot());
});

test('quality scales particle counts and budgets hold', async () => {
  const count = async k => { const { fx, run } = await makeFx({ q: { particles: k, debris: k } }); fx.spawn('sparks', { pos: [0, 1, 0], count: 200 }); run(1 / 60); return fx.stats().sprites; };
  const lo = await count(0.2), hi = await count(1); assert.ok(lo < hi * 0.4, `${lo} vs ${hi}`);
  const { fx, run } = await makeFx({ q: { particles: 0.2, debris: 0.2, detail: 0, cloth: 0 } });
  for (let i = 0; i < 300; i++) { fx.spawn('impact', { pos: [(i % 20) * 0.3 - 3, 1 + (i % 7) * 0.2, -3.8], normal: [0, 0, 1], surface: i % 2 ? 'metal' : 'stone' }); fx.spawn('shell', { pos: [0, 1, 0] }); if (i % 10 === 0) run(1 / 30, 1 / 30); }
  const s = fx.stats(); assert.ok(s.sprites <= fx.ctx.spr.pool.max && s.volumes <= fx.ctx.vol.pool.max && s.decals <= fx.ctx.decals.max && s.debris < 600);
});

test('flash setting scales screen flashes and lights', async () => {
  const probe = async flash => { const { fx, run, flashes } = await makeFx({ settings: { flash } }); fx.spawn('flash', { pos: [0, 1, 3] }); run(1 / 60); return [fx.ctx.screen.U.uFlash.value.w, flashes[0]?.[2] || 0]; };
  const on = await probe(1), off = await probe(0);
  assert.ok(on[0] > 0 && off[0] === 0 && off[1] < on[1]);
});

test('timing: muzzle flash and tasks end on schedule', async () => {
  const { fx, run } = await makeFx();
  fx.spawn('muzzle', { pos: [0, 1, 0], dir: [1, 0, 0] }); run(1 / 60); assert.ok(fx.stats().sprites > 0);
  run(0.3); assert.equal(fx.stats().sprites, 0);
  fx.spawn('agent_morph', { actor: actor() }); run(TUNE.morphSec - 0.1); assert.equal(fx.stats().tasks, 1); run(0.2); assert.equal(fx.stats().tasks, 0);
  fx.spawn('tracer', { pos: [0, 1, 0], to: [0, 1, -30] }); run(0.3); assert.equal(fx.stats().tasks, 0);
});

test('bullets: trails in slow motion, freeze and drop', async () => {
  const { fx, run } = await makeFx(); const B = fx.ctx.bullets;
  const fast = { id: 1, pos: [0, 1, 0], vel: [0, 0, 300], from: [0, 1, -5], t: 0 };
  fx.bullets([fast]); run(0.05); assert.equal(B.wake.n, 0);
  const b = { id: 2, pos: [0, 1.5, 0], vel: [0, 0, 20], from: [0, 1.5, -5], t: 0, hostile: true };
  fx.bullets([b]); run(0.2, 1 / 60, 0.1); assert.equal(B.wake.n, 1); assert.equal(B.mesh.count, 1); sane(fx, 'bullets');
  b.frozen = true; fx.bullets([b]); run(0.5); assert.ok(fx.ctx.dist.batch.n > 0);
  fx.bullets([]); assert.equal(B.falling.length, 1); run(3, 1 / 30);
  assert.ok(B.falling[0].rest && B.falling[0].p[1] < 0.05);
  const c = { id: 3, pos: [1, 1, 0], vel: [0, -1, 0], from: [1, 1, -3], falling: true, dropped: true };
  fx.bullets([c]); run(0.1); c.rest = true; fx.bullets([c]); fx.bullets([]); assert.equal(B.falling.length, 1);
});

test('fracture conserves volume and area', () => {
  const r = makeRng(3);
  for (const [hull, stretch] of [[boxHull(0.5, 1, 0.4), [1, 1, 1]], [cylHull(0.5, 1, 0.5), [1, 1, 1]], [boxHull(0.5, 1, 0.4), [1, 4, 1]]]) {
    const cells = voronoi(hull, seedsIn([0.5, 1, 0.4], 16, r, [0, 0, 0.4], 0.4), stretch);
    const v = cells.reduce((s, c) => s + measure(c).vol, 0); assert.ok(Math.abs(v - measure(hull).vol) < measure(hull).vol * 0.01, `${v}`);
  }
  const a = glassPattern(2, 1.5, 0.3, 0.1, r).reduce((s, p) => s + Math.abs(area2(p)), 0); assert.ok(Math.abs(a - 3) < 0.03, `${a}`);
});

test('rigid bodies fall, rest and sleep', () => {
  const col = new Collide(); col.set(new World(DEF)); const P = new Physics(col);
  const bs = [0, 1, 2].map(i => { const b = new Body().setup([0.2, 0.2, 0.2], 10); b.p = [i * 0.1, 1 + i * 0.6, 2]; b.w = [1, 2, 0.5]; return P.add(b); });
  for (let i = 0; i < 600; i++) P.update(1 / 60);
  for (const b of bs) { assert.ok(b.p[1] > 0.15 && b.p[1] < 1, `${b.p}`); assert.ok(b.sleep); }
  P.blast([0, 0, 2], 5, 8); assert.ok(P.awake > 0);
});

test('shatter and restore for every kind of object', async () => {
  const { fx, run, R, THREE } = await makeFx();
  for (const s of ['stone', 'wood', 'plaster', 'glass', 'metal', 'tile']) {
    const m = box(THREE, R, s === 'glass' || s === 'plaster' ? [2, 2, 0.05] : [1, 3, 1]);
    const h = fx.shatter(m, { surface: s, dir: [0, 0, 1], force: 5 });
    assert.equal(m.visible, false); assert.ok(h.bodies.length >= 4, s); run(1, 1 / 30); sane(fx, s);
    fx.clear(); assert.ok(fx.restore(m)); assert.equal(m.visible, true); assert.equal(fx.stats().bodies, 0);
  }
  const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshStandardMaterial()); f.name = 'frag_' + i; f.position.set(i * 0.3, 1, 0); g.add(f); }
  R.scene.add(g); assert.equal(fx.shatter(g).bodies.length, 5);
  const pillar = box(THREE, R, [1, 4, 1], [0, 2, 1]);
  for (let i = 0; i < TUNE.chipEvery; i++) fx.chip(pillar, { point: [0, 1.5, 1.5], normal: [0, 0, 1], surface: 'stone' });
  assert.ok(fx.stats().bodies >= 1 && fx.stats().decals >= 1); fx.restore(pillar); assert.equal(fx.stats().decals, 0);
  const crate = box(THREE, R, [0.5, 0.5, 0.5], [0, 3, 2]); const b = fx.body(crate, { vel: [1, 0, 0] }); run(2); assert.ok(crate.position.y < 0.5); b.remove();
});

test('ropes, cloth, code rain and surfaces', async () => {
  const sim = new RopeSim([0, 5, 0], [3, 5, 0], { length: 3 });
  for (let i = 0; i < 300; i++) sim.step(1 / 60, null, null);
  let L = 0; for (let i = 0; i < sim.n; i++) L += Math.hypot(...[0, 1, 2].map(k => sim.p[i * 3 + 3 + k] - sim.p[i * 3 + k])); assert.ok(L < 3.15, `${L}`);
  const { fx, run } = await makeFx();
  const r = fx.rope({ a: [0, 3, 0], length: 2, kind: 'cable' }); run(0.5); assert.ok(Math.abs(r.end[1] - 1) < 0.1);
  for (const kind of ['curtain', 'plastic', 'tarp', 'flag', 'awning']) { const c = fx.cloth({ kind, pos: [0, 2, 0], w: 2, h: 2 }); run(0.3, 1 / 30); c.push([0, 2, 0]); c.tear([0, 2, 0]); finite(c.sim.p, c.sim.p.length, kind); c.remove(); }
  const c = fx.cloth({ kind: 'sheet', pos: [0, 2, 0] }); c.unpin(); run(2, 1 / 30); assert.ok(c.sim.p[1] < 0.2);
  for (const mode of ['screen', 'volume', 'plane', 'texture', 'surface']) { const h = fx.codeRain({ mode, pos: [0, 1, 0] }); h.set({ opacity: 0.5, speed: 5 }); run(0.1); h.dispose(); }
  const ch = fx.chrome({ pos: [0, 1, 0], cracked: true }); assert.equal(ch.heightAt([0, 1, 0]), 0); ch.touch([0, 1, 0]); ch.heal([0, 1, 0], 0.5); run(0.3); assert.ok(ch.heightAt([0, 1, 0]) < 0); ch.remove();
  const f = fx.facade({ pos: [0, 30, -20] }); f.impact([0, 30, -20], { explode: true, delay: 0.1 }); run(0.5, 1 / 20); assert.ok(f.uniforms.uHole.value.z > 1); f.reset(); fx.clear();
  const g = fx.rubber({ pos: [0, 0, 0] }); g.impact([0, 0, 0], { depth: 2 }); let low = 0; for (let i = 0; i < 30; i++) { run(1 / 60); low = Math.min(low, g.groundAt([0, 0, 0])); } assert.ok(low < -1.5 && low > -2.6, `${low}`);
  run(5, 1 / 20); assert.ok(Math.abs(g.groundAt([0, 0, 0])) < 0.03);
  const l = fx.liquid({ pos: [0, 0.5, 0], kind: 'goo', shape: 'disc' }); assert.equal(l.waves.dent.w, 0);
  fx.spawn('ripple', { pos: [0, 0.5, 0] }); assert.equal(l.waves.list.length, 1); l.splash([0, 0.5, 0]); l.drain([0, 0.5, 0], { dur: 0.5 }); run(0.6, 1 / 30);
  fx.clear(); assert.equal(fx.ctx.tracked.size, 0);
});

test('colour parsing', () => { assert.equal(toHex(color('#336699')), 0x336699); assert.deepEqual(color([0.5, 0.2, 0.1]), [0.5, 0.2, 0.1]); });

test('README documents every effect and emitter', async () => {
  const doc = readFileSync(new URL('../../../games/the-matrix/fx/README.md', import.meta.url), 'utf8');
  for (const n of [...FX, ...EMITTERS]) assert.ok(doc.includes('`' + n + '`'), n);
});

test('many panes breaking at once stay within budget', async () => {
  const { fx, run, R, THREE } = await makeFx();
  for (let i = 0; i < 20; i++) fx.shatter(box(THREE, R, [3, 3, 0.02], [(i % 10) * 3 - 15, 1.5 + Math.floor(i / 10) * 3, -2]), { surface: 'glass', dir: [0, 0, 1] });
  run(0.2, 1 / 30); assert.ok(fx.stats().bodies < 900, `${fx.stats().bodies}`);
});

test('dressing on props is ignored and crates break into boards', async () => {
  const { fx, R, THREE } = await makeFx();
  const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()); m.position.y = 0.5; g.add(m);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); g.add(sh); R.scene.add(g);
  const h = fx.shatter(g, { surface: 'wood' });
  assert.ok(h.bodies.length >= 8); for (const b of h.bodies) { assert.ok(Math.abs(b.p[0]) <= 0.51); assert.ok(Math.min(...b.he) < 0.03); }
});

test('fire atlas frames stay inside their sheets and run forward', async () => {
  const { FIRE_ATLAS } = await import('../../../games/the-matrix/fx/fireatlas.js');
  const { FIRE, fireFrames, fireFrameAt } = await import('../../../games/the-matrix/fx/textures.js');
  const F = fireFrames(false);
  for (const [name, S] of Object.entries(FIRE)) {
    if (Array.isArray(S)) { for (const n of S) assert.ok(FIRE_ATLAS.seqs[n], n); continue; }
    const [W, H] = S.kind === 1 ? FIRE_ATLAS.size.fire : FIRE_ATLAS.size.flame;
    for (let i = 0; i < S.n; i++) {
      const [x, y, w, h, , , hw, hh, t] = FIRE_ATLAS.frames[S.f0 + i];
      assert.ok(x >= 0 && y >= 0 && x + w <= W && y + h <= H && hw > 0 && hh > 0, `${name} ${i}`);
      if (i) assert.ok(t > FIRE_ATLAS.frames[S.f0 + i - 1][8], `${name} ${i} time`);
    }
    let last = -1; for (let u = 0; u <= 1; u += 0.05) { const f = fireFrameAt(S, F.time, u); assert.ok(f >= last && f <= S.n - 1); last = f; }
  }
});

test('fire protection touches only fire colours and restores the table', async () => {
  const { FireGrade, fireWeight } = await import('../../../games/the-matrix/fx/grade.js');
  assert.equal(fireWeight(1, 1, 1), 0); assert.equal(fireWeight(0.5, 0.3, 0.2), 0); assert.ok(fireWeight(3, 0.3, 0) > 0.9);
  const n = 16, data = new Uint8Array(n * n * n * 4).fill(100), lutB = { image: { width: n, depth: n, data } };
  const G = new FireGrade({ sys: { post: { lutB } } }, { lut: { n, lo: -11, hi: 6.5 } });
  G.set(1); G.update(true, 0.1); assert.ok(data.some(v => v !== 100));
  G.update(false, 2); assert.ok(data.every(v => v === 100));
});

test('emitters lit by an elevator blast wait for it; dust thins under sustained fire', async () => {
  const { fx, run } = await makeFx();
  fx.spawn('explosion', { pos: [0, 1, -3], dir: [0, 0, 1], kind: 'elevator', dur: 1 });
  fx.emit('smoke', { pos: [0, 2, -1] });
  const smoke = () => fx.ctx.vol.pool.live.filter(p => !p.fire && p.age >= 0).length;
  run(0.5, 1 / 30); assert.equal(smoke(), 0);
  run(1.5, 1 / 30); assert.ok(smoke() > 0);
  fx.clear();
  const first = fx.ctx.haze(); let last = first; for (let i = 0; i < 60; i++) last = fx.ctx.haze();
  assert.equal(first, 1); assert.ok(last < 0.6);
  run(12, 0.1); assert.equal(fx.ctx.haze(), 1);
});

test('a broken pillar keeps its top only under a ceiling; impacts throw single grains', async () => {
  const { fx, R, THREE, run } = await makeFx({ def: { ...DEF, colliders: [{ box: [10, 4.5, 0, 6, 1, 6], mat: 'concrete' }] } });
  const hanging = x => { const h = fx.shatter(box(THREE, R, [1, 4, 1], [x, 2, 0]), { surface: 'stone', force: 5 }); return h.bodies.filter(b => b.fixed && b.p[1] > 2).length; };
  assert.equal(hanging(-10), 0); assert.ok(hanging(10) > 0);
  fx.clear();
  fx.spawn('impact', { pos: [0, 1.5, 0], normal: [0, 0, 1], surface: 'stone' }); run(0.1);
  const G = fx.ctx.wreck.grit, A = G.batch.a.iA;
  assert.ok(G.count > 10);
  for (let i = 0; i < G.count; i++) assert.ok(A[(G.amb + i) * 4] < 0.05);
});

test('EMP discharges branch, wander unevenly and fade out', async () => {
  const B = discharge([0, 0, 0], [40, 0, 0], makeRng(3), { n: 48, forks: 8, free: true, budget: 400 });
  assert.ok(B.lines.length > 6 && B.lines.some(l => l.depth >= 2), 'forks of forks');
  const main = B.lines[0].pts, seg = main.slice(1).map((p, i) => Math.hypot(p[0] - main[i][0], p[1] - main[i][1], p[2] - main[i][2]));
  assert.ok(Math.max(...seg) > 1.8 * Math.min(...seg), 'uneven runs');
  assert.ok(Math.max(...main.map(p => Math.hypot(p[1], p[2]))) > 1, 'wanders off the straight line');
  for (const l of B.lines.slice(1)) assert.ok(B.lines.some(o => o.depth === l.depth - 1 && o.pts.some(p => p.every((v, i) => v === l.pts[0][i]))), 'forks leave their parent');
  const few = discharge([0, 0, 0], [40, 0, 0], makeRng(3), { n: 48, forks: 8, budget: 100 });
  assert.ok(few.lines.length < B.lines.length && few.lines.some(l => l.depth === 1));
  const s = strike(B, makeRng(1), 0.5);
  assert.ok(strikeLevel(s, s.lead + 0.01) > strikeLevel(s, 0.98));
  const { fx, run } = await makeFx();
  fx.spawn('emp', { pos: [0, 20, -60] }); run(1, 1 / 30); sane(fx, 'emp');
  assert.ok(fx.ctx.bolts.n > 100);
  run(4, 1 / 15); assert.equal(fx.ctx.bolts.n, 0); assert.equal(fx.ctx.bolts.mesh.visible, false);
});

test('fissures open outward from the chest', () => {
  const J = {}; for (const n of BONES) J[n] = [REST[n][0], REST[n][1]];
  const L = crackLayout(J, 1);
  assert.ok(L.length > 10 && L[0].t0 === 0 && L.every(l => l.t1 <= 1 && l.t1 > l.t0));
  const F = crackField(L, 1, J.neck[1]), N = Math.sqrt(F.length / 4);
  const at = ([x, y]) => F[(Math.floor(((y + 0.1) / 2.2) * N) * N + Math.floor(((x + 1.1) / 2.2) * N)) * 4];
  assert.ok(at(L[0].pts[3]) < 20, 'on a fissure');
  assert.equal(at([1.0, 0.2]), 255, 'far from any fissure');
});

// A minimal skinned figure on the canonical rig.
function skinned(T, R) {
  const root = new T.Group(), bones = {};
  for (const n of BONES) { const b = bones[n] = new T.Bone(), p = PARENT[n], o = p ? REST[p] : [0, 0, 0]; b.position.set(REST[n][0] - o[0], REST[n][1] - o[1], REST[n][2] - o[2]); (p ? bones[p] : root).add(b); }
  const g = new T.BoxGeometry(0.4, 1.7, 0.2).translate(0, 0.9, 0), n = g.attributes.position.count;
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4));
  const m = new T.SkinnedMesh(g, new T.MeshStandardMaterial()); root.add(m); R.scene.add(root); root.updateMatrixWorld(true);
  m.bind(new T.Skeleton(BONES.map(k => bones[k])));
  return { root, bones, height: 1.8, fx: {}, setEffect(k, v) { this.fx[k] = v; } };
}

test('light burst draws fissures on a skinned body and darkens the room', async () => {
  const { fx, run, R, THREE } = await makeFx(), X = fx.ctx.eruption, f = skinned(THREE, R), a = actor();
  const skins = () => fx.group.children.filter(o => o.name === 'fx:skin').length;
  fx.spawn('light_burst', { actor: a, figure: f, kind: 'full', dur: 1.5 }); run(0.8, 1 / 30); sane(fx, 'burst');
  assert.ok(skins() > 0 && X.cards.n > 5 && X.veil.visible && X.U.uV.value.x > 0.5);
  run(1, 1 / 30); assert.equal(skins(), 0); assert.equal(X.veil.visible, false);
  fx.spawn('light_burst', { actor: a, figure: f, kind: 'full', screen: false }); run(0.5, 1 / 30);
  assert.equal(X.U.uV.value.x, 0, 'screen: false leaves the room alone'); fx.clear(); assert.equal(skins(), 0);

  // An actor holding `cracks` gets these fissures in place of its own, and gets its own back afterwards.
  fx.ctx.g = { actors: new Map([['a', a]]) }; fx.ctx.figureOf = () => f;
  a.fx.cracks = 0.6; a.fx.glow = 0.2; f.setEffect('cracks', 0.6); f.setEffect('glow', 0.2); run(0.5, 1 / 30);
  assert.ok(skins() > 0); assert.equal(f.fx.cracks, 0); assert.equal(f.fx.glow, 0);
  fx.spawn('light_burst', { actor: a, kind: 'pulse', scale: 0.4 }); run(1, 1 / 30); assert.ok(skins() > 0);
  fx.clear(); assert.equal(f.fx.cracks, 0.6);
  run(0.2, 1 / 30); fx.spawn('light_burst', { actor: a, kind: 'pulse', drive: false }); run(1, 1 / 30);
  assert.equal(skins(), 0); assert.equal(f.fx.cracks, 0.6);
  fx.trim();
});

test('a shattering body bursts into a contained column of shards', async () => {
  const def = { ...DEF, colliders: [{ box: [1.4, 2, 0, 0.2, 4, 20] }, { box: [-1.4, 2, 0, 0.2, 4, 20] }, { box: [0, 3.3, 0, 4, 0.2, 20] }] };
  const { fx, run } = await makeFx({ def }), X = fx.ctx.eruption, a = actor();
  fx.spawn('light_burst', { actor: a, kind: 'full' }); run(0.3, 1 / 30);
  fx.spawn('shatter_body', { actor: a }); fx.spawn('light_burst', { pos: a.chest, scale: 1.2, kind: 'release' }); fx.spawn('code_burst', { pos: a.chest });
  assert.equal(fx.ctx.tasks.filter(t => !t.done).length, 1, 'stacked effects fold into one burst');
  run(0.6, 1 / 30); sane(fx, 'shatter');
  const S = X.shards, P = S.a.iP; let inside = 0;
  assert.ok(S.n > 50);
  for (let i = 0; i < S.n; i++) { assert.ok(Math.abs(P[i * 4]) < 1.35 && P[i * 4 + 1] < 3.25, 'kept off the walls'); if (Math.hypot(P[i * 4], P[i * 4 + 2]) < 1.8) inside++; }
  assert.ok(inside > S.n * 0.8, 'most shards stay in the column');
  run(2.5, 1 / 20); assert.equal(S.n, 0); assert.equal(X.cards.n, 0); assert.equal(X.veil.visible, false); assert.equal(fx.ctx.light.held.length, 0);
});

test('an EMP hides the plain line arcs of a set that stages its own', async () => {
  const { fx, run, THREE } = await makeFx(), root = new THREE.Group();
  const line = () => { const l = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ blending: THREE.AdditiveBlending })); l.frustumCulled = false; l.userData.update = () => {}; root.add(l); return l; };
  const arcs = line(); fx.ctx.setRoot = root;
  fx.ctx.setView = () => ({ hooks: {} });
  fx.spawn('emp', { pos: [0, 20, -60], dur: 1 }); assert.equal(arcs.material.visible, true, 'other sets keep their lines'); fx.clear();
  fx.ctx.setView = () => ({ hooks: { emp() {} } });
  fx.spawn('emp', { pos: [0, 20, -60], dur: 1 }); assert.equal(arcs.material.visible, false);
  run(2, 1 / 15); assert.equal(arcs.material.visible, false, 'held while the set still draws them');
  arcs.visible = false; run(0.2, 1 / 15); assert.equal(arcs.material.visible, true);
  fx.spawn('emp', { pos: [0, 20, -60] }); fx.clear(); assert.equal(arcs.material.visible, true);
});

test('indoor light estimates far above the expected level settle near ordinary interiors', async () => {
  const { fx, R, camera } = await makeFx(), L = fx.ctx.light;
  const key = 0.08, E = 2.5, ref = key * TUNE.smokeKeyScale * TUNE.smokeLightPerKey;
  // Feeds a grey estimate `r` times the expected light and returns the balanced level in the same units.
  const lit = (r, interior = true) => {
    const v = (r * ref * (interior ? 1 : 1.15)) / E / 1.35, c = [v, v, v];
    R.fxLight = { sunDir: [0, 1, 0], sunColor: c, ambient: c, ground: c, exposure: 1, sceneExposure: E, key, interior, lights: [{ pos: [0, 3, 0], color: [10, 10, 10], range: 10 }] };
    L.scan(camera);
    return { gain: L.sky[1] / v, out: r * L.sky[1] / v, local: L.local[0].c[1] / 3 };
  };
  // Ordinary estimates keep the original curve exactly.
  for (const r of [0.1, 0.5, 1, 3, 6, 9.5]) assert.ok(Math.abs(lit(r).gain - Math.min(3, r ** -TUNE.indoorLightPull)) < 1e-9, `ordinary ${r}`);
  for (const r of [0.5, 5, 30, 300]) assert.ok(Math.abs(lit(r, false).gain - Math.min(3, Math.max(0.2, r ** -TUNE.outdoorLightPull))) < 1e-9, `outdoor ${r}`);
  const top = lit(0.2 ** (-1 / TUNE.indoorLightPull) * 0.999).out;
  let prev = lit(5).out;
  for (let r = 5; r < 300; r *= 1.05) {
    const { out, gain, local } = lit(r);
    assert.ok(out >= prev - 1e-9 && out < prev * 1.05, `continuous and monotonic at ${r}`);
    assert.ok(out <= top * 1.01, `outlier ${r} settles at ${out}`);
    assert.ok(Math.abs(local - Math.min(1, gain)) < 1e-9);
    prev = out;
  }
  assert.ok(lit(1e6).gain >= TUNE.indoorLightGainMin - 1e-12);
});
