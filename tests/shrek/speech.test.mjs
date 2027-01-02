import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSpeech, speak, spell, LIP_SHAPES, LIPS, legacyViseme } from '../../games/shrek/engine/speech.js';
import { watcher } from '../../games/shrek/engine/moments.js';
import { Game } from '../../games/shrek/engine/game.js';
import { makeEnv } from '../../games/shrek/engine/autoplay.js';
import { VISEMES } from '../../games/shrek/engine/vocab.js';

const mid = s => (s[0] + s[1]) / 2 - LIPS.leadSec;
test('spelling gives plausible mouth shapes', () => {
  assert.deepEqual(spell('map'), ['PP', 'aa', 'PP']);
  assert.deepEqual(spell('fish'), ['FF', 'I', 'CH']);
  for (const s of LIP_SHAPES) assert.ok(VISEMES.includes(legacyViseme(s)));
});
test('a track from text has words, beats and phrases', () => {
  const T = makeSpeech({ id: 'a.1', text: 'Well, my friend. Are onions really that bad?', stress: 'onions', dur: 4, power: 0.7 });
  assert.equal(T.words.length, 8); assert.deepEqual(T.phrases.map(p => p.end), [',', '.', '?']);
  const top = T.beats.reduce((a, b) => (b[1] > a[1] ? b : a)), w = T.words.find(w => w.word === 'onions');
  assert.ok(top[0] >= w.t0 && top[0] <= w.t1); assert.ok(T.at(top[0] - LIPS.leadSec).stress > 0.9);
  assert.ok(T.segs.at(-1)[1] <= 4);
  const end = T.at(4.2); assert.equal(end.shape, 'sil'); assert.equal(end.jaw, 0);
});
test('closures shut the mouth and vowels open it', () => {
  const T = makeSpeech({ text: 'mama', dur: 1.2 }, { segs: [[0.1, 0.2, 'M'], [0.2, 0.5, 'AA1'], [0.5, 0.52, 'P'], [0.52, 0.9, 'UW1']] });
  assert.ok(T.measured && T.voiced);
  const m = T.at(mid(T.segs[0])); assert.equal(m.shape, 'PP'); assert.ok(m.shut > 0.9 && m.jaw < 0.15);
  const a = T.at(mid(T.segs[1])); assert.equal(a.shape, 'aa'); assert.ok(a.jaw > 0.6);
  assert.ok(T.at(mid(T.segs[2])).shut > 0.8, 'even a brief closure shows');
  assert.ok(T.at(mid(T.segs[3])).round > 0.6);
  for (let t = 0; t < 1.2; t += 0.01) { const o = T.at(t); for (const k of LIP_SHAPES) assert.ok(o.w[k] >= 0 && o.w[k] <= 1.0001); }
});
test('word onsets from a recording place the track', () => {
  const L = { id: 'b.1', text: 'Hello there', t: 1.1, dur: 2, words: [[0.5, 'Hello'], [1.0, 'there']] };
  const o = speak(L, null, 0.8); assert.ok(L.speech.voiced); assert.equal(L.speech.words[1].t0, 1.0); assert.equal(o.loud, 0.8);
});

const stage = async (play, env, lines = {}) => { const g = new Game(makeEnv(env), { headless: true, quiet: true, lips: true }); g.W = watcher(); g.tap = g.W.tap; await g.start({ id: 't', lines, scenes: [{ id: 's', set: 'glade', play }] }); return g; };
const run = async (g, n) => { for (let i = 0; i < n; i++) { await g.advance(); g.W.look(g); } };
const lines = { 'x.1': { who: 'shrek', text: 'Mama mia, what a morning!', mood: 'warm', power: 0.6 }, 'x.2': { who: 'fiona', text: 'Indeed it is.', mood: 'warm', power: 0.6, light: { key: 2 } } };

test('speaking fills in lips and the camera reports its subject', async () => {
  const g = await stage(async g => { g.hero('shrek', [0, 0, 0, 0]); g.add('fiona', [0, 0, 3, Math.PI]); await g.film(() => g.talk('x', { light: 'soft' })); await g.until(() => false); }, {}, lines);
  await run(g, 30);
  assert.ok(g.line.lips && g.line.speech); assert.ok(VISEMES.includes(g.line.viseme));
  let S = g.cam.staging(); assert.equal(S.mode, 'shot'); assert.equal(S.subjects[0].id, 'shrek'); assert.equal(S.light, 'soft'); assert.ok(S.cine);
  await run(g, 200);
  S = g.cam.staging(); assert.equal(S.subjects[0].id, 'fiona'); assert.deepEqual(S.light, { key: 2 });
  assert.ok(g.W.test('line:x.2')());
  g.cam.light('scene', undefined, true); g.cam.shot({ from: [0, 2, -5], at: [0, 1.9, -0.5], fov: 20 });
  S = g.cam.staging(); assert.equal(S.light, 'scene'); assert.equal(S.subjects[0].id, 'shrek');
  g.cam.orbit('fiona', { light: false }); assert.equal(g.cam.staging().light, false); assert.equal(g.cam.staging().subjects[0].id, 'fiona');
  g.cam.drive(() => {}, { subject: 'fiona' }); assert.equal(g.cam.staging().subjects[0].id, 'fiona');
  g.cam.light({ rim: 1 }, 'shrek'); S = g.cam.staging(); assert.deepEqual(S.light, { rim: 1 }); assert.equal(S.subjects[0].id, 'shrek');
});
test('measured speech from audio is used', async () => {
  const src = { segs: [[0, 2, 'O']] };
  const g = await stage(async g => { g.hero('shrek', [0, 0, 0, 0]); await g.say('x.1'); await g.until(() => false); }, { speech: () => src, mouth: l => { l.heard = 1; return 0.5; } }, lines);
  await run(g, 10); assert.equal(g.line.lips.shape, 'O'); assert.equal(g.line.lips.t, 1); assert.equal(g.player.mouth, 0.5);
});
