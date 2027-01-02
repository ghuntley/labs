import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { CHAPTERS } from '../../games/big-lebowski/js/core/chapters.js';
import { loadChapter, prepare } from '../../games/big-lebowski/js/core/load.js';
import { allLines } from '../../games/big-lebowski/js/core/lines.js';
import { ROLES } from '../../games/big-lebowski/js/core/roster.js';
import { lipTrack, lipsAt, LIPS_HZ } from '../../games/big-lebowski/js/core/lips.js';
import { MOODS, FACES, faceOf } from '../../games/big-lebowski/js/core/moods.js';
import { pages, pageAt, teaser } from '../../games/big-lebowski/js/core/subs.js';
import { MUSIC, TEMPO, AMBIENCE, LOOPS, SFX } from '../../games/big-lebowski/js/core/cues.js';
import { TRACKS, SAMPLES, BEDS, LOOPED } from '../../games/big-lebowski/js/sound/tracks.js';
import { Synth } from '../../games/big-lebowski/js/sound/synth.js';
import { CAPTIONS } from '../../games/big-lebowski/js/sound/index.js';
import { parsePack } from '../../games/big-lebowski/js/app/voice.js';
import { decodeTrack } from '../../games/big-lebowski/js/core/speech.js';
import { rhythm } from '../../games/big-lebowski/js/core/games.js';
import { league } from '../../games/big-lebowski/js/bowl/league.js';

const A = new URL('../../games/big-lebowski/assets/', import.meta.url);
const chapters = await Promise.all(CHAPTERS.map(c => loadChapter(c.i)));
chapters.push(prepare({ id: 'league', n: 0, i: 63, title: 'League Night' }, league({ live: false, seed: 1, board: { start() {}, finish() {} } })));
const all = chapters.flatMap(c => allLines(c.blocks));
const mp3 = (b, at) => b[at] === 0xff && (b[at + 1] & 0xe0) === 0xe0;

test('every line of every chapter has its recording', () => {
  const voiced = chapters.filter(c => allLines(c.blocks).length);
  for (const c of voiced) {
    const b = readFileSync(new URL(`voice/${c.id}.bin`, A));
    const pk = parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), lines = allLines(c.blocks);
    assert.equal(Object.keys(pk.index).length, lines.length, `${c.id} holds stale recordings`);
    for (const l of lines) {
      const e = pk.index[l.key]; assert.ok(e, `unvoiced in ${c.id}: ${l.text}`);
      const [off, len, cs, mood] = e, at = pk.base + off;
      assert.ok(len > 500 && at + len <= b.length && mp3(b, at), `bad clip: ${l.text}`);
      assert.ok(cs > 15 && cs < 6000, `odd length ${cs}: ${l.text}`);
      const perChar = cs / Math.max(14, l.text.length); assert.ok(perChar > 2.5 && perChar < 40, `odd pace ${perChar.toFixed(1)}: ${l.text}`);
      assert.ok(MOODS[mood], `unknown mood: ${l.text}`);
      const tr = e[5] && decodeTrack(new Uint8Array(pk.buf, pk.base + e[4], e[5]));
      assert.ok(tr && tr.t.length > 1, `no lip sync: ${l.text}`);
      assert.ok(tr.t[tr.t.length - 1] < cs / 100 + 0.3 && tr.t.every((t, i) => !i || t >= tr.t[i - 1]), `lip sync out of step: ${l.text}`);
    }
  }
  assert.equal(readdirSync(new URL('voice/', A)).length, voiced.length);
});

test('every character has a voice of their own', () => {
  const cast = JSON.parse(readFileSync(new URL('./voice/cast.json', import.meta.url), 'utf8'));
  for (const r in ROLES) assert.ok(cast[r]?.design && cast[r].ref, `no voice for ${r}`);
  const d = Object.values(cast).map(c => c.design); assert.equal(new Set(d).size, d.length);
  const moods = readFileSync(new URL('./voice/moods.py', import.meta.url), 'utf8');
  for (const m in MOODS) assert.ok(moods.includes(`'${m}':`), `mood ${m} cannot be voiced`);
});

