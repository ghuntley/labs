import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { script, EMOTIONS } from './voice/script.mjs';
import { source } from './voice/moods.mjs';
import { MOODS } from '../../games/hyperion/js/moods.js';
import { FEELINGS, SHAPES, parseMood, moodAt, toneTrack, toneAt, visemes } from '../../games/hyperion/js/acting.js';
import { mouthTrack } from '../../games/hyperion/js/voice.js';
import { decode, undelta, interleave } from '../../games/hyperion/js/pack.js';
import { CAST } from '../../games/hyperion/js/cast.js';
import { T } from '../../games/hyperion/js/tuning.js';

const asset = f => new URL(`../../games/hyperion/assets/${f}`, import.meta.url);
const load = f => decode(new Uint8Array(inflateSync(readFileSync(asset(f)))));
const bodies = readdirSync(asset('cast')).filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4));
const HELMETS = ['goonda', 'ouster', 'knight'];

test('every directed line is acted', () => {
  assert.equal(readFileSync(new URL('../../games/hyperion/js/moods.js', import.meta.url), 'utf8'), source());
  for (const e of EMOTIONS) assert.ok(FEELINGS[e], `no acting for ${e}`);
  for (const l of script()) {
    const m = moodAt(l.id, 0); assert.ok(m, l.id);
    assert.equal(m.emo, l.parts[0].emo, l.id);
    if (Array.isArray(MOODS[l.id])) for (const [at, tag] of MOODS[l.id]) assert.equal(moodAt(l.id, at), parseMood(tag), l.id);
  }
  assert.equal(moodAt('nowhere.0'), null); assert.equal(parseMood('nonsense9'), null);
});

test('stronger direction shows more, and loud lines open wider', () => {
  assert.ok(parseMood('anger1').k < parseMood('anger2').k && parseMood('anger2').k < parseMood('anger3').k);
  assert.ok(parseMood('fear2q').open < 1 && parseMood('fear2l').open > 1);
  assert.equal(parseMood('calm2h').face.smile, 1); assert.equal(FEELINGS.calm.face.smile, undefined);
  assert.ok(T.hearFeelK > 0 && T.hearFeelK < 0.7, 'listeners feel less than speakers');
});

test('every gesture is a looping clip in the library', () => {
  const { meta } = load('anim.bin');
  for (const [e, f] of Object.entries(FEELINGS)) {
    for (const c of [f.say, f.hear]) for (const n of [c, c + 'F']) assert.ok(meta.clips[n]?.l && meta.clips[n].d > 2, `${e}: ${n}`);
    for (const s in f.face) assert.ok(SHAPES.includes(s), `${e}: ${s}`);
  }
});

test('every face can speak, blink and feel', () => {
  const used = new Set(Object.values(CAST).map(c => c.body).filter(Boolean));
  assert.deepEqual(bodies.filter(b => !used.has(b)), [], 'unused bodies');
  for (const n of bodies) {
    const pk = load(`cast/${n}.bin`), m = pk.meta;
    if (m.bare) { assert.equal(m.extra.length, 4, 'the Shrike moves its lower arms'); continue; }
    assert.ok(existsSync(asset(`cast/${n}.webp`)) && existsSync(asset(`cast/${n}_n.webp`)), n);
    const mt = interleave(pk.u8(m.mt), 4); assert.equal(mt.length, m.n * 4, n);
    const classes = new Set(); for (let i = 0; i < mt.length; i += 4) { classes.add(mt[i + 1]); assert.ok(mt[i + 1] <= 12 && mt[i + 3] > 0, n); }
    assert.ok(classes.size >= 2, `${n} has several kinds of surface`);
    if (HELMETS.includes(n)) { assert.equal(m.shapes, undefined); continue; }
    assert.ok(classes.has(6), `${n} has skin`);
    for (const s of ['aa', 'oo', 'ee', 'ff', 'gaze', ...SHAPES]) assert.ok(m.shapes?.includes(s), `${n} lacks ${s}`);
    const si = undelta(pk.i16(m.si), 1, Uint16Array), sd = pk.i8(m.sd), K = m.shapes.length;
    assert.ok(si.length > 200 && si.length <= 2048 && si.at(-1) < m.n, `${n}: ${si.length} moving vertices fit a texture`);
    assert.equal(sd.length, si.length * K * 3);
    for (let k = 0; k < K; k++) assert.ok(sd.subarray(k * 3 * si.length, (k + 1) * 3 * si.length).some(v => Math.abs(v) > 3), `${n}: ${m.shapes[k]} moves`);
  }
});

test('dyed roles wear dyeable cloth', () => {
  for (const [w, c] of Object.entries(CAST)) if (c.body && c.dye !== undefined) assert.ok(load(`cast/${c.body}.bin`).meta.dyed, w);
});

// Half a second of each sound in turn: a low and a high tone mixed in the given share.
function sounds(low, high, ...parts) {
  const sr = 24000, n = sr / 2, x = new Float32Array(n * parts.length), tone = (f, i) => Math.sin(2 * Math.PI * f * i / sr);
  parts.forEach((k, p) => {
    for (let i = 0; i < n; i++) x[p * n + i] = 0.4 * (k === 'hiss' ? tone(6000, i) : k === null ? 0 : tone(low, i) * (1 - k) + tone(high, i) * k);
  });
  return { sampleRate: sr, getChannelData: () => x };
}

test('lips take their shape from the sound, for deep and high voices alike', () => {
  for (const [low, k] of [[120, 0.8], [250, 1]]) {
    const buf = sounds(low, 1400, 0, 0.4 * k, 0.9 * k, 0.4 * k, 'hiss', null), t = toneTrack(buf);
    assert.equal(toneTrack(buf), t);
    const [r0, w0] = toneAt(t, 0.2), [r1, w1] = toneAt(t, 1.2), h = toneAt(t, 2.2)[2];
    assert.ok(r0 > 0.5 && w0 === 0, 'dark sound rounds'); assert.ok(w1 > 0.5 && r1 === 0, 'bright sound widens'); assert.ok(h > 0.5, 'hiss');
    assert.deepEqual(toneAt(t, 2.8), [0, 0, 0]); assert.deepEqual(toneAt(t, -1), [0, 0, 0]); assert.deepEqual(toneAt(null, 1), [0, 0, 0]);
  }
  assert.equal(toneTrack({}), null);
  assert.deepEqual(visemes(0, null), { aa: 0, oo: 0, ee: 0, ff: 0 });
  assert.ok(visemes(1, [1, 0, 0]).oo > 0.5 && visemes(1, [0, 1, 0]).ee > 0.5 && visemes(1, [1, 0, 0]).aa < visemes(1, [0, 0, 0]).aa);
});

test('lips nearly meet between syllables', () => {
  const sr = 24000, x = new Float32Array(sr);
  for (let i = 0; i < sr; i++) x[i] = Math.sin(i / 10) * (Math.floor(i / (sr / 10)) % 2 ? 0.25 : 0.5);
  const m = mouthTrack({ sampleRate: sr, getChannelData: () => x });
  assert.ok(m[2] > 0.9 && m[7] < 0.4, `${m[2]} ${m[7]}`);
});
