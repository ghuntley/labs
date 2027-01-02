// The act 5 sets keep what the story and the Midnight Shift rely on, and build at every tier.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../../../games/dark-city/js/vendor/three.js';
import act from '../../../games/dark-city/js/acts/act5/index.js';
import base from '../../../games/dark-city/js/sets/index.js';
import { district, shiftChapter } from '../../../games/dark-city/js/core/shift.js';
import a2 from '../../../games/dark-city/js/story/act2.js';
import { sets, story } from '../../../games/dark-city/js/story/content.js';
import { buildSet } from '../../../games/dark-city/js/core/kit.js';
import { Game, botInput } from '../../../games/dark-city/js/core/game.js';
import { lines } from '../../../games/dark-city/js/story/index.js';
import { Rig } from '../../../games/dark-city/js/view/camera.js';
import { tier } from '../../../games/dark-city/js/core/quality.js';
import { Modeller, archPts, gearPts, circle, rect } from '../../../games/dark-city/js/acts/act5/lib/geo.js';
import { aim, titleCam } from '../../../games/dark-city/js/acts/act5/title.js';
import { compose, on, lens, inFrame } from '../../../games/dark-city/js/acts/act5/lib/stage.js';
import { graded, ownFace, settle, unsettle, shared, LEVELS } from '../../../games/dark-city/js/acts/act5/lib/grade.js';
import { keyBearing } from '../../../games/dark-city/js/acts/act5/lib/light.js';
import { HATCH } from '../../../games/dark-city/js/acts/act5/hatch.js';
import { T } from '../../../games/dark-city/js/acts/act5/lib/tuning.js';
import { unpack } from '../../../games/dark-city/js/core/assets.js';
import { arrays, wrap, lit, pic } from '../../../games/dark-city/js/acts/act5/lib/kit.js';
import { SCANS, material as scanMaterial, standIn } from '../../../games/dark-city/js/acts/act5/lib/scans.js';
import { SCANMETA } from '../../../games/dark-city/js/acts/act5/lib/scanmeta.js';
import { ART } from '../../../games/dark-city/js/acts/act5/lib/artmeta.js';

const mine = id => !!(act.sets[id] || act.dress?.[id]);
const demo = (music = 'title') => ({ id: 'title', scenes: [{ id: 't', set: 'title', music, chaos: 0.5, init: [{ chaos: 0.5, churn: 1.5 }], beats: [{ k: 'custom', update: () => false, start: g => { g.cam.shot = { ...g.kit.shots.main, t: 0, n: 1 }; } }], ...(sets.title.demo || {}) }] });
const game = (ch, si = 0, o = {}) => { const g = new Game({ sets, lines, voice: { dur: () => 1, say() {}, stop() {} }, ...o }); g.start(ch, { scene: si }); return g; };
const run = (g, s, dt = 1 / 20) => { for (let i = 0; i < s / dt; i++) { g.update(dt); g.events.length = 0; } };

// every distinct use of a set we own: [chapter, scene index]
const uses = [[demo(), 0], [demo('dawn'), 0]];
if (mine('district')) uses.push([shiftChapter, 0]);
{
  const seen = new Set();
  for (const c in story) story[c].scenes.forEach((s, i) => { const k = s.set + JSON.stringify(s.opts || {}); if (mine(s.set) && !seen.has(k)) { seen.add(k); uses.push([story[c], i]); } });
}

test('framing puts the subject where it was asked for', () => {
  for (const [sx, sy, fov, aspect] of [[0.36, 0, 46, 1.78], [0, 0.5, 80, 0.46], [-0.4, 0.2, 50, 2.3]]) {
    const pos = [10, 60, 150], sub = [0, 90, -100], cam = new THREE.PerspectiveCamera(fov, aspect, 1, 2000);
    cam.position.set(...pos); cam.lookAt(...aim(pos, sub, sx, sy, fov, aspect)); cam.updateMatrixWorld();
    const p = new THREE.Vector3(...sub).project(cam);
    assert.ok(Math.abs(p.x - sx) < 0.01 && Math.abs(p.y - sy) < 0.01, `${p.x} ${p.y}`);
  }
});

