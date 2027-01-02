import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { C, chapters, index } from './load.mjs';
import { scriptOf, lineKey, parseVoices, packets, oggOpus } from '../../games/stormlight/core/script.js';
import { Mission } from '../../games/stormlight/core/mission.js';
import { autoplay } from '../../games/stormlight/core/bot.js';
import { newSave } from '../../games/stormlight/core/rpg.js';
import { T } from '../../games/stormlight/core/tuning.js';
import { Voice, speaking, heard } from '../../games/stormlight/js/voice.js';
import { OpusDecoder } from '../../games/stormlight/js/vendor/opus-decoder.js';

const dir = new URL('../../games/stormlight/voice/', import.meta.url);
const bytes = id => { const b = readFileSync(new URL(`${id}.slv`, dir)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const packs = new Map();
const playable = C.arcs.all.map(i => C.index[i]);
const pack = id => { if (!packs.has(id)) packs.set(id, parseVoices(bytes(id))); return packs.get(id); };

test('every playable chapter has its own voice pack', () => {
  const files = readdirSync(dir).filter(f => f.endsWith('.slv')).map(f => f.slice(0, -4)).sort();
  assert.deepEqual(files, playable.map(c => c.id).sort());
});

test('nearly every line is voiced, at a believable pace', () => {
  let lines = 0, voiced = 0, sec = 0;
  for (const { id } of playable) {
    const P = pack(id), L = scriptOf(chapters[id]), by = new Map(L.map(l => [l.key, l]));
    assert.ok(P.clips.size >= L.length * 0.6, `${id}: only ${P.clips.size} of ${L.length} lines voiced`);
    for (const c of P.clips.values()) {
      const l = by.get(c.key); assert.ok(l, `${id}: clip ${c.key} matches no line`);
      const pk = packets(c.data), total = (pk.length * P.frame - P.skip) / 48000;
      assert.ok(pk.length && pk.every(p => p.length > 0), `${id}: empty packet`);
      assert.ok(Math.abs(total - c.dur) < 0.1, `${id}: ${l.text} lasts ${c.dur}s, packets hold ${total}s`);
      const words = l.text.split(/\s+/).length;
      assert.ok(c.dur > 0.2 && c.dur < 4 + l.text.length * 0.25 + words * 0.2, `${id}: ${c.dur}s for "${l.text}"`);
      sec += c.dur;
    }
    for (const l of L) if (l.kind === 'oath') assert.ok(P.clips.has(l.key), `${id}: oath is silent`);
    lines += L.length; voiced += P.clips.size;
  }
  assert.ok(voiced / lines > 0.98, `${voiced} of ${lines} lines voiced`);
  assert.ok(sec > 3600 * 10);
});

test('lines the mission presents are found in the script', () => {
  for (let i = 3; i < index.length; i += 40) {
    const ch = chapters[index[i].id], keys = new Set(scriptOf(ch).map(l => l.key)), seen = [];
    const m = new Mission(ch, C, newSave(), { arc: 'all', quick: true });
    const emit = m.emit.bind(m); m.emit = (type, o) => { if (type === 'bark') seen.push(...o.lines); if (type === 'oath') seen.push([m.who, o.words]); return emit(type, o); };
    const act = m.act.bind(m);
    m.act = (a, v) => {
      const u = m.ui;
      if (u?.kind === 'lines' && u.lines[u.i]) seen.push(u.clue ? ['', u.lines[u.i][1]] : u.lines[u.i]);
      if (u?.kind === 'choice' || u?.kind === 'debate') { seen.push([m.who, u.options[v].text]); if (u.kind === 'debate') seen.push([u.who, u.claim]); }
      return act(a, v);
    };
    autoplay(m, { limit: 600 });
    assert.ok(seen.length > 0, ch.id);
    for (const [w, t] of seen) if (t) assert.ok(keys.has(lineKey(w, t)), `${ch.id}: ${w}: ${t}`);
  }
});

test('clips decode to audible speech and wrap as valid Ogg', async () => {
  const P = pack('wok-011'), c = [...P.clips.values()][0], pk = packets(c.data);
  const ogg = new Uint8Array(oggOpus(pk, P.skip, P.frame)), txt = s => String.fromCharCode(...s);
  assert.equal(txt(ogg.subarray(0, 4)), 'OggS'); assert.equal(txt(ogg.subarray(28, 36)), 'OpusHead');
  const d = new OpusDecoder({ channels: 1, sampleRate: 24000, preSkip: P.skip / 2 }); await d.ready; await d.reset();
  const r = d.decodeFrames(pk), x = r.channelData[0].subarray(0, r.samplesDecoded); d.free();
  assert.ok(Math.abs(x.length / 24000 - c.dur) < 0.15);
  let s = 0; for (const v of x) s += v * v; assert.ok(Math.sqrt(s / x.length) > 0.02);
  assert.throws(() => parseVoices(new ArrayBuffer(16))); assert.throws(() => parseVoices(bytes('wok-011').slice(0, -10)));
});

// A stand-in for Web Audio, enough to drive the player.
function fakeAudio() {
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
  const A = { ducks: [], srcs: [], vox: {}, speak(on) { A.ducks.push(on); } };
  A.ctx = { state: 'running', currentTime: 0, createGain: () => ({ gain: param(), connect() {} }),
    createBufferSource() { const s = { connect: g => g, start(t, at) { s.at = at; }, stop() { s.stopped = true; } }; A.srcs.push(s); return s; },
    decodeAudioData: (b, ok) => ok({ duration: 3, sampleRate: 100, getChannelData: () => new Float32Array(300).fill(0.1) }) };
  return A;
}
const tick = () => new Promise(r => setTimeout(r, 5));

test('the player loads one chapter, speaks, pauses, cuts and respects mute', async t => {
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; });
  const asked = []; globalThis.fetch = async u => { asked.push(u); return u.includes('wok-011') ? { ok: true, arrayBuffer: async () => bytes('wok-011') } : { ok: false, status: 404 }; };
  const A = fakeAudio(), prefs = { voice: 1, muted: false }, V = new Voice(A, prefs), [a, b] = scriptOf(chapters['wok-011']).filter(l => l.text.length > 20);
  await V.load('wok-011'); await V.load('wok-011'); assert.equal(asked.length, 1); assert.equal(V.state, 'ready');
  const h = V.say(a.who, a.text); assert.ok(speaking(h)); await tick(); assert.ok(heard(h)); assert.deepEqual(A.ducks, [true]);
  A.ctx.currentTime = 1; assert.ok(V.level() > 0.3);
  V.pause(true); assert.ok(A.srcs[0].stopped); assert.equal(h.at, 1); assert.equal(V.level(), 0);
  A.ctx.currentTime = 10; V.pause(false); assert.equal(A.srcs[1].at, 1);
  const h2 = V.say(b.who, b.text); assert.ok(!speaking(h)); await tick(); assert.ok(speaking(h2));
  A.srcs[2].onended(); assert.ok(!speaking(h2)); assert.equal(A.ducks.at(-1), false);
  assert.equal(V.say('Nobody', 'Nothing'), null);
  const h3 = V.say(a.who, a.text); await tick(); prefs.muted = true; V.tick(); assert.ok(!speaking(h3)); assert.equal(V.say(a.who, a.text), null);
  prefs.muted = false; prefs.voice = 0; assert.equal(V.has(a.who, a.text), false); prefs.voice = 1;
  // A line asked for before its pack arrives still plays; a missing pack is simply silent.
  V.unload(); const p = V.load('wok-011'), h4 = V.say(a.who, a.text); await p; await tick(); assert.ok(heard(h4));
  await V.load('nowhere'); assert.equal(V.state, 'missing'); assert.equal(V.say(a.who, a.text), null);
  assert.ok(T.voiceGapSec > 0.1 && T.voiceGapSec < 1.5 && T.voiceDuckMusic < 1);
});
