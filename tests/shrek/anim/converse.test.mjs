import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/shrek/vendor/three.module.min.js';
import { TALK, GESTURES, HEARD_FACE, single, aloft } from '../../../games/shrek/anim/converse.js';
import { ACTING, MOOD, MANNER, BEATS, ONE_HAND, planBeats } from '../../../games/shrek/anim/acting.js';
import { FACES } from '../../../games/shrek/engine/vocab.js';
import { makeSpeech, speak } from '../../../games/shrek/engine/speech.js';
import { random } from '../../../games/shrek/engine/math.js';
import { B } from '../../../games/shrek/anim/pose.js';
import { stage } from './real.mjs';

const S = await stage();
ACTING.beatChance = 10; ACTING.listenChance = 1; ACTING.glanceAwaySec = [99, 100];
const TEXT = 'Listen carefully. Nobody crosses that bridge tonight, because the dragon guards every stone of this castle. Do you understand me?';
const say = (X, o = {}) => { const L = { id: 't.1', text: TEXT, mood: 'determined', power: 0.8, t: 0, dur: 8, by: X.a, stress: 'dragon', ...o }; X.a.line = S.g.line = L; speak(L); return L; };
const run = (list, sec, each, dt = 1 / 30) => { for (let t = 0; t < sec - 1e-6; t += dt) { if (S.g.line) { S.g.line.t += dt; speak(S.g.line); } for (const X of list) X.tick(dt); each?.(); } };
const hush = X => { X.a.line = S.g.line = null; };
const facing = X => new THREE.Vector3(0, 0, 1).applyQuaternion(X.an.S.W[B.head]);
const hand = (X, s = 'R') => X.an.S.P[B['hand' + s]].clone().sub(X.an.S.P[B['arm' + s]]).divideScalar(X.an.S.arm);
async function pair(a = 'shrek', b = 'fiona') {
  const A = await S.make(a, { live: true }), O = await S.make(b, { live: true });
  A.a.data.rest = O.a.data.rest = 'free'; O.a.pos = [0, 0, 2.5]; O.a.yaw = Math.PI; A.a.look(O.a); O.a.look(A.a);
  run([A, O], 0.6); for (const X of [A, O]) if (X.an.away) X.an.away.next = 99;
  return { A, O, drop() { hush(A); A.drop(); O.drop(); } };
}

test('every take and gesture of conversation exists', () => {
  for (const f in TALK) for (const n of TALK[f]) assert.ok(S.lib.clips[n]?.l, n);
  for (const n in BEATS) { for (const s of GESTURES[n].src) assert.ok(S.lib.clips[s], s); }
  for (const f of Object.values(MOOD)) for (const b of f.beats) { assert.ok(ONE_HAND.has(single(b)), b); assert.ok(ONE_HAND.has(aloft(b)), b); }
  for (const m of Object.values(MANNER)) for (const b of m.likes || []) assert.ok(BEATS[b], b);
  for (const f of Object.values(HEARD_FACE)) assert.ok(FACES.includes(f), f);
});

test('strokes land on the stressed syllables of the speech track', () => {
  const r = random(4);
  for (const at of [0.3, 1.2, 3.1, 5.6]) {
    const L = { text: TEXT, dur: 6, power: 0.9, mood: 'angry' };
    L.speech = makeSpeech(L, { dur: 6, beats: [[at, 1], [at < 3 ? at + 2.4 : at - 2.4, 0.8]].sort((a, b) => a[0] - b[0]) });
    const P = planBeats(L, MOOD.angry, r);
    assert.ok(P.some(b => Math.abs(b.t0 + b.h * b.dur - at) < 0.05), `stroke at ${at}`);
    for (const b of P) assert.ok(L.speech.beats.some(q => Math.abs(b.t0 + b.h * b.dur - q[0]) < 0.05));
  }
  const L = { text: TEXT, dur: 8, power: 0.9 }; L.speech = makeSpeech(L);
  const P = planBeats(L, MOOD.neutral, r, null, false, null, 3); assert.ok(P.length && P.every(b => b.t0 >= 3));
  assert.equal(planBeats(L, MOOD.neutral, r, null, false, null, 7.5).length, 0);
});

test('the head nods with the voice even while looking at someone', async () => {
  const { A, O, drop } = await pair('fiona', 'shrek');
  const L = say(A, { mood: 'neutral', power: 0.9 }); run([A, O], 0.5); A.an.beats = [];
  let lo = 9, hi = -9; run([A, O], 4, () => { const y = facing(A).y; lo = Math.min(lo, y); hi = Math.max(hi, y); });
  assert.ok(hi - lo > 0.06 && hi - lo < 0.6, `nod range ${(hi - lo).toFixed(3)}`);
  assert.ok(L.speech.beats.length > 2); drop();
});

test('a listener nods and shakes their head without losing the speaker', async () => {
  const { A, O, drop } = await pair('shrek', 'villager');
  say(A); run([A, O], 0.2);
  const f0 = facing(O); O.an.react = { name: 'nay', t: 0, dur: 1.4, w: 1, n: 0 };
  let most = 0; run([A, O], 1.4, () => { most = Math.max(most, facing(O).angleTo(f0)); });
  assert.ok(most > 0.08, `shake ${most.toFixed(3)}`);
  run([A, O], 1); assert.ok(facing(O).angleTo(f0) < 0.2);
  drop();
});

test('gestures carry on in every posture', async () => {
  for (const [who, st, side] of [['shrek', 'idle', 'R'], ['fiona', 'sit', 'R'], ['shrek', 'sit_ground', 'R'], ['shrek', 'stargaze', 'L'], ['farquaad', 'ride', 'R'], ['shrek', 'carry_shoulder', 'L']]) {
    const X = await S.make(who, { live: true }); X.a.data.rest = 'free'; X.a.pose(st); run([X], 1);
    const h0 = hand(X, side); X.an.beats = [{ name: 'jab', t0: 0, dur: 1.8, h: 0.3, w: 1, flip: false, n: 0 }]; X.an.beatT = 0; X.an.beatW = 1;
    run([X], 0.7); const d = hand(X, side).distanceTo(h0); assert.ok(d > 0.3, `${who} ${st}: ${d.toFixed(2)}`);
    if (st === 'stargaze') assert.ok(hand(X, side).y > 0.5, 'reaches for the sky');
    X.drop();
  }
});

test('a seated speaker keeps one take through a line', async () => {
  const X = await S.make('fiona', { live: true }); X.a.pose('sit'); run([X], 0.5); say(X); run([X], 0.2);
  const c = X.an.seat.c; run([X], 3, () => assert.equal(X.an.seat.c, c)); hush(X); X.drop();
});

test('gestures resume after a scripted act, and expressions linger', async () => {
  const X = await S.make('shrek', { live: true }); run([X], 0.3);
  X.a.play('point'); X.a.emote('angry', 0.8); say(X, { anim: 'point' }); run([X], 0.2);
  assert.ok(X.an.beats.length && X.an.beats[0].t0 > 0.8);
  run([X], 1.5); hush(X); X.a.emote('neutral'); run([X], 0.5); assert.ok(X.an.faceOut.angry > 0.1);
  run([X], 2); assert.ok(!X.an.faceOut.angry); X.drop();
});
