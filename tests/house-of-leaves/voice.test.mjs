import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CHAPTERS, SCENES } from '../../games/house-of-leaves/js/story/index.js';
import { sceneLines, barkLines, BARK_PACK } from '../../games/house-of-leaves/js/lines.js';
import { BARKS } from '../../games/house-of-leaves/js/story/barks.js';
import { CAST, parseLine } from '../../games/house-of-leaves/js/cast.js';
import { parseVoices, Voices, roomFor } from '../../games/house-of-leaves/js/voice.js';
import { Sim, noInput } from '../../games/house-of-leaves/js/sim.js';
import { Pilot } from '../../games/house-of-leaves/js/pilot.js';
import { T } from '../../games/house-of-leaves/js/tuning.js';
import { loadPrefs } from '../../games/house-of-leaves/js/ui.js';
import * as D from '../../games/house-of-leaves/js/story/dsl.js';

const dir = new URL('../../games/house-of-leaves/assets/v/', import.meta.url);
const raw = ch => { const b = readFileSync(new URL(String(ch).padStart(2, '0') + '.bin', dir)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const barks = barkLines().map(l => ({ ...l, ch: BARK_PACK }));
const all = [...SCENES.flatMap(s => sceneLines(s).map(l => ({ ...l, s, ch: s.ch }))), ...barks];
const scene = k => SCENES.find(s => s.key === k);
const step = (g, sec = 1 / 60, I = {}) => { for (let i = 0; i < Math.round(sec * 60); i++) g.update(1 / 60, { ...noInput(), ...I }); };

test('every line of narration, dialogue, page and battle call is recorded', () => {
  assert.equal(readdirSync(dir).length, CHAPTERS.length + 1);
  assert.equal(new Set(all.map(l => l.id)).size, all.length);
  const packs = new Map([...CHAPTERS.map(c => c.i), BARK_PACK].map(c => [c, parseVoices(raw(c))]));
  for (const l of all) {
    const p = packs.get(l.ch), secs = p.secs(l.id);
    assert.ok(secs > 0.2 && secs < 30, `${l.s?.key}: ${l.text}`);
    const b = new Uint8Array(p.clip(l.id));
    assert.ok(b[0] === 0xff && (b[1] & 0xe0) === 0xe0, 'mp3 frame');
    assert.ok(Math.abs(b.length / 5000 - secs) < 0.3, `${l.text}: ${b.length} bytes for ${secs}s`);
  }
  assert.equal([...packs.values()].reduce((n, p) => n + Object.keys(p.index).length, 0), all.length);
});

test('every line is directed and every speaker has a voice of their own', () => {
  const kit = f => readFileSync(new URL('voice/' + f, import.meta.url), 'utf8');
  const moods = new Set([...kit('moods.py').matchAll(/'(\w+)':\s+M\(/g)].map(m => m[1]));
  const cast = new Map([...kit('casting.py').matchAll(/^    (['"])(.+?)\1: V\('(\w+)'/gm)].map(m => [m[2], m[3]]));
  const seeds = new Set([...kit('casting.py').matchAll(/'(\w+)': \d+/g)].map(m => m[1]));
  assert.equal(new Set(cast.values()).size, cast.size);
  for (const k of cast.values()) assert.ok(seeds.has(k), k);
  for (const l of all) {
    assert.ok(moods.has(l.mood) && l.dir, `${l.s?.key}: undirected: ${l.raw}`);
    assert.ok(cast.has(l.voice), `no voice for ${l.voice}`);
    assert.ok(['', 'radio', 'tape', 'phone', 'far', 'echo'].includes(l.fx), l.fx);
    assert.ok(l.text && !/[{}[\]<>~]/.test(l.text), `markup shows in: ${l.text}`);
  }
  for (const w in BARKS) assert.ok(CAST[w], w);
  const l = parseLine('Tom~radio: {tense: breaking up} [sighs] Navy, <emphasis>now</emphasis>.');
  assert.deepEqual([l.who, l.fx, l.mood, l.dir, l.text], ['Tom', 'radio', 'tense', 'breaking up', 'Navy, now.']);
});

test('lines spoken in play match the recordings, and none is lost in a hurry', () => {
  const known = new Map(barks.map(l => [l.id, l.voice]));
  for (const s of SCENES) {
    const L = sceneLines(s), want = new Map(L.map(l => [l.id, l.voice])), secs = new Map(L.map(l => [l.id, 0.6 + l.text.length / 14]));
    const g = new Sim(s, { god: true, pace: true, voice: id => secs.get(id) || 1 }), P = new Pilot({ gap: 0.05, think: 0.1 });
    const heard = new Set(); let t = 0;
    for (; t < 600 && !g.done; t += 0.05) {
      g.update(0.05, P.input(g, 0.05));
      for (const e of g.events.splice(0)) {
        assert.notEqual(e.type, 'unheard', `${s.key}: ${e.line?.text}`);
        if (e.type === 'line') { heard.add(e.line.vid); assert.equal(want.get(e.line.vid) ?? known.get(e.line.vid), e.line.voice, `${s.key}: ${e.line.text}`); }
      }
    }
    assert.ok(g.done, `${s.key}: stuck on ${g.step?.text}`);
    for (const l of L) if (l.kind === 'line' && s.steps[l.step]?.type !== 'choose') assert.ok(heard.has(l.id), `${s.key}: never said: ${l.text}`);
  }
});

test('a voiced line lasts as long as its recording', () => {
  const g = new Sim(scene('0.0'), { voice: () => 3 });
  step(g); assert.equal(g.line.secs, 3); assert.ok(Math.abs(g.line.dur - (3 + T.voiceGapSec)) < 1e-9);
  const first = g.line; step(g, 3); assert.equal(g.line, first); step(g, 0.5); assert.notEqual(g.line, first);
  const q = new Sim(scene('0.0'), { voice: () => 0 }); step(q); assert.ok(!q.line.secs && q.line.dur > 1);
});

test('the next objective waits while much is left unsaid', () => {
  const lines = Array.from({ length: T.listenAhead + 2 }, (_, i) => `Line ${i}.`);
  const sc = { ...D.scene('yard', { who: 'navy', map: D.arena(), steps: [D.go('One', 0, { say: lines }), D.go('Two', 1), D.go('Three', 0)] }), key: 'yard', id: 0, ch: 0, k: 0 };
  const g = new Sim(sc, { voice: () => 2, pace: true });
  g.complete(g.step); step(g);
  assert.ok(g.listening && !g.step && !g.target()); assert.equal(g.snapshot().si, 1);
  for (let i = 0; i < 10 && g.listening; i++) { step(g, 1 / 60, { use: true }); step(g, 0.1); }
  assert.ok(!g.listening); assert.equal(g.si, 1); assert.ok(g.queue.length < T.listenAhead);
  const h = new Sim(sc, { voice: () => 2, pace: true }); h.complete(h.step); h.remoteStep(1); assert.equal(h.si, 2);
  const k = new Sim(sc, { voice: () => 2 }); k.complete(k.step); assert.equal(k.si, 1);
});

test('battle calls give way to the story', () => {
  const g = new Sim(scene('0.1'), { voice: () => 2 }); g.queue.length = 0; g.t = 10;
  for (let i = 0; i < 20 && !g.queue.length; i++) g.bark('fight');
  step(g); assert.ok(g.line.bark && !g.talking);
  g.say('Johnny: Listen.'); assert.ok(g.line.cut); step(g); assert.equal(g.line.text, 'Listen.');
});

test('pages and questions are read aloud in turn', () => {
  const g = new Sim(scene('0.1'), { voice: () => 2 });
  const page = g.objs.find(o => o.kind === 'page'); g.queue.length = 0; g.useObj(page); step(g); assert.equal(g.line.note, page);
  g.remoteStep(g.steps.findIndex(s => s.type === 'choose') - 1); g.queue.length = 0; g.line = { vid: 'x', note: page, t: 0, dur: 5, secs: 5, rate: 1 };
  g.useObj(g.step.obj); step(g); assert.ok(g.line.ask); assert.equal(g.queue[0].note, page);
  step(g, 1 / 60, { pick: 0 }); step(g); assert.ok(!g.line.ask && g.line.secs);
  const q = new Sim(scene('0.1')); q.queue.length = 0; q.useObj(q.objs.find(o => o.kind === 'page')); assert.equal(q.queue.length, 0);
});

// just enough Web Audio
function fakeSound() {
  const node = () => ({ connect() {}, gain: { value: 1, setTargetAtTime() {} } });
  const ctx = { state: 'running', currentTime: 0, srcs: [], createGain: node, decodeAudioData: async () => ({ duration: 4 }),
    createBufferSource() { const s = { ...node(), playbackRate: { value: 1 }, start(_, at) { s.at = at; }, stop() { s.stopped = true; } }; ctx.srcs.push(s); return s; } };
  return { ctx, vox: node(), voxVerb: node(), under(on) { this.talk = on; } };
}
function fakePack(ch) {
  const idx = JSON.stringify(Object.fromEntries(all.filter(l => l.ch === ch).map(l => [l.id, [0, 4, 4000]])));
  const b = new Uint8Array(12 + idx.length); b.set([0x48, 0x4f, 0x4c, 0x56]); new DataView(b.buffer).setUint32(4, idx.length, true); b.set(new TextEncoder().encode(idx), 8);
  return b;
}
const settle = () => new Promise(r => setImmediate(r));

test('the player follows, holds, resumes and cuts lines', async t => {
  t.mock.method(globalThis, 'fetch', async u => new Response(fakePack(+u.match(/(\d+)\.bin/)[1])));
  const snd = fakeSound(), v = new Voices(snd);
  assert.equal(v.secs(0, all[0].id), 0);
  await v.load(0); assert.ok(v.secs(0, all[0].id) > 0);
  await v.load(BARK_PACK); assert.ok(v.secs(0, barks[0].id) > 0 && await v.decode(0, barks[0].id));
  const g = new Sim(scene('0.0'), { voice: id => v.secs(0, id) });
  step(g); v.follow(g, 0.016); await settle();
  assert.equal(snd.ctx.srcs.length, 1); assert.ok(snd.talk);
  snd.ctx.currentTime = 1.5; step(g, 0.1); v.follow(g, 0.1); assert.ok(Math.abs(g.line.t - 1.5) < 1e-6);
  v.hold(); assert.ok(snd.ctx.srcs[0].stopped);
  assert.ok(await v.preview(0, all[3].id)); await settle(); assert.equal(snd.ctx.srcs.length, 2);
  snd.ctx.currentTime = 10; v.release(); assert.ok(snd.ctx.srcs[1].stopped); assert.equal(snd.ctx.srcs[2].at, 1.5);
  g.skipLine(); v.follow(g, 0.016); assert.ok(snd.ctx.srcs[2].stopped); assert.equal(v.cur, null);
  step(g); v.follow(g, 0.016); await settle(); snd.ctx.srcs[3].onended(); v.follow(g, 0.016);
  const was = g.line; step(g, T.voiceGapSec + 0.05); assert.notEqual(g.line, was);
  v.on = false; assert.equal(v.secs(0, all[0].id), 0);
  for (const c of [5, 9, 12, 20]) await v.load(c); assert.ok(v.ready.size <= 4 && v.ready.has(BARK_PACK));
  assert.ok(roomFor({ look: 'vast' }, 'deep') > roomFor({ look: 'day' }, 'birds'));
});

test('a missing pack leaves subtitles working', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 })); t.mock.method(console, 'warn', () => {});
  const v = new Voices(fakeSound()); assert.equal(await v.load(2), null); assert.equal(v.packs.size, 0);
});

test('voice volume is a saved setting', () => {
  assert.equal(loadPrefs(null).voice, 1); assert.equal(loadPrefs({ voice: 0.4 }).voice, 0.4); assert.equal(loadPrefs({ voice: 7 }).voice, 1);
});
