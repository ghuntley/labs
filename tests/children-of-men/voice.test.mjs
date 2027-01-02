import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { CHAPTERS } from '../../games/children-of-men/js/campaign.js';
import { chapterLines } from '../../games/children-of-men/js/core/script.js';
import { lipTrack, lipsAt, LIPS_HZ } from '../../games/children-of-men/js/core/lips.js';
import { MOODS, FACES, faceOf } from '../../games/children-of-men/js/core/moods.js';
import { pages, pageAt } from '../../games/children-of-men/js/core/subs.js';
import { parsePack, lineKey } from '../../games/children-of-men/js/voice.js';
import { SAMPLES, Synth, CAPTIONS } from '../../games/children-of-men/js/audio.js';
import { notes } from './voice/lines.mjs';

const A = new URL('../../games/children-of-men/assets/', import.meta.url);
const all = CHAPTERS.flatMap(chapterLines);

test('every line of every chapter has its recording', () => {
  const dir = notes();
  assert.equal(readdirSync(new URL('voice/', A)).length, CHAPTERS.length);
  for (const c of CHAPTERS) {
    const b = readFileSync(new URL(`voice/${String(c.n).padStart(2, '0')}.bin`, A));
    const pk = parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    const lines = chapterLines(c);
    assert.equal(Object.keys(pk.index).length, lines.length, `chapter ${c.n} holds stale recordings`);
    for (const l of lines) {
      const e = pk.index[l.key]; assert.ok(e, `unvoiced in chapter ${c.n}: ${l.text}`);
      const [off, len, cs, mood] = e, at = pk.base + off;
      assert.ok(len > 500 && at + len <= b.length && b[at] === 0xff && (b[at + 1] & 0xe0) === 0xe0, `bad clip: ${l.text}`);
      assert.ok(cs > 15 && cs < 9000, `odd length ${cs}: ${l.text}`);
      const perChar = cs / Math.max(12, l.text.length); assert.ok(perChar > 2.5 && perChar < 30, `odd pace ${perChar.toFixed(1)}: ${l.text}`);
      assert.ok(MOODS[mood] && mood === dir[l.key].mood, `stale direction: ${l.text}`);
    }
  }
});

test('every character has a voice of their own', () => {
  const cast = JSON.parse(readFileSync(new URL('./voice/casting.json', import.meta.url), 'utf8'));
  const roles = new Set(all.map(l => (l.role === 'narr' ? 'theo' : l.role)));
  for (const r of roles) assert.ok(cast[r]?.text && existsSync(new URL(`./voice/refs/${r}.mp3`, import.meta.url)), `no voice for ${r}`);
  const src = Object.values(cast).map(c => c.src); assert.equal(new Set(src).size, src.length);
  const sc = CHAPTERS[0].scenes[0]; assert.equal(lineKey({ who: 'title', text: 'x' }, sc), lineKey({ who: '', text: 'x' }, sc));
});

test('recorded effects are present', () => { for (const s of SAMPLES) assert.ok(existsSync(new URL(`music/${s}.mp3`, A)), s); });

test('long lines are paged without losing a word', () => {
  for (const max of [44, 90, 170]) for (const l of all) {
    if (l.ctx === 'doc') continue;
    const p = pages(l.text, max);
    assert.equal(p.join(' '), l.text.trim().replace(/\s+/g, ' '));
    for (const s of p) assert.ok(s.length > 0 && s.length <= max, s);
    assert.equal(pageAt(p, 0), 0); assert.equal(pageAt(p, 1.2), p.length - 1);
  }
  assert.deepEqual(pages('One short sentence here. And another one follows it.', 30), ['One short sentence here.', 'And another one follows it.']);
});

test('every sound the story calls for can be played', () => {
  const num = (...a) => { for (const v of a) assert.ok(Number.isFinite(v), `not a number: ${v}`); };
  const param = () => ({ set value(v) { num(v); }, setValueAtTime: num, linearRampToValueAtTime: num, exponentialRampToValueAtTime: (v, t) => { num(v, t); assert.ok(v > 0); } });
  let made = 0;
  const node = () => { made++; return { gain: param(), frequency: param(), Q: param(), playbackRate: param(), connect: n => n, start: num, stop: num }; };
  const c = { sampleRate: 8000, currentTime: 0, createBuffer: (ch, n) => ({ getChannelData: () => new Float32Array(n) }), createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node, createConvolver: node };
  const s = new Synth(c, node());
  const names = new Set([...Object.keys(CAPTIONS), 'ui', 'back', 'page', 'paper', 'pen', 'step', 'stepOut', 'stepWet', 'use', 'lore', 'take', 'nothing', 'goal', 'good', 'mid', 'bad', 'hit', 'perfect', 'miss', 'push', 'tick', 'click', 'crackle', 'chirp', 'owl', 'gull', 'wave', 'swell', 'notice', 'spotted', 'lost', 'lure', 'deny', 'bump', 'clear', 'aid', 'done', 'fail']);
  const walk = o => { if (o && typeof o === 'object') for (const k in o) { if (k === 'sfx' && typeof o[k] === 'string') names.add(o[k]); else walk(o[k]); } };
  walk(CHAPTERS);
  for (const n of names) { const before = made; s.play(n, 0.5, 1, 1); assert.ok(made > before, `no such sound: ${n}`); }
});

test('lips follow the syllables of a recording', () => {
  const rate = 24000, d = new Float32Array(rate * 2);
  // four syllables: low and rounded, then bright and spread, with silence after
  for (let i = 0; i < rate * 1.2; i++) {
    const t = i / rate, k = Math.floor(t / 0.3), u = (t % 0.3) / 0.3, e = u < 0.7 ? Math.sin(Math.PI * u / 0.7) : 0;
    d[i] = 0.3 * e * (k % 2 ? Math.sin(2 * Math.PI * 2100 * t) + 0.5 * Math.sin(2 * Math.PI * 850 * t) : Math.sin(2 * Math.PI * 380 * t));
  }
  const tr = lipTrack(d, rate);
  assert.ok(Math.abs(tr.open.length - 2 * LIPS_HZ) <= 1);
  assert.ok(lipsAt(tr, 0.1).open > 0.6 && lipsAt(tr, 0.27).open < 0.3 && lipsAt(tr, 1.8).open < 0.01);
  assert.ok(lipsAt(tr, 0.15).round > lipsAt(tr, 0.15).wide && lipsAt(tr, 0.45).wide > lipsAt(tr, 0.45).round);
  assert.equal(lipsAt(tr, 9).open, 0);
  assert.ok(lipTrack(new Float32Array(rate), rate).open.every(v => v === 0));
});

test('every mood has a face the cast can make', () => {
  for (const m in MOODS) for (const [f, w] of Object.entries(faceOf(m))) assert.ok(FACES.includes(f) && w >= 0 && w <= 1.2, `${m}: ${f}`);
});
