// The shared animation runtime, driven without a renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/shrek-the-third/vendor/three.module.min.js';
import { CLIPS, FACES, BODY_FX, EMOTIONS, HELD } from '../../../games/shrek-the-third/core/vocab.js';
import { SOCKETS } from '../../../games/shrek-the-third/core/rig.js';
import { LIB, LOCO } from '../../../games/shrek-the-third/beasts/rt/clips.js';
import { EXPR } from '../../../games/shrek-the-third/beasts/rt/face.js';
import { EXTRA } from '../../../games/shrek-the-third/beasts/meta.js';
import { gaitParams, stepCycle } from '../../../games/shrek-the-third/beasts/rt/gait.js';
import { CROWD_KINDS, CROWD_ANIMS, createCrowd } from '../../../games/shrek-the-third/beasts/rt/crowd.js';
import { gripFor } from '../../../games/shrek-the-third/beasts/rt/grips.js';
import { TUNE } from '../../../games/shrek-the-third/beasts/rt/tuning.js';
import { makeCast, spawn, play, finite, dirOf, sockAt, fakeR } from './harness.mjs';

const K = await makeCast(0);
const still = o => ({ still: true, ...o });

test('every clip and expression exists', () => {
  assert.deepEqual(Object.keys(CLIPS).filter(k => !LIB[k]), []);
  assert.deepEqual([...FACES, ...EXTRA.FACES].filter(k => !EXPR[k]), []);
});

test('figures offer the contract surface', async () => {
  await K.preload(['shrek', 'townsman']);
  const s = spawn(K, 'shrek:royal');
  assert.equal(s.f.id, 'shrek'); assert.equal(s.f.costume, 'royal'); assert.ok(s.f.root.isObject3D && s.f.height > 2 && s.f.bones.head);
  for (const n of SOCKETS) assert.ok(s.f.socket(n).isObject3D, n);
  const o = new THREE.Group(); s.f.attach('handR', o); assert.equal(o.parent, s.f.socket('handR'));
  s.a.scale = 2; s.a.height *= 2; s.step(); assert.equal(s.f.root.scale.x, 2);
  s.f.teleport(); s.f.setLod(1); s.step(); assert.equal(s.f.curLod, 1);
  s.f.dispose(); K.trim(); K.trim();
});

for (const id of ['shrek', 'fiona', 'donkey', 'dragon', 'dronkey', 'harold', 'bird', 'tree', 'gingy', 'baby']) test(`${id} plays every clip`, () => {
  const s = spawn(K, id); s.step(0.1);
  const lim = Math.max(s.f.height, s.f.extent) * 2.5;
  for (const [n, m] of Object.entries(CLIPS)) {
    if (m.loop) { s.a.base = n; s.a.speed = LOCO[n] ? 2 : 0; s.step(0.3, 0.1); }
    else { s.a.base = 'idle'; s.a.speed = 0; play(s.a, n, { hold: true }); s.step(m.dur, m.dur / 6); }
    assert.ok(finite(s.f), `${n} produced NaN`);
    assert.ok(s.at('hips').length() < lim, `${n} threw the body away`);
    s.a.act = null;
  }
  s.f.dispose();
});

test('planted feet keep pace with the ground', () => {
  const R = { L: 0.9, scaleW: 1, style: {} };
  for (const v of [0.8, 1.5, 3, 6]) {
    const g = gaitParams(R, v), a = stepCycle(0.2 * g.duty, g.duty, {}), b = stepCycle(0.6 * g.duty, g.duty, {});
    const moved = (a.a - b.a) * g.stride * g.duty * R.L, dt = 0.4 * g.duty / g.cad;
    assert.ok(Math.abs(moved / dt - v) < 1e-6, `${v}`);
  }
  assert.ok(gaitParams(R, 1.2).run < 0.1 && gaitParams(R, 5).run > 0.9);
});

