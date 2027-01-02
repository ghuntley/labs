import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as THREE from '../runtime/three.js';
import { Engine } from '../runtime/core/engine.js';
import { readPack } from '../runtime/core/pack.js';
import { install, CATALOG, TIER } from '../runtime/fx/index.js';
import { RECIPES, BOOKS, booksOf, surfaceOf } from '../runtime/fx/recipes/index.js';
import { FLOATS, packDir } from '../runtime/fx/particles.js';
import { describe, split, fitScale, assemble, fallbackSheet, frameAt } from '../runtime/fx/atlas.js';
import { aces, unAces, rampAt } from '../runtime/fx/ramp.js';
import { MARKS } from '../runtime/fx/batches.js';
import { LAYERS } from '../runtime/fx/layers.js';

const assets = new URL('../assets/fx/', import.meta.url);
const packs = {};
for (const id of ['core', ...Object.keys(BOOKS)]) packs[id] = await readPack(fs.readFileSync(new URL(id + '.bin', assets)));

async function make(o = {}, eo = {}) {
  const engine = new Engine({ fixedStep: true, tier: 'high', ...eo });
  engine.camera.position.set(0, 3, 12); engine.camera.lookAt(0, 1, 0); engine.camera.updateMatrixWorld();
  const fx = await install(engine, { seed: 1, ...o });
  // real flipbook tables, so that headless runs take the same paths as the renderer
  for (const p of Object.values(packs)) Object.assign(fx.books, split(describe(p.meta, p.arrays.table)));
  return { engine, fx };
}
const run = (fx, s, dt = 1 / 30) => { for (let i = 0; i < Math.round(s / dt); i++) fx.step(dt); fx.prepare(); fx.parts.build(fx.engine.camera, 720); };
const finite = (a, n, what) => { for (let i = 0; i < n; i++) if (!Number.isFinite(a[i])) assert.fail(`${what}: non-finite value at ${i}`); };
const optsFor = i => ({ pos: [0, 0.5, 0], ...(i.kind === 'beam' || i.params.includes('to') ? { to: [5, 1, 0] } : {}) });

test('catalogue is complete and every recipe is catalogued', () => {
  assert.ok(Object.keys(CATALOG).length >= 120);
  for (const k of Object.keys(RECIPES)) { assert.ok(CATALOG[k], k); for (const b of booksOf(RECIPES[k])) assert.ok(BOOKS[b], `${k} needs ${b}`); }
  for (const n of ['campfire', 'explosion', 'smoke_column', 'blaster_impact', 'lightning', 'rain', 'snow', 'portal', 'shield_hit', 'thrust']) assert.ok(RECIPES[n], n);
});

test('flipbook packs are well formed and credited', () => {
  let bytes = 0;
  for (const [id, p] of Object.entries(packs)) {
    bytes += fs.statSync(new URL(id + '.bin', assets)).size;
    const m = p.meta, t = p.arrays.table; assert.equal(m.id, id); assert.equal(t.length, m.frames * 9);
    if (id !== 'core') { assert.equal(m.layout, BOOKS[id]); assert.ok(m.source.licence); }
    for (let i = 0; i < m.frames; i++) {
      assert.ok(t[i * 9] + t[i * 9 + 2] <= m.size[0] && t[i * 9 + 1] + t[i * 9 + 3] <= m.size[1], id);
      if (i && id !== 'core') assert.ok(t[i * 9 + 8] > t[i * 9 - 1], id + ' times ascend');
    }
    if (m.layout === 'lit' || m.layout === 'blast') assert.ok(p.arrays.b && p.arrays.c);
  }
  assert.ok(bytes < 3e6, 'sample assets stay under 3 MB');
  const b = describe(packs.explosion.meta, packs.explosion.arrays.table);
  assert.equal(frameAt(b, 0), 0); assert.ok(Math.abs(frameAt(b, 1) - (b.n - 1)) < 1e-3);
});

