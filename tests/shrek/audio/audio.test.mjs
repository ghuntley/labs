// The audio module's pure parts and the packs it ships with. node --test tests/shrek/audio/audio.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createAudio } from '../../../games/shrek/audio/index.js';
import { TUNE } from '../../../games/shrek/audio/tune.js';
import { TEMPO, METER, CHAPTER_CUES } from '../../../games/shrek/audio/cues.js';
import { VOICE, PACKS, CUES } from '../../../games/shrek/audio/manifest.js';
import { readPack, lips, PHONES, mouthAt, textHash, place, pickVariant, layerMix, nextBar } from '../../../games/shrek/audio/pack.js';
import { SPACES, spaceFor, impulse } from '../../../games/shrek/audio/space.js';
import { Steps, EMITTER_SOUNDS, surfaceOf, underfoot, waterOver, waterSounds, gait } from '../../../games/shrek/audio/world.js';
import { behaviour, ALIAS, BEAT, STREAK, toKey, SPRINKLE } from '../../../games/shrek/audio/bank.js';
import { MUSIC, AMBIENCE, SFX, SURFACES, EMITTERS, LIGHTS, CAST } from '../../../games/shrek/engine/vocab.js';
import { makeSpeech, LIPS } from '../../../games/shrek/engine/speech.js';
import { CHAPTERS } from '../../../games/shrek/engine/chapters.js';
import { SOURCES, linesOf } from '../tools/lines.mjs';

