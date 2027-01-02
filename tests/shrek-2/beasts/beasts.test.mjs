// node --test tests/shrek-2/beasts/beasts.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as THREE from '../../../games/shrek-2/vendor/three.module.min.js';
import { CHARACTERS, FACES, BODY_FX, HAND_PROPS, MOVES, who } from '../../../games/shrek-2/core/ids.js';
import { RIGS, SOCKETS, required } from '../../../games/shrek-2/core/rig.js';
import { createBeasts } from '../../../games/shrek-2/beasts/index.js';
import { SKELS, LOOKS } from '../../../games/shrek-2/beasts/looks.js';
import { PROPS } from '../../../games/shrek-2/beasts/proplist.js';
import { LONG, propScale } from '../../../games/shrek-2/beasts/props.js';
import { readPack } from '../../../games/shrek-2/beasts/runtime/pack.js';
import { EXPRESSIONS, VISEMES, visemeOf, Face } from '../../../games/shrek-2/beasts/runtime/face.js';
import { TUNE, MOVE } from '../../../games/shrek-2/beasts/runtime/tuning.js';

const GAME = resolve(import.meta.dirname, '../../../games/shrek-2'), DIR = join(GAME, 'assets/beasts');
const buf = p => { const b = readFileSync(join(GAME, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const R = { q: { level: 3 }, settings: {}, assets: { buffer: async p => buf(p), texture: async p => { assert.ok(existsSync(join(GAME, p)), p); return new THREE.Texture(); }, url: p => 'file://' + join(GAME, p) } };
const warn = console.warn; console.warn = (...a) => { if (a[0] !== 'cast detail') warn(...a); };
const beasts = await createBeasts(R);
const refs = Object.keys(LOOKS);
await beasts.preload(refs);
const packs = {};
for (const f of readdirSync(DIR)) if (f.endsWith('.glb')) packs[f.slice(0, -4)] = await readPack(buf('assets/beasts/' + f));
const finite = v => Number.isFinite(v.x + v.y + v.z);
const at = (f, n) => { f.root.updateMatrixWorld(true); return f.bones[n].getWorldPosition(new THREE.Vector3()); };

test('every look and hand prop exists', () => {
  for (const [id, d] of Object.entries(CHARACTERS)) if (d.owner === 'beasts') for (const l of d.looks) assert.ok(LOOKS[`${id}:${l}`], `${id}:${l}`);
  for (const p of HAND_PROPS) assert.ok(PROPS[p] && packs[PROPS[p]]?.parts[p], p);
});

test('assets fit the budget and every pack is used', () => {
  const size = readdirSync(DIR).reduce((s, f) => s + statSync(join(DIR, f)).size, 0);
  assert.ok(size < 12 * 2 ** 20, `${(size / 2 ** 20).toFixed(1)} MB`);
  const used = new Set([...refs.flatMap(r => LOOKS[r].parts.map(p => p.split('/')[0])), ...Object.values(PROPS)]);
  for (const p in packs) assert.ok(used.has(p), `unused pack ${p}`);
});

test('every expression and viseme has a recipe', () => {
  for (const f of FACES) assert.ok(EXPRESSIONS[f], f);
  for (const v of 'AEIOUMF') { assert.ok(VISEMES[v]); assert.equal(visemeOf(v), v); }
});

for (const ref of refs) test(ref, () => {
  const L = LOOKS[ref], w = who(ref), bones = SKELS[L.b], names = new Set(bones.map(b => b[0]));
  assert.ok(w.known && w.def.owner === 'beasts');
  assert.equal(L.rig, w.def.rig);
  assert.ok(Math.abs(L.height - w.height) < 0.01 * w.height + 0.005, `height ${L.height}`);
  const custom = L.rig === 'custom';
  for (const n of custom ? ['hips', 'head', 'eye_l', 'eye_r'] : required(L.rig)) assert.ok(names.has(n), `bone ${n}`);
  const seen = new Set();
  for (const [n, p, ...xyz] of bones) {
    assert.ok(!p || seen.has(p), `${n} after its parent`); seen.add(n); assert.ok(xyz.every(Number.isFinite), n);
    if (custom) continue;
    if (n in RIGS[L.rig].parent) assert.equal(p, RIGS[L.rig].parent[n], `parent of ${n}`); else assert.ok(L.helpers[n], `${n} is a helper`);
  }
  for (const s of custom ? ['mouth', 'head', 'hand_l', 'hand_r'] : Object.keys(SOCKETS[L.rig])) assert.ok(L.sockets[s] && names.has(L.sockets[s].bone), `socket ${s}`);
  const pos = Object.fromEntries(bones.map(b => [b[0], b.slice(2)]));
  if (L.rig === 'biped') {
    for (const k of ['armDown', 'girth', 'armLen', 'legLen', 'hipY', 'faceSize']) assert.ok(L.body[k] !== undefined, `body.${k}`);
    for (const s of ['_l', '_r']) {
      const [a, b, c] = ['upperarm', 'forearm', 'hand'].map(n => pos[n + s]);
      assert.ok(Math.abs(a[1] - c[1]) < 1e-3 * w.height && Math.abs(a[2] - b[2]) < 1e-3 * w.height, 'T-pose arms');
      assert.ok(Math.abs(c[0]) > Math.abs(b[0]) && Math.abs(b[0]) > Math.abs(a[0]));
      assert.equal(Math.sign(c[0]), s === '_l' ? 1 : -1);
      assert.equal(L.sockets['hand' + s].bone, 'hand' + s);
    }
  }
  if (L.rig === 'quad') for (const k of ['backY', 'length', 'girth']) assert.equal(typeof L.body[k], 'number', `body.${k}`);
  let lo = 1e9, hi = -1e9; const morphs = new Set();
  for (const part of L.parts) {
    const [pk, pt] = part.split('/'), P = packs[pk]?.parts[pt]; assert.ok(P, part);
    for (const j of P.bones) assert.ok(names.has(j), `${part} joint ${j}`);
    for (let i = 0; i < P.n; i++) {
      const s = P.weights[i * 4] + P.weights[i * 4 + 1] + P.weights[i * 4 + 2] + P.weights[i * 4 + 3]; if (Math.abs(s - 255) > 2) assert.fail(`${part} weights sum ${s}`);
      lo = Math.min(lo, P.pos[i * 3 + 1]); hi = Math.max(hi, P.pos[i * 3 + 1]);
    }
    const edge = I => { let m = 0; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3; if (I[i] >= P.n || I[i + 1] >= P.n || I[i + 2] >= P.n) assert.fail('index'); m = Math.max(m, Math.hypot(P.pos[a] - P.pos[b], P.pos[a + 1] - P.pos[b + 1], P.pos[a + 2] - P.pos[b + 2])); } return m; };
    const e0 = edge(P.index); for (const I of P.lods) { assert.ok(I.length <= P.index.length); assert.ok(edge(I) < Math.max(e0 * 3, L.height * 0.6 * (L.reach || 1)), `${part} stretched LOD`); }
    for (const k in P.morphs || {}) { morphs.add(k); assert.ok(P.morphs[k].idx.every(i => i < P.n)); }
  }
  assert.ok(lo > -0.04 * L.height && lo < 0.04 * L.height, `feet at ${lo}`);
  if (!custom) assert.ok(hi > L.height * 0.9, `top at ${hi}`);
  const need = w.id === 'dove' ? ['jawOpen', 'blinkL', 'blinkR'] : ['jawOpen', 'blinkL', 'blinkR', 'smileL', 'smileR', 'frownL', 'browUpL', 'browDnR', 'browInL', 'wide', 'pucker', 'funnel', 'press', 'eyeWide', 'squintL', 'cheekL'];
  for (const k of need) assert.ok(morphs.has(k), `shape ${k}`);
  const st = beasts.lib.stats()[ref]; assert.ok(st, 'loaded');
  assert.ok(st.tris[0] > 3000 && st.tris[0] < 40000, `${st.tris[0]} triangles`);
  assert.ok(st.tris[1] < st.tris[0] * 0.7 && st.tris[2] < st.tris[0] * 0.35, `lods ${st.tris}`);
  assert.ok(st.draws <= 6, `${st.draws} draws`);
});

test('landmarks the chapters rely on', () => {
  const d = beasts.create('dragon'), e = at(d, 'eye_l');
  assert.ok(Math.abs(e.y - 4.05) < 0.3 && Math.abs(e.z - 6.75) < 0.3, `dragon eyes ${e.toArray()}`);
  const m = beasts.create('mongo'); m.root.updateMatrixWorld(true);
  const s = m.socket('shoulder_l').getWorldPosition(new THREE.Vector3());
  assert.ok(Math.abs(s.x - 3.5) < 0.6 && Math.abs(s.y - 17.6) < 2.5, `mongo shoulder ${s.toArray()}`);
  for (const id of ['frog', 'dronkey', 'dove']) { const f = beasts.create(id), p = at(f, 'eye_l'); assert.ok(Math.abs(p.y / f.height - 0.75) < 0.12 && Math.abs(p.z / f.height - 0.2) < 0.12, `${id} eyes`); f.dispose(); }
  d.dispose(); m.dispose();
  const p = beasts.create('pinocchio'); p.effect('nose', 1); p.update(0.1, {}); assert.ok(p.helpers.nose.scale.z > 3, 'nose grows'); p.dispose();
});

test('figures run faces, effects and motion', () => {
  const cam = new THREE.PerspectiveCamera(40, 1.7, 0.1, 100); cam.position.set(0, 1.5, 4);
  for (const ref of refs) {
    const f = beasts.create(ref, { seed: 2 });
    assert.ok(f.loaded, ref);
    for (const k of ['socket', 'attach', 'face', 'mouth', 'effect', 'update', 'reset', 'detail', 'dispose']) assert.equal(typeof f[k], 'function');
    assert.equal(typeof f.animate, f.rig === 'custom' ? 'function' : 'undefined');
    for (const s in f.def.sockets) { f.root.updateMatrixWorld(true); const p = f.socket(s).getWorldPosition(new THREE.Vector3()); assert.ok(finite(p) && p.y > -0.15 * f.height && p.y < f.height * 1.4, `${ref} ${s}`); }
    const ctx = { camera: cam, dist: 4, wind: 0.5 };
    FACES.forEach((e, i) => { f.face({ [e]: 1 }); f.mouth(0.7, 'AEIOUMF'[i % 7]); f.update(1 / 30, ctx); });
    for (const e of BODY_FX) { f.effect(e, 0.8); f.update(1 / 30, ctx); f.effect(e, 0); }
    for (let i = 0; i < 30; i++) { f.root.position.z += 0.1 * f.height; f.root.rotation.y = i * 0.1; f.update(1 / 30, ctx); }
    f.root.position.x += 50; f.update(1 / 30, ctx);
    for (let i = 0; i < 10; i++) f.update(0.0005, ctx);
    f.update(0, ctx); f.update(1.5, ctx); f.update(1 / 20, ctx);
    for (const b of Object.values(f.all)) {
      assert.ok(finite(b.position) && Number.isFinite(b.quaternion.w + b.quaternion.x), `${ref} ${b.name}`);
      assert.ok(Math.abs(b.quaternion.length() - 1) < 1e-3);
    }
    for (const m of f.meshes) if (m.userData.own) assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
    f.detail(0); assert.equal(f.lod, 2); f.detail(null); f.reset(); f.dispose();
  }
});

// ---------------------------------------------------------------- custom rigs
const actor = (f, o = {}) => ({ id: f.id, char: f.id, pos: [0, 0, 0], yaw: 0, mode: 'ground', grounded: true, pose: 'idle', move: null, gaze: null, face: 'neutral', faceW: 1, mouth: 0, line: null, held: {}, speed: 0, data: {}, gazePoint() { return this.gaze; }, ...o });
const run = (f, a, sec, each) => { for (let i = 0; i < Math.round(sec * 30); i++) { each?.(i / 30); f.animate(1 / 30, a, {}); f.update(1 / 30, {}); } };
const play = (a, name) => (a.move = { name, t: 0, dur: MOVES[name].dur, hold: MOVES[name].hold, seq: 1 });
const snapOf = f => Object.values(f.bones).map(b => [...b.quaternion.toArray(), ...b.position.toArray(), b.scale.x]).flat();
const diff = (p, q) => p.reduce((s, v, i) => s + Math.abs(v - q[i]), 0);
const customs = ['dragon', 'dronkey', 'frog', 'dove', 'mermaid'];

for (const id of customs) test(`${id} animates itself`, () => {
  const f = beasts.create(id, { seed: 3 }), a = actor(f);
  run(f, a, 0.5); const p0 = snapOf(f); run(f, a, 0.7);
  assert.ok(diff(p0, snapOf(f)) > 1e-3, 'idle life');
  // locomotion from actual movement
  run(f, a, 0.6, () => { f.root.position.z += f.height * 0.05; });
  assert.ok(f.rigAnim.move > 0.8, 'walks when moved');
  run(f, a, 1); assert.ok(f.rigAnim.move < 0.05, 'stops');
  // speech and expression
  a.line = { viseme: 'A' }; a.mouth = 0.9; a.face = 'angry'; run(f, a, 0.5);
  assert.ok(f.faceRig.out.jawOpen > 0.2, 'talks'); assert.ok(f.faceRig.out.browDnL > 0.5, 'emotes');
  a.line = null; a.mouth = 0; a.face = 'neutral';
  // gaze
  const e = at(f, 'eye_l'); a.gaze = [e.x + f.height * 2, e.y, e.z + f.height * 2]; run(f, a, 1);
  assert.ok(f.rigAnim.lookY > 0.3, 'looks left'); a.gaze = null;
  // every move and pose stays finite
  for (const [n, m] of Object.entries(MOVES)) {
    if (m.loop) { a.pose = n; a.move = null; } else { a.pose = 'idle'; play(a, n); }
    for (let i = 0; i < 4; i++) { if (a.move) a.move.t = m.dur * i / 3; f.animate(1 / 30, a, {}); }
    assert.ok(snapOf(f).every(Number.isFinite), n);
  }
  a.move = null; a.pose = 'idle'; play(a, 'nod'); a.move.name = 'unknown'; f.animate(1 / 30, a, {});
  f.animate(0, a, {}); f.animate(2, a, {}); f.reset(); f.animate(1 / 30, a); f.dispose();
});

test('fliers take off and land', () => {
  for (const id of ['dragon', 'dronkey', 'dove']) {
    const f = beasts.create(id), a = actor(f, { mode: 'fly' });
    run(f, a, 0.3); assert.ok(f.rigAnim.fly > 0.99);
    a.mode = 'fixed'; run(f, a, 0.3); assert.ok(f.rigAnim.fly > 0.99, 'keeps flying through a scripted slide');
    a.mode = 'ground'; run(f, a, 1.5); assert.ok(f.rigAnim.fly < 0.01);
    a.pose = 'hover'; run(f, a, 1.5); assert.ok(f.rigAnim.fly > 0.99); f.dispose();
  }
  const f = beasts.create('dronkey'), a = actor(f, { mode: 'fly', data: { got: false } }); run(f, a, 0.2);
  a.data.got = true; run(f, a, MOVE.breathSec / 2); assert.ok(f.faceRig.out.jawOpen > 0.5, 'breathes fire'); f.dispose();
});

test('the frog hops, flips and dances', () => {
  const f = beasts.create('frog'), a = actor(f); run(f, a, 0.3); const y0 = f.bones.hips.position.y;
  let top = 0; a.speed = 0.6; run(f, a, 1.5, () => { top = Math.max(top, f.bones.hips.position.y); });
  assert.ok(top - y0 > f.height * 0.3, 'hops'); a.speed = 0; run(f, a, 1.5);
  assert.ok(Math.abs(f.bones.hips.position.y - y0) < f.height * 0.05, 'lands');
  play(a, 'flip'); run(f, a, 0.5, () => { a.move.t += 1 / 30; });
  assert.ok(f.bones.hips.quaternion.angleTo(new THREE.Quaternion()) > 2, 'upside down mid flip');
  a.move = null; a.pose = 'dance'; run(f, a, 0.5); const p = snapOf(f); run(f, a, 0.3); assert.ok(diff(p, snapOf(f)) > 0.5, 'dances');
  // carried by Lillian he sits still
  a.pose = 'idle'; a.mode = 'fixed'; a.mount = {}; a.speed = 2; run(f, a, 1.5, () => { f.root.position.z += 0.05; }); assert.ok(f.rigAnim.move < 0.05); f.dispose();
});

// ---------------------------------------------------------------- props
test('hand props follow the grip conventions', () => {
  for (const id of HAND_PROPS) {
    const P = packs[PROPS[id]].parts[id], [x0, y0, z0, x1, y1, z1] = P.ex.box, ext = [x1 - x0, y1 - y0, z1 - z0], big = Math.max(...ext);
    assert.ok(P.index.length >= 30 && P.index.length < 3 * 8000, `${id} ${P.index.length / 3} triangles`);
    const pad = big * 0.35; assert.ok(x0 < pad && x1 > -pad && y0 < pad && y1 > -pad && z0 < pad && z1 > -pad, `${id} grip near the origin`);
    if (LONG.has(id)) {
      assert.ok(ext[2] >= Math.max(ext[0], ext[1]) * 0.8, `${id} runs along Z`);
      if (id === 'broom' || id === 'cane') assert.ok(-z0 > z1, `${id} tip toward -Z`); else if (id !== 'bow') assert.ok(z1 > -z0, `${id} tip toward +Z`);
    }
    if (['lantern', 'basket', 'suitcase', 'bucket', 'bag'].includes(id)) assert.ok(-y0 > y1, `${id} hangs`);
    const o = beasts.prop(id); assert.ok(o.isObject3D && o.userData.loaded && o.userData.prop === id);
  }
  assert.equal(beasts.prop('nothing'), null);
});

test('props fit their holders', () => {
  assert.ok(propScale({ ref: 1.8 }, 0.3) < propScale({ ref: 1.8 }, 1.8));
  const small = beasts.prop('wand', { char: 'gingy', height: 0.32, socket: 'hand_r' }), big = beasts.prop('wand', { char: 'godmother', height: 1.6, socket: 'hand_r' });
  assert.ok(small.userData.scale < big.userData.scale);
  const size = o => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
  const r = size(beasts.prop('rose', { char: 'puss', socket: 'mouth' })); assert.ok(r.x > r.z, 'rose lies across the mouth');
  assert.ok(beasts.prop('clipboard', { char: 'dove', height: 0.3, socket: 'hand_r' }).userData.loaded);
  assert.ok(beasts.prop('wand', {}).userData.tip);
});

test('face timing', () => {
  const f = new Face({ auto: false }); f.set({ smile: 1 }); f.update(1 / 60);
  assert.ok(f.out.smileL > 0 && f.out.smileL < 0.5); for (let i = 0; i < 60; i++) f.update(1 / 60);
  assert.ok(f.out.smileL > 0.7);
  const g = new Face({ seed: 4 }); let blinked = false; for (let i = 0; i < 60 * (TUNE.blinkEverySec[1] + 1); i++) if (g.update(1 / 60).blinkL > 0.8) blinked = true;
  assert.ok(blinked);
});

test('a look or prop that was not preloaded still builds', async () => {
  const c2 = await createBeasts(R); const f = c2.create('frog'); assert.ok(f.bones.hips); f.animate(1 / 30, actor(f), {});
  const p = c2.prop('sword'); await c2.ready(); await null; assert.ok(f.loaded && p.userData.loaded);
  f.dispose(); c2.trim(); c2.trim(); c2.trim(); assert.deepEqual(c2.lib.stats(), {});
});
