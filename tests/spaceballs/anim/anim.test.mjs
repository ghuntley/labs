import test from 'node:test';
import assert from 'node:assert/strict';
import { rig, init } from './harness.mjs';
import * as V from '../../../games/spaceballs/js/core/vocab.js';
import { LOOPS } from '../../../games/spaceballs/js/anim/loops.js';
import { ACTS } from '../../../games/spaceballs/js/anim/acts.js';
import { META, extra, PAIRS } from '../../../games/spaceballs/js/anim/meta.js';
import { FEELINGS, visemes, readLips } from '../../../games/spaceballs/js/anim/feel.js';
import { GESTURES } from '../../../games/spaceballs/js/anim/gestures.js';
import { HOLDS } from '../../../games/spaceballs/js/anim/holds.js';
import { STYLES, TICS } from '../../../games/spaceballs/js/anim/styles.js';
import { LIB, B } from '../../../games/spaceballs/js/anim/rig.js';

const finite = (R, what) => {
  const P = R.an.cur;
  for (let i = 0; i < P.q.length; i++) if (!Number.isFinite(P.q[i])) assert.fail(`${what}: bad rotation in bone ${i >> 2}`);
  for (const v of P.h) assert.ok(Number.isFinite(v) && Math.abs(v) < 4, `${what}: hips at ${[...P.h]}`);
  for (let i = 0; i < 26; i++) assert.ok(Math.abs(Math.hypot(...P.q.subarray(i * 4, i * 4 + 4)) - 1) < 0.02, `${what}: bone ${i} not unit`);
};

test('every id in the vocabulary is covered', async () => {
  await init();
  for (const l of [...V.LOOPS, ...extra.LOOPS]) assert.ok(LOOPS[l], `loop ${l}`);
  for (const a of [...V.ACTS, ...extra.ACTS]) { assert.ok(ACTS[a], `act ${a}`); const m = META[a]; assert.ok(m && m.d > 0 && m.hit > 0 && m.hit < m.d, `timing ${a}`); }
  for (const m of V.MOODS) { const f = FEELINGS[m]; assert.ok(f, `mood ${m}`); assert.ok(GESTURES[f.b.g], `gesture ${m}`); assert.ok(LIB.clips[f.say], f.say); assert.ok(LIB.clips[f.hear] || LIB.clips[f.hear + 'F'], f.hear); }
  for (const h of V.HELD) assert.ok(HOLDS[h], `hold ${h}`);
  for (const [n, s] of Object.entries(STYLES)) {
    for (const k of ['idle', 'walk', 'run', 'sitClip']) if (s[k]) assert.ok(LIB.clips[s[k]], `${n}.${k}`);
    for (const t of s.tics || []) assert.ok(TICS[t] || ACTS[t], `${n} tic ${t}`);
  }
  for (const a of ['knock', 'fall', 'trip']) assert.ok(LOOPS[META[a].down]);
});

for (const kind of ['starr', 'yogurt', 'vespa']) test(`${kind}: every loop and action gives a sound pose`, async () => {
  const R = await rig(kind);
  for (const l of Object.keys(LOOPS)) for (const sp of [0, 1.7]) { R.a.loop = l; R.a.speed = sp; R.step(0.4, 0.1); finite(R, `${l}@${sp}`); }
  R.a.speed = 0;
  for (const [l, held] of [['idle', null], ['sit', null], ['guard', 'saber'], ['idle', 'rifle']]) {
    R.a.loop = l; R.a.held.R = held; R.step(0.2, 0.1);
    for (const n of Object.keys(ACTS)) { const A = R.do(n); for (let i = 0; i < 5; i++) { R.step(A.d / 5, A.d / 5); finite(R, `${n} in ${l}`); } R.a.act = null; R.a.loop = l; }
  }
  R.a.loop = 'idle';
  for (const h of V.HELD) { R.a.held.R = h; R.a.talk = { t: 0, dur: 3, text: 'Testing one two.' }; R.step(0.2, 0.1); finite(R, h); }
});

test('every manner walks and idles', async () => {
  const R = await rig('barf');
  for (const s of Object.keys(STYLES)) { R.an.style = R.an.c.style = STYLES[s]; R.an.ticT = 0; R.a.speed = 0; R.step(1, 0.1); finite(R, s); R.a.speed = 2; R.step(0.5, 0.1); finite(R, s); }
});

test('seated hips rest on a 0.45 m seat whatever the height', async () => {
  for (const k of ['starr', 'yogurt', 'barf']) {
    const R = await rig(k); R.a.loop = 'sit'; R.step(0.5);
    const y = R.at(0)[1]; assert.ok(y > PAIRS.seat && y < PAIRS.seat + 0.2, `${k} hips at ${y}`);
    assert.ok(Math.abs(R.at(0)[2]) < 0.15);
  }
});

test('planted feet keep pace with the ground', async () => {
  const R = await rig('sandurz'); R.a.speed = 1.5; R.step(1);
  // over a stretch of stance the lower foot should hardly move in the world
  let slide = 0, n = 0, last = null;
  for (let i = 0; i < 90; i++) {
    R.step(1 / 60, 1 / 60); const f = R.at(B.ftL), w = [f[1], f[2] + R.a.z];
    if (last && f[1] < 0.13 && last[0] < 0.13) { slide += Math.abs(w[1] - last[1]) * 60; n++; }
    last = w;
  }
  assert.ok(n > 5, 'foot touches down'); assert.ok(slide / n < 0.6, `slides ${(slide / n).toFixed(2)} m/s`);
});

