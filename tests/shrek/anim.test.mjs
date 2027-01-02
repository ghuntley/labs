import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../games/shrek/vendor/three.module.min.js';
import { CLIPS, FACES, HAND_PROPS } from '../../games/shrek/engine/vocab.js';
import { CLIP_INFO } from '../../games/shrek/anim/info.js';
import { DEFS } from '../../games/shrek/anim/clips.js';
import { defOf, gripOf } from '../../games/shrek/anim/index.js';
import { BONES } from '../../games/shrek/anim/pose.js';
import { stage } from './anim/harness.mjs';

const S = await stage(), ALL = { ...CLIPS, ...CLIP_INFO };
const at = (fig, b) => { fig.root.updateMatrixWorld(true); return fig.bones[b].getWorldPosition(new THREE.Vector3()); };
const fwd = (fig, b) => { fig.root.updateMatrixWorld(true); return new THREE.Vector3(0, 0, 1).applyQuaternion(fig.bones[b].getWorldQuaternion(new THREE.Quaternion())); };

test('every clip has sane timing and a definition', () => {
  for (const [n, c] of Object.entries(ALL)) {
    assert.ok(c.dur > 0 && c.hit >= 0 && c.hit <= c.dur, `${n}: timing`);
    assert.ok(defOf(n), `${n}: no definition`);
  }
  for (const n of Object.keys(DEFS)) assert.ok(ALL[n], `${n}: no timing`);
  for (const [n, d] of Object.entries(DEFS)) for (const s of [].concat(typeof d.src === 'function' ? [] : d.src || [], typeof d.gait === 'string' ? d.gait : [])) assert.ok(S.lib.clips[s], `${n}: missing motion ${s}`);
  for (const p of HAND_PROPS) assert.ok(gripOf(p));
});

for (const who of ['shrek', 'fiona', 'farquaad', 'gingy', 'knight']) test(`${who} plays every clip without breaking`, () => {
  const { a, fig, an, run } = S.make(who); a.brain = () => true;
  if (who === 'knight') a.hold('sword');
  fig.setFace = f => { for (const k in f) assert.ok(k === 'blink' || FACES.includes(k), `face ${k}`); };
  for (const [n, c] of Object.entries(ALL)) {
    a.halt(); a.stance = 'idle';
    if (c.loop) a.pose(n); else a.play(n);
    for (let i = 0; i < 6; i++) {
      run(Math.min(c.dur, 2) / 6, 1 / 15);
      for (const b of BONES) { const q = fig.bones[b].quaternion; assert.ok(Math.abs(q.length() - 1) < 1e-3, `${n}.${b}`); }
      const h = fig.bones.hips.position; assert.ok(h.length() < a.h * 3, `${n}: hips at ${h.toArray()}`);
    }
  }
  assert.ok(an.S.leg > 0);
});

test('feet stay near the ground and the head looks where asked', () => {
  const { a, fig, run } = S.make('villager'); a.brain = () => true; run(0.5);
  for (const s of 'LR') assert.ok(Math.abs(at(fig, 'foot' + s).y - 0.09) < 0.06);
  a.look([3, 1.6, 2]); run(1.5);
  assert.ok(fwd(fig, 'head').x > 0.6);
});

test('strikes reach forward at the hit time', () => {
  const { a, fig, run } = S.make('villager'); a.brain = () => true; run(0.3);
  for (const n of ['punch', 'punch2', 'haymaker', 'shove', 'thrust']) {
    a.play(n); run(ALL[n].hit, 1 / 60);
    assert.ok(Math.max(at(fig, 'handL').z, at(fig, 'handR').z) > 0.3, n); run(1);
  }
  a.play('kick'); run(ALL.kick.hit, 1 / 60);
  assert.ok(Math.max(at(fig, 'handL').z, at(fig, 'footR').z, at(fig, 'footL').z) > 0.4);
});

test('seats, lying, reach goals and held props', () => {
  const { a, fig, run } = S.make('villager'); a.brain = () => true;
  a.data.seat = 0.6; a.pose('sit'); run(1); assert.ok(Math.abs(at(fig, 'hips').y - 0.72) < 0.12);
  a.data.seat = 0; a.pose('lie'); run(1); assert.ok(at(fig, 'head').y < 0.4 && at(fig, 'head').z < -0.4);
  a.pose('idle'); a.reach.handR = [-0.2, 1.3, 0.45]; run(1); assert.ok(at(fig, 'handR').distanceTo(new THREE.Vector3(-0.2, 1.3, 0.45)) < 0.15);
  a.reach = {}; a.hold('torch'); run(1);
  const up = new THREE.Vector3(0, 0, 1).applyQuaternion(fig.socket('handR').getWorldQuaternion(new THREE.Quaternion()));
  assert.ok(up.y > 0.9, 'torch upright');
  a.play('wave'); run(0.6); assert.ok(at(fig, 'handL').y > 1.5, 'waves with the free hand');
});

test('a held pose yields to a new stance; talking moves the body', () => {
  const { a, fig, an, run } = S.make('villager'); a.brain = () => true;
  a.play('knockdown'); run(1.6); assert.ok(at(fig, 'hips').y < 0.3);
  a.pose('arms_crossed'); run(1); assert.ok(at(fig, 'hips').y > 0.7);
  a.halt(); a.pose('idle'); a.line = { text: 'Hello there, friend.', mood: 'angry', power: 1, t: 0.5, dur: 3 }; run(1);
  assert.match(an.talkClip, /^sayAngry/); assert.ok(an.talkW > 0.9);
});