test('every effect runs, stays finite and ends', async () => {
  const { fx } = await make();
  for (const name of fx.list()) {
    const i = fx.info(name);
    const h = i.kind === 'weather' ? fx.weather(name, 1, { blendS: 0 }) : fx.spawn(name, optsFor(i));
    assert.ok(h.alive, name);
    run(fx, 0.2); h.hit([0.5, 1, 0.5]); run(fx, 0.4);
    finite(fx.parts.buf, fx.parts.n * FLOATS, name); finite(fx.ribbons.v, fx.ribbons.n * 12, name); finite(fx.trails.v, fx.trails.n * 12, name); finite(fx.quads.buf, fx.quads.n * 24, name);
    for (const p of fx.parts.live) assert.ok(Number.isFinite(p.x + p.y + p.z + p.rot), name);
    if (RECIPES[name]) {
      h.stop(0.1); run(fx, 16, 1 / 10);
      assert.ok(!h.alive, `${name} should end`);
    }
    fx.clear(); fx.light.clear();
    assert.equal(fx.fields.length + fx.shells.length, 0, name);
  }
});

test('every documented layer type works', async () => {
  const { fx } = await make();
  const types = ['debris', 'ribbon', 'bolt', 'beam', 'light', 'mark', 'distort', 'screen', 'spawn', 'shape', 'wave', 'streaks'];
  for (const t of types) assert.ok(LAYERS[t], t);
  fx.define('all', { dur: 1, layers: [{ type: 'sprite', flipbook: 'smoke_puff', count: 4 }, ...types.map(type => ({ type, name: 'sparks', kind: type === 'mark' ? 'scorch' : type === 'screen' ? 'flash' : undefined }))] });
  fx.spawn('all', { pos: [0, 0, 0], to: [3, 1, 0] }); run(fx, 0.3);
  assert.ok(fx.parts.count > 0 && fx.debris.live.length > 0 && fx.marks.list.length === 1);
});

test('seeded runs and seeks repeat exactly', async () => {
  const snap = fx => fx.parts.live.map(p => [p.x, p.y, p.z].map(v => v.toFixed(4)).join()).sort().join(';');
  const a = (await make()).fx, b = (await make()).fx;
  for (const fx of [a, b]) { fx.schedule(0.1, 'explosion', { pos: [0, 0, 0] }); fx.schedule(0.3, 'campfire', { pos: [3, 0, 0] }); }
  for (let i = 0; i < 60; i++) a.update(1 / 60);
  b.seek(1);
  assert.equal(snap(a), snap(b));
  const h = a.spawn('dust_burst', { pos: [0, 0, 0], seed: 9 });
  h.seek(0.5); const one = a.parts.live.filter(p => p.owner === h).map(p => p.x).join();
  h.seek(0.5); assert.equal(a.parts.live.filter(p => p.owner === h).map(p => p.x).join(), one);
});

test('attach follows sockets and stops when the target leaves', async () => {
  const { engine, fx } = await make();
  const ship = new THREE.Group(), s = new THREE.Object3D(); s.name = 'engine'; s.position.set(0, 0, -2); ship.add(s); engine.scene.add(ship);
  const h = fx.attach('thrust', ship, { socket: 'engine' });
  ship.position.set(5, 1, 0); ship.rotation.y = Math.PI / 2; run(fx, 0.1);
  assert.ok(h.pos.distanceTo(new THREE.Vector3(3, 1, 0)) < 1e-4);
  h.set({ throttle: 0.3 }); run(fx, 0.1);
  ship.removeFromParent(); run(fx, 2); assert.ok(!h.alive);
});

test('handles, aliases, defines and unknown names', async () => {
  const { fx } = await make();
  const warn = console.warn; console.warn = () => {};
  const none = fx.spawn('no_such_effect'); console.warn = warn;
  assert.equal(none.alive, false); none.stop(); none.set({});
  fx.define('witchfire', { extends: 'campfire', color: [0.3, 1, 0.4], scale: 1.3, patch: { light: { intensity: 1 } } });
  fx.alias({ boom2: 'explosion', big: ['sparks', { scale: 2 }] });
  const w = fx.spawn('witchfire'); assert.equal(w.scale, 1.3); assert.deepEqual(w.color, [0.3, 1, 0.4]);
  assert.equal(fx.spawn('big').scale, 2); assert.equal(fx.spawn('boom2').name, 'explosion'); assert.equal(fx.spawn('explode').name, 'explosion');
  let ended = false; const k = fx.spawn('sparks', { onEnd: () => (ended = true) }); k.kill(); await k.done; assert.ok(ended);
  fx.clear({ keep: 'loops' }); assert.deepEqual(fx.live.map(e => e.name), ['witchfire']);
});

