// Lip sync, gaze, blinking and facial performance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { rig, loadAnim } from './harness.mjs';
import { SHAPES, NS, mouthAt, spell, sound, PHONES, voiced, voiceLine, lineClock } from '../../../games/the-matrix/anim/lips.js';
import { stresses } from '../../../games/the-matrix/anim/act.js';
import { TUNE } from '../../../games/the-matrix/anim/tuning.js';
import { EMOTIONS } from '../../../games/the-matrix/core/vocab.js';
import lines from '../../../games/the-matrix/acts/awakening/lines/red-pill.js';

const A = await loadAnim(), LIPS = A.lib.lips;
const GAME = resolve(import.meta.dirname, '../../../games/the-matrix');
const ALIGNED = JSON.parse(gunzipSync(readFileSync(resolve(import.meta.dirname, 'lips/aligned.json.gz'))));
const VOICE = Object.fromEntries(readdirSync(GAME + '/assets/audio/voice').filter(f => f.endsWith('.json')).map(f => [f.slice(0, -5), JSON.parse(readFileSync(`${GAME}/assets/audio/voice/${f}`, 'utf8')).lines]));
const withRig = async (o, fn) => { const r = await rig(o); try { await fn(r); } finally { r.done(); } };
const I = Object.fromEntries(SHAPES.map((s, i) => [s, i]));
const w = new Float32Array(NS);
const at = (tr, t) => { const o = mouthAt(tr, t, w); return { o, ...Object.fromEntries(SHAPES.map((s, i) => [s, w[i]])) }; };
const mid = p => (p[1] + p[2] / 2) * 0.02;
const speak = (r, id) => { r.g.chapter = { id: 'red-pill' }; r.g.lines = lines; r.g.env.voice = (c, i) => VOICE[c]?.[i]?.[1] || 0; r.g.say(id, { actor: 'a' }); };

test('every recorded line has a lip track', () => {
  let n = 0, have = 0;
  for (const ch in VOICE) for (const id in VOICE[ch]) { n++; const tr = LIPS.get(ch, id); if (tr && Math.abs(tr.dur - VOICE[ch][id][1]) < 0.01) have++; }
  // lines recorded since the last alignment fall back to the plain mouth
  assert.ok(have > n * 0.8, `${have}/${n} lines have tracks; rerun lips/align.py`);
  assert.equal(LIPS.get('red-pill', 'greet.3', 'Something else entirely.'), null);
  const credits = readFileSync(GAME + '/assets/anim/CREDITS.md', 'utf8');
  assert.match(credits, /wav2vec2/); assert.match(credits, /CMU Pronouncing Dictionary/);
});

test('lips meet on m, b and p and open on open vowels', () => {
  let shut = 0, shutN = 0, open = 0, openN = 0, round = 0, roundN = 0;
  for (const ch of ['red-pill', 'construct', 'oracle']) for (const id in ALIGNED[ch]) {
    const tr = LIPS.get(ch, id);
    for (const p of ALIGNED[ch][id].p) {
      const m = at(tr, mid(p));
      for (const s of SHAPES) assert.ok(m[s] >= 0 && m[s] <= 1.2);
      if (/^[MBP]$/.test(p[0])) { shutN++; if (m.M > 0.8 && m.o < 0.2) shut++; }
      if (/^(AA|AE|AY)1$/.test(p[0]) && p[2] >= 6) { openN++; if (at(tr, (p[1] + p[2] * 0.35) * 0.02).o > 0.5) open++; }
      if (p[0] === 'UW1' && p[2] >= 6) { roundN++; if (m.U + m.O > m.A + m.E + m.I) round++; }
    }
    assert.ok(at(tr, tr.end + 0.6).o === 0 && at(tr, -1).o === 0);
  }
  assert.ok(shut / shutN > 0.97, `${shut}/${shutN} closures`);
  assert.ok(open / openN > 0.9, `${open}/${openN} open vowels`);
  assert.ok(round / roundN > 0.85, `${round}/${roundN} rounded vowels`);
});

test('the mouth moves without jumps', () => {
  const prev = new Float32Array(NS); let worst = 0;
  for (const id of LIPS.ids('construct')) {
    const tr = LIPS.get('construct', id); prev.fill(0);
    for (let t = -0.3; t < tr.dur + 0.5; t += 1 / 60) {
      mouthAt(tr, t, w, 1, 1 / 60);
      for (let j = 0; j < NS; j++) { if (j !== I.M && j !== I.F) worst = Math.max(worst, Math.abs(w[j] - prev[j])); prev[j] = w[j]; }
    }
  }
  assert.ok(worst < 0.45, `${worst}`);
});

test('lips round ahead of a rounded vowel', () => {
  const tr = spell('stew', 0.8), s = tr.s[0], e = tr.e[0];
  const m = at(tr, (s + e) / 2 + 0.03);
  assert.ok(m.U > 0.05, JSON.stringify(m));
  assert.deepEqual(sound('make').map(c => PHONES[c]), ['M', 'EY', 'K']);
  assert.equal(spell('...', 1).n, 0);
});

test('a spoken recording drives the mouth and the stresses', () => withRig({ cast: 'neo' }, r => {
  let mix = null, calls = 0; r.fig.setLips = m => { mix = m && { ...m }; calls++; };
  r.step(0.2); speak(r, 'greet.3'); r.step(1 / 60);
  const L = r.a.speaking; assert.ok(voiced(L));
  assert.ok(stresses(L).heard && stresses(L).list.length >= 2);
  const b = ALIGNED['red-pill']['greet.3'].p.find(p => p[0] === 'B');
  r.step(mid(b) - TUNE.lipLeadSec - L.t);
  assert.ok(mix.M > 0.7, JSON.stringify(mix));
  r.step(4); assert.ok(calls > 100 && mix === null && r.fig.mouth === 0);
}));

