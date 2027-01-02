// The act 1 sets keep what the story relies on, and their geometry builds at every quality tier.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../../../games/dark-city/js/vendor/three.js';
import act from '../../../games/dark-city/js/acts/act1/index.js';
import base from '../../../games/dark-city/js/sets/index.js';
import { sets, story } from '../../../games/dark-city/js/story/content.js';
import { buildSet } from '../../../games/dark-city/js/core/kit.js';
import { Game, botInput } from '../../../games/dark-city/js/core/game.js';
import { lines } from '../../../games/dark-city/js/story/index.js';
import { Rig } from '../../../games/dark-city/js/view/camera.js';
import { tier } from '../../../games/dark-city/js/core/quality.js';
import { Builder } from '../../../games/dark-city/js/acts/act1/geo.js';
import { cut, runs } from '../../../games/dark-city/js/acts/act1/arch.js';

// content.js writes refined scenes into the original chapters, so read them afresh.
const { default: a1 } = await import('../../../games/dark-city/js/story/act1.js?original');

const uses = {};
for (const c in story) for (const s of story[c].scenes) if (act.sets[s.set] || act.dress[s.set]) (uses[s.set] ||= new Map()).set(JSON.stringify(s.opts || {}), s.opts || {});

test('every mark, thing, shot, path and building of the base sets survives', () => {
  for (const id in uses) for (const o of uses[id].values()) {
    const A = buildSet(base[id], o), B = buildSet(sets[id], o);
    for (const k of ['marks', 'things', 'shots', 'paths']) for (const n in A[k]) assert.ok(B[k][n], `${id} ${JSON.stringify(o)} lost ${k}.${n}`);
    for (const b of A.world.city?.list || []) if (b.fixed) assert.ok(B.world.city?.get(b.id), `${id} lost building ${b.id}`);
  }
});

test('scenes keep their ids, order and kinds of play', () => {
  for (const ch of a1) ch.scenes.forEach((s, i) => {
    const t = story[ch.id].scenes[i];
    assert.equal(t.id, s.id); assert.equal(t.set, s.set);
    assert.deepEqual(t.beats.map(b => b.k), s.beats.map(b => b.k), `${ch.id}/${s.id}`);
    assert.ok(act.scenes[`${ch.id}/${s.id}`], `${ch.id}/${s.id} is not staged`);
  });
});

test('restaging leaves the original scenes alone and raises no warnings', () => {
  const warn = console.warn, said = [];
  console.warn = (...a) => said.push(a.join(' '));
  try {
    for (const ch of a1) for (const s of ch.scenes) {
      const before = JSON.stringify(s), t = act.scenes[`${ch.id}/${s.id}`](s);
      assert.notEqual(t, s); assert.equal(JSON.stringify(s), before, `${ch.id}/${s.id} was changed in place`);
    }
  } finally { console.warn = warn; }
  assert.deepEqual(said, []);
});

test('the opening plays on the plain chamber too', () => {
  const g = new Game({ sets: { ...sets, chamber: base.chamber }, lines }); g.start(story.waking, { scene: 0 });
  const rig = new Rig();
  for (let n = 0; n < 30 * 60 && !g.leaving; n++) {
    const i = botInput(g); i.next = false; g.update(1 / 30, i); g.events.length = 0; rig.update(g, 1 / 30, null, 1.78);
    assert.ok([...rig.pos, ...rig.at].every(Number.isFinite));
  }
  assert.ok(g.leaving && g.frozen && g.things.clock.v === 1 && g.things.lever.v === 1);
});