test('projectiles arrive and report', async () => {
  const { fx } = await make(); let hit = null;
  fx.spawn('blaster_bolt', { pos: [0, 1, 0], to: [10, 1, 0], speed: 20, onHit: p => (hit = p) });
  run(fx, 0.4); assert.equal(hit, null); run(fx, 0.2); assert.equal(hit.x, 10);
});

test('particles and debris respect the ground', async () => {
  const { fx } = await make({ ground: (x) => x * 0.1 });
  fx.spawn('sparks', { pos: [0, 1, 0], count: 50 }); fx.spawn('explosion_small', { pos: [0, 0, 0] });
  run(fx, 1.5);
  for (const p of fx.parts.live) if (p.collide) assert.ok(p.y >= p.x * 0.1 - 1e-3);
  for (const d of fx.debris.live) assert.ok(d.y >= d.x * 0.1 - 1e-3);
});

test('weather blends and reports state', async () => {
  const { fx } = await make();
  const h = fx.weather('rain', 0.8, { blendS: 1 }); run(fx, 0.5);
  assert.ok(fx.weatherState.rain > 0.3 && fx.weatherState.rain < 0.7);
  assert.equal(fx.weather('rain', 1), h); run(fx, 2); assert.equal(fx.weatherState.kind, 'rain');
  fx.weather('clear', 0, { blendS: 0.5 }); run(fx, 1); assert.equal(fx.weatherState.kind, 'clear'); assert.equal(fx.fields.length, 0);
});

test('comfort limits flashes and shake', async () => {
  let shook = 0; const { fx } = await make({ hooks: { shake: a => (shook += a) } }, { comfort: { flash: 0, shake: 0, motion: 0 } });
  fx.screen('flash', 1); fx.screen('shake', 1); fx.flash([0, 1, 0], [1, 1, 1], 100, 10, 1); run(fx, 0.1);
  assert.equal(fx.screenFx.state.flash, 0); assert.equal(shook, 0); assert.equal(fx.light.active[0].cur, 0);
  const b = (await make()).fx; let n = 0; for (let i = 0; i < 10; i++) if (b.screen('flash', 1)) n++;
  assert.equal(n, 3);
});

test('budgets hold on every tier', async () => {
  for (const tier of Object.keys(TIER)) {
    const { fx, engine } = await make({}, { tier });
    for (let i = 0; i < 12; i++) fx.spawn('explosion', { pos: [i, 0, 0] });
    run(fx, 0.5);
    assert.ok(fx.parts.count <= TIER[tier].particles && fx.debris.live.length <= TIER[tier].debris);
    engine.setTier('low'); run(fx, 0.1); assert.ok(fx.parts.count <= TIER.low.particles);
    fx.dispose(); assert.equal(engine.services.fx, undefined);
  }
});

test('marks, telegraphs, primitives', async () => {
  const { fx } = await make();
  for (const k of Object.keys(MARKS)) fx.mark(k, { pos: [0, 0, 0] });
  assert.ok(fx.marks.build()); assert.equal(fx.marks.list.length, Object.keys(MARKS).length);
  for (const shape of ['circle', 'ring', 'cone', 'line', 'rect']) fx.telegraph({ shape, pos: [0, 0, 0], radius: 2 });
  fx.telegraph({ id: 'a', pos: [0, 0, 0], progress: 0.5 }); fx.update(1 / 60); assert.equal(fx.decals.n, 6);
  for (let i = 0; i < 5; i++) fx.update(1 / 60); assert.equal(fx.decals.n, 5);
  fx.burst([0, 1, 0], { count: 10 }); fx.puff([0, 1, 0]); assert.ok(fx.emit({ pos: [0, 1, 0], vel: [0, 1, 0] }));
  assert.equal(surfaceOf('rock'), 'stone'); assert.equal(surfaceOf('concrete_worn'), 'stone');
});

