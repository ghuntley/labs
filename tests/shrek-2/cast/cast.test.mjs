// node --test tests/shrek-2/cast/cast.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as THREE from '../../../games/shrek-2/vendor/three.module.min.js';
import { CHARACTERS, FACES, BODY_FX, who } from '../../../games/shrek-2/core/ids.js';
import { RIGS, SOCKETS, required } from '../../../games/shrek-2/core/rig.js';
import { createCast } from '../../../games/shrek-2/cast/index.js';
import { SKELS, LOOKS } from '../../../games/shrek-2/cast/looks.js';
import { readPack } from '../../../games/shrek-2/cast/runtime/pack.js';
import { EXPRESSIONS, VISEMES, VISEME_KEYS, LEGACY, visemeOf, Face } from '../../../games/shrek-2/cast/runtime/face.js';
import { TUNE } from '../../../games/shrek-2/cast/runtime/tuning.js';
import { fitProxy } from '../../../games/shrek-2/cast/runtime/proxy.js';
import { PROXIES } from '../../../games/shrek-2/cast/proxies.js';

const GAME = resolve(import.meta.dirname, '../../../games/shrek-2'), DIR = join(GAME, 'assets/cast');
const buf = p => { const b = readFileSync(join(GAME, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const R = { q: { level: 3 }, settings: {}, assets: { buffer: async p => buf(p), texture: async p => { assert.ok(existsSync(join(GAME, p)), p); return new THREE.Texture(); }, url: p => 'file://' + join(GAME, p) } };
const warn = console.warn; console.warn = (...a) => { if (a[0] !== 'cast detail') warn(...a); };
const cast = await createCast(R);
const refs = Object.keys(LOOKS);
await cast.preload(refs);
const packs = {};
for (const f of readdirSync(DIR)) if (f.endsWith('.glb')) packs[f.slice(0, -4)] = await readPack(buf('assets/cast/' + f));
const finite = v => Number.isFinite(v.x + v.y + v.z);

test('assets fit the budget and every pack is used', () => {
  const size = readdirSync(DIR).reduce((s, f) => s + statSync(join(DIR, f)).size, 0);
  assert.ok(size < 28 * 2 ** 20, `${(size / 2 ** 20).toFixed(1)} MB`);
  const used = new Set(refs.flatMap(r => LOOKS[r].parts.map(p => p.split('/')[0])));
  for (const p in packs) assert.ok(used.has(p), `unused pack ${p}`);
});

test('every expression and viseme has a recipe', () => {
  for (const f of FACES) assert.ok(EXPRESSIONS[f], f);
  for (const v of 'AEIOUMFLSCTRW') { assert.ok(VISEMES[v]); assert.equal(visemeOf(v), v); assert.ok('AEIOUMF'.includes(LEGACY[v])); }
  assert.deepEqual(['ch', 'sh', 'th', 'wq', 'kk', 'r', 'l'].map(visemeOf), ['C', 'C', 'T', 'W', 'S', 'R', 'L']);
  assert.equal(cast.visemes.keys, VISEME_KEYS);
});

for (const ref of refs) test(ref, () => {
  const L = LOOKS[ref], w = who(ref), bones = SKELS[L.b], names = new Set(bones.map(b => b[0]));
  assert.ok(w.known && w.def.owner === 'cast');
  assert.equal(L.rig, w.def.rig);
  assert.ok(Math.abs(L.height - w.height) < 0.03, `height ${L.height}`);
  for (const n of required(L.rig)) assert.ok(names.has(n), `bone ${n}`);
  const seen = new Set();
  for (const [n, p, ...xyz] of bones) {
    assert.ok(!p || seen.has(p), `${n} after its parent`); seen.add(n); assert.ok(xyz.every(Number.isFinite), n);
    if (n in RIGS[L.rig].parent) assert.equal(p, RIGS[L.rig].parent[n], `parent of ${n}`); else assert.ok(L.helpers[n], `${n} is a helper`);
  }
  for (const s in SOCKETS[L.rig]) assert.ok(L.sockets[s] && names.has(L.sockets[s].bone), `socket ${s}`);
  const pos = Object.fromEntries(bones.map(b => [b[0], b.slice(2)]));
  if (L.rig === 'biped') for (const s of ['_l', '_r']) {
    const [a, b, c] = ['upperarm', 'forearm', 'hand'].map(n => pos[n + s]);
    assert.ok(Math.abs(a[1] - c[1]) < 1e-3 && Math.abs(a[2] - b[2]) < 1e-3, 'T-pose arms');
    assert.ok(Math.abs(c[0]) > Math.abs(b[0]) && Math.abs(b[0]) > Math.abs(a[0]));
    assert.equal(Math.sign(c[0]), s === '_l' ? 1 : -1);
  }
  // geometry
  let lo = 1e9, hi = -1e9; const morphs = new Set();
  for (const part of L.parts) {
    const [pk, pt] = part.split('/'), P = packs[pk]?.parts[pt]; assert.ok(P, part);
    for (const j of P.bones) assert.ok(names.has(j), `${part} joint ${j}`);
    for (let i = 0; i < P.n; i++) {
      const s = P.weights[i * 4] + P.weights[i * 4 + 1] + P.weights[i * 4 + 2] + P.weights[i * 4 + 3]; if (Math.abs(s - 255) > 2) assert.fail(`${part} weights sum ${s}`);
      lo = Math.min(lo, P.pos[i * 3 + 1]); hi = Math.max(hi, P.pos[i * 3 + 1]);
    }
    const edge = I => { let m = 0; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3; if (I[i] >= P.n || I[i + 1] >= P.n || I[i + 2] >= P.n) assert.fail('index'); m = Math.max(m, Math.hypot(P.pos[a] - P.pos[b], P.pos[a + 1] - P.pos[b + 1], P.pos[a + 2] - P.pos[b + 2])); } return m; };
    const e0 = edge(P.index); for (const I of P.lods) { assert.ok(I.length <= P.index.length); assert.ok(edge(I) < Math.max(e0 * 3, L.height * 0.6), `${part} stretched LOD`); }
    for (const k in P.morphs || {}) { morphs.add(k); assert.ok(P.morphs[k].idx.every(i => i < P.n)); }
  }
  assert.ok(lo > -0.06 && lo < 0.05, `feet at ${lo}`);
  assert.ok(hi > L.height * 0.93, `top at ${hi}`);
  for (const k of ['jawOpen', 'blinkL', 'blinkR', 'smileL', 'smileR', 'frownL', 'browUpL', 'browDnR', 'browInL', 'wide', 'pucker', 'funnel', 'press', 'bite', 'eyeWide', 'squintL', 'cheekL']) assert.ok(morphs.has(k), `shape ${k}`);
  const st = cast.lib.stats()[ref]; assert.ok(st, 'loaded');
  assert.ok(st.tris[0] > 12000 && st.tris[0] < 60000, `${st.tris[0]} triangles`);
  assert.ok(st.tris[1] < 26000 && st.tris[2] < 9000, `coarse levels ${st.tris}`);
  assert.ok(st.tris[1] < st.tris[0] * 0.7 && st.tris[2] < st.tris[0] * 0.35, `lods ${st.tris}`);
  assert.ok(st.draws <= 12, `${st.draws} draws`);
});

test('figures run faces, effects and motion', () => {
  const cam = new THREE.PerspectiveCamera(40, 1.7, 0.1, 100); cam.position.set(0, 1.5, 4);
  for (const ref of refs) {
    const f = cast.create(ref, { seed: 2 });
    assert.ok(f.loaded, ref);
    for (const k of ['socket', 'attach', 'face', 'mouth', 'effect', 'update', 'reset', 'detail', 'dispose']) assert.equal(typeof f[k], 'function');
    for (const s in SOCKETS[f.rig]) { f.root.updateMatrixWorld(true); const p = f.socket(s).getWorldPosition(new THREE.Vector3()); assert.ok(finite(p) && p.y > 0 && p.y < f.height * 1.4, `${ref} ${s}`); }
    const ctx = { camera: cam, dist: 4, wind: 0.5 };
    FACES.forEach((e, i) => { f.face({ [e]: 1 }); f.mouth(0.7, 'AEIOUMF'[i % 7]); f.update(1 / 30, ctx); });
    for (const e of BODY_FX) { f.effect(e, 0.8); f.update(1 / 30, ctx); f.effect(e, 0); }
    // run, teleport, slow motion, a long hitch
    for (let i = 0; i < 40; i++) { f.root.position.z += 0.25; f.root.rotation.y = i * 0.1; f.update(1 / 30, ctx); }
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

test('springs settle back to rest', () => {
  const ref = refs.find(r => Object.values(LOOKS[r].helpers).some(h => h.k === 'spring' && !h.sway));
  const f = cast.create(ref); const c = f.motion.chains.find(c => !c.h.sway && !c.h.ear);
  if (!c) return;
  for (let i = 0; i < 10; i++) { f.root.position.x += 0.15; f.update(1 / 60, {}); }
  assert.ok(c.links[0].bone.quaternion.angleTo(new THREE.Quaternion()) > 1e-3, 'moves');
  for (let i = 0; i < 400; i++) f.update(1 / 60, { wind: 0 });
  assert.ok(c.links[0].bone.quaternion.angleTo(new THREE.Quaternion()) < 0.15, 'settles');
});

test('face timing', () => {
  const f = new Face({ auto: false }); f.set({ smile: 1 }); f.update(1 / 60);
  assert.ok(f.out.smileL > 0 && f.out.smileL < 0.5); for (let i = 0; i < 60; i++) f.update(1 / 60);
  assert.ok(f.out.smileL > 0.7);
  f.set({}); f.mouth(1, 'A'); for (let i = 0; i < 10; i++) f.update(1 / 60); assert.ok(f.out.jawOpen > 0.4);
  f.mouth(0, 'M'); for (let i = 0; i < 10; i++) f.update(1 / 60); assert.ok(f.out.jawOpen < 0.05);
  const g = new Face({ seed: 4 }); let blinked = false; for (let i = 0; i < 60 * (TUNE.blinkEverySec[1] + 1); i++) if (g.update(1 / 60).blinkL > 0.8) blinked = true;
  assert.ok(blinked);
});

test('a look that was not preloaded still builds', async () => {
  const c2 = await createCast(R); const f = c2.create(refs[0]); assert.ok(f.bones.hips); await c2.ready(); await null; assert.ok(f.loaded);
  f.dispose(); c2.trim(); c2.trim(); c2.trim(); assert.deepEqual(c2.lib.stats(), {});
});

test('every cast look exists', () => {
  for (const [id, def] of Object.entries(CHARACTERS)) if (def.owner === 'cast') for (const l of def.looks) assert.ok(LOOKS[`${id}:${l}`], `${id}:${l}`);
});

test('wings flutter, wider in flight', () => {
  const f = cast.create('godmother:blue', { seed: 1 }), w = f.helpers.wing_l; assert.ok(w && f.helpers.wing_r);
  const a = { char: 'godmother', pos: [0, 0, 0], mode: 'ground', pose: 'idle', speed: 0 }, ctx = { g: { actors: new Map([[1, a]]) } };
  const swing = () => { let lo = 9, hi = -9; for (let i = 0; i < 120; i++) { f.update(1 / 60, ctx); if (i > 60) { lo = Math.min(lo, w.rotation.y); hi = Math.max(hi, w.rotation.y); } } return hi - lo; };
  const idle = swing(); a.mode = 'fly'; const fly = swing();
  assert.ok(idle > 0.05 && fly > idle * 1.5, `${idle} ${fly}`);
  f.dispose();
});

test('long skirts tent over a stride and lie on the lap', () => {
  const f = cast.create('fiona:human', { seed: 1 }), G = f.motion.gown; assert.ok(G);
  const pitch = c => { const v = new THREE.Vector3(0, -1, 0).applyQuaternion(c.root.quaternion); return Math.atan2(v.z, -v.y); };
  const front = G.cs.reduce((a, b) => (b.fw > a.fw ? b : a)), back = G.cs.reduce((a, b) => (b.fw < a.fw ? b : a));
  f.forceSim = true;
  f.bones.thigh_l.rotation.x = -1; f.bones.thigh_r.rotation.x = 0.5;
  for (let i = 0; i < 30; i++) f.update(1 / 30, {});
  assert.ok(pitch(front) > 0.5 && pitch(back) < -0.1, `stride ${pitch(front)} ${pitch(back)}`);
  for (const s of ['l', 'r']) { f.bones['thigh_' + s].rotation.x = -1.5; f.bones['shin_' + s].rotation.x = 1.5; }
  for (let i = 0; i < 30; i++) f.update(1 / 30, {});
  assert.ok(pitch(front) > 1.2, `lap ${pitch(front)}`);
  const v = new THREE.Vector3(0, -1, 0).applyQuaternion(front.root.quaternion.clone().multiply(front.links[front.knee].bone.quaternion));
  assert.ok(v.y < -0.8, 'hem falls from the knee');
  f.dispose();
});

test('knees stay inside long skirts and come out for kicks', () => {
  const f = cast.create('fiona:ogre', { seed: 1 }), knee = f.skeleton.bones.find(b => b.name === 'tuck_shin_l'); assert.ok(knee);
  const gap = () => { f.update(1 / 30, {}); f.root.updateMatrixWorld(true); return knee.getWorldPosition(new THREE.Vector3()).distanceTo(f.bones.shin_l.getWorldPosition(new THREE.Vector3())); };
  for (const s of ['l', 'r']) { f.bones['thigh_' + s].rotation.x = -1.5; f.bones['shin_' + s].rotation.x = 1.5; }
  assert.ok(gap() > 0.1, 'seated knee is drawn in');
  f.bones.thigh_r.rotation.x = 0; f.bones.shin_r.rotation.x = 0; f.bones.thigh_l.rotation.x = -1.9; f.bones.shin_l.rotation.x = 0.1;
  assert.ok(gap() < 1e-3, 'kicking knee follows the leg');
  f.dispose();
});

const run = (f, n = 20) => { for (let i = 0; i < n; i++) f.update(1 / 60); return f.out; };

test('blended visemes apply directly', () => {
  const f = new Face({ auto: false }), w = { A: 0.5, O: 0.5 };
  f.mouth(0.1, 'A', w); w.A = 0; run(f);
  assert.ok(Math.abs(f.out.jawOpen - (VISEMES.A.jawOpen + VISEMES.O.jawOpen) / 2 * TUNE.blendJaw) < 0.02, 'copied and not scaled by open');
  assert.ok(f.out.funnel > 0.4);
  f.mouth(0.8, 'M', { M: 1 }); run(f); assert.ok(f.out.jawOpen < 0.05 && f.out.press > 0.9);
  f.mouth(0.5, 'E', { T: 1 }); run(f); assert.ok(f.out.tongueOut > 0.9);
  f.mouth(0.5, 'E', { L: 1 }); run(f); assert.ok(f.out.tongueUp > 0.9);
  f.mouth(0, 'M', {}); run(f, 60); assert.ok((f.out.jawOpen || 0) < 0.02 && (f.out.press || 0) < 0.02, 'empty weights rest');
});

test('speech lifts the brows and carries rounding over', () => {
  const f = new Face({ auto: false });
  f.mouth(0.6, 'A', { A: 0.6 }, 1); run(f); assert.ok(Math.max(f.out.browUpL, f.out.browUpR) > 0.3);
  f.life = 0; run(f); assert.ok(!f.out.browUpL && !f.out.cheekL);
  const g = new Face({ auto: false }); g.mouth(0.7, 'O'); run(g); g.mouth(0.7, 'S'); run(g, 4);
  assert.ok(g.visW.U > 0.05, 'rounding lingers');
  run(g, 60); assert.ok(!(g.visW.U > 0.02));
});

test('creases follow expression', () => {
  const f = new Face({ auto: false }); run(f); assert.ok(f.crease.every(x => x === 0));
  f.set({ surprise: 1 }); run(f, 60); assert.ok(f.crease[0] > 0.5 && f.crease[2] === 0);
  f.set({ angry: 1 }); run(f, 60); assert.ok(f.crease[2] > 0.5 && f.crease[0] < 0.1);
  f.set({ grin: 1 }); run(f, 60); assert.ok(f.crease[4] > 0.5);
  f.set({ disgust: 1 }); run(f, 60); assert.ok(f.crease[6] > 0.5);
});

test('figures read blended visemes from the line until the caller passes them', () => {
  const f = cast.create('shrek:human', { seed: 1 }), a = { char: 'shrek', pos: [0, 0, 0], line: { viseme: 'E', visemes: { T: 1 }, stress: 0 } }, ctx = { g: { actors: new Map([[1, a]]) } };
  for (let i = 0; i < 10; i++) { f.mouth(0.5, 'E'); f.update(1 / 60, ctx); }
  assert.ok(f.faceRig.out.tongueOut > 0.8);
  for (let i = 0; i < 20; i++) { f.mouth(0.5, 'E', { L: 1 }); f.update(1 / 60, ctx); }
  assert.ok(f.faceRig.out.tongueUp > 0.8 && !(f.faceRig.out.tongueOut > 0.05));
  a.line = null; for (let i = 0; i < 30; i++) { f.mouth(0, 'M'); f.update(1 / 60, ctx); }
  assert.ok(!(f.faceRig.out.tongueUp > 0.05));
  f.dispose();
});

test('every look has a contact proxy that follows the pose', () => {
  const parts = new Set('head neck torso arm hand leg foot skirt tail'.split(' '));
  for (const ref of refs) {
    assert.ok(PROXIES[ref], ref);
    const f = cast.create(ref); assert.ok(f.proxy.length >= 12, ref);
    for (const c of f.proxy) { assert.ok(f.bones[c.bone] && parts.has(c.part), `${ref} ${c.name}`); assert.ok(c.r > 0 && c.r < f.height * 0.5 && [...c.a, ...c.b].every(Number.isFinite), `${ref} ${c.name}`); }
    for (const p of ['head', 'torso', 'leg']) assert.ok(f.proxy.some(c => c.part === p), `${ref} ${p}`);
    const L = LOOKS[ref]; assert.ok(fitProxy({ ...L, bones: SKELS[L.b] }).length >= 10);
    f.dispose();
  }
  const f = cast.create('shrek:ogre'); f.root.position.set(3, 0, 1); f.root.updateMatrixWorld(true);
  const h = f.bones.hand_l.getWorldPosition(new THREE.Vector3());
  const hit = f.contact(h.clone().add(new THREE.Vector3(0, 1, 0)), 0.05, c => c.part === 'hand' || c.part === 'arm');
  assert.ok(hit.dist > 0.5 && hit.dist < 1 && hit.normal.y > 0.9, `${hit.dist}`);
  const chest = f.bones.chest.getWorldPosition(new THREE.Vector3());
  assert.ok(f.contact(chest).dist < 0, 'inside the chest');
  f.bones.upperarm_l.rotation.z = -1.2;
  const arm = f.proxyWorld().find(c => c.name === 'forearm_l'); assert.ok(arm.a.y < h.y - 0.2);
  f.dispose();
});

test('loose hair trails the head and settles', () => {
  const f = cast.create('fiona:human', { seed: 1 }), S = f.uniforms.uSway.value;
  f.update(1 / 60, {}); for (let i = 0; i < 6; i++) { f.root.position.x += 0.03; f.update(1 / 60, {}); }
  assert.ok(S.x < -0.001 && Math.abs(S.x) <= TUNE.swayMax * 1.01, `${S.x}`);
  for (let i = 0; i < 180; i++) f.update(1 / 60, {});
  assert.ok(Math.abs(S.x) < 0.001);
  assert.ok(f.meshes.some(m => m.userData.groom) && f.meshes.some(m => m.userData.fringe));
  f.detail(0.5); assert.ok(f.meshes.filter(m => m.userData.fringe).every(m => !m.visible));
  f.dispose();
});
