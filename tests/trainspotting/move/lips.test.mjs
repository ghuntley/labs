import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { stage, figure, anim, root } from './rig.mjs';
import { mod } from '../harness.mjs';

const Tr = await mod('cast/move/track.js');
const { TRACKED } = await mod('cast/move/tracked.js');
const { ACTS, SHADES, ANSWERS } = await mod('cast/move/acting.js');
const { REACTS } = await mod('cast/move/react.js');
const { MOODS, faceOf } = await mod('core/moods.js');
const { CHANNELS } = await mod('cast/channels.js');

const rows = readFileSync(new URL('./lines.jsonl', import.meta.url), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const track = (...P) => Tr.makeTrack([['sil', 0.2, 0], ...P.map(p => [p, 0.1, 0.8]), ['sil', 0.3, 0]]);
const mid = i => 0.2 + i * 0.1 + 0.05;

test('the manifest describes every recorded line', () => {
  assert.ok(rows.length > 0);
  for (const r of rows) for (const k of ['id', 'file', 'byteOffset', 'byteLength', 'duration', 'text', 'speaker', 'direction']) assert.ok(r[k] !== undefined, `${r.id} lacks ${k}`);
});

test('every voiced line of a tracked chapter has a track of the right length', async () => {
  for (const ch of TRACKED) {
    assert.ok(existsSync(new URL(`assets/move/${ch}.bin`, root)), ch);
    await anim.loadChapter(ch);
    const mine = rows.filter(r => r.id.startsWith(ch + '/') && !r.vo);
    assert.ok(mine.length, ch);
    for (const r of mine) {
      const T = Tr.trackFor(ch, r.id.split('/')[1]);
      assert.ok(T, `${r.id} has no track`);
      assert.ok(Math.abs(T.dur - r.duration) < 0.2, `${r.id}: ${T.dur} against ${r.duration}`);
      assert.ok(!T.shade || SHADES[T.shade], T.shade);
    }
  }
});

test('lips seal on M, B and P, even when brief', () => {
  for (const c of ['M', 'B', 'P']) {
    const T = Tr.makeTrack([['AA', 0.15, 1], [c, 0.02, 0.2], ['AA', 0.15, 1]]), m = Tr.mouthAt(T, 0.16);
    assert.ok(m.seal > 0.99 && m.jaw < 0.1, c);
    assert.ok(Tr.mouthAt(T, 0.05).jaw > 0.25);
  }
});

test('the lower lip tucks on F and V', () => {
  for (const c of ['F', 'V']) { const m = Tr.mouthAt(track('AA', c, 'AA'), mid(1)); assert.ok(m.bite > 0.99 && m.jaw < 0.1, c); }
});

test('rounding begins before the rounded sound', () => {
  const T = track('S', 'T', 'UW', 'UW'), m = Tr.mouthAt(T, 0.2 + 0.2 - 0.06);
  assert.ok(Math.max(m.funnel, m.pucker) > 0.2, `only ${m.pucker}`);
  assert.ok(Tr.mouthAt(track('IY'), mid(0)).spread > 0.4);
  assert.ok(Tr.mouthAt(track('AA'), mid(0)).jaw > Tr.mouthAt(track('IY'), mid(0)).jaw * 2);
});

test('shouts open wider than whispers, within the calibrated range', () => {
  const a = track('AA', 'AA'), b = track('AA', 'AA'); a.flags = Tr.FLAG.shout; b.flags = Tr.FLAG.whisper;
  const ja = Tr.mouthAt(a, 0.3).jaw, jb = Tr.mouthAt(b, 0.3).jaw;
  assert.ok(ja > jb * 1.4 && ja <= 0.65, `${ja} ${jb}`);
  const n = Tr.mouthAt(track('AA', 'AA'), 0.3).jaw; assert.ok(n > 0.2 && n < 0.45, `${n}`);
});

test('a line without a recording is mouthed from its text', () => {
  const T = Tr.fromText('Maybe five more Bob. Who knows?', 4, 'calm');
  assert.ok(Math.abs(T.dur - 4) < 0.05);
  const P = [...T.c].map(c => Tr.PHONES[c]);
  for (const p of ['M', 'F', 'B']) assert.ok(P.includes(p), p);
  assert.ok(T.beats.length >= 1 && T.phrases.length === 2);
});

test('every mood has an expression of its own', () => {
  const seen = new Set();
  for (const m in MOODS) {
    const A = ACTS[m]; assert.ok(A, m); assert.ok(ANSWERS[A.kin], A.kin);
    for (const n in A.w) assert.ok(CHANNELS.includes(n), n);
    for (const r of ANSWERS[A.kin][1]) assert.ok(REACTS[r], r);
    seen.add(JSON.stringify(A.w));
  }
  assert.equal(seen.size, Object.keys(MOODS).length);
});

test('a speaking face moves in channels and the mouth shuts afterwards', async () => {
  const S = await stage({ cast: { b: ['spud', [7, 1.2, Math.PI]] }, lines: { x: 'spud!amused: Mama bought a whole pound of fudge for Bobby.' } });
  const f = S.f('b'); S.d.say('x');
  let jaw = 0, seal = 0, beat = 0;
  for (let i = 0; i < 100; i++) {
    S.step();
    for (const n of CHANNELS) assert.ok(f.shown[n] >= 0 && f.shown[n] <= 1, n);
    if (f.shown.mouthClose > 0) assert.ok(f.shown.jawOpen > 0, 'mouthClose without jawOpen');
    jaw = Math.max(jaw, f.shown.jawOpen); seal = Math.max(seal, f.shown.mouthClose); beat = Math.max(beat, f.stress);
  }
  assert.ok(jaw > 0.2 && seal > 0.9 && beat > 0.3, `${jaw} ${seal} ${beat}`);
  assert.ok(f.shown.mouthSmileL > 0.3);
  assert.ok(S.f('me').perf.echoK > 0.1, 'the listener answers');
  S.d.endTalk(); S.step(1);
  assert.ok(f.shown.jawOpen < 0.08 && f.shown.mouthClose === 0);
});

test('a recorded line drives the face from its track', async () => {
  if (!TRACKED.length) return;
  const ch = TRACKED[0], r = rows.find(r => r.id.startsWith(ch + '/') && !r.vo && r.duration > 1.5);
  await anim.loadChapter(ch);
  const f = await figure('renton'), line = { key: r.id.split('/')[1], text: r.text, mood: 'calm', who: 'renton' };
  f.talking = true; f.speech = { line, t: 0, dur: r.duration, ch, voiced: true };
  for (let t = 0; t < 1; t += 1 / 30) { f.speech.t = t; f.update(1 / 30); }
  assert.ok(f.perf.rec && !f.perf.T.guessed);
});

test('faces blink and eyes wander', async () => {
  const f = await figure('renton'); f.setMood(faceOf('calm'), 0.7, 'calm', 0.7);
  let shut = 0, lo = 9, hi = -9;
  for (let i = 0; i < 30 * 15; i++) { f.update(1 / 30); shut = Math.max(shut, f.shown.eyeBlinkL); lo = Math.min(lo, f.gaze[0]); hi = Math.max(hi, f.gaze[0]); }
  assert.ok(shut > 0.95 && hi - lo > 0.05);
  f.eyesShut = true; f.update(1 / 30); assert.equal(f.shown.eyeBlinkR, 1);
});

test('reactions show on the face and pass', async () => {
  const S = await stage(), f = S.f('me');
  for (const n of 'nod shake shrug laugh sigh gasp wince startle scoff eyeroll think glance recoil wink'.split(' ')) {
    S.d.me.react(n); S.step(0.3);
    assert.equal(f.perf.R.list.length, 1, n);
    assert.ok(f.bones.every(b => Number.isFinite(b.quaternion.x + b.quaternion.w)), n);
    S.step(2.5); assert.equal(f.perf.R.list.length, 0, n);
  }
  S.d.me.react('wink'); S.step(0.35);
  assert.ok(Math.abs(f.shown.eyeBlinkL - f.shown.eyeBlinkR) > 0.6);
});

test('a wink keeps the other eye open even when the eyes were shut for it', async () => {
  const S = await stage(), f = S.f('me');
  S.d.me.react('wink'); S.d.me.eyes = true; S.step(0.35);
  assert.ok(Math.abs(f.shown.eyeBlinkL - f.shown.eyeBlinkR) > 0.6);
});

test('on the new heads the lips meet on M and part on vowels', async () => {
  const { asset } = await import('./rig.mjs'), { gauge } = await import('./gauge.mjs');
  const a = await asset('renton'); if (!a.head) return;
  const G = gauge(a.head), f = await figure('renton');
  const say = p => {
    const T = Tr.makeTrack([['sil', 0.2, 0], ['AA', 0.15, 0.8], [p, 0.12, 0.8], ['AA', 0.15, 0.8], ['sil', 0.3, 0]]);
    f.setMood(faceOf('calm'), 0.7, 'calm', 1); f.talking = true; f.speech = { line: { key: 'g' + p, text: 'x', mood: 'calm' }, t: 0, dur: T.dur, ch: 'none' };
    f.perform(1 / 60); f.perf.rec = f.perf.T = T;
    for (let t = 0; t < 0.39; t += 1 / 60) { f.speech.t = t; f.perform(1 / 60); f.faceUpdate(1 / 60); }
    return G(f.shown);
  };
  const m = say('M'), aa = say('AA'), uw = say('UW'), iy = say('IY');
  assert.ok(m.gap < 1.5, `M leaves ${m.gap} mm`);
  assert.ok(aa.gap > 10, `AA opens ${aa.gap} mm`);
  assert.ok(uw.wide < iy.wide - 4 && uw.fwd > iy.fwd, 'UW is rounder than IY');
});