test('the title city keeps rebuilding and the camera stays clear of it', () => {
  const g = game(demo()); let most = 0, moved = new Set();
  assert.ok(g.kit.shots.main.dur >= 1e9 && T.titleMoveSec[0] < T.titleMoveSec[1]);
  for (let i = 0; i < 1200; i++) {
    run(g, 0.1, 0.1);
    const busy = g.city.list.filter(b => b.anim); busy.forEach(b => moved.add(b.id)); most = Math.max(most, busy.length);
    if (i % 20) continue;
    for (const aspect of [0.46, 1.78, 2.4]) {
      g.works.aspect = aspect; const c = titleCam(g, i / 10);
      assert.ok([...c.pos, ...c.at, c.fov].every(Number.isFinite));
      for (const b of g.city.list) assert.ok(!(b.contains(c.pos[0], c.pos[2], 4) && c.pos[1] < b.top + 8), `camera inside ${b.id}`);
    }
  }
  assert.ok(moved.size >= 8, `${moved.size} towers moved`); assert.ok(most <= 4);
  const again = game(demo()); run(again, 120, 0.1);
  assert.deepEqual(again.city.list.slice(0, 10).map(b => b.h), g.city.list.slice(0, 10).map(b => b.h), 'deterministic');
  const d = game(demo('dawn')); run(d, 20, 0.1);
  assert.equal(d.look, 'dawn'); assert.ok(!d.city.list.some(b => b.anim));
});

test('marks, things, shots and paths of the base sets survive', () => {
  for (const [ch, si] of uses) {
    const s = ch.scenes[si], A = buildSet(s.set === 'district' ? district : base[s.set], s.opts || {}), B = buildSet(sets[s.set], s.opts || {});
    for (const k of ['marks', 'things', 'shots', 'paths']) for (const n in A[k]) assert.ok(B[k][n], `${s.set} lost ${k}.${n}`);
  }
});

test('scenes keep their ids, order and kinds of play', () => {
  for (const key in act.scenes) {
    const [c, id] = key.split('/'), ch = a2.find(x => x.id === c), i = ch.scenes.findIndex(s => s.id === id), was = ch.scenes[i], now = story[c].scenes[i];
    assert.equal(now.id, id); assert.equal(now.set, was.set);
    const kinds = s => s.beats.map(b => b.k).filter(k => k !== 'cut' && k !== 'do');
    assert.deepEqual(kinds(now), kinds(was), key);
  }
});

test('staged cameras stay finite and out of walls', () => {
  const bad = new Set();
  for (const key in act.scenes) {
    const [c, id] = key.split('/'), si = story[c].scenes.findIndex(s => s.id === id);
    for (const pick of [0, 1]) {
      const g = new Game({ sets, lines, voice: { dur: () => 1.5, say() {}, stop() {} } }); g.botPick = pick; g.start(story[c], { scene: si });
      const rig = new Rig();
      for (let n = 0; n < 30 * 300 && !g.leaving; n++) {
        const i = botInput(g); i.next = false; g.update(1 / 30, i); g.events.length = 0; rig.update(g, 1 / 30, null, 1.78);
        const where = `${key}#${g.bi} ${g.line?.l.group || ''}`;
        if (![...rig.pos, ...rig.at, rig.fov].every(Number.isFinite)) { bad.add(where + ' not finite'); continue; }
        if (!g.cam.shot || rig.from || n % 10) continue;
        for (const w of g.world.solids) {
          if (!w.on || !w.cam || w.tag) continue;
          const co = Math.cos(w.yaw), q = Math.sin(w.yaw), dx = rig.pos[0] - w.x, dz = rig.pos[2] - w.z;
          if (Math.abs(dx * co - dz * q) < w.hw - 0.02 && Math.abs(dx * q + dz * co) < w.hd - 0.02 && rig.pos[1] > w.y0 + 0.02 && rig.pos[1] < w.y1 - 0.02) bad.add(`${where} inside solid at ${rig.pos.map(v => v.toFixed(1))}`);
        }
        for (const b of g.city?.list || []) if (b.solid && b.contains(rig.pos[0], rig.pos[2], -0.05) && rig.pos[1] < b.top && rig.pos[1] > b.y) bad.add(`${where} inside ${b.id}`);
      }
    }
  }
  assert.deepEqual([...bad], []);
});

