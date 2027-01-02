import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { CHAPTERS } from '../../games/the-dark-forest/js/campaign.js';
import { textOf, whoOf } from '../../games/the-dark-forest/js/lines.js';
import { VOICES, SCRIPT } from '../../games/the-dark-forest/js/voices.js';
import { clips, duration, packUrl, Voices } from '../../games/the-dark-forest/js/voice.js';
import { compile } from './compile.mjs';
import { spoken } from '../../games/the-dark-forest/js/lines.js';
import { Sound } from '../../games/the-dark-forest/js/audio.js';

const here = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const dir = new URL('../../games/the-dark-forest/assets/voice/', import.meta.url);
const voiceOf = l => l.v0 || whoOf(l);
const all = CHAPTERS.flatMap(c => c.lines.map(l => ({ n: c.n, l })));
// what each chapter's pack holds: its lines, then its field notes
const held = c => [...c.lines.map(l => [voiceOf(l), textOf(l)]), ...c.notes.map(n => ['Narrator', n.text])];

test('every speaker has a voice of their own and every line a known mood', () => {
  const cast = JSON.parse(here('voice/cast.json')), moods = new Set([...here('voice/moods.py').matchAll(/^ {4}'(\w+)':/gm)].map(m => m[1]));
  for (const { l } of all) { assert.ok(cast[voiceOf(l)], voiceOf(l)); assert.ok(moods.has(l.m), l.m); }
  assert.equal(new Set(Object.values(cast).map(c => c[1])).size, Object.keys(cast).length);
  assert.ok(new Set(all.map(x => whoOf(x.l))).size >= 25);
  // bit parts may share an actor, but never two speakers in one scene
  for (const c of CHAPTERS) for (const b of c.beats) { const seen = {}; for (const l of spoken({ beats: [b] })) { if (!l.w) continue; assert.equal(seen[voiceOf(l)] ??= l.w, l.w, `${b.goal}: ${voiceOf(l)} speaks for two`); } }
  for (const c of compile(true).chapters) for (const l of [...spoken(c), ...c.notes]) assert.ok(moods.has(l.m) && (l.d || l.title), `no direction for ${l.t ?? l.q ?? l.title}`);
});

test('the clips speak the current script', () => {
  const s = CHAPTERS.flatMap(c => held(c).map(([w, t]) => `${c.n}|${w}|${t}`)).join('\n');
  assert.equal(SCRIPT, createHash('sha1').update(s).digest('hex').slice(0, 12), 'render and pack the voices again');
});

test('every line and field note of every chapter is voiced', () => {
  assert.equal(Object.keys(VOICES).length, CHAPTERS.length); assert.equal(readdirSync(dir).length, CHAPTERS.length);
  let total = 0;
  for (const c of CHAPTERS) {
    const pack = readFileSync(packUrl(c.n).replace(/\?.*/, '').replace('file://', '')), list = clips(c.n);
    assert.equal(list.length, held(c).length, c.title);
    c.notes.forEach((n, i) => assert.equal(n.v, c.lines.length + i));
    assert.equal(list.reduce((n, k) => n + k.len, 0), pack.length, c.title);
    list.forEach((k, i) => {
      const t = held(c)[i][1];
      assert.ok(k.len > 500 && k.dur > 0.2, `silent: ${t}`);
      assert.ok(pack[k.o] === 0xff && (pack[k.o + 1] & 0xe0) === 0xe0, `not MP3: ${t}`);
      assert.ok(Math.abs(k.len * 8 / 48000 - k.dur) < 0.3, `length: ${t}`);
      assert.ok(t.length / k.dur < 30 && (t.length < 20 || t.length / k.dur > 4), `pace ${(t.length / k.dur).toFixed(1)}: ${t}`);
      total += k.dur;
    });
  }
  assert.ok(total > 45 * 60);
});

test('only neighbouring chapters stay loaded, and muted voices fall back to reading time', async () => {
  const real = globalThis.fetch, asked = [];
  globalThis.fetch = async u => { asked.push(u); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; };
  try {
    const s = new Sound({ voice: 1, muted: false });
    await s.voices.load(1); await s.voices.load(1); assert.equal(asked.length, 1);
    assert.equal(s.dur(1, 0), 0, 'no audio before a gesture');
    s.c = {}; assert.equal(s.dur(1, 0), duration(1, 0));
    s.prefs.muted = true; assert.equal(s.dur(1, 0), 0);
    await s.voices.load(2); await s.voices.load(9); assert.deepEqual([...s.voices.packs.keys()], [9]);
    s.voices.keep = 9; await s.voices.load(20); assert.deepEqual([...s.voices.packs.keys()], [9, 20]);
    globalThis.fetch = async () => ({ ok: false });
    const v = new Voices(); assert.equal(await v.load(3), null); assert.equal(v.packs.size, 0);
  } finally { globalThis.fetch = real; }
});
