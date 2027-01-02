import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as THREE from '../runtime/three.js';
import { readPack } from '../runtime/core/pack.js';
import { Engine } from '../runtime/core/engine.js';
import { mannequin, Figure } from '../runtime/core/figure.js';
import { BONES, BONE, PARENTS } from '../runtime/core/rig.js';
import { install, Pose, Skel, TIERS } from '../runtime/anim/index.js';
import { NB, B, BODY, KIT } from '../runtime/anim/skeleton.js';
import { qangle } from '../runtime/anim/math.js';

const buf = fs.readFileSync(new URL('../assets/anim/clips.bin', import.meta.url));
const pack = await readPack(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
async function setup(o = {}, tier = 'high') {
  const engine = new Engine({ tier, fixedStep: true });
  engine.camera.position.set(0, 1.6, 4); engine.camera.updateMatrixWorld();
  const anim = await install(engine, { packs: [pack], ...o });
  const mk = (opt = {}, h = 1.75) => { const f = mannequin(h); engine.scene.add(f.root); return anim.animator(f, { seed: 3, fidget: false, ...opt }); };
  return { engine, anim, mk };
}
const run = (a, sec, dt = 1 / 60, each) => { for (let i = 0; i < Math.round(sec / dt); i++) { each?.(dt, i * dt); a.figure.update(dt); } };
const finite = f => { for (const v of f.pose.q) assert.ok(Number.isFinite(v)); for (const v of f.pose.hips) assert.ok(Number.isFinite(v)); };
const near = (a, b, e, msg) => assert.ok(Math.abs(a - b) <= e, `${msg || ''} ${a} vs ${b}`);
const quiet = fn => { const w = console.warn; console.warn = () => {}; try { return fn(); } finally { console.warn = w; } };

test('every clip decodes to sane motion', async () => {
  const { anim } = await setup(); const sk = new Skel(), p = new Pose();
  assert.ok(anim.list().length >= 60);
  for (const n of anim.list()) {
    const c = anim.lib.get(n).decode(), m = c.m;
    assert.ok(m.cat && m.dur > 0 && m.src, n);
    for (let i = 0; i <= 8; i++) {
      sk.fk(c.sample((c.dur * i) / 8, p, true, false));
      for (const v of sk.wp) assert.ok(Number.isFinite(v) && Math.abs(v) < 6, n);
      if (!m.noik && !m.posture && !m.to) for (const b of [B.ftL, B.ftR]) assert.ok(sk.wp[b * 3 + 1] > -0.06, `${n} foot under floor ${sk.wp[b * 3 + 1]}`);
    }
    if (c.loop) for (let b = 0; b < NB; b++) assert.ok(qangle(c.q, b * 4, c.q, (c.n - 1) * NB * 4 + b * 4) < 0.05, `${n} loop seam ${BODY[b]}`);
    for (const h of m.hits || []) assert.ok(h.t > 0 && h.t < c.dur && m.events.some(e => e[1] === 'hit' && e[0] === h.t), n);
    if (m.cat === 'loco' && m.speed) assert.ok(m.speed > 0.3 && m.speed < 9, n);
  }
});

test('no romantic clips', async () => {
  const { anim } = await setup();
  for (const n of anim.list()) assert.ok(!/kiss|sexy|flirt|seduc|romanc/.test(n), n);
});

test('names, aliases, fallbacks and mirroring', async () => {
  const { anim } = await setup();
  assert.equal(anim.resolve('die'), 'die_back');
  assert.equal(anim.resolve('talk_angry_7'), 'talk_angry');
  assert.equal(anim.resolve('walk', { sex: 'f' }), 'walk_f');
  assert.ok(anim.lib.find('present_l').mirror);
  assert.ok(anim.lib.find('wave@m').mirror);
  assert.equal(anim.has('nonsense'), false);
  assert.ok(anim.list('talk').includes('listen'));
});

test('skeleton fit round trip and IK', () => {
  const f = mannequin(1.4), sk = new Skel(f.joints), p = new Pose(), q = new Pose();
  p.p.set([0.1, 0.9, -0.2]); sk.fit(p); q.copy(p); sk.unfit(q); near(q.p[1], 0.9, 1e-5);
  sk.write(p, f.pose); sk.read(f.pose, q); near(q.p[1], p.p[1], 1e-5);
  sk.fk(p); const L = sk.limbs[1], u = L.u * 3, t = [sk.wp[u] - 0.1, sk.wp[u + 1] - 0.2, sk.wp[u + 2] + 0.25];
  sk.ik(p, 1, ...t, -0.5, -1, 0); near(sk.wp[L.e * 3 + 2], t[2], 2e-3);
  sk.ikSwing(p, 1, t[0], t[1] + 0.05, t[2]); near(sk.wp[L.e * 3 + 1], t[1] + 0.05, 2e-3);
});

test('locomotion keeps planted feet still', async () => {
  const { mk } = await setup(); const a = mk({ vary: false }); const f = a.figure;
  let steps = 0; a.on('step', () => steps++);
  a.move(1.4); run(a, 1, 1 / 60, dt => { f.root.position.z += 1.4 * dt; });
  let slide = 0, n = 0; const prev = [null, null];
  run(a, 3, 1 / 60, dt => {
    f.root.position.z += 1.4 * dt;
    ['toeL', 'toeR'].forEach((b, i) => { const p = f.worldOf(b); if (a.feet[i].lock && prev[i] && a.out.c[14 + i] > 0.9) { slide += Math.hypot(p.x - prev[i].x, p.z - prev[i].z); n++; } prev[i] = a.feet[i].lock ? p : null; });
  });
  assert.ok(steps >= 5, `steps ${steps}`); assert.ok(n > 30); assert.ok(slide / n * 60 < 0.25, `slide ${slide / n * 60} m/s`);
  for (const d of [1.57, -1.57, 3.14, 0.9, 2.2]) { a.move(1, d); run(a, 0.5); finite(f); }
  a.move(new THREE.Vector3(0, 0, 5)); run(a, 0.6); assert.ok(a.state.moving); finite(f);
  a.move(0); run(a, 1); assert.equal(a.state.moving, false);
});

test('autoMove derives speed', async () => {
  const { mk } = await setup(); const a = mk({ autoMove: true });
  run(a, 1, 1 / 60, dt => { a.figure.root.position.z += 3 * dt; }); near(a.state.speed, 3, 0.2);
});

test('hitAt lands on time and actions finish', async () => {
  const { mk } = await setup(); const a = mk(); run(a, 0.2);
  let t = 0, at = -1;
  const h = a.act('sword_attack', { hitAt: 0.3, onHit: () => { at = t; } });
  run(a, 2, 1 / 120, dt => { t += dt; });
  near(at, 0.3, 0.02); assert.equal(await h.promise, true); assert.ok(h.done);
  assert.ok(a.figure.root.position.z > 0.2, 'root motion applied');
  const d = a.act('die_back'); run(a, 4); assert.ok(d.active); assert.equal(a.state.posture, 'lie');
  d.release(); run(a, 0.1); assert.ok(d.done);
  const miss = quiet(() => a.act('no_such_thing')); assert.ok(miss.done && miss.missing);
});

test('queue, layers, hold key, seek', async () => {
  const { mk } = await setup(); const a = mk(); run(a, 0.1);
  a.act('fist_jab'); const q = a.act('fist_cross', { queue: 1 }); run(a, 2); assert.equal(await q.promise, true);
  a.layer('x', 'drink_idle', { mask: 'armR' }); run(a, 0.5); a.layer('x', null); run(a, 0.5); assert.equal(a.layers.size, 0);
  const k = a.act('point', { hold: 'key' }); run(a, 3); assert.ok(k.active); near(k.t, 1, 0.01); k.release(); run(a, 2); assert.ok(k.done);
  const s = a.act('wave'); s.seek(1); run(a, 0.5); near(s.t, 1, 1e-6); a.stop(); assert.equal(await s.promise, false);
  a.move(1.4); run(a, 0.5); const w = a.act('wave'); assert.ok(w.mask, 'gesture masks to upper body while moving'); run(a, 0.5); finite(a.figure);
});

test('turn in place and sitting', async () => {
  const { mk } = await setup(); const a = mk(); run(a, 0.2);
  a.turn(Math.PI / 2); run(a, 2.5); near(a.yaw, Math.PI / 2, 0.05);
  a.turn(0.3); run(a, 1); near(a.yaw, Math.PI / 2 + 0.3, 0.05);
  a.play('sit'); run(a, 0.3); assert.equal(a.state.act, 'sit_down'); run(a, 3); assert.equal(a.state.posture, 'sit');
  a.play(null); run(a, 3); assert.equal(a.state.posture, 'stand');
});

test('look, reach, hold, flinch', async () => {
  const { mk } = await setup(); const a = mk({ vary: false }); run(a, 0.2);
  a.lookAt([3, 1.6, 3]); run(a, 1.5); near(a.state.lookYaw, Math.PI / 4, 0.15);
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(a.figure.bone('head').getWorldQuaternion(new THREE.Quaternion()));
  near(Math.atan2(fwd.x, fwd.z), Math.PI / 4, 0.2);
  const target = new THREE.Vector3(-0.25, 1.3, 0.4); let touched = false;
  const r = a.reach('R', target, { touch: true, onTouch: () => { touched = true; assert.ok(a.figure.worldOf('handR').distanceTo(target) < 0.15); } });
  run(a, 1.5); assert.ok(touched); assert.equal(await r.promise, true);
  const sword = new THREE.Group(); a.hold(sword, { kind: 'sword' }); run(a, 1);
  assert.equal(a.state.base, 'sword_idle'); const tip = a.tipOf('R'); assert.ok(tip[2] > 0.5 && tip[1] > 1.2, String(tip));
  a.hold(null); run(a, 0.5); assert.equal(sword.parent, null);
  a.flinch([0, 0, -1], 1); a.freeze(0.05); run(a, 0.5); finite(a.figure);
  a.aim([2, 1.5, 4]); run(a, 0.5); finite(a.figure);
});

test('contact against another body', async () => {
  const { mk } = await setup(); const a = mk(), b = mk(); b.figure.root.position.set(0, 0, 0.75); b.figure.root.rotation.y = Math.PI; b.reset();
  run(b, 0.2); run(a, 0.2);
  a.reach('R', { on: b, part: 'shoulderL' }); run(a, 1);
  assert.ok(a.figure.worldOf('handR').distanceTo(b.figure.worldOf('uaL')) < 0.25);
  a.reach('R', null); a.act('fist_cross', { target: b }); run(a, 0.3); finite(a.figure);
});

test('feet follow uneven ground', async () => {
  const { mk } = await setup(); const a = mk({ vary: false, ground: x => (x > 0 ? 0.15 : 0) }); run(a, 1);
  near(a.figure.worldOf('ftL').y - a.figure.worldOf('ftR').y, 0.15, 0.05);
});

test('intent drives talking and gestures', async () => {
  const { mk } = await setup(); const a = mk(); run(a, 0.2);
  Object.assign(a.figure.intent, { mood: 'angry', moodK: 0.9, energy: 0.8, speaking: true, beat: 0, beatId: 0 });
  run(a, 1.5); assert.equal(a.perf.cur.clip.name, 'talk_angry');
  a.figure.intent.beatId = 1; a.figure.intent.beat = 0.8; a.figure.intent.gesture = { name: 'shrug', id: 1, k: 1 };
  run(a, 0.3); assert.equal(a.state.act, 'shrug');
  for (const [i, g] of ['lean_in', 'open', 'sigh', 'startle', 'nod', 'explain', 'point'].entries()) { a.figure.intent.gesture = { name: g, id: 10 + i }; run(a, 0.4); finite(a.figure); }
  Object.assign(a.figure.intent, { speaking: false, listening: true, mood: 'sad', gesture: null }); run(a, 4);
  assert.equal(a.perf.kind, 'listen'); assert.equal(a.state.base, 'idle_sad');
});

test('deterministic and tier independent', async () => {
  const once = async tier => { const { mk } = await setup({}, tier); const a = mk({ seed: 'x' }); a.move(2); run(a, 0.5); a.act('wave'); run(a, 0.5); finite(a.figure); return Array.from(a.figure.pose.q); };
  assert.deepEqual(await once('high'), await once('high'));
  for (const t of Object.keys(TIERS)) await once(t);
});

test('child proportions and age gaits', async () => {
  const { mk } = await setup(); const a = mk({ age: 9 }, 1.3); a.move(1); run(a, 1, 1 / 60, dt => { a.figure.root.position.z += dt; });
  assert.equal(a.gait.key, 'child'); finite(a.figure);
  a.move(0); a.play('sit', { shift: false }); run(a, 1); finite(a.figure);
});

test('bridge follows a host skeleton', async () => {
  const { anim, mk } = await setup();
  const host = mk({ seed: 9 }); host.figure.root.position.set(2, 0, 1); host.figure.root.rotation.y = 0.5;
  const prop = new THREE.Object3D(); host.figure.bone('handR').add(prop);
  const f = mannequin(1.75); anim.engine.scene.add(f.root);
  const b = anim.follow(f, host.figure, { props: 'carry' });
  assert.equal(b.map.uaL, 'uaL'); assert.notEqual(prop.parent, host.figure.bone('handR'));
  host.act('sword_attack'); run(host, 0.3); f.update(0.016);
  for (const n of ['handR', 'ftL', 'head']) assert.ok(f.worldOf(n).distanceTo(host.figure.worldOf(n)) < 0.03, n);
  const a = anim.animator(f, { seed: 1 }); b.set({ upper: 0 }, 0.1); run(a, 0.5);
  assert.ok(f.worldOf('ftL').distanceTo(host.figure.worldOf('ftL')) < 0.05); finite(f);
  b.dispose(); assert.equal(prop.parent, host.figure.bone('handR'));
});

test('bridge maps foreign names and an A-pose', async () => {
  const { anim } = await setup(); const src = mannequin(1.75);
  const names = { hips: 'mixamorigHips', spine: 'mixamorigSpine', chest: 'mixamorigSpine1', chest2: 'mixamorigSpine2', neck: 'mixamorigNeck', head: 'mixamorigHead' };
  for (const [s, S] of [['L', 'Left'], ['R', 'Right']]) Object.assign(names, { ['clav' + s]: `mixamorig${S}Shoulder`, ['ua' + s]: `mixamorig${S}Arm`, ['fa' + s]: `mixamorig${S}ForeArm`, ['hand' + s]: `mixamorig${S}Hand`, ['th' + s]: `mixamorig${S}UpLeg`, ['sh' + s]: `mixamorig${S}Leg`, ['ft' + s]: `mixamorig${S}Foot`, ['toe' + s]: `mixamorig${S}ToeBase` });
  const root = new THREE.Group(), bones = [];
  for (let i = 0; i < 26; i++) { if (!names[BONES[i]]) { bones.push(null); continue; } const b = new THREE.Bone(); b.name = names[BONES[i]]; b.position.copy(src.bones[i].position); (PARENTS[i] < 0 ? root : bones[PARENTS[i]]).add(b); bones.push(b); }
  bones[BONE.uaL].rotation.z = -0.7; bones[BONE.uaR].rotation.z = 0.7; root.updateMatrixWorld(true);
  const list = bones.filter(Boolean), skel = new THREE.Skeleton(list);
  assert.equal(anim.autoMap(skel).faR, 'mixamorigRightForeArm');
  const f = mannequin(1.75), b = anim.follow(f, { host: root });
  bones[BONE.uaL].rotation.z = -1.4; f.update(0.016);
  assert.ok(f.worldOf('handL').distanceTo(bones[BONE.handL].getWorldPosition(new THREE.Vector3())) < 0.03);
  b.dispose();
  const g = mannequin(1.75), a = anim.animator(g); const r = anim.follow(g, { host: root }, { reverse: true }); a.play('sit', { shift: false }); run(a, 0.5);
  assert.ok(g.worldOf('shL').distanceTo(bones[BONE.shL].getWorldPosition(new THREE.Vector3())) < 0.05); r.dispose();
});

test('crowd bake', async () => {
  const { anim } = await setup(); const f = mannequin(1.75);
  const bake = anim.bakeCrowd(['idle', 'walk'], { joints: f.joints, fps: 10 });
  assert.equal(bake.width, NB * 3); assert.equal(bake.remap[BONE.idxL], B.handL);
  const c = bake.clips.walk; assert.ok(c.speed > 1);
  // the hand joint lands where fk puts it
  const sk = new Skel(f.joints), p = sk.fit(anim.lib.get('walk').sample(0, new Pose())); sk.fk(p);
  const o = (c.row * bake.width + B.handL * 3) * 4, j = new THREE.Vector3().fromArray(f.joints, BONE.handL * 3), d = bake.data;
  const y = d[o + 4] * j.x + d[o + 5] * j.y + d[o + 6] * j.z + d[o + 7]; near(y, sk.wp[B.handL * 3 + 1], 1e-3);
});

test('runtime clips and empty library', async () => {
  const e = new Engine({}); const anim = await install(e, { packs: [] });
  const f = mannequin(); const a = anim.animator(f); a.move(1); run(a, 0.3); finite(f);
  const p = new Pose(); anim.addClip({ name: 'custom', dur: 1, loop: true, q: [...p.q, ...p.q], p: [...p.p, ...p.p] });
  a.play('custom'); run(a, 0.3); assert.equal(a.state.base, 'custom'); anim.dispose(); assert.equal(f.anim, null);
});

test('bridge handles pivots, late props, unnamed rigs and recording', async () => {
  const { anim } = await setup(); const src = mannequin(1.75);
  const build = named => {
    const root = new THREE.Group(), arm = new THREE.Group(), bones = []; root.add(arm);
    for (let i = 0; i < 26; i++) { const b = new THREE.Bone(); b.name = named ? BONES[i] : 'j' + i; b.position.copy(src.bones[i].position); (PARENTS[i] < 0 ? arm : bones[PARENTS[i]]).add(b); bones.push(b); }
    root.updateMatrixWorld(true);
    const mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry()); mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4()); arm.add(mesh);
    return { root, arm, bones };
  };
  const H = build(false), m = anim.autoMap(H.root);
  for (const n of ['hips', 'head', 'uaL', 'faR', 'handL', 'thR', 'shL', 'ftR', 'clavL']) assert.equal(m[n], 'j' + BONE[n], n);
  const G = build(true); G.arm.rotation.x = 0.5; G.arm.position.y = 0.3;
  const f = mannequin(1.75), b = anim.follow(f, { root: G.root, bones: G.bones, map: [] }, { props: 'carry' });
  const prop = new THREE.Object3D(); G.bones[BONE.handR].add(prop); f.update(0.016);
  assert.notEqual(prop.parent, G.bones[BONE.handR]);
  assert.ok(f.worldOf('head').distanceTo(G.bones[BONE.head].getWorldPosition(new THREE.Vector3())) < 0.03, 'pivot carried');
  const def = b.record('rec', 1, t => { G.bones[BONE.uaL].rotation.z = -t; }, { fps: 10 });
  anim.addClip(def); assert.ok(anim.has('rec')); assert.equal(def.p.length, 33);
  b.dispose(); assert.equal(prop.parent, G.bones[BONE.handR]);
});