test('the modeller winds faces outward', () => {
  const m = new Modeller(3); m.use('x');
  m.box(0, 0, 0, 1, 1, 1); m.cyl(3, 0, 0, 0.5, 1); m.ball(6, 0, 0, 0.5); m.torus(9, 0, 0, 0.5, 0.1); m.ext(rect(0, 0, 2, 3), 0.2, 0, { holes: [archPts(1, 0.5, 1, 1.5, 1)] });
  m.ext(gearPts(1, 12), 0.2, 0, { holes: [circle(0, 0, 0.5)] }); m.prism(rect(0, 0, 1, 1), 0, 1); m.tube([[0, 0, 0], [0, 1, 0], [1, 2, 0]], 0.1); m.mould([[0, 0], [0.2, 0.1], [0.3, 0.3], [0, 0.3]], 0, 2, 0);
  m.at(0, 5, 0, 0, () => m.box(0, 0, 0, 1, 1, 1), 0, 0, [-1, 1, 1]); m.annulus(0, 0, 0, 1, 2); m.disc(0, 0, 0, 1); m.beam([0, 0, 0], [1, 2, 3], 0.1);
  const [[, g]] = [...m.geometries()], P = g.attributes.position, N = g.attributes.normal, I = g.index;
  const v = i => new THREE.Vector3().fromBufferAttribute(P, I.getX(i)); let wrong = 0;
  for (let i = 0; i < I.count; i += 3) { const f = v(i + 1).sub(v(i)).cross(v(i + 2).sub(v(i))); if (f.length() > 1e-7 && f.dot(new THREE.Vector3().fromBufferAttribute(N, I.getX(i))) < 0) wrong++; }
  assert.ok(wrong < I.count / 300, `${wrong} faces wound inward`);
});

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' ? 10 : k === 'data' ? new Uint8ClampedArray(64) : k === 'then' ? undefined : stub()), set: () => true, apply: () => stub() });
const handle = () => { const h = { obj: new THREE.Object3D(), set() { return h; }, remove() {}, stop() {} }; h.obj.intensity = 1; return h; };
function fakeR(q) {
  const mats = new Map();
  return { THREE, q: tier(q), settings: {}, capture: true, camera: new THREE.PerspectiveCamera(50, 1.78), world: new THREE.Group(), scene: new THREE.Scene(), shared: { uTime: { value: 0 } },
    material: (id, o) => { const k = id + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial()); return mats.get(k); },
    glow: c => new THREE.MeshBasicMaterial({ color: c }), light: handle, shaft: handle, decal: () => null, reflector: handle, flash() {}, ripple: handle, contact: handle, setLook() {} };
}
const model = async () => { const g = new THREE.Group(); g.userData = { set() {}, update() {}, dispose() {}, seats: [[0, 0.5, 0]], parts: {} }; return g; };