test('actions follow their own clock', async () => {
  const R = await rig('starr'); R.step(0.5);
  const A = R.do('point'); R.step(0.5); const fwd = R.at(B.handR)[2];
  assert.ok(fwd > 0.4, `pointing hand at ${fwd}`);
  A.t = 0.02; R.an.fade = 1; R.step(1 / 60, 1 / 60);
  assert.ok(R.at(B.handR)[2] < fwd - 0.2, 'scrubbing back rewinds the pose');
});

test('a knockdown ends where the faint begins', async () => {
  const R = await rig('starr'); R.step(0.3); const A = R.do('knock'); R.step(A.d - 0.05);
  const before = R.at(B.head); R.step(0.6); assert.equal(R.a.loop, 'faint');
  const after = R.at(B.head); assert.ok(Math.hypot(before[0] - after[0], before[1] - after[1], before[2] - after[2]) < 0.2);
  assert.ok(after[1] < 0.4);
});

test('feet find the ground on a slope', async () => {
  const R = await rig('starr'); R.ctx.g = { world: { ground: x => x * 0.5 }, set: {}, actors: new Map() }; R.step(1);
  assert.ok(R.at(B.ftL)[1] - R.at(B.ftR)[1] > 0.06);
});

test('lips and faces', async () => {
  const o = visemes(1, [1, 0, 0]); assert.ok(o.oo > o.aa);
  const r = readLips('mom', 0.01, 1, { tone: [0, 0, 0] }); assert.equal(r.open, 0); assert.equal(r.close, 1);
  const R = await rig('starr'); R.a.mood = { mood: 'anger', k: 3 }; R.a.talk = { t: 0, dur: 5, text: 'aaaa' }; R.ctx.mouth = 0.9; R.ctx.tone = [0, 0, 0]; R.step(1);
  const W = R.body.u.uFace.value, at = R.body.def.face.at;
  assert.ok(W[at.frown] > 0.6 && W[at.aa] > 0.5);
});

test('the same motion at 30 and 144 frames a second', async () => {
  const run = async dt => { const R = await rig('starr'); R.a.speed = 2; R.step(1, dt); R.do('wave'); R.step(0.6, dt); return R.at(B.handR); };
  const a = await run(1 / 30), b = await run(1 / 144);
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.15, `${a} vs ${b}`);
});

test('actions read who is near and what is held', async () => {
  const pair = async (k1, k2, x, z, yaw = 0) => {
    const P = await rig(k1), Q = await rig(k2); Object.assign(Q.a, { x, z, yaw });
    const g = { actors: new Map([[1, P.a], [2, Q.a]]), set: { floor: null } }; P.ctx.g = Q.ctx.g = g; return [P, Q];
  };
  // side by side in the cab, the near hands meet
  let [P, Q] = await pair('starr', 'barf', -1.2, 0);
  P.a.loop = 'drive'; Q.a.loop = 'sit'; P.step(0.3); Q.step(0.3); P.do('highfive'); Q.do('highfive'); P.step(0.4); Q.step(0.4);
  assert.ok(P.at(B.handR)[0] < -0.4 && Q.at(B.handL)[0] > 0.4, 'hands reach across');
  // a handshake across a gap closes it
  [P, Q] = await pair('starr', 'yogurt', 0, 2.2, Math.PI);
  P.step(0.3); Q.step(0.3); P.do('handshake'); Q.do('handshake'); P.step(0.8); Q.step(0.8);
  const gap = 2.2 - Q.at(B.handR)[2] - P.at(B.handR)[2]; assert.ok(gap < 0.4, `hands ${gap.toFixed(2)} m apart`);
  // lips meet in a kiss whatever the heights
  [P, Q] = await pair('starr', 'vespa', 0, 0.7, Math.PI); P.a.loop = Q.a.loop = 'kiss'; P.step(1); Q.step(1);
  const lip = R => R.sk.point(5, R.an.p.mouth).map(v => v * R.body.scale), l1 = lip(P), l2 = lip(Q);
  assert.ok(Math.abs(0.7 - l1[2] - l2[2]) < 0.04 && Math.abs(l1[1] - l2[1]) < 0.06, `lips ${l1} ${l2}`);
  // nothing in hand after reaching: a taste, not a conjured mug
  const R = await rig('helmet'); R.step(0.2); R.do('reach'); R.step(0.6); R.do('drink'); R.step(0.6);
  assert.equal(R.body.drive.propR, null);
  R.step(3); R.do('drink'); R.step(0.6); assert.equal(R.body.drive.propR, 'mug');
  for (const [k, held, n] of [['vespa', 'rifle', 'drink'], ['skroob', 'aircan', 'drink'], ['barf', null, 'spin']]) { const S = await rig(k); S.a.held.R = held; S.step(0.2); S.do(n); S.step(0.5); assert.ok(S.an.alt, n); finite(S, n); }
});
