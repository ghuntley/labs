// Performance on principal faces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rig, load } from './harness.mjs';
import { adoptLips, lipsOf, lipsAt } from '../../../games/spaceballs/js/app/lips.js';
import { VOICE } from '../../../games/spaceballs/js/lines/voice.js';
import { MOODS } from '../../../games/spaceballs/js/core/vocab.js';
import { VIS, CUES, RICH } from '../../../games/spaceballs/js/anim/perform.js';
import { qrot } from '../../../games/spaceballs/js/anim/rig.js';

adoptLips('jam', await load('lips/jam.bin'));
const tracks = Object.keys(VOICE.jam.clips).map(lipsOf);
// a made-up track: [viseme index, frames, loudness]
const track = (seq, o = {}) => { const a = []; for (const [v, n, l = 12] of seq) for (let i = 0; i < n; i++) a.push((v << 4) | l); return { hz: 30, a: Uint8Array.from(a), b: new Uint8Array(a.length).fill(0x80), n: a.length, beats: [], words: [0], cues: [], ...o }; };
const AA = 1, OO = 5, MM = 6, FF = 7, DD = 9;
async function speaker(tr, mood) {
  const R = await rig('starr', 'starr', { head: true }), H = R.body.head;
  R.w = n => H.W[H.face.at[n]];
  if (mood) R.a.mood = { mood, k: 2 };
  if (tr) { R.a.talk = { t: 0, dur: tr.n / tr.hz, text: 'x', id: 3, L: { mood } }; R.each = () => { R.ctx.lips = lipsAt(tr, R.a.talk.t); }; }
  return R;
}

test('every mood has a richer form and stays in range', async () => {
  for (const m of MOODS) {
    assert.ok(RICH[m], m);
    const R = await speaker(tracks[0], m); R.a.mood.k = 3; R.step(0.8, 1 / 20);
    let sum = 0; for (const v of R.body.head.W) { assert.ok(Number.isFinite(v) && v >= -1.01 && v <= 1.31, `${m} ${v}`); sum += Math.abs(v); }
    assert.ok(sum < 6, `${m} piles up ${sum}`);
  }
});

test('lips close on m and f even in mid-shout, and the jaw follows loudness', async () => {
  const R = await speaker(track([[AA, 10], [MM, 3], [AA, 10], [FF, 4], [AA, 10]]), 'outrage');
  let mm = 0, ff = 0, open = 0, leak = 0;
  for (let i = 0; i < 70; i++) { R.step(1 / 60, 1 / 60); mm = Math.max(mm, R.w('mm')); ff = Math.max(ff, R.w('ff')); open = Math.max(open, R.w('aa')); if (R.w('mm') > 0.9) leak = Math.max(leak, R.w('aa'), R.w('shout'), R.w('jaw')); }
  assert.ok(mm > 0.9 && ff > 0.8 && open > 0.6, `${mm} ${ff} ${open}`); assert.ok(leak < 0.15, `leak ${leak}`);
  const peak = async l => { const Q = await speaker(track([[AA, 20, l]])); Q.step(0.4); return Q.w('aa'); };
  assert.ok(await peak(15) > (await peak(5)) * 1.3);
});

test('lips round ahead of an o', async () => {
  const R = await speaker(track([[DD, 12], [OO, 10]]));
  R.step(0.3); assert.ok(R.ctx.lips.vis === 'dd' && R.w('oo') > 0.1, `oo ${R.w('oo')}`);
});

test('real lines use the full set of shapes', async () => {
  const seen = new Set();
  for (const tr of tracks.slice(0, 8)) { const R = await speaker(tr, 'calm'); for (let t = 0; t < tr.n / tr.hz; t += 1 / 30) { R.step(); for (const v of VIS) if (R.w(v) > 0.3) seen.add(v); } }
  assert.ok(seen.size >= 10, [...seen].join());
});

test('stress lifts the brows and moves the head; cues are acted', async () => {
  const run = async o => { const R = await speaker(track([[AA, 60]], o), 'calm'); let b = 0, h = 0, l = 0; for (let i = 0; i < 50; i++) { R.step(); b = Math.max(b, R.w('brow') + R.w('browL') + R.w('browR') + R.w('squint')); h = Math.max(h, Math.abs(R.an.delivery.o.pitch)); l = Math.max(l, R.w('laugh')); } return { b, h, l }; };
  const flat = await run({}), hit = await run({ beats: [{ t: 1, k: 1 }] }), fun = await run({ cues: ['laugh'] });
  assert.ok(hit.b > flat.b + 0.2 && hit.h > 0.02 && fun.l > 0.2, JSON.stringify([flat, hit, fun]));
  for (const c of Object.keys(CUES)) { const R = await speaker(track([[AA, 20]], { cues: [c] })); R.step(0.4, 0.1); assert.ok(R.body.head.W.every(Number.isFinite) && R.an.cur.q.every(Number.isFinite), c); }
});

test('listeners react to what they hear', async () => {
  const R = await speaker(null); const tr = track([[AA, 90]], { cues: ['laugh'], beats: [0.5, 1, 1.5, 2].map(t => ({ t, k: 1 })) });
  R.a.hear = { t: 0, dur: 3, id: 5, L: { mood: 'calm' } }; R.ctx.heard = tr; let r = 0;
  for (let i = 0; i < 80; i++) { R.step(); r = Math.max(r, R.an.delivery.o.react); }
  assert.ok(r > 0.3 && R.w('smile') > 0.3, `${r} ${R.w('smile')}`);
});

test('without a track the old lip reading still drives the mouth', async () => {
  const R = await speaker(null); R.a.talk = { t: 0, dur: 5, text: 'aaaa' }; R.ctx.mouth = 0.9; R.ctx.tone = [0, 0, 0]; R.step(0.6);
  assert.ok(R.w('aa') > 0.5);
});

test('heads stay level enough to read in conversation', async () => {
  const R = await rig('vespa'); R.a.mood = { mood: 'pompous', k: 2 }; R.a.talk = { t: 0, dur: 20, text: 'hello', L: {} }; R.step(1);
  for (let i = 0; i < 20; i++) { R.step(0.3, 0.1); const p = Math.asin(-qrot(R.sk.wq[5], [0, 0, 1])[1]); assert.ok(p > -0.22, `chin up ${p}`); }
});