// Draws every set on a stand-in renderer. With `real` the modelled pieces and picture sheets are served from disk.
async function drawAll(tiers, real) {
  const err = console.error, warn = console.warn, errs = [], fetch0 = globalThis.fetch, used = new Set();
  globalThis.document = { createElement: () => ({ width: 8, height: 8, getContext: () => stub(), style: {} }) };
  globalThis.fetch = async () => ({ ok: false, status: 404 });
  if (real) {
    globalThis.fetch = async u => { const f = new URL(String(u).split('?')[0]); if (!fs.existsSync(f)) return { ok: false, status: 404 }; used.add(f.pathname.split('/assets/')[1]); return { ok: true, status: 200, arrayBuffer: async () => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } }; };
    globalThis.Image = class { width = 64; height = 64; set src(v) { setTimeout(() => this.onload?.(), 0); } decode() { return Promise.resolve(); } };
  }
  console.error = (...a) => errs.push(a.join(' ')); console.warn = () => {};
  try {
    for (const [ch, si] of uses) for (const q of tiers) {
      if (real && !['alley', 'goodwinSt', 'avenue'].includes(ch.scenes[si].set)) continue;
      const g = game(ch, si), id = g.setId, R = fakeR(q), root = new THREE.Group();
      const things = new Map(Object.values(g.things).map(th => { const o = new THREE.Group(), inner = new THREE.Group(); o.add(inner); root.add(o); return [th.name, { g: o, inner, th }]; }));
      const stage = { root, things, figs: new Map(), rig: new Rig(), later() {}, audio: { sfx() {} } };
      const ctx = { THREE, R, root, game: g, kit: g.kit, stage, fx: { emit: handle, burst() {}, water: handle, beam: handle, aura: handle }, props: { has: () => true, get: model, held: model, clutter: model },
        cast: { crowd: async () => ({ root: new THREE.Group(), figures: [], update() {}, dispose() {} }), create: async () => ({ root: new THREE.Group(), update() {}, act() {}, dispose() {} }) }, city: g.city, vehicle: model, streetProp: model };
      const hooks = [];
      for (const [op, thing] of [...g.kit.ops.map(op => [op, null]), ...Object.values(g.things).flatMap(t => t.ops.map(op => [op, t]))]) {
        if (op.t !== 'draw') continue; const r = new THREE.Group(); (thing ? things.get(thing.name).inner : root).add(r);
        try { const k = await op.fn({ ...ctx, root: r, thing }); if (k) { hooks.push(k); k.set?.(0.5, thing); } } catch (e) { errs.push(`${id}: ${e.stack}`); }
      }
      try {
        for (let i = 0; i < 12; i++) {
          run(g, 0.5, 0.1); for (const th of Object.values(g.things)) if (i > 2) th.v = (i - 2) / 9;
          if (i === 4 && g.music === 'dawn') g.music = 'title';
          stage.rig.update(g, 0.5, null, 1.78); for (const k of hooks) k.update?.(0.5, i * 0.5);
        }
      } catch (e) { errs.push(`${id} update: ${e.stack}`); }
      let tris = 0, meshes = 0;
      root.traverse(m => { if (!m.isMesh) return; meshes++; const P = m.geometry.attributes.position; tris += (m.geometry.index ? m.geometry.index.count : P.count) / 3 * (m.count || 1); for (let i = 0; i < P.array.length; i += 31) if (!Number.isFinite(P.array[i])) { errs.push(`${id}: bad vertex in ${m.name}`); break; } });
      if (q === 'low') { assert.ok(tris < 150000, `${id} low: ${tris} triangles`); assert.ok(meshes < 140, `${id} low: ${meshes} meshes`); }
      if (q === 'high') assert.ok(tris < 450000, `${id} high: ${tris} triangles`);
      if (process.env.VERBOSE) console.log(id, JSON.stringify(ch.scenes[si].opts || {}), q, meshes, 'meshes', Math.round(tris / 1000) + 'k tris');
      for (const k of hooks) k.dispose?.();
    }
  } finally { console.error = err; console.warn = warn; globalThis.fetch = fetch0; delete globalThis.document; delete globalThis.Image; }
  assert.deepEqual(errs, []);
  return used;
}
test('every set draws at min, low and high within budget', () => drawAll(['min', 'low', 'high'], false));
test('the sets draw with their modelled pieces and pictures within budget', async () => {
  const used = await drawAll(['low', 'medium', 'high'], true);
  for (const f of ['kit.bin', 'props.bin', 'views.webp', 'bills.webp', 'shop.webp', 'cab.webp']) assert.ok(used.has('act5/' + f), `${f} was never loaded`);
});