test('staged cameras stay finite and out of the walls', async () => {
  const bad = new Set();
  for (const ch of a1) for (const [si, s] of story[ch.id].scenes.entries()) {
    if (!act.scenes[`${ch.id}/${s.id}`]) continue;
    for (const pick of [0, 1]) {
      const g = new Game({ sets, lines, voice: { dur: () => 1.2, say() {}, stop() {} } }); g.botPick = pick; g.botThorough = true;
      g.start(story[ch.id], { scene: si });
      const rig = new Rig();
      for (let n = 0; n < 30 * 400 && !g.leaving; n++) {
        const i = botInput(g); i.next = false; g.update(1 / 30, i); g.events.length = 0;
        rig.update(g, 1 / 30, null, 1.78);
        const where = `${ch.id}/${s.id}#${g.bi} ${g.line?.l.group || ''}`;
        if (![...rig.pos, ...rig.at, rig.fov].every(Number.isFinite)) { bad.add(where + ' not finite'); continue; }
        if (g.cam.shot && !rig.from && n % 10 === 0) for (const w of g.world.solids) {
          if (!w.on || !w.cam || w.tag) continue;
          const c = Math.cos(w.yaw), q = Math.sin(w.yaw), dx = rig.pos[0] - w.x, dz = rig.pos[2] - w.z;
          if (Math.abs(dx * c - dz * q) < w.hw - 0.02 && Math.abs(dx * q + dz * c) < w.hd - 0.02 && rig.pos[1] > w.y0 + 0.02 && rig.pos[1] < w.y1 - 0.02) bad.add(`${where} inside solid at ${rig.pos.map(v => v.toFixed(1))}`);
        }
      }
    }
  }
  assert.deepEqual([...bad], []);
});

test('walls are cut around openings', () => {
  const R = cut(-3, 3, 0, 3, [{ x: 0, w: 1, y: 1, h: 1 }]);
  assert.equal(R.reduce((a, [x0, x1, y0, y1]) => a + (x1 - x0) * (y1 - y0), 0), 17);
  assert.deepEqual(runs(-3, 3, 0.1, [{ x: 0, w: 1, y: 0, h: 2 }]), [[-3, -0.5], [0.5, 3]]);
});

// A stand-in renderer and canvas, enough to run every builder.
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' ? 10 : k === 'data' ? new Uint8ClampedArray(4) : k === 'then' ? undefined : stub()), set: () => true, apply: () => stub() });
function fakeR(q) {
  const mats = new Map(), h = () => ({ obj: new THREE.Object3D(), set() { return this; }, remove() {}, stop() {} });
  return { THREE, q: tier(q), settings: {}, capture: true, camera: new THREE.PerspectiveCamera(), world: new THREE.Group(), shared: { uTime: { value: 0 } },
    material: (id, o) => { const k = id + JSON.stringify(o); if (!mats.has(k)) mats.set(k, Object.assign(new THREE.MeshStandardMaterial(), { name: id })); return mats.get(k); },
    glow: c => new THREE.MeshBasicMaterial({ color: c }), light: h, shaft: h, decal: () => null, reflector: h, flash() {}, ripple: h, contact: h };
}
test('the builder winds faces outward', () => {
  const b = new Builder({ R: fakeR('high'), root: new THREE.Group() });
  b.use('wood'); b.box(0, 0, 0, 1, 1, 1); b.cyl(3, 0, 0, 0.5, 1); b.ball(6, 0, 0, 0.5); b.lathe(9, 0, 0, [[0.5, 0], [0.5, 1]]); b.ring(12, 0, 0, 0.5, 0.1); b.extrude([[0, 0], [1, 0], [1, 1], [0, 1]], 0.2, 15); b.tube([[18, 0, 0], [18, 1, 0], [19, 2, 0]], 0.1);
  b.at(0, 5, 0, 0, () => b.box(0, 0, 0, 1, 1, 1), 0, 0, [-1, 1, 1]);
  const g = b.build().children[0].geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index;
  const v = i => new THREE.Vector3().fromBufferAttribute(P, I.getX(i));
  let wrong = 0;
  for (let i = 0; i < I.count; i += 3) { const f = v(i + 1).sub(v(i)).cross(v(i + 2).sub(v(i))); if (f.length() > 1e-7 && f.dot(new THREE.Vector3().fromBufferAttribute(N, I.getX(i))) < 0) wrong++; }
  assert.ok(wrong < I.count / 300, `${wrong} faces wound inward`);
});

