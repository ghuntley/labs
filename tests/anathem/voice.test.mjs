import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { performed } from './compile.mjs';
import { MOODS, VOICES } from './voice/script.mjs';
import { PARTS, CHAPTERS } from '../../games/anathem/core/story.js';
import { ACTS } from '../../games/anathem/core/acts.js';
import { CAST, racerFor } from '../../games/anathem/core/cast.js';
import { Chapter } from '../../games/anathem/core/chapter.js';
import { Match } from '../../games/anathem/core/match.js';
import { VOICE_REV } from '../../games/anathem/core/voices.js';
import { opening, linesFor, packsFor, packOf, speakerName, pieces, captions } from '../../games/anathem/core/script.js';
import { Voice, parsePack } from '../../games/anathem/js/voice.js';

const { lines, barks } = performed(), ALL = { ...lines, ...barks };
const dir = new URL('../../games/anathem/voice/', import.meta.url);
const load = n => { const b = readFileSync(new URL(n + '.bin', dir)); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), n); };
const PACKS = Object.fromEntries(Object.keys(VOICE_REV).map(n => [n, load(n)]));

test('every passage is directed and recorded', () => {
  for (const c of CHAPTERS) {
    const k = `c${c.id}.`, want = [[k + 'i', c.intro], [k + 'o', c.outro], [k + 'b', ACTS[c.id].brief], ...(c.epi ? [[k + 'e', c.epi.join('. ')]] : []),
      ...c.src.map((s, i) => [k + 's' + i, s[2]]), ];
    c.lore.forEach((s, i) => { const t = pieces(PACKS['c' + c.id].index[k + 'l' + i]).join(' '); assert.ok(t === s[1] || t === `${s[0]}. ${s[1]}`, k + 'l' + i); });
    for (const [key, text] of want) assert.equal(pieces(PACKS['c' + c.id].index[key]).join(' '), text, key);
    c.qs.forEach((q, i) => { assert.ok(PACKS['c' + c.id].index[k + 'q' + i]); assert.ok(PACKS['c' + c.id].index[k + 'a' + i]); });
  }
  for (const p of PARTS) assert.equal(pieces(PACKS[packOf('p' + p.n)].index['p' + p.n]).join(' '), p.blurb);
  for (const [key, segs] of Object.entries(ALL)) {
    const got = PACKS[packOf(key)]?.index[key]; assert.ok(got, key);
    assert.deepEqual(got.map(l => l.slice(0, 2)), segs.map(s => [s.who, s.text]), key + ' is stale');
  }
});

test('packs are intact and stamped', () => {
  assert.equal(readdirSync(dir).length, Object.keys(VOICE_REV).length);
  for (const [n, P] of Object.entries(PACKS)) {
    const b = new Uint8Array(P.buf); assert.equal(createHash('sha1').update(b).digest('hex').slice(0, 8), VOICE_REV[n], n);
    for (const [key, ls] of Object.entries(P.index)) for (const [, text, off, len, sec] of ls) {
      assert.ok(len > 300 && P.off + off + len <= b.length, key);
      const words = text.split(/\s+/).length; assert.ok(sec > 0.2 && sec < 4 + words * 1.1 && sec > words * 0.15, `${key} ${sec}s for ${words} words`);
    }
  }
});

test('every character has a voice and a name, and delivery varies', () => {
  const spoke = new Set(), moods = new Set();
  for (const [key, segs] of Object.entries(ALL)) for (const s of segs) {
    spoke.add(s.who); moods.add(s.mood); assert.ok(MOODS[s.mood]);
    assert.ok(s.who === 'narrator' || speakerName(s.who, key), s.who);
  }
  for (const k in CAST) assert.ok(spoke.has(k), k + ' never speaks');
  for (const v of VOICES) assert.ok(spoke.has(v), v);
  assert.ok(moods.size > 30);
  const all = Object.values(ALL).flat(); assert.ok(all.filter(s => s.mood === 'flat').length < all.length * 0.03);
});

test('every racer has something to say', () => {
  for (const c of CHAPTERS) for (const f of [0, 1, 2]) for (const w of ['claim', 'won', 'lost']) assert.ok(barks[`r.${racerFor(c, f)}.${w}`], `${racerFor(c, f)} ${w}`);
});

const play = (g, done, seen) => {
  const take = l => { for (const k of l.keys || []) { assert.ok(ALL[k], k); seen.add(k); } };
  opening(g).forEach(take);
  for (let i = 0; i < 60 * 400 && !done(g); i++) { g.update(1 / 60, g.auto(1 / 60)); for (const e of g.ev.splice(0)) linesFor(g, e).forEach(take); }
};

