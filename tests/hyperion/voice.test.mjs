import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { script, EMOTIONS } from './voice/script.mjs';
import { VOICES } from '../../games/hyperion/js/lines.js';
import { inflateSync } from 'node:zlib';
import { Voice, mouthTrack, mouthAt, clipFor, clipOfTalk, spokenS, speakerAt, labelOf } from '../../games/hyperion/js/voice.js';
import { CHAPTERS, SCENES, sceneById } from '../../games/hyperion/js/campaign.js';
import { Game, NO_INPUT } from '../../games/hyperion/js/sim.js';
import { Bot } from '../../games/hyperion/js/bot.js';
import { T } from '../../games/hyperion/js/tuning.js';
import { CAST } from '../../games/hyperion/js/cast.js';

const S = script();
const cast = JSON.parse(readFileSync(new URL('./voice/cast.json', import.meta.url), 'utf8'));
const beatOf = id => { const [s, rest] = id.split('.'); return sceneById(s).beats[parseInt(rest)]; };

test('every line is directed and every speaker is cast', () => {
  assert.ok(S.length > 700);
  for (const l of S) for (const p of l.parts) {
    assert.ok(EMOTIONS.includes(p.emo) && p.k >= 1 && p.k <= 3, l.id);
    assert.ok(cast[p.who], `${l.id}: no voice for ${p.who}`);
    assert.ok(p.who === 'narr' || CAST[p.who], p.who);
    assert.ok(p.text.trim(), l.id);
  }
  const flat = S.flatMap(l => l.parts).filter(p => p.emo === 'flat');
  for (const p of flat) assert.ok(['alpha', 'beta', 'del', 'bikura', 'ship'].includes(p.who) || p.note, 'only deliberate lines are flat');
});

test('every line has a recording in its chapter pack', () => {
  const ids = new Set(S.map(l => l.id));
  for (const c of CHAPTERS) {
    const v = VOICES[c.id]; assert.ok(v, c.id);
    const data = readFileSync(new URL(`../../games/hyperion/assets/voice/${c.id}.mp3`, import.meta.url));
    assert.equal(createHash('sha1').update(data).digest('hex').slice(0, 8), v.rev, `${c.id} pack matches its index`);
    let at = 0;
    for (const [id, [off, len, dur]] of Object.entries(v.clips)) {
      assert.ok(ids.has(id), `stale clip ${id}`);
      assert.equal(off, at); at += len;
      assert.ok(data[off] === 0xff && (data[off + 1] & 0xe0) === 0xe0, `${id} starts on an MP3 frame`);
      assert.ok(Math.abs(len * 8 / 40000 - dur) < 0.2, `${id} length`);
    }
    assert.equal(at, data.length);
  }
  for (const l of S) {
    const pick = l.kind === 'a' ? 0 : l.kind === 'r' ? +l.id.split('r').pop() : null;
    const c = clipFor(beatOf(l.id), pick); assert.ok(c, `${l.id} is not voiced`); assert.equal(c.id, l.id);
    const chars = l.parts.reduce((n, p) => n + p.text.length, 0);
    assert.ok(c.dur > chars / 30 && c.dur < chars / 5 + 3, `${l.id}: ${c.dur}s for ${chars} characters`);
    const who = [...new Set(l.parts.map(p => (p.who === 'narr' ? '' : p.who)))];
    assert.deepEqual([...new Set(c.turns.map(t => t[1]))], who, `${l.id} speakers`);
  }
});

test('speakers follow the turns of a line', () => {
  const l = S.find(l => l.kind === 'r' && new Set(l.parts.map(p => p.who)).size > 1);
  const c = clipFor(beatOf(l.id), +l.id.split('r').pop());
  assert.equal(speakerAt(c, 0), c.turns[0][1]); assert.equal(speakerAt(c, c.dur), c.turns.at(-1)[1]);
  assert.ok(labelOf(c));
});

test('with voices on, every line of every action scene is heard in full', () => {
  for (const s of SCENES) {
    const g = new Game(s, { spoken: spokenS }); if (!g.script) continue;
    const lines = s.beats.filter(b => b.t);
    assert.ok((s.o.before || 0) + (s.o.after || 0) <= lines.length, s.id);
    const b = new Bot(g), heard = []; let last = null, lastT = 0, t = 0;
    for (let i = 0; i < 300 * 60 && !g.done && !g.failed; i++) {
      g.step(1 / 60, b.think(1 / 60)); t += 1 / 60;
      for (const e of g.events) {
        if (e.type === 'bark' && e.b) { if (last) assert.ok(t - lastT >= spokenS(last) - 0.05, `${s.id}: line cut short`); heard.push(e.b); last = e.b; lastT = t; }
        if (e.type === 'line' && e.b.t && e.b !== heard.at(-1)) heard.push(e.b);
      }
      g.events.length = 0;
    }
    assert.ok(g.done, `${s.id}: ${g.failed}`);
    assert.deepEqual(heard, lines, `${s.id} lines in order`);
  }
});

