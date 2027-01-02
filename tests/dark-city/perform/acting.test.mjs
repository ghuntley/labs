// node --test tests/dark-city/perform/acting.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness, manifest, lineOf } from './harness.mjs';
import { loadSpeech, trackOf } from '../../../games/dark-city/js/perform/speech.js';
import { scoreOf, replyOf, swell, headAt, awayAt, browAt } from '../../../games/dark-city/js/perform/score.js';
import { expression, familyOf, mannerOf, FAMILY } from '../../../games/dark-city/js/perform/express.js';
import { MOODS } from '../../../games/dark-city/js/perform/moods.js';
import { C, NCTL } from '../../../games/dark-city/js/perform/rig.js';

const H = await harness(), rows = manifest();
const row = id => rows.find(r => r.id === id);
for (const ch of ['limbo', 'waking', 'goodwins', 'rooftops']) await loadSpeech(ch);
const speak = (f, r, from = 0, to = r.duration, o = {}, each) => { for (let x = from; x < to; x += 1 / 30) { f.update(1 / 30, { talk: 1, mood: r.mood, moodK: 1, ...o, line: lineOf(r, x) }); each?.(x); } };
const total = X => X.reduce((a, b) => a + b, 0);

test('every mood has a family and an expression for either side', () => {
  for (const m in MOODS) {
    assert.ok(FAMILY[familyOf(m)], m);
    for (const rich of [false, true]) for (const side of [1, -1]) assert.ok(expression(m, side, rich).v.every(v => Number.isFinite(v) && v >= 0 && v < 2), m);
  }
  assert.ok(expression('wry', 1).v[C.smileL] > expression('wry', 1).v[C.smileR]);
  assert.ok(expression('wry', -1).v[C.smileR] > expression('wry', -1).v[C.smileL]);
});

test('plans vary feeling, keep the head in bounds and repeat exactly', () => {
  const h = [0, 0, 0], a = [0, 0, 0]; let away = 0, blinks = 0, near = 0;
  for (const r of rows.filter(r => r.id.startsWith('limbo/'))) {
    const t = trackOf(r.key), S = scoreOf(t, r.mood, r.speaker, mannerOf(r.speaker));
    let lo = 9, hi = 0;
    for (let x = 0; x < t.dur; x += 0.05) {
      const w = swell(S, x); lo = Math.min(lo, w); hi = Math.max(hi, w);
      headAt(S, x, h); assert.ok(h.every(v => Math.abs(v) < 0.15), r.id);
      assert.ok(browAt(S, x) <= 1.01);
      if (awayAt(S, x, a)[2]) away++;
    }
    if (t.dur > 2) assert.ok(hi - lo > 0.08, `${r.id} is flat`);
    for (const b of S.blinks) { blinks++; if (t.phrases.some(p => Math.abs(p.t1 - b) < 0.3)) near++; }
    const again = scoreOf({ ...t }, r.mood, r.speaker, mannerOf(r.speaker));
    assert.deepEqual(again.blinks, S.blinks); assert.deepEqual(again.away, S.away);
  }
  assert.ok(away > 50 && blinks > 10 && near / blinks > 0.4, `${near} of ${blinks} blinks at phrase ends`);
});

test('feeling turns within a line and lingers after it', async () => {
  const r = row('waking/fish.1'), f = await H.make('john');
  speak(f, r, 0, 0.6); assert.equal(f.pf.mood, 'surprise');
  speak(f, r, 0.6, r.duration); assert.equal(f.pf.mood, 'tender');
  const g = row('limbo/gone.2'), e = await H.make('emma');
  speak(e, g); const full = e.pf.X[C.browInL];
  H.run(e, { mood: g.mood, moodK: 1 }, 3); const left = e.pf.X[C.browInL];
  assert.ok(left > 0.1 && left < full, `${left} after ${full}`);
  f.dispose(); e.dispose();
});

test('eyes lead the head and hold their mark', async () => {
  const f = await H.make('john', { pose: 'still', look: [0, 1.65, 2] });
  H.run(f, { pose: 'still', look: [0, 1.65, 2] }, 1);
  const s = { pose: 'still', look: [1.6, 1.65, 1.6] };
  H.run(f, s, 0.1); assert.ok(f.gaze[0] > 0.25 && f.lookYaw < 0.05, `eyes ${f.gaze[0]} head ${f.lookYaw}`);
  H.run(f, s, 1.5); assert.ok(f.lookYaw > 0.6 && Math.abs(f.gazeTo[0]) < 0.15, `eyes ${f.gazeTo[0]} head ${f.lookYaw}`);
  f.dispose();
});

test('listeners nearby answer; Strangers keep still', async () => {
  const W = await H.set();
  const sp = await W.put('emma', [0, 0, 0]), li = await W.put('john', [0, 0, 1.5], Math.PI), far = await W.put('man', [20, 0, 0]);
  const r = row('limbo/gone.2');
  W.g.partner = a => (a === sp.a ? li.a : sp.a);
  W.step(0.5); const rest = li.fig.pf.X[C.browInL];
  W.g.line = { a: sp.a, l: { id: 'gone.2' } }; W.g.cam.talk = { a: sp.a, i: 0, lines: [W.g.line.l] }; W.g.speakerOf = () => sp.a;
  for (let x = 0; x < 4; x += 1 / 30) {
    sp.base.line = lineOf(r, x, { a: sp.a }); li.base.heard = far.base.heard = lineOf(r, x, { a: sp.a }); li.base.look = sp.a.face();
    W.step(1 / 30);
  }
  assert.equal(li.s.attend, 1); assert.equal(far.s.attend, 0); assert.ok(!far.fig.pf.hear);
  assert.ok(li.fig.pf.X[C.browInL] > rest + 0.1, 'the listener is moved');
  // the gaze stays through the pause
  W.g.line = null; sp.base.line = li.base.heard = far.base.heard = li.base.look = null; W.step(0.3);
  assert.ok(li.s.look && Math.abs(li.s.look[2]) < 0.3);
  W.step(1.5); assert.ok(!li.s.look);
  W.done();

  const t = trackOf(r.key), h = [0, 0, 0];
  const move = S => { let m = 0; for (let x = 0; x < t.dur; x += 0.05) { headAt(S, x, h); m += Math.abs(h[0]) + Math.abs(h[1]) + Math.abs(h[2]); } return m; };
  const human = scoreOf(t, 'sad', 'a', {}), alien = scoreOf(t, 'sad', 'a2', { alien: 1 });
  assert.ok(move(alien) < move(human) * 0.3 && alien.away.length <= human.away.length);
  assert.ok(replyOf(t, 'sad', 'a2', { alien: 1 }).k < replyOf(t, 'sad', 'a', {}).k * 0.5);
});

test('the same line plays the same way twice', async () => {
  const r = row('goodwins/confront.9'), out = [];
  for (let i = 0; i < 2; i++) { const f = await H.make('john', {}, { seed: 'same' }); speak(f, r, 0, 2); out.push([total(f.wOut), f.bones[f.B.head].quaternion.x, f.gaze[0]]); assert.equal(f.pf.X.length, NCTL); f.dispose(); }
  assert.deepEqual(out[0], out[1]);
});