test('geometry builds at low and high quality within budget', async () => {
  const warn = console.warn, errs = [];
  globalThis.document = { createElement: () => ({ width: 8, height: 8, getContext: () => stub(), style: {} }) };
  const fetch0 = globalThis.fetch; globalThis.fetch = async () => ({ ok: false, status: 404 });
  console.warn = (...a) => { const m = a.join(' '); if (/act1 (build|hook|art)/.test(m)) errs.push(m); };
  try {
    for (const id in uses) for (const o of uses[id].values()) for (const q of ['min', 'low', 'high']) {
      const [ch, si] = Object.entries(story).flatMap(([c, v]) => v.scenes.map((s, i) => [c, i, s])).find(([, , s]) => s.set === id && JSON.stringify(s.opts || {}) === JSON.stringify(o));
      const g = new Game({ sets, lines }); g.start(story[ch], { scene: si });
      const R = fakeR(q), root = new THREE.Group(), h = () => ({ set() {}, stop() {}, remove() {} });
      const ctx = { THREE, R, root, game: g, kit: g.kit, stage: { root, things: new Map(), figs: new Map(), rig: new Rig() }, fx: { emit: h, burst() {}, water: h }, props: { has: () => false, get: async () => new THREE.Group(), held: async () => new THREE.Group(), clutter: async () => new THREE.Group() }, cast: {}, city: g.city };
      const all = [...g.kit.ops.map(op => [op, null]), ...Object.values(g.things).flatMap(t => t.ops.map(op => [op, t]))].filter(([op]) => op.t === 'draw');
      const hooks = [];
      for (const [op, thing] of all) { const r = new THREE.Group(); root.add(r); try { const k = await op.fn({ ...ctx, root: r, thing }); if (k) { hooks.push(k); k.set?.(0.5, thing); } } catch (e) { errs.push(`${id}: ${e.stack}`); } }
      for (let i = 0; i < 5; i++) for (const k of hooks) k.update?.(1 / 30, i / 30);
      let tris = 0, meshes = 0;
      root.traverse(m => { if (!m.isMesh) return; meshes++; const P = m.geometry.attributes.position; tris += (m.geometry.index ? m.geometry.index.count : P.count) / 3; for (let i = 0; i < P.array.length; i += 97) if (!Number.isFinite(P.array[i])) { errs.push(`${id}: bad vertex in ${m.name}`); break; } });
      if (q === 'low') { assert.ok(tris < 160000, `${id} low: ${tris} triangles`); assert.ok(meshes < 160, `${id} low: ${meshes} meshes`); }
      if (q === 'high') assert.ok(tris < 450000, `${id} high: ${tris} triangles`);
      if (process.env.VERBOSE) console.log(id, JSON.stringify(o), q, meshes, 'meshes', Math.round(tris / 1000) + 'k tris');
      for (const k of hooks) k.dispose?.();
    }
  } finally { console.warn = warn; globalThis.fetch = fetch0; delete globalThis.document; }
  assert.deepEqual(errs, []);
});

test('assets stay within 10 MB and are credited', () => {
  const d = new URL('../../../games/dark-city/assets/act1/', import.meta.url);
  const files = fs.readdirSync(d), size = files.reduce((n, f) => n + fs.statSync(new URL(f, d)).size, 0);
  assert.ok(size < 10e6, `${(size / 1e6).toFixed(1)} MB`);
  assert.ok(files.includes('CREDITS.md'));
  const terms = files.filter(f => /^(OFL|LICENSE)/.test(f)).map(f => fs.readFileSync(new URL(f, d), 'utf8')).join('\n');
  for (const f of files.filter(f => f.endsWith('.woff'))) assert.ok(terms.includes(f), `${f} has no licence`);
});