test('a retry skips the opening lines and long narration stretches a flight', () => {
  assert.ok(new Game(sceneById('festival'), { spoken: spokenS }).talk);
  assert.ok(!new Game(sceneById('festival'), { spoken: spokenS, intro: false }).talk);
  const s = sceneById('ginnie');
  assert.ok(new Game(s, { spoken: b => spokenS(b) * 1.5 }).cruise < new Game(s, { spoken: spokenS }).cruise);
  const g = new Game(sceneById('liftoff'), { spoken: spokenS });
  for (let i = 0; i < 120; i++) g.step(1 / 60, NO_INPUT);
  assert.ok(g.bark); g.holdBark = true;
  for (let i = 0; i < 60 * (spokenS(g.bark) + 2); i++) g.step(1 / 60, NO_INPUT);
  assert.ok(g.bark, 'waits for the recording');
});

// A stand-in audio context.
function fake() {
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
  const c = { state: 'running', currentTime: 0, srcs: [],
    decodeAudioData: (d, ok) => { const b = { duration: d.byteLength * 8 / 40000 }; ok(b); return Promise.resolve(b); },
    createGain: () => ({ gain: param(), connect(n) { return n; } }),
    createBufferSource() { const s = { connect(n) { return n; }, start(t, at) { s.t = t; s.at = at; c.srcs.push(s); }, stop() { s.stopped = true; } }; return s; } };
  const sound = { c, vox: {}, setVoice(v) { this.duck = v; } };
  return { c, sound, finish() { const s = c.srcs.at(-1); c.currentTime = s.t + s.buffer.duration - s.at; s.onended(); } };
}
globalThis.fetch = async u => { const d = readFileSync(new URL(u.split('?')[0])); return { ok: true, arrayBuffer: async () => d.buffer.slice(d.byteOffset, d.byteOffset + d.length) }; };
const tick = () => new Promise(r => setTimeout(r, 5));

test('playback follows dialogue, pauses, resumes and advances', async () => {
  const f = fake(), prefs = { voice: 1, muted: false }, v = new Voice(f.sound, prefs);
  const g = new Game(sceneById('table'), { spoken: spokenS });
  v.begin(g); assert.equal(v.follow(g, 0.016), false); await tick();
  assert.ok(v.speaking); assert.equal(f.c.srcs[0].t, T.voiceOpenS);
  f.c.currentTime = 2; v.follow(g, 0.016); assert.ok(f.sound.duck); assert.equal(g.voice.c, clipOfTalk(g));
  v.pause(); assert.ok(!v.speaking && f.c.srcs[0].stopped);
  f.c.currentTime = 50; v.resume(); assert.ok(Math.abs(f.c.srcs[1].at - (2 - T.voiceOpenS)) < 1e-6);
  f.finish(); assert.equal(v.follow(g, 0.016), false);
  f.c.currentTime += T.voiceGapS + 0.01;
  assert.equal(v.follow(g, 0.016, { auto: false }), false); assert.equal(v.follow(g, 0.016, { hold: true }), false);
  assert.equal(v.follow(g, 0.016), true);
  g.advance(); v.follow(g, 0.016); await tick(); assert.equal(v.cur.c, clipOfTalk(g));
  g.skipTalk(); v.follow(g, 0.016); await tick(); assert.ok(f.c.srcs[2].stopped);
  f.finish(); f.c.currentTime += 10; assert.equal(v.follow(g, 0.016), false, 'questions wait for an answer');
  g.choose(1); v.follow(g, 0.016); await tick(); assert.match(v.cur.c.id, /r1$/);
  prefs.voice = 0; v.follow(g, 0.016); assert.equal(v.cur, null); assert.equal(g.voice, null);
  v.end(); assert.equal(f.sound.duck, false);
});

test('a missing pack leaves the game playable', async () => {
  const f = fake(), v = new Voice(f.sound, { voice: 1 }), real = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false });
  try {
    const g = new Game(sceneById('table')); v.begin(g); v.follow(g, 0.016); await tick();
    assert.equal(v.follow(g, 0.016), false); assert.equal(g.voice.on, false); assert.ok(v.failed > 0);
  } finally { globalThis.fetch = real; }
});

test('mouths follow the loudness of a recording', () => {
  const rate = 24000, x = new Float32Array(rate);
  for (let i = 0; i < rate / 2; i++) x[i] = Math.sin(i / 10) * 0.5;
  const buf = { sampleRate: rate, getChannelData: () => x }, m = mouthTrack(buf);
  assert.equal(m.length, T.mouthHz); assert.equal(mouthTrack(buf), m);
  assert.ok(mouthAt(m, 0.2) > 0.9); assert.equal(mouthAt(m, 0.8), 0); assert.equal(mouthAt(m, -0.1), 0); assert.equal(mouthAt(m, 5), 0); assert.equal(mouthAt(null, 0.2), 0);
});

test('the speaking cast has jaws', () => {
  for (const n of ['consul', 'dure', 'kassad', 'silenus', 'sol', 'brawne', 'johnny', 'hoyt']) {
    const b = inflateSync(readFileSync(new URL(`../../games/hyperion/assets/cast/${n}.bin`, import.meta.url)));
    const m = JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4)).toString());
    assert.equal(m.jaw?.length, 3, n); assert.ok(m.jaw[1] < m.eye[1], n);
  }
});