test('assets stay within 10 MB and are credited', () => {
  const d = new URL('../../../games/dark-city/assets/act5/', import.meta.url);
  if (!fs.existsSync(d)) return;
  const files = fs.readdirSync(d, { recursive: true }).filter(f => fs.statSync(new URL(f, d)).isFile()), size = files.reduce((n, f) => n + fs.statSync(new URL(f, d)).size, 0);
  assert.ok(size < 10e6, `${(size / 1e6).toFixed(1)} MB`); assert.ok(files.includes('CREDITS.md'));
  for (const n in SCANS) for (const s of ['', '_n', '_h']) assert.ok(files.includes(`tex/${n}${s}.webp`) && SCANMETA[n], `scan ${n}${s}`);
  for (const n in ART) { assert.ok(files.includes(n + '.webp'), n); for (const c in ART[n]) { const [u0, v0, u1, v1] = ART[n][c]; assert.ok(u0 >= 0 && v0 >= 0 && u1 <= 1 && v1 <= 1 && u1 > u0 && v1 > v0, `${n}/${c}`); } }
  // every source named by the build scripts is credited
  const credits = fs.readFileSync(new URL('CREDITS.md', d), 'utf8'), src = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
  const named = [...src('surfaces.py').matchAll(/(?:P|maps)\('(\w+)'/g), ...src('props.py').matchAll(/\('\w+', '(\w+)', '\w+',/g), ...src('views.py').matchAll(/(?:model|scan)\('(\w+)'/g), ...src('art.py').matchAll(/grain\('(\w+)'/g)].map(m => m[1]);
  assert.ok(named.length > 20);
  for (const n of new Set(named)) assert.ok(credits.includes(`polyhaven.com/a/${n})`), `${n} is not credited`);
});

test('modelled pieces unpack, face outward and merge into the modeller', async () => {
  for (const f of ['kit', 'props']) {
    const b = fs.readFileSync(new URL(`../../../games/dark-city/assets/act5/${f}.bin`, import.meta.url)), pk = await unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    const K = wrap(pk, 3), m = new Modeller(3, n => ({ glow: n === 'glow' }));
    for (const n in pk.meshes) {
      const a = arrays(pk, n); assert.ok(a.n > 0 && a.idx.length % 3 === 0, n);
      assert.ok(a.pos.every(Number.isFinite) && a.uv.every(Number.isFinite), n);
      for (let i = 0; i < a.idx.length; i++) if (a.idx[i] >= a.n) assert.fail(`${n}: index out of range`);
    }
    for (const p in pk.size) { m.use('stone'); assert.ok(K.put(m, p, 1, 0, 2, 0.5, { glow: lit(0xffcc88, 2), glass: pic(['pic', [0.1, 0.2, 0.3, 0.4]]) }, { s: [-1, 1, 1] }), p); assert.equal(m.cur.name, 'stone'); }
    for (const [n, g] of m.geometries()) if (n === 'pic') { const U = g.attributes.uv.array; for (let i = 0; i < U.length; i += 2) assert.ok(U[i] > 0.099 && U[i] < 0.301 && U[i + 1] > 0.199 && U[i + 1] < 0.401); }
    if (f === 'kit') { const t = arrays(pk, 'tread/main'); let up = 0; for (let i = 0; i < t.n; i++) up += t.nor[i * 3 + 2]; assert.ok(up > 0, 'steps face outward'); }
  }
});

test('scanned surfaces join the renderer library or fall back to its own', () => {
  const asked = [], R = { material: id => { asked.push(id); return { userData: { lib: id } }; } };
  assert.equal(scanMaterial(R, 'scan:stock', {}).userData.lib, 'a5_stock');
  assert.equal(scanMaterial({ material: id => ({ userData: { lib: id === 'a5_stock' ? 'matte' : id } }) }, 'scan:stock', {}).userData.lib, 'brick');
  assert.equal(standIn('scan:setts'), 'cobble'); assert.equal(standIn('iron'), 'iron');
});

// Plays a scene with the autopilot, calling fn(g) every step.
function play(ch, si, fn, o = {}) {
  const g = new Game({ sets, lines, voice: { dur: () => 1, say() {}, stop() {} } }); g.botPick = o.pick || 0; g.start(story[ch], { scene: si, beat: o.beat || 0 });
  for (let n = 0; n < 30 * 400 && !g.leaving; n++) { g.update(1 / 30, botInput(g)); g.events.length = 0; fn?.(g); }
  assert.ok(g.leaving, `${ch}#${si} did not finish`); assert.equal(g.warps, undefined);
  return g;
}
const resumed = (ch, si, beat) => { const g = new Game({ sets, lines, voice: { dur: () => 1, say() {}, stop() {} } }); g.start(story[ch], { scene: si, beat }); return g; };

test('the Goodwins house grows and the Strangers door opens, however the scene is entered', () => {
  let t0 = -1, t1 = -1, opened = false;
  const g = play('goodwins', 2, g => {
    if (t0 < 0 && g.things.grow.v > 0) t0 = g.time; if (t1 < 0 && g.things.grow.v >= 1) t1 = g.time;
    if (g.things.pdoor.show && g.things.pdoor.v > 0.9) opened = true;
  });
  assert.ok(Math.abs(t1 - t0 - T.houseGrowSec) < 0.2, `grew in ${t1 - t0}`); assert.ok(opened);
  assert.equal(g.things.rage.v, 0);
  const last = story.goodwins.scenes[2].beats.length - 1, h = resumed('goodwins', 2, last);
  assert.equal(h.things.grow.v, 1); assert.ok(h.actor('schreber').show && h.actor('hand').show && h.actor('s1').show);
  assert.equal(h.things.pdoor.v, 1); assert.ok(h.things.specs.show); assert.ok(!h.actor('schreber').fixed);
  const tail = resumed('goodwins', 0, 3); assert.equal(tail.actor('sleeper').pose, 'sleepSlump'); assert.equal(tail.things.grow.v, 0);
});

test('the district keeps its buildings and open ground, and a round can still be won', () => {
  const A = buildSet(district, {}), B = buildSet(sets.district, {});
  for (const b of A.world.city.list.filter(b => /^[kp]\d/.test(b.id))) {
    const c = B.world.city.get(b.id);
    for (const f of ['x', 'z', 'w', 'd', 'h', 'yaw', 'min', 'max', 'walk', 'fixed', 'tunable']) assert.equal(c[f], b[f], `${b.id}.${f}`);
  }
  assert.deepEqual(B.marks.start, A.marks.start); assert.deepEqual(B.world.bounds, A.world.bounds);
  // only the fountain and the lamp posts stand in the way
  for (const s of B.world.solids) if (!s.tag) assert.ok(Math.hypot(s.x, s.z) < 1 || Math.max(s.hw, s.hd) < 0.3, `obstacle at ${s.x}, ${s.z}`);
  const g = game(shiftChapter, 0, { seed: 3 }); let end;
  for (let i = 0; i < 30 * 170 && !end; i++) { g.update(1 / 30, botInput(g)); end = g.events.find(e => e.type === 'roundEnd'); g.events.length = 0; }
  assert.ok(end?.won, JSON.stringify(end));
  run(g, 0.5); assert.equal(g.things.works.v, 0);
});

test('the avenue keeps its lane clear in every variant and honours its options', async () => {
  const { quarterOf } = await import('../../../games/dark-city/js/acts/act5/avenue.js');
  assert.deepEqual([{ car: 'police', len: 300 }, { car: 'cab', seed: 78 }, { car: 'police', seed: 81 }, { car: 'police', seed: 91 }].map(quarterOf), ['home', 'town', 'corner', 'edge']);
  for (const o of [{}, { car: 'police', len: 300 }, { car: 'cab', seed: 78 }, { seed: 81 }, { seed: 91 }, { len: 200, deadEnd: true, hero: { inn: [-1, 100, 16, { style: 'hotel' }] } }]) {
    const A = buildSet(base.avenue, o), B = buildSet(sets.avenue, o);
    for (const n of ['start', 'drop']) assert.deepEqual(B.marks[n].p, A.marks[n].p, n);
    assert.deepEqual(B.paths.route, A.paths.route);
    assert.equal(B.things.car.ops[0].id, o.car || 'sedan');
    for (let z = -38; z < (o.len || 420) - 45; z += 5) for (const x of [-4.5, -3, 0, 3]) { const p = [x, 0.5, z]; assert.ok(!B.world.collide(p, 1.5, 1.2, 0.6), `road blocked at ${x}, ${z}`); }
    if (o.hero) { assert.equal(B.world.city.get('inn').style, 'hotel'); assert.ok(!B.world.city.get('end11')); }
  }
});

test('Emma is driven home and goes in; the cab keeps rolling', () => {
  let top = 0, moved = 0;
  const g = play('council', 1, g => { moved = Math.max(moved, g.things.car.speed || 0); const e = g.actor('emma'); if (!e.ride) top = Math.max(top, e.p[1]); });
  assert.ok(moved > 8 && top > 0.9, `${moved} ${top}`);
  assert.ok(!g.actor('emma').show && g.me.ride === 'car' && !g.things.car.doorOpen);
  const h = resumed('council', 1, 2); assert.ok(Math.abs(h.things.car.pos[2] - h.pos('kerb')[2]) < 0.01);
  for (const pick of [0, 1]) {
    const c = play('bathhouse', 0, g => assert.ok(g.things.car.cruise > 0), { pick });
    assert.ok(c.notes.some(n => n.title === 'No road to Shell Beach')); assert.equal(c.notes.some(n => n.title === 'A souvenir'), !pick);
  }
  const c = resumed('bathhouse', 0, 1); run(c, 60, 0.1); assert.ok(c.things.car.pos[2] <= 331 && c.things.car.speed > 5);
});

test('the doctor walks into the wall at the end of the alley', () => {
  let opened = false, inside = false;
  const g = play('bathhouse', 3, g => { const d = g.things.hdoor; if (d.show && d.v >= 1) opened = true; const s = g.actor('schreber'); if (s.show && s.p[2] > d.pos[2] + 1) inside = true; });
  assert.ok(opened && inside); assert.ok(!g.actor('schreber').show && !g.things.hdoor.show);
  assert.ok(g.notes.some(n => n.title === 'A door under the city'));
  const h = resumed('bathhouse', 3, 3); assert.ok(!h.actor('schreber').show && h.me.show); assert.equal(h.things.seam.v + h.things.dim.v, 0);
  // there is cover along the way
  const a = h.pos('a4'), c = h.pos('cover'); a[1] = c[1] = 1.6; assert.ok(!h.world.clear(a, c));
  for (const n of ['start', 'a1', 'a2', 'a3', 'a4', 'endW', 'wait', 'cover', 'cover2']) { const p = h.pos(n); assert.ok(!h.world.blocked(p[0], p[1], p[2], 0.25), `${n} is blocked`); }
});

test('staged close-ups frame off centre and light faces from the side', () => {
  for (const [sx, sy, fov] of [[0.3, 0.2, 22], [-0.4, -0.1, 40]]) {
    const pos = [3, 1.8, -2], sub = [0, 1.6, 4], cam = new THREE.PerspectiveCamera(fov, 16 / 9, 0.1, 100);
    cam.position.set(...pos); cam.lookAt(...compose(pos, sub, sx, sy, fov)); cam.updateMatrixWorld();
    const p = new THREE.Vector3(...sub).project(cam);
    assert.ok(Math.abs(p.x - sx) < 0.01 && Math.abs(p.y - sy) < 0.01, `${p.x} ${p.y}`);
  }
  const g = resumed('goodwins', 2, 2), rig = new Rig(); g.me.place([0, 0, 14], 0);
  const v = on('me', 'cu', { a: 0, push: 0, ref: 1, cue: { k: 1 } }).fn(g, 0, rig), h = g.me.head();
  const d = Math.hypot(v.pos[0] - h[0], v.pos[1] - h[1], v.pos[2] - h[2]);
  assert.ok(Math.abs(v.fov - lens(0.5, d)) < 0.5); assert.equal(v.subject, g.me.id); assert.equal(v.ref, 1);
  // the key never stands in line with the lens
  for (const face of [0, 0.5, -0.8, 1.5]) for (const lamps of [[], [[5, 4, 3, 40]], [[0, 4, 6, 40]]]) {
    const az = keyBearing([0, 1.6, 0], face, [0, 1.6, 2], lamps);
    assert.ok(Math.abs(az) > 0.9 && Math.abs(az) < 2.1, `key at ${az}`);
  }
});

test('the alley door forms before it opens, and the doctor keeps ahead of John', () => {
  assert.ok(HATCH.formed > 0 && HATCH.formed < 1 && T.hatchFormSec > T.hatchSwingSec);
  const g = resumed('bathhouse', 3, 1); run(g, 0.2);
  assert.ok(g.actor('schreber').p[2] - g.me.p[2] > 5);
});

test('composed shots keep their framing', () => {
  for (const key in act.scenes) { const [c, id] = key.split('/'); assert.equal(story[c].scenes.find(s => s.id === id).keepFrames, true, key); }
  const g = resumed('goodwins', 2, 2), rig = new Rig(); g.me.place([0, 0, 14], 0);
  assert.equal(on('me', 'ms').fn(g, 0, rig).keep, true);
  const pos = [2, 1, 0], at = [5, 1, 8], [x, z] = inFrame(pos, at, 0.8, 3, 36), cam = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 100);
  cam.position.set(...pos); cam.lookAt(...at); cam.updateMatrixWorld();
  assert.ok(Math.abs(new THREE.Vector3(x, 1, z).project(cam).x - 0.8) < 0.01);
});

test('grade and face light never double up with the renderer', () => {
  const look = { amb: [0.1, 0.1, 0.1], con: 1.2, exposure: 1, mid: [1, 1, 0.8], fog: 0.01 };
  const mine = graded(look, { shadowRange: 30 }), theirs = graded(look, { ownGrade: false });
  assert.equal(mine.env.trim, false); assert.equal(mine.env.graded, true); assert.equal(theirs.env.graded, false); assert.equal(mine.env.ownFaceLight, false); assert.equal(mine.env.autoFill, false); assert.equal(mine.lookOpts.con, 1.2);
  assert.equal(theirs.env.trim, undefined); assert.ok(LEVELS.every(k => !(k in theirs.lookOpts))); assert.deepEqual(theirs.lookOpts.mid, look.mid);
  for (const id of ['alley', 'goodwinSt', 'avenue']) assert.equal(buildSet(sets[id], {}).def.env.trim, false, id);
  let told; const R = { q: { level: 2 }, tune: { on: { rig: true } }, shotLight: d => { told = d; } };
  assert.equal(ownFace(R, mine.env), false); assert.equal(ownFace({}, mine.env), true);
  assert.equal(ownFace({ ...R, tune: { on: { rig: false } } }, mine.env), true);
  const own = graded(look, { ownFaceLight: true }); assert.equal(own.env.shotLight, false); assert.equal(own.env.ownFaceLight, true);
  assert.equal(ownFace({}, graded(look, { ownFaceLight: false }).env), false);
  const g = resumed('goodwins', 2, 2), rig = new Rig(); g.me.place([0, 0, 14], 0);
  const cam = on('me', 'cu', { cue: { az: -1.2, k: 0.8 } });
  try {
    assert.equal(settle(R, own.env), true); assert.equal(told, false); assert.equal(cam.fn(g, 0, rig).light, undefined);
    assert.equal(settle(R, mine.env), false); assert.equal(cam.fn(g, 0, rig).light.side, 'left');
  } finally { unsettle(); }
  assert.equal(shared(false), false); assert.equal(shared({ k: 0.5 }).key, 0.5);
  assert.ok(T.playExp > 1 && T.playExp < 2 && T.driveExp > 1);
});
