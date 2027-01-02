// node --test tests/shrek-2/anim/anim.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/shrek-2/vendor/three.module.min.js';
import { MOVES, HAND_PROPS, FACES } from '../../../games/shrek-2/core/ids.js';
import { MOVE_INFO } from '../../../games/shrek-2/anim/info.js';
import { LIB } from '../../../games/shrek-2/anim/moves.js';
import { QLIB } from '../../../games/shrek-2/anim/quadmoves.js';
import { ANIM } from '../../../games/shrek-2/anim/tuning.js';
import { createAnim } from '../../../games/shrek-2/anim/index.js';
import { nodeStage } from './node.mjs';

const BIPEDS = ['shrek', 'fiona', 'puss', 'charming', 'mouse', 'mongo'], QUADS = ['donkey', 'donkey:stallion', 'puppy'];
const { S } = await nodeStage([...BIPEDS, ...QUADS]);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a.toFixed(3)} vs ${b.toFixed(3)} ± ${tol}`);
const one = (ref, p) => { S.clear(); const a = S.add(ref, [0, 0, 0, 0], p); S.step(1 / 30, 3); return a; };
const run = sec => S.step(1 / 30, Math.round(sec * 30));
const walk = (a, v) => { a.driver = (x, dt) => { x.speed = v; x.pos[2] += v * dt; }; };
const sound = (a, what) => {
  const d = S.driver(a);
  assert.ok(d.P.v.every(Number.isFinite) && d.eyes.every(Number.isFinite), `${what}: finite`);
  for (const b of Object.values(S.fig(a).bones)) if (!Number.isFinite(b.quaternion.x + b.quaternion.w + b.position.y)) assert.fail(`${what}: ${b.name}`);
  const far = Math.hypot(d.eyes[0] - a.pos[0], d.eyes[1] - a.pos[1], d.eyes[2] - a.pos[2]);
  assert.ok(far < a.height * 2.5, `${what}: eyes ${far} away`);
};

test('every move exists for both rigs with matching timing', () => {
  for (const [n, m] of Object.entries(MOVES)) {
    assert.ok(LIB[n], `biped ${n}`); assert.ok(QLIB[n], `quad ${n}`); assert.ok(S.anim.has(n));
    assert.equal(LIB[n].kind === 'loop', m.loop, `${n} loops`); assert.equal(!!QLIB[n].loop, m.loop, `quad ${n} loops`);
    assert.deepEqual(MOVE_INFO[n], m);
    const K = LIB[n].K;
    if (K) for (let i = 1; i < K.length; i++) assert.ok(K[i].u >= K[i - 1].u - 1e-6, `${n} keys in order`);
    if (K && LIB[n].strike && m.hits.length && LIB[n].list.some(k => k[0] === 'h')) near(K[LIB[n].list.findIndex(k => k[0] === 'h')].u * m.dur, m.hits[0], 1e-6, n);
  }
  assert.deepEqual(Object.keys(LIB).filter(n => !MOVES[n]), []);
  assert.deepEqual(Object.keys(QLIB).filter(n => !MOVES[n]), []);
});

test('expressions named by moves are known', () => {
  const extra = ['wink', 'yawn', 'puff', 'blow', 'roar', 'dizzy'];
  for (const d of [...Object.values(LIB), ...Object.values(QLIB)]) if (d.face) assert.ok(FACES.includes(d.face) || extra.includes(d.face), `${d.name}: ${d.face}`);
});

for (const ref of [...BIPEDS, ...QUADS]) test(`${ref} plays every move`, () => {
  const a = one(ref);
  for (const [n, m] of Object.entries(MOVES)) {
    a.stopMove(); a.idle(m.loop ? n : 'idle');
    if (!m.loop) a.play(n);
    for (let i = 0; i < 6; i++) { S.step(Math.min(0.2, m.dur / 6)); sound(a, `${ref} ${n}`); }
  }
});

test('moves layer over sitting, riding, flying and running', () => {
  const names = ['cheer', 'punch', 'throw', 'dodge_l', 'hit', 'laugh', 'drink', 'jump', 'cast', 'carry_person'];
  for (const ref of ['shrek', 'donkey']) for (const [pose, o] of [['sit', {}], ['hover', { mode: 'fly' }], ['sleep', {}], ['idle', { run: 5 }]]) {
    const a = one(ref, { pose, mode: o.mode }); if (o.run) walk(a, o.run);
    for (const n of names) { a.play(n); run(0.3); sound(a, `${ref} ${n} over ${pose}`); }
  }
  S.clear(); const d = S.add('donkey:stallion'), r = S.add('shrek:human'); r.ride(d); walk(d, 8);
  r.play('cheer'); run(1); sound(r, 'rider');
  assert.ok(S.anim.eyes(r)[1] > d.height, 'rider sits above the mount');
});

test('standing and walking keep feet on the ground', () => {
  for (const ref of ['shrek', 'charming', 'puss']) {
    const a = one(ref), B = S.driver(a).B;
    near(S.at(a, 'foot_l').y, B.ankle.y, B.leg * 0.05, `${ref} foot`);
    near(S.anim.eyes(a)[1], B.eye.y, a.height * 0.05, `${ref} eyes`);
    walk(a, 1.7 * a.k); run(1);
    // A planted foot stays put in the world.
    const g = S.driver(a).gait; let slip = 0, n = 0, prev = null;
    for (let i = 0; i < 120; i++) {
      S.step(1 / 60); const p = S.at(a, 'foot_l'), planted = g.ph > g.duty * 0.25 && g.ph < g.duty * 0.55;
      if (planted && prev) { slip += Math.abs(p.z - prev.z) * 60; n++; }
      prev = planted ? p : null;
    }
    assert.ok(n > 5 && slip / n < 0.35 * 1.7 * a.k, `${ref} foot slip ${(slip / n).toFixed(2)}`);
  }
});

test('seats and lying poses land where cameras look', () => {
  for (const ref of ['charming', 'shrek', 'fiona']) for (const pose of ['sit', 'sit_floor', 'sleep', 'kneel']) {
    const a = one(ref, { pose, data: pose === 'sit' ? { seat: 0.5 } : {} }); run(0.5);
    const e = S.anim.eyes(a), x = a.eye;
    near(e[1], x[1], a.height * (ref === 'charming' ? 0.06 : 0.22), `${ref} ${pose} height`);
    if (pose === 'sleep') near(e[2], x[2], a.height * 0.15, `${ref} ${pose} depth`);
  }
  const d = one('donkey', { pose: 'sleep' }); run(0.5);
  near(S.anim.eyes(d)[1], d.eye[1], d.height * 0.2, 'sleeping donkey');
});

test('shackled limbs reach their cuffs', () => {
  for (const [ref, bone, x, y] of [['shrek:human', 'hand_l', 0.62, 2.05], ['puss', 'hand_l', 0.23, 0.62], ['donkey:stallion', 'fhoof_l', 0.8, 1.75]]) {
    const a = one(ref, { pose: 'shackled', mode: 'fixed' }); run(0.3);
    const p = S.at(a, bone); assert.ok(p.distanceTo(new THREE.Vector3(x, y, 0.04)) < a.height * 0.08, `${ref} at ${p.toArray().map(v => v.toFixed(2))}`);
  }
});

test('a strike lands on its contact time', () => {
  const reachAt = (hitAt, u) => { const a = one('charming'); a.play('punch', { hitAt }); const t = u * MOVES.punch.dur; S.step(t / 10, 10); return S.at(a, 'hand_r').z; };
  const h = MOVES.punch.hits[0] / MOVES.punch.dur;
  assert.ok(reachAt(undefined, h) > reachAt(undefined, h * 0.5) + 0.3, 'fist extends at contact');
  near(reachAt(0.6, 0.6), reachAt(undefined, h), 0.08, 'hitAt moves the contact');
});

test('transitions blend', () => {
  const a = one('charming'); run(0.5);
  const y0 = S.at(a, 'hips').y; a.idle('sit'); S.step(1 / 60, 2);
  const y1 = S.at(a, 'hips').y; run(ANIM.slowBlendSec + 0.1); const y2 = S.at(a, 'hips').y;
  assert.ok(y2 < y0 - 0.2 && y0 - y1 < (y0 - y2) * 0.3, 'sitting eases in');
});

test('gaze turns the head within limits', () => {
  const a = one('charming'), L = S.driver(a).life;
  a.lookAt([5, 1.7, 3]); run(1); assert.ok(L.lookYaw > 0.5);
  a.lookAt([5, 1.7, -2]); run(1); assert.ok(Math.abs(L.lookYaw) <= ANIM.gazeMaxYawRad + 1e-6);
});

test('speech moves the mouth and hands', () => {
  const a = one('guard'), fig = S.fig(a); let open = 0; fig.mouth = o => { open = Math.max(open, o); };
  const rest = S.at(a, 'hand_r'); let moved = 0;
  S.g.say({ id: 'x', who: 'guard', actor: a.id, text: 'Stop right there, you cannot come through this gate today!', mood: 'angry', power: 1 }, { wait: false });
  for (let i = 0; i < 60; i++) { S.step(); moved = Math.max(moved, S.at(a, 'hand_r').distanceTo(rest), S.at(a, 'hand_l').distanceTo(rest.clone().setX(-rest.x))); }
  assert.ok(open > 0.3 && moved > 0.15, `open ${open}, moved ${moved}`);
});

test('partners meet', () => {
  const pair = (gap, r1 = 'shrek', r2 = 'fiona') => { S.clear(); return [S.add(r1, [0, 0, 0, 0]), S.add(r2, [0, 0, gap, Math.PI])]; };
  let [a, b] = pair(1.3); a.play('kiss'); b.play('kiss'); run(1.2);
  const m = x => S.fig(x).socket('mouth').getWorldPosition(new THREE.Vector3());
  S.at(a, 'head'); S.at(b, 'head');
  assert.ok(m(a).distanceTo(m(b)) < 0.3, `kiss gap ${m(a).distanceTo(m(b))}`);
  [a, b] = pair(0.8, 'charming', 'fiona'); a.play('dip_kiss', { hold: true }); run(1.5);
  assert.ok(S.driver(b).c.follow && !S.driver(a).c.follow, 'the other answers a one-sided dip');
  assert.ok(S.anim.eyes(b)[1] < b.height * 0.85);
  [a, b] = pair(1.0, 'charming', 'shrek:human'); a.idle('hold_hands'); b.idle('hold_hands'); run(0.5);
  assert.ok(S.at(a, 'hand_l').distanceTo(S.at(b, 'hand_r')) < 0.25, 'hands meet');
});

test('held props stay oriented', () => {
  const a = one('charming');
  for (const id of HAND_PROPS) { a.hold(id); S.step(1 / 30, 2); sound(a, id); }
  a.hold('mug'); run(0.5);
  const o = S.figs.get(a).held.hand_r.obj; S.at(a, 'hand_r');
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));
  assert.ok(up.y > 0.9, 'a mug stays upright');
  a.hold('sword'); a.play('thrust'); S.step(MOVES.thrust.hits[0] / 6, 6); S.at(a, 'hand_r');
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(S.figs.get(a).held.hand_r.obj.getWorldQuaternion(new THREE.Quaternion()));
  assert.ok(fwd.z > 0.9, 'a thrust points forward');
});

test('odd time steps, resets and unknown figures', async () => {
  for (const ref of ['puss', 'donkey']) {
    const a = one(ref), an = S.figs.get(a).an; a.play('twirl');
    for (const dt of [0, 0.0005, 0.25, 2, 0, 1 / 60]) { an.update(dt, a, S.ctx); sound(a, `dt ${dt}`); }
    an.reset(); an.update(0, a, {}); sound(a, 'reset');
  }
  const anim = await createAnim({}), fig = { rig: 'biped', bones: {}, face() {}, mouth() {} };
  const an = anim.bind(fig, {}); an.update(0.1, { face: 'smile', mouth: 0.5 }, {}); an.reset(); an.dispose();
});

test('distant figures update less often', () => {
  const a = one('guard'), f = S.figs.get(a), cam = new THREE.PerspectiveCamera(50, 1.7, 0.1, 500);
  cam.position.set(0, 1, 80); cam.lookAt(0, 1, 0); cam.updateMatrixWorld();
  let n = 0; const d = f.an.driver, u = d.update.bind(d); d.update = (...x) => { n++; u(...x); };
  for (let i = 0; i < 40; i++) f.an.update(1 / 60, a, { ...S.ctx, camera: cam, dist: 80 });
  assert.ok(n > 5 && n <= 20, `${n} updates`);
});

test('loops start cleanly at the beginning of a chapter', () => {
  for (const ref of ['shrek', 'donkey']) for (const [n, m] of Object.entries(MOVES)) {
    if (!m.loop) continue;
    S.g.time = 0; const a = one(ref, { pose: n }); S.driver(a).baseT = 0; S.driver(a).life.t = 0; S.step(1 / 30, 2); sound(a, `${ref} ${n}`);
  }
});
