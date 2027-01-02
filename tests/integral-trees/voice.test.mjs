// Every line has a recording, and the story keeps time with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { compile } from './story/compile.mjs';
import { CHAPTERS, CALLS } from '../../games/integral-trees/story/script.js';
import { Chapter, autopilot } from '../../games/integral-trees/core/story.js';
import { T } from '../../games/integral-trees/core/tuning.js';
import { Voices, ENV_HZ } from '../../games/integral-trees/js/voice.js';

const dir = new URL('../../games/integral-trees/assets/voice/', import.meta.url);
const index = n => JSON.parse(readFileSync(new URL(`ch${n}.json`, dir), 'utf8'));
const data = n => readFileSync(new URL(`ch${n}.bin`, dir));
const linesOf = c => [...c.beats.flatMap(b => [...b.say, ...b.end]), ...c.lore.map(l => l.line)];
const packs = [...CHAPTERS.map(c => [c.n, linesOf(c)]), ['war', Object.values(CALLS)]];

test('every line of every chapter and every skirmish call is voiced', () => {
  assert.equal(readdirSync(dir).filter(f => f.endsWith('.bin')).length, packs.length);
  let total = 0, bytes = 0;
  for (const [n, lines] of packs) {
    const ix = index(n), bin = data(n); bytes += bin.length;
    for (const [who, text, v] of lines) {
      const e = ix[v]; assert.ok(e, `${n}: no voice for ${who}: "${text}"`);
      const [off, len, sec, env] = e, words = text.split(/\s+/).length;
      assert.ok(off >= 0 && len > 200 && off + len <= bin.length, `${v} lies outside its pack`);
      assert.ok(bin[off] === 0xff && (bin[off + 1] & 0xe0) === 0xe0, `${v} is not MP3`);
      assert.ok(sec > 0.25 && sec < 4 + words * 1.2, `${n}: ${sec}s for "${text}"`);
      if (words > 6) assert.ok(sec > words * 0.15, `${n}: only ${sec}s for "${text}"`);
      assert.ok(Math.abs(len / 6000 - sec) < 0.3, `${v}: length disagrees with its size`);
      assert.match(env, /^[a-z]+$/); assert.ok(Math.abs(env.length - sec * ENV_HZ) < 2, `${v}: envelope`);
      assert.ok(/[k-z]/.test(env), `${v} is silent`);
      total += sec;
    }
    assert.equal(Object.keys(ix).length, new Set(lines.map(l => l[2])).size, `${n} holds unused clips`);
  }
  assert.ok(total > 30 * 60, `${total}s`); assert.ok(bytes < 20e6, `${bytes} bytes`);
});

test('every speaker has a cast voice and every line a direction', () => {
  const cast = JSON.parse(readFileSync(new URL('./voice/cast.json', import.meta.url))), moods = JSON.parse(readFileSync(new URL('./voice/moods.json', import.meta.url)));
  for (const l of compile().lines) { assert.ok(cast[l.w] || l.w === 'voice', l.w); assert.ok(moods[l.m].dir, l.m); }
  const designs = Object.values(cast).map(c => c.design); assert.equal(new Set(designs).size, designs.length);
});

test('chapters play through at their recorded pace', () => {
  for (const { n } of CHAPTERS) {
    const ix = index(n), c = new Chapter(n, { dur: l => ix[l[2]][2] }), heard = new Set();
    for (let i = 0; i < 20 * 900 && c.state !== 'done'; i++) {
      c.sim.god = true; autopilot(c, 1 / 20); c.sim.step(1 / 20); c.sim.events.length = 0;
      for (const e of c.events.splice(0)) if (e.k === 'line') { heard.add(e.line.v); assert.equal(e.line.dur, ix[e.line.v][2]); }
    }
    assert.equal(c.state, 'done', `chapter ${n}`);
    for (const b of CHAPTERS[n].beats) for (const l of [...b.say, ...b.end]) assert.ok(heard.has(l[2]), l[1]);
  }
});

test('the next line follows shortly after a recording ends', () => {
  const c = new Chapter(0, { dur: () => 2 }), dt = 1 / 60;
  while (!c.line) c.sim.step(dt);
  const first = c.line.v; let t = 0;
  while (!c.line || c.line.v === first) { c.sim.step(dt); t += dt; }
  assert.ok(Math.abs(t - (2 + T.subGapS)) < 0.1, `${t}`);
});

test('the player loads one chapter at a time, drives mouths, and survives a missing pack', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async u => { try { const b = readFileSync(new URL(String(u).split('?')[0])); return new Response(b); } catch { return new Response('', { status: 404 }); } };
  try {
    const V = new Voices(), l = { v: CHAPTERS[1].beats[0].say[0][2] };
    assert.equal(await V.use(1), true); assert.ok(V.has(l) && V.len(l) > 1);
    assert.equal(V.level(l.v, -1), 0); assert.equal(V.level(l.v, 999), 0);
    assert.ok(Math.max(...Array.from({ length: 50 }, (_, i) => V.level(l.v, i * 0.04))) > 0.4);
    const started = [], ctx = { currentTime: 10, decodeAudioData: b => Promise.resolve({ duration: 5, n: b.byteLength }), createBufferSource: () => ({ connect() {}, start: (a, o) => started.push(o), stop() {} }) };
    assert.ok(V.play(ctx, {}, l)); await new Promise(r => setTimeout(r, 5)); assert.deepEqual(started, [0]);
    ctx.currentTime = 12; V.pause(); assert.ok(!V.speaking); V.resume(ctx, {}); await new Promise(r => setTimeout(r, 5)); assert.deepEqual(started, [0, 2]);
    V.stop(); assert.equal(V.mouth(), null);
    assert.equal(await V.use(99), false); assert.equal(V.len(l), 0); assert.equal(V.play(ctx, {}, l), false);
  } finally { globalThis.fetch = real; }
});