test('playing a chapter voices its passages', () => {
  for (const id of [0, 6, 33, 40, 57]) {
    const g = new Chapter(id, { f: 1, seed: 2 }), seen = new Set(); play(g, g => g.ph === 'done', seen);
    for (const k of ['i', 'b', 'o', 'q0', 'a0', ...g.src.map(s => 's' + s.i)]) assert.ok(seen.has(`c${id}.${k}`), `${id} ${k}`);
    if (id === 33) assert.ok(seen.has('turn') && seen.has('chosen.2'));
    if (id === 57) assert.ok(seen.has('end'));
  }
});

test('the arena speaks too', () => {
  const g = new Match({ f: 1, seed: 3, quick: true }), seen = new Set(), packs = packsFor(g);
  play(g, g => g.v.ph === 4, seen);
  assert.ok(seen.has('a.study') && [...seen].some(k => /\.q\d/.test(k)) && [...seen].some(k => /a\.(win|draw)/.test(k)));
  for (const k of seen) assert.ok(packs.includes(packOf(k)), k);
});

test('closing a page keeps or stops the voice as preferred', () => {
  const g = new Chapter(0);
  assert.deepEqual(linesFor(g, { type: 'closed' }, { carry: true }), []);
  assert.deepEqual(linesFor(g, { type: 'closed' }, { carry: false }), [{ stop: true }]);
});

test('the answer clock waits while a question is spoken', () => {
  const g = new Chapter(0, { quick: true }); g.startDialog(false); g.D.hold = 1;
  for (let i = 0; i < 50; i++) g.update(1 / 60);
  assert.equal(g.D.t, 0);
  for (let i = 0; i < 30; i++) g.update(1 / 60);
  assert.ok(g.D.t > 0);
});

test('captions cover the whole line', () => {
  for (const s of Object.values(ALL).flat()) {
    const c = captions(s.text); assert.equal(c.map(x => x[0]).join(' '), s.text.replace(/\s+/g, ' '));
    assert.ok(Math.abs(c.at(-1)[2] - 1) < 1e-9);
  }
});

// A stand-in audio context.
function fake() {
  const srcs = [], node = () => ({ connect(n) { return n; }, gain: { value: 1, setTargetAtTime() {} } });
  const ctx = { currentTime: 0, createGain: node, decodeAudioData: async () => ({ duration: 2, sampleRate: 3000, getChannelData: () => new Float32Array(6000).fill(0.5) }),
    createBufferSource() { const s = { ...node(), start(_, at) { s.at = at; srcs.push(s); }, stop() { s.stopped = true; }, end() { s.onended?.(); } }; return s; } };
  const sound = { ctx, voiceBus: node(), speak(on) { this.talking = on; } };
  const v = new Voice(sound, { voice: 1, muted: false });
  for (const n of ['c0', 'common']) for (const k in PACKS[n].index) v.where.set(k, PACKS[n]);
  return { v, ctx, srcs, sound };
}
const tick = ms => new Promise(r => setTimeout(r, ms || 5));

test('voice queue: order, interruption, barks and holding', async () => {
  const { v, ctx, srcs, sound } = fake(), heard = []; v.onLine = c => c && heard.push(c.key + ':' + c.i);
  v.say(['c0.e', 'c0.i']); await tick(); assert.deepEqual(heard, ['c0.e:0']); assert.ok(sound.talking && v.level > 0.5);
  assert.equal(v.say('r.jesry.claim', { mode: 'bark' }), false);
  ctx.currentTime = 0.5; v.hold(true); assert.ok(srcs[0].stopped); assert.equal(v.progress, 0.25);
  ctx.currentTime = 9; v.hold(false); assert.equal(srcs[1].at, 0.5);
  srcs[1].end(); await tick(600); assert.equal(heard[1], 'c0.i:0');
  v.say('c0.o'); await tick(); assert.ok(srcs[2].stopped); assert.equal(heard[2], 'c0.o:0');
  v.toggle(); assert.ok(!v.busy && !sound.talking);
  assert.equal(v.say('r.jesry.claim', { mode: 'bark' }), true); await tick(); v.stop();
  assert.equal(v.say('r.jesry.claim', { mode: 'bark' }), false, 'barks are spaced out');
  v.toggle(); await tick(); assert.equal(heard.at(-1), 'c0.o:0');
  v.reset(); v.prefs.voice = 0; assert.equal(v.say('c0.i'), false);
});
