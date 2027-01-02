// Faces speak in time with the recordings and wear the feeling of each line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { FEELINGS, FEELS, LIPS, Face, feelingOf, reactionTo, lipsAt, spellTrack } from '../../games/three-body-problem/js/acting.js';
import { SCENES, walk, sceneById } from '../../games/three-body-problem/js/campaign.js';
import { VOICES } from '../../games/three-body-problem/js/voices.js';
import { T } from '../../games/three-body-problem/js/tuning.js';
import { headlessView } from './headless.mjs';

const pack = f => { const b = inflateSync(readFileSync(new URL(`../../games/three-body-problem/assets/${f}`, import.meta.url))), n = b.readUInt32LE(4); return { meta: JSON.parse(b.subarray(8, 8 + n)), data: b.subarray(8 + n) }; };
const run = (f, s, each) => { for (let i = 0; i < s * 60; i++) { each?.(i / 60); f.update(1 / 60); } return f.w; };

test('every emotion in the script has a face', () => {
  for (const s of SCENES) walk(s.beats, b => { if (b.w) assert.ok(FEELINGS[b.e], `${s.key}: ${b.e}`); });
  for (const [e, f] of Object.entries(FEELINGS)) for (const k in f.face) assert.ok(FEELS.includes(k) || k === 'blink', `${e}.${k}`);
  assert.equal(reactionTo('amused'), FEELINGS.amused); assert.ok(reactionTo('angry').face.frown); assert.equal(reactionTo('calm'), null);
});

test('every person has the shapes acting needs', () => {
  for (const n of ['wang', 'shi', 'yeold', 'wen', 'newton']) {
    const { meta } = pack(`cast/${n}.bin`);
    for (const k of [...LIPS, ...FEELS, 'blink', 'gaze']) assert.ok(meta.shapes.includes(k), `${n} lacks ${k}`);
  }
});

test('baked mouth shapes cover their recordings', () => {
  let lines = 0;
  for (const ch in VOICES) {
    const { meta, data } = pack(`lips/${ch}.bin`); assert.equal(meta.hz, T.lipsHz);
    for (const [id, [o, n]] of Object.entries(meta.lines)) {
      assert.ok(VOICES[ch][id], id); assert.ok(Math.abs(n / meta.hz - VOICES[ch][id][2]) < 0.2, `${id} length`);
      const d = data.subarray(o, o + n), on = d.filter(b => b >> 5).length; assert.ok(on > n * 0.15, `${id} is mostly silent`); lines++;
    }
  }
  assert.ok(lines > 100);
  const man = new URL('./voice-lines.jsonl', import.meta.url); assert.ok(existsSync(man));
  const r = JSON.parse(readFileSync(man, 'utf8').split('\n')[0]);
  for (const k of ['id', 'file', 'offset', 'duration', 'text', 'speaker', 'direction']) assert.ok(k in r, k);
});

test('lips follow the track and close in silence', () => {
  const data = new Uint8Array(50); data.fill((1 << 5) | 31, 10, 20); data.fill((6 << 5) | 3, 30, 36);
  const tr = { hz: 25, data }, out = [0, 0, 0, 0, 0];
  assert.equal(lipsAt(tr, 0.1, out), 0);
  assert.ok(lipsAt(tr, 0.56, out) > 0.95 && out[0] > 0.95);
  lipsAt(tr, 1.28, out); assert.ok(out[4] > 0.9 && out[0] === 0);
  const f = new Face(1); f.talking = true; f.track = tr;
  run(f, 0.7, t => { f.t = t; }); assert.ok(f.w.aa > 0.5);
  f.talking = false; run(f, 0.5); assert.ok(f.w.aa < 0.01);
  const sp = spellTrack('Mama, who feeds the birds?', 2); const seen = new Set([...sp.data].map(b => b >> 5));
  for (const s of [1, 2, 4, 5, 6]) assert.ok(seen.has(s), `shape ${s}`);
});

test('feelings ease in and eyes blink', () => {
  const f = new Face(2); f.mood = feelingOf('angry'); f.k = 1;
  run(f, 0.1); assert.ok(f.w.frown > 0.1 && f.w.frown < 0.6);
  run(f, 1.5); assert.ok(f.w.frown > 0.8);
  let most = 0; run(f, 8, () => { most = Math.max(most, f.w.blink); }); assert.ok(most > 0.8);
  f.shut = true; run(f, 0.1); assert.equal(f.w.blink, 1);
});

test('the speaker performs the line and the listener reacts', async () => {
  const { view } = await headlessView('low');
  const { texOpts } = await import('../../games/three-body-problem/js/gfx/assets.js'); texOpts.max = 512;
  const { Game } = await import('../../games/three-body-problem/js/sim.js');
  const s = sceneById('dashi/diner'), S = await view.enter(s), g = new Game(s, S.L, { durOf: () => 4 }); g.noIntro = true; view.bind(g);
  view.voiceClock = l => l.t;
  for (let i = 0; i < 90; i++) { g.step(1 / 60); for (const e of g.events.splice(0)) view.handle(e); view.render(1 / 60); }
  const sp = view.speaking(); assert.equal(sp.who, 'shi'); assert.ok(sp.voiced && sp.t > 1);
  const shi = view.actors.get('shi'), wang = view.actors.get('wang');
  assert.equal(shi.speech.id, sp.id); assert.equal(wang.speech, null);
  assert.ok(shi.face.track && shi.face.w.smile > 0.4); assert.ok(wang.face.w.smile > 0.1 && wang.face.w.smile < shi.face.w.smile);
});

test('every person carries skin, hair and eyes for shading', async () => {
  const { kinds } = await import('../../games/three-body-problem/js/gfx/skin.js');
  for (const n of ['wang', 'shi', 'yeold', 'wen', 'newton', 'pupil']) {
    const { meta, data } = pack(`cast/${n}.bin`), [o, len] = meta.k;
    assert.equal(len, meta.nv * 2, n);
    const k = kinds(data.subarray(o, o + len), meta.nv); let skin = 0, hair = 0, eye = 0;
    for (let i = 0; i < meta.nv; i++) { if (k[i * 4] > 0.5) skin++; if (k[i * 4 + 1] > 0.5) hair++; if (k[i * 4 + 3] === 1) eye++; }
    assert.ok(skin > 300 && hair > 100 && eye > 20, `${n}: ${skin} skin, ${hair} hair, ${eye} eye`);
    assert.ok(meta.iris.every(v => v > 0 && v < 1), n);
  }
});