test('feet do not slide on real bodies', () => {
  for (const [id, v, bone] of [['townsman', 1.5, 'footL'], ['townsman', 5, 'footL'], ['shrek', 2, 'footL'], ['donkey', 1.5, 'frontFootL']]) {
    const s = spawn(K, id, { speed: v }), dt = 1 / 60, rest = s.f.S.rest[s.f.S.i(bone)].y + 0.01 * s.f.height;
    const go = () => { s.a.pos[2] += v * dt; s.step(dt, dt); };
    for (let i = 0; i < 60; i++) go();
    let prev = s.at(bone), drift = 0, n = 0;
    for (let i = 0; i < 150; i++) { go(); const p = s.at(bone); if (p.y < rest && prev.y < rest) { drift += Math.abs(p.z - prev.z); n++; } prev = p; }
    assert.ok(n > 10 && drift / n / (v * dt) < 0.1, `${id} at ${v}: ${(drift / n / (v * dt)).toFixed(3)}`);
  }
});

test('strikes reach full extension on their contact time', () => {
  for (const [clip, bone] of [['jab', 'handL'], ['jab2', 'handR'], ['thrust', 'handR'], ['kick', 'footR'], ['kick_high', 'footR'], ['shove', 'handR']]) {
    const s = spawn(K, 'townsman', { base: 'fight_idle' }); s.step(0.5);
    const act = play(s.a, clip, { hold: true }); let best = -9, at = 0;
    while (act.t < act.dur) { s.step(0.01, 0.01); const z = s.at(bone).z; if (z > best + 1e-3) { best = z; at = act.t; } }
    assert.ok(Math.abs(at - CLIPS[clip].hits[0]) <= 0.025, `${clip} peaks at ${at.toFixed(2)}`);
  }
});

test('seats, beds, saddles and arms', () => {
  let s = spawn(K, 'townsman', { base: 'sit', data: still({ seat: 0.6 }) }); s.step(0.4); assert.ok(Math.abs(s.at('hips').y - 0.7) < 0.08);
  s = spawn(K, 'gingy', { scale: 4, base: 'sit', data: still({ seat: 0.34 }) }); s.step(0.4); assert.ok(Math.abs(s.at('hips').y - 0.38) < 0.05);
  s = spawn(K, 'townsman', { base: 'lie', data: still({ seat: 0 }) }); s.step(0.4); assert.ok(s.at('head').y < 0.3 && s.at('head').z < -0.4);
  s = spawn(K, 'townsman', { base: 'lie', data: still({ seat: 0.8 }) }); s.step(0.4); assert.ok(s.at('head').y > 0.8);
  s = spawn(K, 'donkey', { base: 'lie', data: still({ seat: 0.5 }) }); s.step(0.4); assert.ok(s.at('hips').y > 0.5 && s.at('hips').y < 1);
  for (const base of ['ride', 'ride_gallop', 'broom_ride', 'carried']) { s = spawn(K, 'townsman', { base }); s.step(0.4); assert.ok(s.at('hips').y < 0.3, base); }
  s = spawn(K, 'charming', { base: 'broom_ride', mode: 'fixed', mount: { on: { kind: 'broom', id: 'b' }, off: [0, -0.75, 0], socket: null } }); s.step(0.4); assert.ok(Math.abs(s.at('hips').y - 0.85) < 0.1);
});

test('carried characters rest in the carrier\'s arms', () => {
  const g = { actors: new Map() }, V = { figs: new Map() };
  const add = (id, o) => { const s = spawn(K, id, { ...o, ctx: { g, V } }); g.actors.set(s.a.id, s.a); V.figs.set(s.a, { fig: s.f }); return s; };
  const host = add('shrek', {}), load = add('puss', { base: 'carried', mode: 'fixed', pos: [0, 1.2, 0.8], mount: { on: host.a, off: [0, 1.2, 0.8], socket: null, yaw: 0 } });
  for (let i = 0; i < 30; i++) { host.step(); load.step(); }
  assert.ok(host.at('handR').z > 0.5, 'carrier reaches out');
  assert.ok(load.f.root.position.distanceTo(sockAt(host.f, 'carry')) < 0.3);
});