test('very short hitAt starts late in the clip', async () => {
  const { mk } = await setup(); const a = mk(); run(a, 0.2);
  let t = 0, at = -1; const h = a.act('sword_heavy', { hitAt: 0.08, onHit: () => { at = t; } });
  assert.ok(h.t > 0.3, `starts at ${h.t}`); assert.ok(h.pre <= 2.6);
  run(a, 0.5, 1 / 120, dt => { t += dt; }); near(at, 0.08, 0.01);
});

test('wind-up holds and releases', async () => {
  const { mk } = await setup(); const a = mk(); run(a, 0.2);
  let hits = 0, t = 0, at = -1;
  const h = a.act('sword_attack', { hold: 'windup', windup: 0.4, onHit: () => { hits++; at = t; } });
  run(a, 2); assert.equal(hits, 0); assert.ok(h.winding && h.held && h.t < h.hitT);
  h.release(0.1); run(a, 0.5, 1 / 120, dt => { t += dt; }); assert.equal(hits, 1); near(at, 0.1, 0.012);
  run(a, 1); t = 0; at = -1;
  a.act('fist_cross', { windup: 0.8, onHit: () => { at = t; } }); run(a, 1.2, 1 / 120, dt => { t += dt; }); near(at, 0.8, 0.02);
  for (const n of ['sword_attack', 'sword_attack_2', 'sword_heavy', 'sword_thrust', 'fist_jab', 'fist_cross', 'fist_kick']) { const c = a.clip(n); assert.ok(c.windup > 0 && c.windup < c.hit, n); }
});