test('atlas fitting, ramps and packed directions', () => {
  const items = Object.values(packs).map(p => ({ w: p.meta.size[0], h: p.meta.size[1], scale: 1, keep: p.meta.id === 'core' }));
  const k = fitScale(items, 2048); assert.ok(k > 0.2 && k < 1);
  const A = assemble([fallbackSheet()], 512); assert.equal(A.dropped.length, 0);
  const c = [0.6, 0.2, 0.05], back = aces(unAces(c)); c.forEach((v, i) => assert.ok(Math.abs(v - back[i]) < 0.03));
  assert.ok(rampAt('fire', 0.9)[1] > rampAt('fire', 0.4)[1]);
  assert.ok(packDir(0.3, -0.5, -0.8) < 2 ** 24);
});

test('recipes declare every flipbook they use', async () => {
  const { fx } = await make();
  for (const k of Object.keys(RECIPES)) {
    const seen = new Set(); fx.book = function (n, L) { if (BOOKS[n]) seen.add(n); return Object.getPrototypeOf(fx).book.call(fx, n, L); };
    for (const y of [0, 10]) { const h = fx.spawn(k, { pos: [0, y, 0], to: [5, y, 0] }); run(fx, 2, 1 / 15); h.hit([1, 1, 1]); fx.clear(); }
    const declared = booksOf(RECIPES[k]); for (const b of seen) assert.ok(declared.includes(b), `${k} uses ${b}`);
  }
});

test('immediate drawing lasts one frame; reseed repeats', async () => {
  const { fx } = await make();
  fx.draw.glow([0, 1, 0], 1, [1, 0, 0]).ring([0, 0, 0], 2).line([0, 0, 0], [1, 1, 0]).bolt([0, 0, 0], [3, 0, 0]).area({ pos: [0, 0, 0], shape: 'cone' }).orb([0, 1, 0]);
  fx.update(1 / 60); assert.equal(fx.decals.n, 2); assert.ok(fx.ribbons.n > 0 && fx.parts.now.length === 1);
  fx.update(1 / 60); assert.equal(fx.decals.n + fx.ribbons.n, 0);
  fx.reseed(4); const a = fx.spawn('sparks').seed; fx.reseed(4); assert.equal(fx.spawn('sparks').seed, a);
});

test('blood: 0 suppresses blood marks', async () => {
  const { fx } = await make({ blood: 0 });
  fx.mark('blood', { pos: [0, 0, 0] }).remove(); assert.equal(fx.marks.list.length, 0);
  fx.mark('scorch', { pos: [0, 0, 0] }); assert.equal(fx.marks.list.length, 1);
});

test('fx survives a backend fallback with its effects', async () => {
  const { engine, fx } = await make();
  const fire = fx.spawn('campfire'); fx.weather('rain', 1, { blendS: 0 }); run(fx, 0.2);
  const next = new Engine({ fixedStep: true, tier: 'medium' });
  for (const s of [...engine.systems]) await s.rebuild?.(next, engine);
  engine.dispose();
  assert.equal(next.services.fx, fx); assert.equal(fx.root.parent, next.scene); assert.ok(fire.alive);
  assert.equal(fx.q.particles, TIER.medium.particles);
  const t = fx.time; next.update(1 / 60); assert.ok(fx.time > t);
});

test('every relative import resolves, so the installer can follow it', () => {
  const root = new URL('../runtime/fx/', import.meta.url);
  for (const f of fs.readdirSync(root, { recursive: true })) {
    if (!f.endsWith('.js')) continue;
    const u = new URL(f, root);
    for (const m of fs.readFileSync(u, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) assert.ok(fs.existsSync(new URL(m[1], u)), `${f} imports ${m[1]}`);
  }
});

test('impact smoke on the shaded side of a wall loses the sun', async () => {
  const { fx } = await make({ lighting: { sunDir: [0, 0.3, -1], sunColor: [1, 1, 1], sunIntensity: 3 } });
  const lit = fx.spawn('impact_stone', { pos: [0, 1, 0], normal: [0, 0, -1] }), dark = fx.spawn('impact_stone', { pos: [0, 1, 0], normal: [0, 0, 1] });
  assert.ok(lit.light.key[0] > 1 && dark.light.key[0] < lit.light.key[0] * 0.2);
});
