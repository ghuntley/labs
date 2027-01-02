// Every line has a voice, and the story keeps time with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CHAPTERS } from '../../games/adolescence-of-p1/js/story/index.js';
import { linesOf } from '../../games/adolescence-of-p1/core/game.js';
import { T } from '../../games/adolescence-of-p1/core/tuning.js';
import { Voices, ENV_HZ } from '../../games/adolescence-of-p1/js/audio.js';
import { script, ALIAS } from './story/compile.mjs';

const dir = new URL('../../games/adolescence-of-p1/assets/voice/', import.meta.url);

test('every spoken line in every chapter has its own clip', () => {
  assert.equal(readdirSync(dir).length, CHAPTERS.length * 2);
  let total = 0;
  for (const c of CHAPTERS) {
    const index = JSON.parse(readFileSync(new URL(`ch${c.n}.json`, dir))), bin = readFileSync(new URL(`ch${c.n}.bin`, dir)), keys = new Set();
    for (const l of linesOf(c)) {
      const e = index[l.v]; assert.ok(e, `chapter ${c.n}: no voice for "${l.t}"`);
      const [at, len, sec, env] = e, words = l.t.split(/\s+/).length;
      assert.ok(at + len <= bin.length && bin[at] === 0xff && (bin[at + 1] & 0xe0) === 0xe0, `chapter ${c.n}: clip is not MP3`);
      assert.ok(sec > 0.2 && sec < 5 + words * 1.2, `${sec}s for "${l.t}"`);
      if (words > 6) assert.ok(sec > words * 0.15, `only ${sec}s for "${l.t}"`);
      assert.ok(Math.abs(env.length - sec * ENV_HZ) < 2 && /^[a-z]+$/.test(env));
      if (!keys.has(l.v)) total += sec; keys.add(l.v);
    }
    assert.equal(Object.keys(index).length, keys.size, `chapter ${c.n} carries unused clips`);
  }
  assert.ok(total > 40 * 60, `${Math.round(total / 60)} minutes of speech`);
});

test('every speaker has a cast voice and every line a direction', () => {
  const cast = JSON.parse(readFileSync(new URL('./voice/cast.json', import.meta.url)));
  for (const l of Object.values(script).flat()) { assert.ok(cast[ALIAS[l.w] || l.w], l.w); assert.ok(l.m); }
});

// A stand-in for Web Audio.
function rig() {
  const ctx = { currentTime: 10, state: 'running', decodeAudioData: (b, ok) => ok({ duration: b.byteLength / 100 }),
    createBufferSource: () => ({ connect() {}, start(at, from) { this.at = at; this.from = from; }, stop() { this.stopped = true; } }),
    createGain: () => ({ connect() {}, gain: { setTargetAtTime() {} } }) };
  const ducks = [], sound = { ctx, vox: {}, syn: { speakOver: on => ducks.push(on) } }, prefs = { voice: 1, muted: false };
  return { ctx, ducks, prefs, v: new Voices(sound, prefs) };
}
const tick = () => new Promise(r => setTimeout(r, 5));
const index = { a: [0, 200, 2, 'az'.repeat(25)], b: [200, 300, 3, 'm'.repeat(75)] };
function serve() {
  const streams = {};
  globalThis.fetch = async u => {
    const [, n, ext] = /ch(\d+)\.(\w+)/.exec(u); if (n === '9') return new Response('', { status: 404 });
    return ext === 'json' ? Response.json(index) : new Response(new ReadableStream({ start(c) { streams[n] = c; } }));
  };
  return streams;
}

test('lines play while the rest of the chapter arrives, and hold the story', async () => {
  const s = serve(), { ctx, ducks, v } = rig(), a = { v: 'a' }, b = { v: 'b' };
  assert.ok(await v.enter(1)); assert.equal(v.state, 'ready'); assert.equal(v.len(a), 2);
  assert.ok(v.play(a, 0.1)); assert.equal(v.hold(a, 0), Infinity);
  s[1].enqueue(new Uint8Array(250)); await tick();
  ctx.currentTime += 0.5; assert.ok(v.speaking); assert.ok(Math.abs(v.pos - 0.4) < 1e-6); assert.ok(v.mouth >= 0 && v.mouth <= 1);
  assert.ok(Math.abs(v.hold(a, 1) - (1 + 1.6 + T.voiceGapSec)) < 1e-6);
  v.update(0.1); assert.deepEqual(ducks, [true]);
  v.pause(); ctx.currentTime += 5; assert.ok(!v.speaking); v.resume(); assert.ok(Math.abs(v.cur.src.from - 0.4) < 1e-6);
  v.cur.src.onended(); v.update(0.1); assert.ok(Math.abs(v.hold(a, 3) - (2.9 + T.voiceGapSec)) < 1e-6);
  v.update(T.duckHoldSec + 0.1); assert.deepEqual(ducks, [true, false]);
  // a broken download falls back to reading
  v.play(b); s[1].close(); await tick(); assert.equal(v.hold(b, 1), undefined);
});

test('missing, slow and silenced voices leave the text to carry on', async () => {
  const s = serve(), { ctx, prefs, v } = rig(), a = { v: 'a' };
  assert.equal(await v.enter(9), false); assert.equal(v.state, 'failed'); assert.equal(v.play(a), false);
  const job = v.enter(2); assert.ok(v.play(a)); await job; v.update(T.voiceWaitSec + 1); assert.equal(v.hold(a, 1), undefined);
  s[2].enqueue(new Uint8Array(500)); s[2].close(); await tick(); assert.equal(v.cur.st, 'none', 'a late clip stays quiet');
  v.play(a); await tick(); ctx.state = 'suspended'; v.update(2); assert.equal(v.hold(a, 1), undefined);
  for (const n of [3, 4, 5]) await v.load(n); assert.ok(v.packs.size <= 2);
  prefs.voice = 0; assert.equal(v.play(a), false); assert.equal(v.len(a), 0);
});