test('same result at 30 and 60 fps', () => {
  const y = [30, 60].map(f => { const { a, fig, run } = S.make('shrek'); a.brain = () => true; run(0.2); a.play('roar'); run(1, 1 / f); return at(fig, 'handR').y; });
  assert.ok(Math.abs(y[0] - y[1]) < 0.08, String(y));
});

test('every mood has acting, and gestures land on the stressed word', async () => {
  const { MOOD, REST, BEATS, REACT, habitsOf, planBeats, stressAt } = await import('../../games/shrek/anim/acting.js');
  const { MOODS, CAST } = await import('../../games/shrek/engine/vocab.js');
  const { random } = await import('../../games/shrek/engine/math.js');
  for (const m of MOODS) {
    const f = MOOD[m]; assert.ok(f, m);
    for (const s of f.say) assert.ok(S.lib.clips[s], s);
    for (const b of [...f.beats, ...REACT[f.id]]) assert.ok(BEATS[b], b);
    for (const r of f.rest || []) assert.ok(REST[r], r);
  }
  for (const who in CAST) for (const r of habitsOf(who, 'm')) assert.ok(REST[r], r);
  const L = { text: 'I really do not want any visitors today', stress: 'visitors', dur: 4, power: 1, words: [[0, 'I'], [2.5, 'visitors']] };
  assert.equal(stressAt(L), 2.5);
  const r = random(3); let plan = []; for (let i = 0; i < 20 && !plan.length; i++) plan = planBeats(L, MOOD.angry, r);
  assert.ok(plan.some(b => b.t0 < 2.5 && b.t0 + b.dur > 2.5));
  const { a, fig, an, run } = S.make('fiona'); a.brain = () => true;
  for (const n in REST) { a.data.rest = n; run(1.5, 1 / 15); assert.equal(an.rest.name, n); assert.ok(Number.isFinite(at(fig, 'handR').x)); }
  for (const n in BEATS) { an.beats = [{ name: n, t0: 0, dur: 1, w: 1, flip: true }]; an.beatT = 0; run(0.5, 1 / 10); assert.ok(Number.isFinite(at(fig, 'handL').y), n); }
});
test('heavy bodies cheer overhead, clap hand to hand and punch forward', () => {
  const { a, fig, an, run } = S.make('shrek'); a.brain = () => true; run(0.3);
  a.pose('cheer'); run(1); assert.ok(Math.max(at(fig, 'handL').y, at(fig, 'handR').y) > at(fig, 'head').y);
  a.pose('clap'); let gap = 9; for (let i = 0; i < 30; i++) { run(1 / 30); if (i > 12) gap = Math.min(gap, at(fig, 'handL').distanceTo(at(fig, 'handR'))); }
  assert.ok(gap < an.S.arm * 0.45, String(gap));
  a.pose('idle'); run(0.5);
  for (const n of ['punch', 'punch2', 'haymaker']) { a.play(n); run(ALL[n].hit, 1 / 60); assert.ok(Math.max(at(fig, 'handL').z, at(fig, 'handR').z) > 0.5, n); assert.ok(fwd(fig, 'head').y > -0.5, n); run(1.2); }
});
test('two who kiss meet in the middle; one kissing alone stays put', () => {
  const A = S.make('shrek'), B = S.make('fiona:ogrebride'); B.a.pos = [0, 0, 1.3]; B.a.yaw = Math.PI;
  const both = sec => { for (let t = 0; t < sec; t += 1 / 30) { A.run(1 / 30); B.run(1 / 30); } };
  const mouth = x => { x.fig.root.updateMatrixWorld(true); return x.fig.bones.head.localToWorld(new THREE.Vector3(0, x.an.S.mouth.y, x.an.S.mouth.z)); };
  for (const x of [A, B]) { x.a.brain = () => true; S.g.actors.set(x.a.id, x.a); }
  both(0.5); const before = mouth(A).distanceTo(mouth(B));
  A.a.play('kiss'); both(0.5); assert.equal(A.an.c.pal, null); both(2.5);
  A.a.play('kiss'); B.a.play('kiss'); both(1.4);
  const gap = mouth(A).distanceTo(mouth(B));
  assert.ok(gap < 0.12 && gap < before / 3, `${before} -> ${gap}`);
  for (const x of [A, B]) { S.g.actors.delete(x.a.id); x.an.dispose(); }
});
test('hands stay on what they touch and meet when clasped', () => {
  const A = S.make('shrek'), B = S.make('fiona'); B.a.pos = [0, 0, A.a.reachGap(B.a)]; B.a.yaw = Math.PI;
  const both = sec => { for (let t = 0; t < sec; t += 1 / 30) { A.run(1 / 30); B.run(1 / 30); } };
  for (const x of [A, B]) { x.a.brain = () => true; x.a.g.actor = y => y; }
  both(0.3); A.a.touch('handR', B.a, 'shoulder'); both(1.2);
  assert.ok(at(A.fig, 'handR').distanceTo(at(B.fig, 'armL')) < 0.3);
  B.a.pos = [0.1, 0, B.a.pos[2] + 0.2]; both(1.2);
  assert.ok(A.an.stoop[0] > 0.1 && at(A.fig, 'handR').distanceTo(at(B.fig, 'armL')) < 0.35, 'leans after a moving target');
  A.a.touch('both', null); A.a.clasp(B.a); both(1.2);
  const [h] = Object.keys(A.a.reach), [k] = Object.keys(B.a.reach);
  assert.ok(at(A.fig, h).distanceTo(at(B.fig, k)) < 0.3);
  A.a.clasp(null); assert.deepEqual(B.a.reach, {});
  for (const x of [A, B]) x.an.dispose();
});