test('hand IK, foot placement, gaze, flinch and squash', () => {
  let s = spawn(K, 'townsman', { ik: { handR: [-0.3, 1.3, 0.4] } }); s.step(0.4); assert.ok(s.at('handR').distanceTo(new THREE.Vector3(-0.3, 1.3, 0.4)) < 0.03);
  s = spawn(K, 'townsman', { ctx: { ground: x => x * 0.3 } }); s.step(0.4); assert.ok(s.at('footL').y - s.at('footR').y > 0.04);
  s = spawn(K, 'townsman', { lookAt: [3, 1.6, 2] }); s.step(0.5); assert.ok(s.f.st.lookYaw > 0.4);
  s = spawn(K, 'townsman'); s.step(0.2); s.a.flinch = { dir: [0, 0, -1], k: 1, seq: 1 }; s.step(0.1); assert.ok(s.f.flinch.x.x < -0.05);
  s.a.squash = -1; s.step(0.1); assert.ok(s.f.inner.scale.y < 0.95);
});

test('faces, speech and idle life', () => {
  const s = spawn(K, 'shrek'); s.step(0.2);
  for (const f of FACES) { s.a.face = f; s.step(0.1, 0.05); assert.ok(finite(s.f), f); }
  s.a.face = 'neutral'; s.step(0.5); const rest = s.at('handR');
  s.a.speaking = { t: 0.5, dur: 3, emo: 'angry', int: 1, text: 'aaaa', viseme: 'A' }; s.a.talk = 1; s.step(0.5);
  assert.ok(s.f.face.jawNow > 0.4); assert.ok(s.at('handR').distanceTo(rest) > 0.1, 'gestures while talking');
  s.a.speaking.viseme = 'M'; s.a.talk = 0; s.step(0.4); assert.ok(s.f.face.jawNow < 0.2);
  for (const emo of EMOTIONS) { s.a.speaking = { t: 0.8, dur: 3, emo, int: 0.9, text: 'hello there' }; s.a.talk = 0.6; s.step(0.1, 0.05); assert.ok(finite(s.f), emo); }
  const d = spawn(K, 'donkey', { speaking: { t: 0.8, dur: 3, emo: 'excited', int: 1, text: 'waffles' }, talk: 0.8 }); d.step(0.4); assert.ok(finite(d.f) && d.f.face.jawNow > 0.1);
  const w = spawn(K, 'townsman', { data: {} }); let fidget = false;
  for (let i = 0; i < 300 && !fidget; i++) { w.step(0.1, 0.1); fidget = !!w.f.st.fidget; }
  assert.ok(fidget);
});

test('body effects', () => {
  const s = spawn(K, 'shrek'); s.step(0.1);
  for (const fx of BODY_FX) { s.a.fx = { [fx]: 1 }; s.step(0.3, 0.1); assert.ok(finite(s.f), fx); }
  s.a.fx = { poof: 1 }; s.step(0.5); assert.equal(s.f.mesh.visible, false); s.a.fx = {}; s.step(0.6); assert.equal(s.f.mesh.visible, true);
  const p = spawn(K, 'pinocchio', { fx: { nose: 1 } }); p.step(1); assert.ok(p.f.bones.nose.scale.z > 4);
  const c = spawn(K, 'puss', { fx: { bigeyes: 1, claws: 1 } }); c.step(0.8); assert.ok(c.f.bones.eyeL.scale.x > 1.1 && c.f.face.pupil > 0.8 && c.f.bones.clawL.scale.x > 0.9);
  play(c.a, 'hat_off'); c.step(1.6); assert.equal(c.f.hatOff, 1); play(c.a, 'hat_on'); c.step(1.4); assert.equal(c.f.hatOff, 0);
});

test('held items', () => {
  const s = spawn(K, 'knight'); s.step(0.1);
  for (const id of HELD) { assert.ok(gripFor(id)); s.a.held = { handR: id }; s.a.base = 'idle'; s.step(0.1, 0.05); s.a.base = 'fight_idle'; s.step(0.1, 0.05); assert.ok(finite(s.f), id); }
  s.a.held = { handR: 'mug' }; s.a.base = 'idle'; s.step(0.6); assert.ok(dirOf(s.f).y > 0.95, 'mugs stay upright');
  s.a.held = { handR: 'sword' }; s.a.base = 'fight_idle'; s.step(0.6);
  const act = play(s.a, 'slash'); while (act.t < act.hits[0] - 1e-6) s.step(0.01, 0.01); assert.ok(dirOf(s.f).z > 0.7, 'the blade meets the target');
  s.a.act = null; s.a.held = { handR: 'crossbow' }; s.step(0.6); assert.ok(dirOf(s.f).z > 0.9 && s.at('handL').z > s.at('handR').z + 0.1, 'crossbows point ahead');
  s.a.held = { handR: 'lance' }; s.a.base = 'ride_gallop'; s.step(0.8); assert.ok(dirOf(s.f).z > 0.9, 'lances are couched at a gallop');
});