const DIR = resolve(import.meta.dirname, '../../../games/shrek/assets/audio');
const bytes = p => { const b = readFileSync(resolve(DIR, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const SHAPES = new Set('A E I O U M F L rest'.split(' '));
const isMp3 = (buf, c) => { const v = new Uint8Array(buf, c[0], 2); return v[0] === 0xff && (v[1] & 0xe0) === 0xe0; };

function fakePack(index, n = 64) {
  const j = new TextEncoder().encode(JSON.stringify(index)), out = new Uint8Array(n + j.length + 8);
  out.set(j, n); new DataView(out.buffer).setUint32(n + j.length, j.length, true); out.set([...'SHRK'].map(c => c.charCodeAt(0)), n + j.length + 4);
  return out.buffer;
}
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const num = v => '_'.repeat(Math.floor(v / 63)) + ABC[v % 63];
// words: [[gap, stress, [[phone, centiseconds], ...]], ...]
const phones = (words, extra = []) => words.map(([g, st, P]) => num(g) + ABC[Math.round(st * 63)] + num(P.length) + P.map(([p, d]) => ABC[PHONES.indexOf(p)] + num(d)).join('')).join('')
  + (extra.length ? '~' + extra.map(([g, p, d]) => num(g) + ABC[PHONES.indexOf(p)] + num(d)).join('') : '');
const clip = (text, dur = 0.4) => [0, 32, dur, 0, '0vvv000000', phones([[4, 1, [['AA', 12]]], [0, 0.2, [['M', 8]]]]), 'g_AAA', 0, textHash(text)];

test('packs round-trip and reject other data', () => {
  assert.deepEqual(readPack(fakePack({ clips: { a: [0] } })).index, { clips: { a: [0] } });
  assert.throws(() => readPack(new ArrayBuffer(32)));
});

test('lip tracks decode', () => {
  const L = lips(clip('hello there'), 'Hello, there!');
  assert.equal(L.env.length, 10); assert.equal(L.env[1], 1); assert.deepEqual(L.vis.slice(0, 6), ['rest', 'A', 'A', 'A', 'M', 'M']);
  assert.deepEqual(L.words, [[0.04, 'Hello'], [0.16, 'there']]);
  assert.equal(mouthAt(L, 0.09).viseme, 'A'); assert.deepEqual(mouthAt(L, 5), { open: 0, viseme: 'rest' }); assert.equal(mouthAt(L, -1).open, 0);
});

test('speech tracks carry phonemes, stress, loudness and pitch', () => {
  const c = [0, 32, 3, 0, 'v'.repeat(75), phones([[10, 0.3, [['M', 10], ['AY', 20]]], [0, 1, [['K', 8], ['EY', 80], ['K', 8]]], [100, 0.6, [['N', 6], ['OW', 20]]]], [[300 - 38, 'AA', 20]]), 'A' + '_'.repeat(10) + 'AA' + 'B'.repeat(24), 0, ''];
  const S = lips(c, 'My cake... no?').speech;
  assert.deepEqual(S.words.map(w => [w.word, w.t0, w.t1]), [['My', 0.1, 0.4], ['cake', 0.4, 1.36], ['no', 2.36, 2.62]]);
  assert.equal(S.words[1].stress, 1); assert.deepEqual(S.segs[0], [0.1, 0.2, 'M', 1]); assert.deepEqual(S.segs.at(-1).slice(0, 3), [2.62, 2.82, 'AA']);
  assert.deepEqual(S.beats.map(b => b[0]), [0.54, 2.48]); assert.deepEqual(S.phrases, [{ t0: 0.1, t1: 1.36, end: '.' }, { t0: 2.36, t1: 2.62, end: '?' }]);
  assert.equal(S.fps, 25); assert.equal(S.loud.length, 75); assert.equal(S.pitch.length, 75);
  assert.equal(S.pitch[4], 1); assert.equal(S.pitch[40], -1); assert.ok(Math.abs(S.pitch[23]) < 0.5, 'pitch bridges gaps');
  const T = makeSpeech({ text: 'My cake... no?' }, S);
  assert.ok(T.measured); assert.equal(T.at(0.15 - LIPS.leadSec).shape, 'PP'); assert.equal(T.at(0.6).pitch, 1);
});

test('text hash ignores case and punctuation only', () => {
  assert.equal(textHash('Get out of my swamp!'), textHash('get out, of my swamp'));
  assert.notEqual(textHash('Get out of my swamp!'), textHash('Get out of my house!'));
});

test('sources fall off with distance and pan to the right side', () => {
  const ear = { pos: [0, 0, 0], cam: [0, 0, 0], fwd: [0, 0, -1] };
  const near = place(ear, [0, 0, -2], TUNE), mid = place(ear, [0, 0, -20], TUNE), far = place(ear, [0, 0, -200], TUNE);
  assert.equal(near.gain, 1); assert.ok(mid.gain < 1 && mid.gain > 0); assert.equal(far.gain, 0);
  assert.ok(place(ear, [5, 0, -1], TUNE).pan > 0.5); assert.ok(place(ear, [-5, 0, -1], TUNE).pan < -0.5);
  assert.ok(place(ear, [0, 0, -80], TUNE, 3).gain > 0);
});

test('variants never repeat back to back', () => {
  const s = {}, seen = new Set(); let last = -1;
  for (let i = 0; i < 200; i++) { const v = pickVariant(s, 4); assert.notEqual(v, last); assert.ok(v >= 0 && v < 4); seen.add(v); last = v; }
  assert.equal(seen.size, 4); assert.equal(pickVariant({}, 1), 0);
});

test('energy brings layers in and calms the mix', () => {
  assert.equal(layerMix(0, TUNE, true).layer, 0); assert.equal(layerMix(1, TUNE, true).layer, 1);
  assert.ok(layerMix(0.6, TUNE, true).layer > layerMix(0.4, TUNE, true).layer);
  assert.ok(layerMix(0, TUNE, false).cutoff < 4000); assert.equal(layerMix(0.5, TUNE, false).base, 1);
  assert.equal(nextBar(1.5, 2), 0.5); assert.equal(nextBar(2, 2), 2);
});

test('reverb follows the set', () => {
  assert.equal(spaceFor({}, 'cathedral').kind, 'cathedral'); assert.equal(spaceFor({}, 'swamp_day').kind, 'forest');
  assert.equal(spaceFor({ env: { interior: true } }, 'none').kind, 'room'); assert.equal(spaceFor({ env: { interior: true } }, 'meadow').kind, 'room');
  assert.equal(spaceFor({ env: { reverb: 'cave' } }, 'meadow').kind, 'cave'); assert.equal(spaceFor({ env: { reverb: 'none' } }, 'keep').wet, 0);
  assert.deepEqual(spaceFor({ env: { reverb: { kind: 'hall', wet: 0.5 } } }), { kind: 'hall', wet: 0.5 });
  assert.equal(spaceFor({ env: { reverb: 0 } }, 'keep').kind, 'none');
  for (const a of AMBIENCE) for (const l of LIGHTS) assert.ok(SPACES[spaceFor({ env: { interior: true } }, a, l).kind] && SPACES[spaceFor({}, a, l).kind]);
  const [l, r] = impulse('hall', 8000); const e = l.reduce((s, v) => s + v * v, 0);
  assert.ok(Math.abs(e - 1) < 0.01 && r.length === l.length);
});

const body = (who, o = {}) => ({ id: who, who, info: CAST[who], h: CAST[who].h, size: 1, pace: 1, pos: [0, 0, 0], visible: true, mode: 'walk', grounded: true, stance: 'idle', surface: 'stone', warps: 0, data: {}, ...o });
function walk(a, fps, secs = 4, speed = 1.6, setup) {
  const out = [], S = new Steps(TUNE, (n, o) => out.push({ n, ...o })), g = { actors: new Map([[a.id, a]]), guests: new Map(), player: a, world: { water: [] } };
  setup?.(S, g);
  for (let i = 0; i < fps * secs; i++) { a.pos[2] += speed / fps; S.update(1 / fps, g, a.pos); }
  return out;
}

test('footsteps keep time at any frame rate', () => {
  const n = [30, 60, 144].map(f => walk(body('fiona'), f).length);
  assert.ok(n[0] >= 6 && n[0] <= 12, `${n}`); assert.ok(Math.max(...n) - Math.min(...n) <= 1, `${n}`);
  assert.equal(walk(body('fiona'), 60)[0].surface, 'stone');
  assert.equal(walk(body('shrek'), 60)[0].n, 'step_heavy'); assert.equal(walk(body('donkey'), 60)[0].n, 'hoof');
  assert.equal(walk(body('fiona'), 60, 2, 0).length, 0);
  assert.equal(walk(body('fiona', { stance: 'sit' }), 60).length, 0); assert.equal(walk(body('fiona', { data: { silent: true } }), 60).length, 0);
  assert.equal(walk(body('fiona'), 60, 0.8, 3, S => S.hold('player')).length, 0);
  assert.ok(walk(body('fiona'), 60, 3, 3, S => S.hold('player')).length > 0);
  assert.equal(gait(body('mirror')), null);
});

test('ground and water underfoot', () => {
  for (const s of SURFACES) assert.equal(surfaceOf(s), s);
  assert.equal(surfaceOf('cobble'), 'stone'); assert.equal(surfaceOf('nonsense'), 'grass');
  const a = body('fiona');
  assert.equal(underfoot(a, { water: [{ kind: 'pond', y: 0.3, disc: [0, 0, 2] }] }), 'water');
  assert.equal(underfoot(a, { water: [{ kind: 'mud', y: 0.3, area: [-1, -1, 1, 1] }] }), 'mud');
  assert.equal(underfoot(a, { water: [{ kind: 'lava', y: 0.3 }] }), 'stone');
  assert.equal(underfoot(a, { water: [{ kind: 'pond', y: 0.3, poly: [[5, 5], [9, 5], [9, 9]] }] }), 'stone');
  assert.equal(waterOver([{ kind: 'stream', path: [[-5, 1, 0], [5, 3, 0]], width: 2 }], 0, 0.5).y, 2);
  assert.equal(waterOver([{ kind: 'waterfall', from: [0, 5, 0], to: [0, 0, 0] }], 0, 0), null);
  const W = waterSounds([{ kind: 'stream', y: -1, path: [[-10, 5], [10, 5]] }, { kind: 'lava', y: -20, disc: [0, 0, 4] }, { kind: 'pond', y: 0 }, { kind: 'waterfall', from: [0, 6, 0], to: [0, 0, 0] }], [8, 0, 0]);
  assert.deepEqual(W.map(w => w.o.pos), [[8, -1, 5], [4, -20, 0], [0, 3, 0]]); for (const w of W) assert.ok(EMITTER_SOUNDS[w.name]);
});

test('sound behaviour and cues name real things', () => {
  for (const v of [...Object.values(ALIAS), ...Object.entries(BEAT).flatMap(([k, b]) => [k, b[0]])]) assert.ok(SFX.includes(v), v);
  for (const e of Object.keys(EMITTER_SOUNDS)) assert.ok(e === 'stream' || EMITTERS.includes(e), e);
  for (const [a, list] of Object.entries(SPRINKLE)) { assert.ok(AMBIENCE.includes(a), a); for (const [n] of list) assert.ok(SFX.includes(n), n); }
  assert.deepEqual(Object.keys(TEMPO).sort(), MUSIC.filter(m => m !== 'none').sort());
  for (const c of CHAPTERS) for (const m of CHAPTER_CUES[c.id].split(' ')) assert.ok(TEMPO[m], `${c.id}: ${m}`);
  for (const m in METER) assert.ok(TEMPO[m]);
  assert.equal(toKey(2), 2); assert.equal(toKey(10), -2); assert.ok(STREAK.at(-1) <= 18); assert.ok(behaviour('ui_ok').ui);
});

test('without a sound card, lengths, lips and locations still work', async () => {
  const pack = fakePack({ ch: 'mob', clips: { 'a.1': clip('hello there') } }), barks = fakePack({ ch: 'barks', clips: { 'hit.1': clip('take that') } });
  const A = createAudio({ capture: true, manifest: { voice: { mob: 1, barks: 1 }, packs: {}, cues: { title: { len: 40, pad: 0.5 } } }, fetch: async p => (p.includes('barks') ? barks : pack.slice(0)) });
  await A.load('mob'); await A.load('barks');
  assert.equal(A.length('mob', 'a.1'), 0.4); assert.equal(A.length('mob', 'zz'), 0); assert.equal(A.length('barks', 'hit.1'), 0.4);
  const line = { id: 'a.1', text: 'Hello there', t: 0.06 };
  A.say('mob', line); assert.ok(A.mouth(line) > 0.5); assert.equal(line.viseme, 'A'); assert.equal(line.words.length, 2);
  assert.equal(line.heard, 0.06); const S = A.speech(line);
  assert.equal(S.words[0].word, 'Hello'); assert.equal(A.speech(line), S); assert.equal(A.speech({ id: 'a.1', chapter: 'mob', text: 'Hello there' }), S);
  assert.equal(A.speech({ id: 'a.1', text: 'Something else' }), null); assert.equal(A.speech({ id: 'hit.1', text: 'take that', bark: true }).words[1].word, 'that');
  assert.equal(A.mouth({ id: 'a.1', text: 'Something else', t: 0.06 }), null);
  assert.equal(A.mouth({ id: 'hit.1', text: 'Take that', t: 0.06, bark: true }) > 0.5, true);
  assert.equal(A.locate('line', 'a.1', 'mob').dur, 0.4); assert.equal(A.locate('music', 'title').start, 0.5); assert.equal(A.locate('sound', 'punch'), null);
  A.music('title'); A.sound('punch'); A.ambience('wind'); A.update(0.016, null, {}); A.pause(true); A.pause(false); A.hush(); A.energy(1); A.volumes({ music: 0.5 });
  A.unload('mob'); A.unload('barks'); assert.equal(A.length('mob', 'a.1'), 0); assert.equal(A.length('barks', 'hit.1'), 0.4);
  A.stopAll(); A.dispose();
});

// ------------------------------------------------------------ shipped audio
test('every cue is recorded and loops on the bar', { skip: !Object.keys(CUES).length }, () => {
  for (const [id, c] of Object.entries(CUES)) {
    assert.ok(TEMPO[id], id); assert.ok(existsSync(resolve(DIR, `music/${id}.mp3`)), id);
    assert.equal(existsSync(resolve(DIR, `music/${id}.hi.mp3`)), !!c.layer, id);
    const bars = c.len / (60 / TEMPO[id] * (METER[id] || 4)); assert.ok(Math.abs(bars - Math.round(bars)) < 0.01, `${id}: ${bars} bars`);
  }
  if (process.env.FULL) assert.deepEqual(Object.keys(CUES).sort(), Object.keys(TEMPO).sort());
});

test('every effect and ambience is in its pack', { skip: !PACKS.sfx }, () => {
  const { index, buf } = readPack(bytes('sfx.mp3')), C = index.clips;
  for (const n of SFX) assert.ok(n === 'step' || n === 'step_run' ? C['step.grass'] : C[n]?.length, n);
  for (const s of SURFACES) assert.ok(C['step.' + s]?.length >= 3, s);
  for (const [n] of Object.values(EMITTER_SOUNDS)) assert.ok(C[n]?.[0][4] > 0, n);
  for (const [n, list] of Object.entries(C)) for (const c of list) { assert.ok(isMp3(buf, c), n); assert.ok(c[2] > 0.02 && c[2] < 12, n); }
  const amb = readPack(bytes('amb.mp3'));
  for (const n of AMBIENCE) if (n !== 'none') { const c = amb.index.clips[n]; assert.ok(c && isMp3(amb.buf, c) && c[2] > 8, n); }
});

test('voice packs hold sound, lips and words for each line', { skip: !Object.keys(VOICE).length }, async () => {
  let have = 0, want = 0; const stale = [];
  for (const s of SOURCES) {
    const L = await linesOf(s), real = Object.entries(L || {}).filter(([, l]) => l.dir !== 'placeholder');
    want += real.length;
    if (!VOICE[s.id]) continue;
    const { index, buf } = readPack(bytes(`voice/${s.id}.mp3`)); assert.equal(index.ch, s.id);
    for (const [id, c] of Object.entries(index.clips)) {
      const at = `${s.id}/${id}`, T = lips(c, L?.[id]?.text || '');
      assert.ok(isMp3(buf, c), at); assert.ok(c[2] > 0.1 && c[2] < 40, at);
      assert.equal(typeof c[6], 'string', at); assert.ok(Math.abs(T.env.length - T.speech.dur * 25) <= 2, `${at}: envelope`); assert.ok(T.speech.dur - c[2] < 2, at); assert.equal(T.vis.length, T.env.length, at);
      assert.ok(T.vis.every(v => SHAPES.has(v)), at); assert.ok(Math.max(...T.speech.loud) > 0.5, `${at}: silent`);
    }
    for (const [id, l] of real) {
      const c = index.clips[id]; if (!c) continue;
      if (c[8] !== textHash(l.text)) { stale.push(`${s.id}/${id}`); continue; }
      have++; assert.equal(!!(c[7] & 1), !!l.sung || l.mood === 'singing', `${s.id}/${id}`);
      const S = lips(c).speech, at = `${s.id}/${id}`, guess = makeSpeech({ ...l, id, dur: c[2] });
      assert.deepEqual(S.words.map(w => w.word), guess.words.map(w => w.word), `${at}: words`);
      assert.ok(S.beats.length && S.phrases.length, at); assert.equal(S.pitch.length, S.loud.length, at);
      assert.ok(S.segs.every(([a, b, p]) => b > a && PHONES.includes(p)), at); assert.ok(S.pitch.every(v => v >= -1 && v <= 1), at);
      const T = makeSpeech({ ...l, id, dur: c[2] }, S); assert.ok(T.measured && T.segs.length, at);
    }
  }
  if (stale.length) console.warn(`${stale.length} lines were rewritten after recording: ${stale.slice(0, 8).join(' ')}`);
  if (process.env.FULL) { assert.deepEqual(stale, []); assert.equal(have, want); }
});
