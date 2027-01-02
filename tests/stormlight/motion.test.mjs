import test from 'node:test';
import assert from 'node:assert/strict';
import { sounds, words, perform, sample } from '../../games/stormlight/core/visemes.js';
import { act, moodCode, MOODS } from '../../games/stormlight/core/mood.js';

const sr = 24000;
/** Bursts of vowel-like tone: [[t0, t1], ...]. */
function voice(dur, spans) {
  const d = new Float32Array(Math.round(dur * sr));
  for (const [a, b] of spans) for (let i = Math.floor(a * sr); i < b * sr; i++) {
    const t = i / sr, e = Math.min(1, (t - a) * 30, (b - t) * 30) * (0.6 + 0.4 * Math.sin(t * 28));
    d[i] = e * 0.3 * (Math.sin(t * 6.283 * 180) + 0.7 * Math.sin(t * 6.283 * 720) + 0.3 * Math.sin(t * 6.283 * 2400));
  }
  return d;
}

test('spelling becomes sounds', () => {
  assert.deepEqual(sounds('moon'), ['m', 'oo', 'n']);
  assert.deepEqual(sounds('make'), ['m', 'eh', 'ih', 'k']);
  assert.deepEqual(sounds('Knight'), ['n', 'aa', 'ih', 't']);
  assert.equal(sounds('phone')[0], 'f');
  assert.deepEqual(sounds('...'), []);
  const W = words('Wait — who goes there? 3 men!');
  assert.deepEqual(W.map(w => w.w), ['Wait', 'who', 'goes', 'there?', 'three', 'men!']);
  assert.ok(W[0].stop > 0 && W[3].ask && W[5].cry);
});

test('words are fitted to where the recording speaks', () => {
  const P = perform('Hold the line. We ride at dawn.', voice(4, [[0.5, 1.3], [2.6, 3.6]]), sr);
  assert.ok(P.voiced);
  assert.ok(Math.abs(P.words[0].t0 - 0.5) < 0.12, `${P.words[0].t0}`);
  assert.ok(Math.abs(P.words[3].t0 - 2.6) < 0.15, `${P.words[3].t0}`);
  assert.equal(P.phrases.length, 2);
  assert.ok(sample(P, 2).open < 0.05); assert.equal(sample(P, 2).viseme, 'sil');
  let top = 0; for (let t = 0.5; t < 1.3; t += 0.02) top = Math.max(top, sample(P, t).open);
  assert.ok(top > 0.2);
  for (let t = -0.2; t < 4.3; t += 0.013) { const s = sample(P, t); for (const k of ['open', 'round', 'wide', 'level', 'stress']) assert.ok(s[k] >= 0 && s[k] <= 1, k); }
});

test('mouth shapes follow the sounds and lean into their neighbours', () => {
  const mid = (P, p) => { const s = P.seg.find(q => q.p === p); return sample(P, (s.t0 + s.t1) / 2 - 0.03); };
  const ma = perform('mama'), oo = perform('moon'), ee = perform('see'), ah = perform('father');
  assert.ok(mid(ma, 'm').open < 0.12);
  assert.ok(mid(oo, 'oo').round > 0.5 && mid(oo, 'oo').wide < 0.1);
  assert.ok(mid(ee, 'ee').wide > 0.4 && mid(ee, 'ee').round < 0.1);
  assert.ok(mid(ah, 'aa').open > mid(ee, 'ee').open + 0.2);
  // the same consonant rounds before "oo"
  assert.ok(mid(perform('too'), 't').round > mid(perform('tea'), 't').round + 0.2);
});

test('odd input still gives a track', () => {
  for (const [t, d] of [['', null], ['...', voice(1, [[0.2, 0.8]])], ['Hello there', new Float32Array(sr)], ['Hello', new Float32Array(10)], ['A very long line with far too many words for so short a clip', voice(0.4, [[0, 0.4]])]]) {
    const P = perform(t, d, sr); assert.ok(P.dur > 0); const s = sample(P, 0.1); assert.ok(Number.isFinite(s.open));
  }
});

test('gestures follow the words and repeat exactly', () => {
  const P = perform('Look over there, beyond the river. I swear I will bring everyone home. No, stop that at once!');
  const a = act(P, moodCode('stern', 3), 'stand', 'Dalinar');
  assert.deepEqual(a, act(P, moodCode('stern', 3), 'stand', 'Dalinar'));
  assert.equal(a.length, P.phrases.length);
  assert.ok(act(P, moodCode('calm', 2, true)).every(p => p.move === 'rest'));
  const seen = new Set();
  for (const [m] of MOODS) for (let i = 0; i < 20; i++) for (const p of act(perform(`The ${i} bridge crews marched out early today. They carried number ${i} across.`), moodCode(m, 1 + (i % 3)))) { seen.add(p.move); assert.ok(p.k > 0 && p.t1 >= p.t0); }
  assert.ok(seen.size >= 8, [...seen].join());
});