test('lips follow a voice that started late', () => {
  const env = VOICE['red-pill']['alice.5'][2], dur = VOICE['red-pill']['alice.5'][1];
  const lv = i => (i < env.length ? parseInt(env[i], 32) / 31 : 0);
  const ref = t => { const x = Math.max(0, t + 0.03) * 30, i = Math.floor(x); return lv(i) + (lv(i + 1) - lv(i)) * (x - i); };
  const L = { id: 'alice.5', text: lines['alice.5'].text, t: 0, dur }; let now = 0;
  const g = { chapter: { id: 'red-pill' }, env: { mouth: l => (l === L ? ref(now - 0.16) : ref(l.t)) } };
  voiceLine(A.lib, L, g);
  for (let i = 0; i < 150; i++) { now = L.t = i / 60; lineClock(L, 1 / 60); }
  assert.ok(Math.abs(lineClock(L, 1 / 60) - (now - 0.16)) < 0.02, `${now - lineClock(L, 0)}`);
  // and keep to the line's own clock when there is no sound
  const Q = { ...L, t: 0 }; const g2 = { chapter: { id: 'red-pill' }, env: { mouth: l => ref(l.t) } };
  voiceLine(A.lib, Q, g2);
  for (let i = 0; i < 90; i++) { Q.t = i / 60; assert.equal(lineClock(Q, 1 / 60), Q.t); }
});

const eyeYaw = r => { const d = r.dir('eyeL'); return Math.atan2(d[0], d[2]); };
const headYaw = r => { const d = r.dir('head'); return Math.atan2(d[0], d[2]); };

test('eyes jump ahead of the head and hold their target', () => withRig({ cast: 'cypher' }, r => {
  r.a.data.fidget = false; r.a.look([0, 1.65, 3]); r.step(1);
  r.a.look([1.5, 1.65, 3]); r.step(0.1);
  const want = Math.atan2(1.5, 3);
  assert.ok(eyeYaw(r) > want * 0.6 && headYaw(r) < want * 0.5, `eyes ${eyeYaw(r)} head ${headYaw(r)}`);
  r.step(1.5);
  let worst = 0, head = 0;
  r.after = () => { worst = Math.max(worst, Math.abs(eyeYaw(r) - want)); head = Math.max(head, Math.abs(headYaw(r) - want)); };
  r.step(6);
  assert.ok(worst < 0.12 && head < 0.25, `eyes off by ${worst}, head by ${head}`);
}));

test('eyes travel over a face in quick jumps', () => withRig({ cast: 'tank' }, r => {
  const o = r.add('b', 'mouse', [0, 0, 0.8, Math.PI]); r.a.look(o.a); r.step(1);
  const spots = new Set(); let moving = 0, n = 0;
  r.after = () => { spots.add(r.an.gz.spot); n++; if (r.an.gz.st < 1) moving++; };
  r.step(8);
  assert.ok(spots.size >= 3 && moving > 0 && moving < n * 0.25, `${spots.size} spots, moving ${moving}/${n}`);
  assert.ok(r.an.gz.conv > 0.01, 'eyes converge up close');
}));

test('blinks close faster than they open', () => withRig({}, r => {
  r.step(0.5); const F = r.an.face; F.bt = -1; F.since = 9; F.blink(); F.bDeep = 1; F.bLen = 1;
  const v = []; r.after = () => v.push(r.fig.face.blink || 0); r.step(0.5);
  const top = v.indexOf(Math.max(...v)), end = v.findIndex((x, i) => i > top && x < 0.05);
  assert.ok(Math.max(...v) > 0.95 && top < end - top, `${top} ${end}`);
}));

test('every emotion moves the face', () => withRig({ cast: 'tank' }, r => {
  r.fig.faceChannels = {}; r.step(0.2);
  for (const emo of EMOTIONS) {
    r.g.say({ who: 'tank', text: 'You never told me the truth about this. Why would anyone believe that?', emo, int: 0.8, dur: 4 }, { actor: 'a' });
    let most = 0; r.after = () => { for (const k in r.fig.face) { const v = r.fig.face[k]; assert.ok(Number.isFinite(v) && Math.abs(v) <= 1.2, `${emo} ${k} ${v}`); if (/^(brow|widen|squint|cheek|sneer)/.test(k)) most = Math.max(most, v); } };
    r.step(4.2); r.after = null;
    assert.ok(most > 0.15, `${emo}: ${most}`);
  }
}));

test('in a framed shot heads stay near the facing they were given', async () => {
  const swing = async (cine, talk) => {
    let m = 0;
    await withRig({ cast: 'dozer', spawn: { base: 'arms_crossed' } }, r => {
      r.g.cine = cine; r.g.cam.pos = [0, 1.6, 4];
      if (talk) { r.add('b', 'morpheus', [3, 0, 1.5, 0]); r.g.say({ who: 'morpheus', text: 'And these are the people who keep this ship running through every night of the year.', emo: 'warm', int: 0.5, dur: 12 }, { actor: 'b' }); }
      r.after = () => { m = Math.max(m, Math.abs(headYaw(r))); }; r.step(12);
    });
    return m;
  };
  assert.ok(await swing(true, false) < 0.35);
  const held = await swing(true, true), free = await swing(false, true);
  assert.ok(held < 0.65 && free > held + 0.2, `${held} ${free}`);
});