test('long fast dodge, open-ended freeze, phase lock', async () => {
  const { mk } = await setup(); const a = mk(); run(a, 0.2);
  a.act('dodge_l', { travel: 4, dur: 0.36 }); run(a, 0.4); near(a.figure.root.position.x, 4, 0.05); finite(a.figure);
  a.act('fist_jab', { travel: 1, dir: 0, dur: 0.3 }); run(a, 0.4); near(a.figure.root.position.z, 1, 0.05);
  a.freeze(); const t0 = a.time; run(a, 1); assert.equal(a.time, t0); a.freeze(false); run(a, 0.1); assert.ok(a.time > t0);
  const t1 = a.time; a.figure.update(0); assert.equal(a.time, t1);
  const b = mk({ seed: 77 }); a.stop(0); a.play('clap', { phase: 0.25 }); b.play('clap', { phase: 0.25 });
  for (let i = 0; i < 10; i++) { a.setPhase(i / 10); b.baseHandle.setPhase(i / 10); a.figure.update(0.016); b.figure.update(0.03); }
  near(a.state.phase, 0.9, 1e-6); near(b.state.phase, 0.9, 1e-6);
  a.seek(null); run(a, 0.1); assert.ok(a.state.phase > 0.9);
  b.play(null); b.move(1.4); b.setPhase(0.5); run(b, 0.3); near(b.state.phase, 0.5, 1e-6);
});

