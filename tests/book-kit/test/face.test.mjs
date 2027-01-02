import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readPack } from '../runtime/core/pack.js';
import { MOODS, BONE } from '../runtime/core/rig.js';
import { mannequin } from '../runtime/core/figure.js';
import { Vector3 } from '../runtime/three.js';
import { install, EXPRESSIONS, ECHO, makeTrack, fromText, fromAudio, REACTIONS } from '../runtime/face/index.js';
import { FRIENDLY, HOSTILE } from '../runtime/face/expressions.js';
import { buildCurves, sampleCurves, makeFrame, toShapes, A, FRAME } from '../runtime/face/speech.js';
import { C, CONTROLS, expand } from '../runtime/face/channels.js';
import { LEXICON } from '../runtime/face/lexicon.js';
import { TIERS, T } from '../runtime/face/tuning.js';

const load = async () => { const b = readFileSync(new URL('../assets/face/sample.bin', import.meta.url)); return readPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const setup = async (o) => { const face = (await install(null)).add('s', await load()); const f = mannequin(); return { face, f, p: face.performer(f, { seed: 3, ...o }) }; };
const run = (f, s, dt = 1 / 60) => { for (let i = 0; i < Math.round(s / dt); i++) f.update(dt); };
const seq = (list, o = {}) => { let t = 0.2; const segs = list.split(' ').map(c => { const d = /^[AEIOU]/.test(c) ? 0.12 : 0.07; const s = { c, t0: t, t1: t + d, amp: 0.8, stress: 1 }; t += d; return s; }); return makeTrack({ id: 't', dur: t + 0.2, segs, ...o }); };

test('every core mood has an expression and every table entry is valid', () => {
  for (const m of MOODS) assert.equal(EXPRESSIONS[m]?.mood, m);
  assert.ok(Object.keys(EXPRESSIONS).length >= 30);
  for (const [n, e] of Object.entries(EXPRESSIONS)) {
    assert.ok(MOODS.includes(e.mood), n); assert.ok(LEXICON.av[n], n);
    for (const k in e.w) { const x = expand({ [k]: 1 }); assert.ok(Object.keys(x).length, `${n}.${k}`); for (const c in x) assert.ok(C[c] !== undefined || CONTROLS.includes(c)); }
  }
  for (const t of [ECHO, FRIENDLY, HOSTILE]) for (const [a, b] of Object.entries(t)) { assert.ok(EXPRESSIONS[a], a); assert.ok(EXPRESSIONS[b], b); }
  for (const e of Object.keys(LEXICON.syn)) assert.ok(EXPRESSIONS[e], e);
  for (const v of Object.values(LEXICON.tags)) assert.ok(EXPRESSIONS[v.split('@')[0]], v);
  for (const e of Object.keys(LEXICON.text)) assert.ok(EXPRESSIONS[e], e);
});

test('mood synonyms, overrides and excluded wording', async () => {
  const face = await install(null, { moods: { noir: ['solemn', 0.4], odd: 'joy@0.3', flirty: 'sly' } });
  const r = s => face.resolveMood(s).expr;
  assert.equal(r('angry'), 'angry'); assert.equal(r('furious'), 'rage'); assert.equal(r('weary'), 'tired'); assert.equal(r('terrified'), 'afraid');
  assert.equal(r('noir'), 'solemn'); assert.equal(face.resolveMood('odd').k, 0.3);
  assert.equal(r('cold and controlled, without warmth'), 'cold'); assert.equal(r('not angry at all, just very tired'), 'tired');
  assert.deepEqual(face.resolveMood('whispering urgently to a friend').delivery, ['whisper']);
  for (const w of ['flirty', 'seductive', 'sultry and sly']) assert.equal(r(w), 'neutral');
  assert.equal(r('romantic'), 'warm');
  assert.equal(face.resolveMood('xyzzy').known, false);
  for (const e of 'calm warm joy laugh wry proud angry cold scorn sad grief fear dread awe tense urgent weary grave sly tender curious fierce resolve hushed pain shock command triumph think sing smug plead'.split(' ')) assert.ok(face.resolveMood(e).known, e);
});

test('track decoding', async () => {
  const { face } = await setup(); const i = face.info('hello');
  assert.equal(i.mood, 'warm'); assert.ok(Math.abs(i.dur - 1) < 0.011); assert.equal(face.track('nope'), null);
  const t = face.track('hello'); assert.equal(t.t0[0], 0); for (let k = 1; k < t.n; k++) assert.ok(Math.abs(t.t0[k] - t.t1[k - 1]) < 1e-5);
});

test('lips close fully on M B P and open on vowels', () => {
  for (const hz of [50, 100]) {
    const tr = seq('AA M AA P IY B AA'), cv = buildCurves(tr, { hz }), fr = makeFrame();
    for (let i = 0; i < tr.n; i++) {
      const mid = (tr.t0[i] + tr.t1[i]) / 2; sampleCurves(cv, mid, fr);
      if ([12, 13, 14].includes(tr.cls[i])) { assert.ok(fr[A.close] > 0.95, `closure at ${hz}`); const w = {}; const j = toShapes(fr, w); assert.ok(Math.abs((w.mouthClose || 0) - j) < 0.02); assert.ok(!w.mouthUpperUp || w.mouthUpperUp < 0.03); }
      if (tr.cls[i] === 1) assert.ok(fr[A.jaw] > 0.2);
    }
    sampleCurves(cv, -1, fr); assert.equal(fr[A.act], 0);
  }
});

test('tongue consonants keep the lips apart', () => {
  const fr = makeFrame();
  for (const c of ['T', 'D', 'N', 'L', 'TH']) {
    sampleCurves(buildCurves(seq(`AA ${c} AA`)), 0.355, fr);
    assert.equal(fr[A.close], 0, c); assert.equal(fr[A.bite], 0, c); assert.ok(fr[A.tongue] + fr[A.tongueOut] > 0.3, c); assert.ok(fr[A.jaw] > 0.08, c);
  }
  sampleCurves(buildCurves(seq('AA F AA')), 0.355, fr); assert.ok(fr[A.bite] > 0.8);
});

test('rounding anticipates through consonants; loud vowels open wider', () => {
  const fr = makeFrame(), a = buildCurves(seq('S T K UW')), b = buildCurves(seq('S T K IY'));
  assert.ok(sampleCurves(a, 0.3, fr)[A.round] > 0.2); assert.ok(sampleCurves(b, 0.3, fr)[A.round] < 0.05);
  const q = seq('AA'), l = seq('AA'); q.amp[0] = 0.1; l.amp[0] = 1;
  assert.ok(sampleCurves(buildCurves(l), 0.26, fr)[A.jaw] > sampleCurves(buildCurves(q), 0.26, makeFrame())[A.jaw] * 1.3);
  const w = {}; const f = makeFrame(); f[A.jaw] = 3; assert.ok(toShapes(f, w) <= T.jawMax);
});

test('curves do not chatter', () => {
  const cv = buildCurves(fromText('The quick brown fox jumps over the lazy dog, and keeps on running.'));
  let worst = 0; for (let i = 1; i < cv.n; i++) worst = Math.max(worst, Math.abs(cv.data[i * FRAME + A.jaw] - cv.data[(i - 1) * FRAME + A.jaw]));
  assert.ok(worst < 0.08, String(worst));
});

test('performer speaks, seeks, pauses and ends', async () => {
  const { f, p } = await setup(); const ev = []; p.on('*', e => ev.push(e.type));
  p.sync('hello', 0.3); run(f, 0.3);
  assert.equal(f.intent.speaking, true); assert.equal(f.intent.mood, 'warm'); assert.ok(f.face.jawOpen > 0.1);
  const held = f.face.jawOpen; p.sync('hello', 0.3); run(f, 0.2); assert.ok(Math.abs(f.face.jawOpen - held) < 0.08, 'pause holds');
  p.sync('hello', 0.02); run(f, 0.05); assert.ok(f.face.jawOpen < held, 'seek back');
  p.sync('hello', 1.5); run(f, 0.1); assert.equal(f.intent.speaking, false);
  p.sync('hello', 1.6); run(f, 0.1); assert.equal(f.intent.speaking, false, 'does not restart');
  p.sync(null); p.say('hello'); run(f, 1.3); assert.equal(p.state.speaking, false);
  assert.ok(ev.includes('start') && ev.includes('end') && ev.includes('beat'));
  run(f, 8); assert.equal(p.state.expr, 'neutral');
});

test('fallbacks: text, audio, live and nothing', async () => {
  const { f, p } = await setup();
  const peak = s => { let m = 0; for (let i = 0; i < s * 60; i++) { f.update(1 / 60); m = Math.max(m, f.face.jawOpen || 0); } return m; };
  p.say('a', { text: 'Mama bought a paper map.' }); assert.ok(peak(1) > 0.1); assert.equal(p.state.source, 'text');
  const sr = 16000, pcm = Float32Array.from({ length: sr * 2 }, (_, i) => Math.sin(i * 2 * Math.PI * 600 / sr) * 0.3 * Math.max(0, Math.sin(i / sr * Math.PI * 8)));
  p.say('b', { audio: { pcm, sampleRate: sr } }); assert.ok(peak(1) > 0.1); assert.equal(p.state.source, 'audio');
  assert.ok(fromAudio({ pcm, sampleRate: sr }, { text: 'one two three four' }).n > 8);
  p.say('c', { audio: () => 0.8 }); assert.ok(peak(0.5) > 0.1); assert.equal(p.state.source, 'live');
  p.say('d'); assert.ok(peak(1) > 0.1); run(f, 25, 0.1); assert.equal(p.state.speaking, true); p.stop(); run(f, 1); assert.ok((f.face.jawOpen || 0) < 0.02);
});

test('moods blend, hold and layer', async () => {
  const { f, p } = await setup({ blink: 0 });
  p.setMood('surprised', 1); run(f, 0.05); const early = f.face.eyeWideL; run(f, 0.5); assert.ok(f.face.eyeWideL > early);
  p.setMood('angry', 1, { hold: 1 }); run(f, 0.8); assert.equal(f.intent.mood, 'angry'); run(f, 3); assert.equal(f.intent.mood, 'surprised');
  p.setMood(null); run(f, 5); assert.ok((f.face.browDownL || 0) < 0.1);
  p.layer('x', { cheekPuff: 0.5 }, 0.1); run(f, 0.3); assert.ok(f.face.cheekPuff > 0.45); p.layer('x', null, 0.1); run(f, 0.3); assert.equal(f.face.cheekPuff, 0);
  for (const r of REACTIONS) { p.react(r); run(f, 0.1); } run(f, 2);
  for (const k in f.face) assert.ok(Number.isFinite(f.face[k]), k);
  p.pose({ jawOpen: 0.5 }); run(f, 0.1); assert.equal(f.face.jawOpen, 0.5); p.pose(null);
});

test('speaking keeps closures under any expression', async () => {
  const { f, p } = await setup();
  for (const e of ['rage', 'surprised', 'joy', 'pain']) {
    p.setMood(e, 1, { snap: true }); p.say('x', { track: seq('AA M AA', { expr: e, k: 1 }), mood: e }); p.sync('x', 0.355 - T.lipLeadSec); run(f, 0.1);
    assert.ok((f.face.jawOpen || 0) - (f.face.mouthClose || 0) < 0.02, e); assert.ok((f.face.mouthUpperUpL || 0) < 0.03, e); p.stop();
  }
});

test('gaze: eyes lead, head follows, signs are right', async () => {
  const { f, p } = await setup({ blink: 0 }); p.avert = () => {};
  run(f, 0.2); p.lookAt(new Vector3(1, 1.68, 1.5)); run(f, 0.08);
  assert.ok(f.gaze.yaw > 0.2, 'eyes move first toward +x'); const early = p.out.head.yaw; run(f, 1.5);
  assert.ok(p.out.head.yaw > early + 0.1 && p.out.head.yaw > 0.2); assert.ok(f.look);
  p.lookAt(new Vector3(0, 2.6, 1.5)); run(f, 1.5); assert.ok(p.out.head.pitch > 0.1 && f.gaze.pitch > 0);
  assert.ok(f.face.eyeLookUp > 0);
  // offsets never accumulate on a pose nobody rewrites
  p.lookAt(null); assert.equal(f.look, null); run(f, 20, 0.05); assert.ok(Math.abs(f.pose.q[BONE.head * 4 + 3]) > 0.95);
  p.dispose(); assert.equal(f.pose.q[BONE.head * 4 + 3], 1);
});

test('with an animator, face only adds to the head and leaves lids to cast', async () => {
  const face = await install(null), f = mannequin(); f.anim = {}; f.meta.face = { lids: 'cast', speech: 'shapes' };
  const p = face.performer(f); p.lookAt(new Vector3(1, 2, 1.5)); run(f, 1);
  assert.equal(f.intent.headDriven, true); assert.ok(Math.abs(p.out.head.yaw) < 0.2); assert.ok(f.gaze.yaw > 0.3); assert.ok(!f.face.eyeLookUp);
  p.setMood('rage', 1); p.react('shrug'); assert.equal(f.intent.gesture.name, 'shrug');
});

test('listeners react and conversations direct attention', async () => {
  const { face, f, p } = await setup(); const g = mannequin(); g.root.position.z = 2; g.root.rotation.y = Math.PI;
  const q = face.performer(g, { seed: 9 }); const c = face.conversation({ members: { a: p, b: q }, stance: 'friendly' });
  c.say('a', 'hello'); for (let i = 0; i < 55; i++) { f.update(1 / 60); g.update(1 / 60); }
  assert.equal(g.intent.listening, true); assert.equal(g.intent.mood, 'warm'); assert.ok(g.look && f.look);
  q.listen('z', { text: 'Get out of here right now, you fool!', mood: 'angry', stance: 'hostile', duration: 3 }); run(g, 1.5); assert.equal(g.intent.mood, 'angry');
});

test('deterministic for a seed', async () => {
  const once = async () => { const { f, p } = await setup(); p.say('q', { text: 'Is anybody out there? We have been waiting for hours.', mood: 'worried' }); run(f, 2.5); return JSON.stringify([f.face, f.gaze, f.intent]); };
  assert.equal(await once(), await once());
});

test('every tier runs and blinks happen', async () => {
  for (const t of Object.keys(TIERS)) {
    const { face, f, p } = await setup(); face.setTier(t); let b = 0;
    p.say('x', { text: 'Peter Piper picked a peck of pickled peppers by the shore.' });
    for (let i = 0; i < 600; i++) { f.update(1 / 60); b = Math.max(b, f.face.eyeBlinkL || 0); }
    assert.ok(b > 0.6, t);
  }
});

test('viseme mode and non-human profiles', async () => {
  const { face, f, p } = await setup({ speech: 'visemes' }); p.sync('hello', 0.3); run(f, 0.2); assert.ok(f.face.aa > 0.3); assert.ok(!(f.face.jawOpen > 0.01));
  const set = {}; const beast = { id: 'wolf', info: { plan: 'quadruped' }, root: mannequin().root, set: (k, v) => { set[k] = v; } };
  const b = face.performer(beast); assert.equal(b.profile.name, 'muzzle'); b.sync('hello', 0.3); for (let i = 0; i < 20; i++) face.update(1 / 60); assert.ok(set.mouth > 0.2 && set.talk > 0);
  const o = {}; const c = face.performer(o, { profile: { map: { hinge: 'open', glow: { energy: 2 } } } }); c.sync('hello', 0.3); for (let i = 0; i < 20; i++) c.update(1 / 60); assert.ok(o.face.hinge > 0.2);
});

test('long segments, mid-line mood changes and delivery survive encoding', async () => {
  const { face, f, p } = await setup(); const t = face.track('turn');
  assert.ok(Math.abs(t.t1[1] - t.t0[1] - 3) < 0.011); assert.deepEqual(face.info('turn').delivery, ['whisper']);
  assert.equal(face.track('empty').n, 1);
  p.sync('turn', 1); run(f, 0.1); assert.equal(p.state.expr, 'sad');
  for (let s = 1; s < 3.8; s += 0.1) { p.sync('turn', s); f.update(0.1); } assert.equal(p.state.expr, 'angry');
  p.sync('turn', 0.5); run(f, 0.1); assert.equal(p.state.expr, 'sad');
  p.stop(); p.sync('turn', 3.8); run(f, 0.1); assert.equal(p.state.expr, 'angry');
  p.sync('empty', 0.1); run(f, 0.6);
});

test('silent lines carry feeling without moving the mouth', async () => {
  const { face, f, p } = await setup({ life: 0 });
  assert.equal(face.info('thought').silent, true);
  p.sync('thought', 0.6); run(f, 0.6);
  assert.equal(p.state.expr, 'worried'); assert.ok(f.face.browInnerUp > 0.2); assert.ok(!(f.face.jawOpen > 0.01));
  assert.equal(f.intent.speaking, false); assert.equal(f.intent.thinking, true); assert.equal(f.intent.beatId, 0); assert.ok(p.out.pulse > 0.3);
  p.sync('hello', 0.3, { silent: true }); run(f, 0.2); assert.ok(!(f.face.jawOpen > 0.01)); assert.equal(f.intent.mood, 'warm');
  p.stop(); p.sync('thought', 0.6, { silent: false }); run(f, 0.2); assert.ok(f.face.jawOpen > 0.1);
});

test('reset lands at once, even with dt 0', async () => {
  const { f, p } = await setup({ blink: 0 }); run(f, 0.2);
  p.setMood('sad', 1); p.lookAt([1, 1.68, 1.5]); p.reset(); f.update(0);
  assert.ok(f.face.browInnerUp > 0.7); assert.ok(p.out.head.yaw > 0.2 && p.out.head.pitch < -0.05); assert.ok(f.gaze.yaw > 0.05);
});

test('habits, live visemes and unhooked performers', async () => {
  const { face, f, p } = await setup({ life: 0 }); let m = 0;
  p.layer('chew', 1); for (let i = 0; i < 90; i++) { f.update(1 / 60); m = Math.max(m, f.face.jawOpen || 0); } assert.ok(m > 0.05);
  p.layer('chew', null, 0.1); run(f, 0.3); assert.equal(f.face.jawOpen, 0);
  const g = mannequin(), q = face.performer(g, { speech: 'visemes' }); q.say('v', { audio: () => 0.9 }); run(g, 0.5);
  assert.ok(['aa', 'O', 'U', 'E', 'I', 'DD'].some(v => g.face[v] > 0.1));
  const a = face.performer({}), b = face.performer({}); a.say('x'); b.say('x'); b.update(0.1); face.update(0.1);
  assert.ok(a.state.t > 0); assert.ok(Math.abs(b.state.t - 0.1) < 1e-9);
});