test('every cue has its recording', () => {
  for (const n in MUSIC) { assert.ok(TRACKS[n]?.len > 15, `no music for ${n}`); assert.ok(existsSync(new URL(`music/${n}.mp3`, A)), n); }
  for (const n in TEMPO) {
    assert.equal(TRACKS[n].bpm, TEMPO[n]);
    const beats = TRACKS[n].len * TEMPO[n] / 60; assert.ok(Math.abs(beats - Math.round(beats)) < 0.01, `${n} loops off the beat`);
  }
  for (const n of AMBIENCE) if (n !== 'none') assert.ok(BEDS[n] && existsSync(new URL(`amb/${n}.mp3`, A)), `no ambience ${n}`);
  for (const n of LOOPS) assert.ok(LOOPED[n] && existsSync(new URL(`amb/loop_${n}.mp3`, A)), `no loop ${n}`);
  const b = readFileSync(new URL('sfx/pack.bin', A));
  for (const [n, [off, len, takes]] of Object.entries(SAMPLES)) assert.ok(off + len <= b.length && mp3(b, off) && takes.length, n);
});

test('rhythm notes land on the beat of the music', () => {
  const at = 12.34, G = rhythm({ n: 4 }); G.start({ music: 'psych', h: { beat: () => at } });
  for (const n of G.notes) { const k = (at + n.t) * TEMPO.psych / 60; assert.ok(Math.abs(k - Math.round(k)) < 1e-6); }
  const H = rhythm({ n: 2, bpm: 60 }); H.start({ music: null, h: {} }); assert.equal(H.notes[1].t - H.notes[0].t, 2);
});

test('prompts for long lines are cut short cleanly', () => {
  for (const max of [40, 52, 80, 120]) for (const l of all) { const t = teaser(l.text, max); assert.ok(t.length > 0 && t.length <= max + 2, t); }
});

test('long lines are paged without losing a word', () => {
  for (const max of [60, 90, 130]) for (const l of all) {
    const p = pages(l.text, max);
    assert.equal(p.join(' '), l.text.trim().replace(/\s+/g, ' '));
    for (const s of p) assert.ok(s.length > 0 && s.length <= max, s);
    assert.equal(pageAt(p, 0), 0); assert.equal(pageAt(p, 1.2), p.length - 1);
  }
});

test('every sound can be played, recorded or not', () => {
  const num = (...a) => { for (const v of a) assert.ok(Number.isFinite(v), `not a number: ${v}`); };
  const param = () => ({ set value(v) { num(v); }, setValueAtTime: num, linearRampToValueAtTime: num, exponentialRampToValueAtTime: (v, t) => { num(v, t); assert.ok(v > 0); } });
  const node = () => ({ gain: param(), frequency: param(), Q: param(), playbackRate: param(), connect: n => n, start: num, stop: num });
  const c = { sampleRate: 8000, currentTime: 0, createBuffer: (ch, n) => ({ getChannelData: () => new Float32Array(n) }), createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node, createConvolver: node };
  const s = new Synth(c, node());
  for (const n of Object.keys(CAPTIONS)) assert.ok(SFX.includes(n), `caption for unknown sound ${n}`);
  const mute = SFX.filter(n => s.play(n, 0.5, 1, 1) === false && !SAMPLES[n]);
  assert.deepEqual(mute, []);
  s.samples.x = { b: {}, takes: [[0.1, 1], [1.3, 1]], last: -1 };
  s.play('x', 0); const i = s.samples.x.last; s.play('x', 0); assert.notEqual(s.samples.x.last, i);
});

test('lips follow the syllables of a recording', () => {
  const rate = 24000, d = new Float32Array(rate * 2);
  for (let i = 0; i < rate * 1.2; i++) {
    const t = i / rate, k = Math.floor(t / 0.3), u = (t % 0.3) / 0.3, e = u < 0.7 ? Math.sin(Math.PI * u / 0.7) : 0;
    d[i] = 0.3 * e * (k % 2 ? Math.sin(2 * Math.PI * 2100 * t) + 0.5 * Math.sin(2 * Math.PI * 850 * t) : Math.sin(2 * Math.PI * 380 * t));
  }
  const tr = lipTrack(d, rate);
  assert.ok(Math.abs(tr.open.length - 2 * LIPS_HZ) <= 1);
  assert.ok(lipsAt(tr, 0.1).open > 0.6 && lipsAt(tr, 0.27).open < 0.3 && lipsAt(tr, 1.8).open < 0.01);
  assert.ok(lipsAt(tr, 0.15).round > lipsAt(tr, 0.15).wide && lipsAt(tr, 0.45).wide > lipsAt(tr, 0.45).round);
});

test('every mood has a face the cast can make', () => {
  for (const m in MOODS) for (const [f, w] of Object.entries(faceOf(m))) assert.ok(FACES.includes(f) && w >= 0 && w <= 1.2, `${m}: ${f}`);
});