test('every gait carries its own speed and the nearest one is chosen', async () => {
  const { readFileSync } = await import('node:fs'), { parsePack } = await import('../../games/stormlight/js/assets.js');
  const { GAIT, chooseGait, sideGait, gaitRate, strikeTime } = await import('../../games/stormlight/core/gait.js');
  const { T } = await import('../../games/stormlight/core/tuning.js');
  const b = readFileSync(new URL('../../games/stormlight/assets/anims.slk', import.meta.url)), A = await parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  for (const g of [...GAIT.ladder, 'sneak', 'carry', 'shoulder', 'strafeL', 'strafeR', 'back']) assert.ok(A.clips[g]?.loop && A.clips[g].speed > 0 && A.clips[g].duty > 0, g);
  const nat = g => A.clips[g].speed * 0.95;
  for (const v of [T.walkSpeed, T.runSpeed, T.sprintSpeed, T.escortSpeed, T.guideSpeed, T.stealthPatrol]) {
    const r = v / nat(chooseGait(v, nat)); assert.ok(r > 0.75 && r < 1.35, `${v} m/s plays at ${r}`);
  }
  assert.ok(Math.abs(gaitRate(T.sneakSpeed, nat('sneak')) - 1) < 0.25);
  assert.equal(sideGait(0.2, 2), null); assert.equal(sideGait(1.57, 2), 'strafeL'); assert.equal(sideGait(-1.57, 2), 'strafeR'); assert.equal(sideGait(3.1, 2), 'back');
  for (const n of ['slash1', 'slash2', 'slash3', 'heavy', 'thrust', 'thrust2', 'sweep', 'drive', 'punch', 'jab', 'hook']) {
    const k = A.clips[n], c = { hit: k.hit, pre: k.pre, len: (k.frames - 1) / k.fps }; assert.ok(c.pre < c.hit && c.hit < c.len, n);
    for (const [w, tot] of [[0.08, 0.42], [0.26, 0.72], [0.8, 1.4], [1.4, 2]]) {
      assert.ok(Math.abs(strikeTime(c, w, w, tot) - c.hit) < 1e-9);
      let last = -1; for (let t = 0; t <= tot; t += 0.005) { const x = strikeTime(c, t, w, tot); assert.ok(x >= last - 1e-9 && x <= c.len, `${n} ${w} ${t}`); last = x; }
    }
    // a telegraphed blow is gathered well before it falls
    assert.ok(strikeTime(c, 0.6, 1, 1.6) > c.pre - 0.06);
  }
});

test('sight lines stop at real geometry', async () => {
  const { Sight, SOLID, LEAF } = await import('../../games/stormlight/core/sight.js');
  const S = new Sight(20, 20);
  // a thin pole and a broad wall
  S.add([0, 0, 5, 0.1, 0, 5, 0.1, 4, 5, 0, 0, 5, 0.1, 4, 5, 0, 4, 5], null);
  S.add([-15, 0, -8, 15, 0, -8, 15, 6, -8, -15, 0, -8, 15, 6, -8, -15, 6, -8], null);
  S.add([0, 0, 0, 2, 0, 0, 0, 2, 0], [0, 1, 2], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 8, 1, 0, 1], LEAF);
  const o = { x: 0.05, y: 1.5, z: 0 };
  assert.ok(Math.abs(S.cast(o, { x: 0, y: 0, z: 1 }, 10) - 5) < 0.3);
  assert.equal(S.cast({ x: 1, y: 1.5, z: 0 }, { x: 0, y: 0, z: 1 }, 10), 10);
  assert.ok(Math.abs(S.cast({ x: -7, y: 3, z: 0 }, { x: 0, y: 0, z: -1 }, 12) - 8) < 0.3);
  assert.equal(S.cast({ x: 8.5, y: 1.5, z: -3 }, { x: 0, y: 0, z: 1 }, 6, SOLID), 6);
  assert.ok(S.cast({ x: 8.5, y: 1.5, z: -3 }, { x: 0, y: 0, z: 1 }, 6, LEAF) < 3.3);
  assert.ok(!S.open(0, -8) && S.open(0, 0));
});

test('groups gather in a ring and know who is addressed', async () => {
  const { gather, addressees, coverage, SHOTS } = await import('../../games/stormlight/core/stage.js');
  const { makeLayout, free, ENV_IDS } = await import('../../games/stormlight/core/layout.js');
  for (const env of ENV_IDS) for (const n of [1, 2, 3, 4]) {
    const L = makeLayout(env, 2), p = { x: 0, z: 0, yaw: 1 }, G = gather(L, p, n, { seed: n });
    assert.equal(G.at.length, n);
    G.at.forEach((q, i) => {
      assert.ok(free(L, q.x, q.z, 0.4), env); const d = Math.hypot(q.x, q.z); assert.ok(d > 1.2 && d < 4.5, `${env} ${d}`);
      for (const r of G.at.slice(0, i)) assert.ok(Math.hypot(q.x - r.x, q.z - r.z) > 0.9);
      // everyone faces inward
      assert.ok(Math.cos(q.yaw - Math.atan2(G.c.x - q.x, G.c.z - q.z)) > 0.5);
    });
  }
  const here = n => ['Kaladin', 'Adolin', 'Shallan'].includes(n);
  assert.deepEqual(addressees([['', 'Wind.'], ['Adolin', 'Ready?'], ['Kaladin', 'Shallan, stay close.'], ['Shallan', 'Always.'], ['Syl', 'Hm.']], 'Kaladin', here), [null, 'Kaladin', 'Shallan', 'Kaladin', null]);
  const prev = [], seen = new Set();
  for (let i = 0; i < 40; i++) {
    const k = coverage({ i, n: 40, text: 'Line ' + 'x'.repeat((i * 37) % 160), mood: moodCode(MOODS[i % MOODS.length][0], 2), group: 3, pair: true, prev, seed: 9 });
    assert.ok(k.every(s => SHOTS[s])); prev.push(k[0]); seen.add(k[0]);
  }
  assert.ok(seen.size >= 5, [...seen].join());
  assert.ok(prev.filter((s, i) => s === prev[i - 1]).length < 8);
  assert.ok(!coverage({ i: 1, n: 3, text: 'Hello', pair: false, seed: 1 }).some(s => s === 'ots' || s === 'two'));
});