test('locomotion follows movement, not poses that forbid it', () => {
  let s = spawn(K, 'shrek', { base: 'slide', speed: 8 }); s.step(0.4); assert.equal(s.f.st.moveW, 0);
  s = spawn(K, 'shrek', { base: 'carry', data: still({ tread: true }) }); s.step(0.4); assert.ok(s.f.st.moveW > 0.9);
  s = spawn(K, 'horse', { base: 'run', mode: 'fixed', mount: { on: { id: 'coach' }, off: [0, 0, 3] } });
  for (let i = 0; i < 20; i++) { s.a.pos[2] += 0.15; s.step(); } assert.ok(s.f.st.moveW > 0.9, 'draught horses run');
  s = spawn(K, 'dronkey', { mode: 'fly' }); s.step(0.3); assert.equal(s.f.st.baseName, 'hover');
});

test('distance lowers detail', () => {
  const s = spawn(K, 'fiona'); s.f.setLod(-1); s.step(); const full = s.f.stats().tris;
  s.ctx.dist = TUNE.lod2 * 10; s.step(0.2); assert.equal(s.f.curLod, 2); assert.ok(s.f.stats().tris < full * 0.5);
});

test('crowds', () => {
  for (const kind of ['townsfolk', 'nobles', 'students', 'audience', 'villains', 'pirates', 'knights', 'babies', 'critters']) assert.ok(CROWD_KINDS[kind], kind);
  for (const an of ['idle', 'cheer', 'boo', 'panic', 'dance', 'sit', 'walk']) assert.ok(CROWD_ANIMS.includes(an), an);
  for (const kind of Object.keys(CROWD_KINDS)) {
    const c = K.crowd(20, { kind, area: [-5, -5, 5, 5], roam: true }); assert.equal(c.count, 20);
    for (const an of CROWD_ANIMS) { c.play(an); c.update(0.1); }
    c.set(3, [1, 0, 2], 1); c.play('cheer', 3); c.hide(4); c.hide(4, false); c.dispose();
  }
  const c = K.crowd(10, { kind: 'students', anim: 'sit' }); c.play('cheer'); assert.ok(c.seated, 'seated crowds cheer from their seats'); c.play('panic'); assert.ok(!c.seated);
  const low = createCrowd({ ...fakeR(0), q: { detail: 0, crowd: 0.3 } }, 100, { area: [0, 0, 9, 9] }); assert.equal(low.count, 100); assert.ok(low.drawn < 50); low.set(99, [0, 0, 0]);
  assert.equal(K.crowd(0, {}).count, 0);
});

test('skirts gather up a kicking leg and settle again', () => {
  const s = spawn(K, 'fiona:battle'); s.step(0.3);
  const act = play(s.a, 'kick_high'); while (act.t < act.hits[0]) s.step(0.01, 0.01);
  assert.ok(s.f.bones.skirtF2.scale.y < 0.7);
  s.step(1.5); assert.equal(s.f.bones.skirtF2.scale.y, 1);
});

test('preload warms extra variants and families outside capture', async () => {
  const { createCast } = await import('../../../games/shrek-the-third/app/cast.js');
  const L = await createCast({ ...fakeR(0), capture: false });
  await L.preload(['pig', 'knight']);
  const keys = [...L.beasts.sys.cache.keys()];
  assert.ok(keys.includes('pig:dieter') && keys.includes('knight:royal:1'), keys.join(' '));
});

test('big crowds stay within a triangle budget', () => {
  const c = createCrowd(fakeR(3), 250, { kind: 'audience', anim: 'sit', area: [-10, -10, 10, 10] });
  assert.ok(c.tris < 150000, `${c.tris}`);
  c.set(7, [1, 2, 3], 0); c.play('cheer', 7); c.hide(8); c.update(0.1); c.dispose();
});