test('seated children dangle their feet', async () => {
  const { mk } = await setup(); const kid = mk({ age: 5 }, 1.12), adult = mk({ vary: false });
  kid.play('sit', { shift: false }); adult.play('sit', { shift: false }); run(kid, 1); run(adult, 1);
  assert.ok(kid.state.dangling); assert.ok(kid.figure.worldOf('ftL').y > 0.1);
  assert.ok(adult.figure.worldOf('ftL').y < 0.14); assert.ok(!adult.state.dangling);
  adult.setSeat(0.75); run(adult, 0.5); assert.ok(adult.state.dangling); finite(adult.figure);
});

test('reset settles pose and look with dt = 0', async () => {
  const { mk } = await setup(); const a = mk(); run(a, 0.3);
  a.play('sit'); a.lookAt([3, 1.2, 3]); a.figure.intent = { mood: 'sad', moodK: 1 }; a.reset(); a.figure.update(0);
  assert.equal(a.state.posture, 'sit'); near(a.state.lookYaw, Math.PI / 4, 0.2); assert.ok(a.perf.mood[1] > 1);
});

test('a parry meets the blade', async () => {
  const { mk } = await setup(); const a = mk({ vary: false }), b = mk({ vary: false });
  b.figure.root.position.set(0, 0, 1.9); b.figure.root.rotation.y = Math.PI;
  for (const x of [a, b]) { x.hold(new THREE.Group(), { kind: 'sword' }); x.reset(); run(x, 0.3); }
  let gap = 9;
  const seg = x => { const o = new Float32Array(6); x.trail('R', 1, 0, o); return o; };
  a.act('sword_attack', { hitAt: 0.4, target: b, onHit: (e, h) => {
    const p = seg(a), q = seg(b), at = (s, u) => [0, 1, 2].map(i => s[i] + (s[i + 3] - s[i]) * u);
    for (let i = 0; i <= 30; i++) for (let j = 0; j <= 30; j++) { const u = at(p, i / 30), v = at(q, j / 30); gap = Math.min(gap, Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2])); }
    h.deflect();
  } });
  for (let i = 0; i < 60; i++) { if (i === 12) b.act('sword_block', { target: a }); a.figure.update(1 / 60); b.figure.update(1 / 60); }
  assert.ok(gap < 0.08, `gap ${gap}`);
});

test('clips encoded in JS decode', async () => {
  const { Writer, readFile } = await import('../tools/anim/pack.mjs');
  const { anim } = await setup(); const c = anim.lib.get('sword_attack').decode();
  const w = new Writer(); w.add({ name: 'x', dur: c.dur, q: c.q, p: c.p, c: c.c, rm: c.rm, cat: 'fight' });
  w.copy(readFile(new URL('../assets/anim/clips.bin', import.meta.url)), 'walk');
  const f = `/tmp/anim-test-${process.pid}.bin`; w.save(f); await anim.load([readFile(f)]); fs.unlinkSync(f);
  const d = anim.lib.get('x').decode();
  for (let i = 0; i < c.n * NB; i += 37) assert.ok(qangle(c.q, i * 4, d.q, i * 4) < 0.02);
  near(d.rootAt(c.dur)[2], c.rootAt(c.dur)[2], 0.005);
});

test('crowd props ride the hand', async () => {
  const { anim } = await setup(); const f = mannequin(1.75);
  const bake = anim.bakeCrowd(['sword_idle'], { joints: f.joints, fps: 10 });
  const geo = new THREE.BoxGeometry(0.1, 0.1, 0.1), n = geo.attributes.position.count;
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 4), 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  const c = anim.crowd(bake, { geometry: geo, count: 5, props: [{ geometry: new THREE.BoxGeometry(0.02, 0.8, 0.02), kind: 'sword' }] });
  assert.equal(c.object.children.length, 1); c.setPhase(0.5); c.play(0, 'sword_idle'); c.update(0.1); c.dispose();
});
