// Every line has a voice, the story keeps time with it, and every battle event has its sound.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { compile } from './story/compile.mjs';
import { CHAPTERS, BARKS } from '../../games/hammers-slammers/core/story.js';
import { voiceKey, parsePack, linesOf } from '../../games/hammers-slammers/core/voicekey.js';
import { Campaign, holdSec, readSec } from '../../games/hammers-slammers/core/campaign.js';
import { T } from '../../games/hammers-slammers/core/tuning.js';
import { Sim } from '../../games/hammers-slammers/core/sim.js';
import { Bot } from '../../games/hammers-slammers/core/bot.js';
import { missionFor } from '../../games/hammers-slammers/core/missions.js';
import { cuesFor, spatialize } from '../../games/hammers-slammers/js/cues.js';
import { SFX_NAMES, LOOP_NAMES, LAYERS, makeSfx, makeLoop, makeLayer } from '../../games/hammers-slammers/js/synth.js';

const dir = new URL('../../games/hammers-slammers/assets/voice/', import.meta.url);
const pack = id => { const b = readFileSync(new URL(`${id}.bin`, dir)); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const DT = 1 / 30;
const run = (c, sec, auto = true) => { for (let i = 0; i < Math.round(sec / DT); i++) { c.update(DT, auto); c.sim.events.length = 0; } };

test('every spoken line has its own clip in its chapter pack', () => {
  const groups = [...CHAPTERS.map(c => [c.id, linesOf(c)]), ['barks', Object.values(BARKS).flat()]];
  assert.deepEqual(readdirSync(dir).sort(), groups.map(([id]) => `${id}.bin`).sort());
  let total = 0;
  for (const [id, lines] of groups) {
    const p = pack(id), keys = new Set();
    for (const l of lines) {
      assert.equal(l.k, voiceKey(l.v, l.x));
      const clip = p.clips.get(l.k); assert.ok(clip, `${id}: no voice for "${l.x}"`);
      const words = l.x.split(/\s+/).length;
      assert.ok(clip.sec > 0.25 && clip.sec < 4 + words * 1.2, `${id}: ${clip.sec}s for "${l.x}"`);
      if (words > 6) assert.ok(clip.sec > words * 0.18, `${id}: only ${clip.sec}s for "${l.x}"`);
      const b = new Uint8Array(p.bytes(l.k));
      assert.ok(b.length === clip.len && b[0] === 0xff && (b[1] & 0xe0) === 0xe0, `${id}: clip is not MP3`);
      if (!keys.has(l.k)) total += clip.sec;
      keys.add(l.k);
    }
    assert.equal(p.clips.size, keys.size, `${id} carries unused clips`);
  }
  assert.ok(total > 40 * 60, `${Math.round(total / 60)} minutes of speech`);
});

test('every line is cast and directed', () => {
  const read = f => readFileSync(new URL(`./voice/${f}`, import.meta.url), 'utf8');
  const cast = new Set([...read('cast.py').matchAll(/^ {4}'(\w+)':/gm)].map(m => m[1]));
  const moods = new Set([...read('direct.py').matchAll(/^ '(\w+)':/gm)].map(m => m[1]));
  const { voiced } = compile();
  for (const l of voiced) { assert.ok(cast.has(l.voice), l.voice); assert.ok(moods.has(l.mood), l.mood); assert.doesNotMatch(l.text, /[[\]{}<>]/); }
  assert.ok(new Set(voiced.map(l => l.voice)).size >= 30);
  const chosen = JSON.parse(read('chosen.json')), takes = new Map(read('takes.jsonl').trim().split('\n').map(s => JSON.parse(s)).map(t => [t.key, t]));
  for (const l of voiced) { assert.ok(chosen[l.voice], l.voice); assert.equal(takes.get(l.key)?.voice, l.voice, `no recorded take for "${l.text}"`); }
});

test('voice keys and packs', () => {
  assert.notEqual(voiceKey('a', 'Go.'), voiceKey('b', 'Go.')); assert.equal(voiceKey('a', 'Go.'), voiceKey('a', 'Go.'));
  assert.throws(() => parsePack(new ArrayBuffer(16))); assert.throws(() => parsePack(new ArrayBuffer(2)));
  const head = new TextEncoder().encode(JSON.stringify({ a: [0, 2, 1500], b: [2, 1, 500] }));
  const buf = new Uint8Array(8 + head.length + 3); buf.set([72, 83, 86, 49, head.length, 0, 0, 0]); buf.set(head, 8); buf.set([1, 2, 3], 8 + head.length);
  const p = parsePack(buf.buffer);
  assert.equal(p.clips.get('a').sec, 1.5); assert.deepEqual([...new Uint8Array(p.bytes('b'))], [3]); assert.equal(p.bytes('c'), undefined);
});

test('a voiced line holds for its clip and a breath, then moves on', () => {
  let len = Infinity; const C = new Campaign(0, { voiced: () => len });
  run(C, 20); assert.equal(C.li, 0, 'waits while the clip loads');
  len = 3; C.next();
  run(C, 3 + T.voiceGapSec - 0.1); assert.equal(C.li, 1);
  run(C, 0.2); assert.equal(C.li, 2);
  run(C, 10, false); assert.equal(C.li, 2, 'manual advance waits');
  C.next(); assert.equal(C.li, 3);
  const l = { x: 'x'.repeat(170) };
  assert.equal(holdSec(l, 0.1), T.voiceMinSec); assert.equal(holdSec(l), readSec(l)); assert.ok(readSec(l) > 10);
});

test('radio chatter plays in order and nothing is lost when a fight ends early', () => {
  const C = new Campaign(0, { voiced: () => 1.5, god: true }); C.skip(); C.skipFight();
  const lines = C.sim.ph.lines; assert.ok(lines.length >= 3 && lines[2].at);
  assert.equal(C.bark(BARKS.kill[0]), false, 'scripted lines go first');
  run(C, 1); assert.equal(C.say, lines[0]);
  run(C, 1.5 + T.voiceGapSec + T.radioGapSec); assert.equal(C.say, lines[1]);
  run(C, 2.1); assert.equal(C.say, null); assert.ok(C.bark(BARKS.kill[0]));
  run(C, lines[2].at - C.sim.st.t + 0.2); assert.equal(C.say, lines[2], 'delayed lines arrive on time');
  C.sim.completePhase(); const step = C.step;
  run(C, 6); assert.equal(C.step, step + 1);

  // an endless backlog moves into a scene
  const D = new Campaign(0, { voiced: () => 30, god: true }); D.skip();
  const owed = D.sim.ph.lines; D.sim.completePhase(); run(D, T.radioHoldSec + 0.5);
  assert.equal(D.mode, 'talk'); assert.deepEqual(D.lines, owed);
  D.skip(); assert.equal(D.mode, 'fight'); assert.equal(D.sim.phase, 1);
});

test('every battle sound exists and is audible without clipping', () => {
  const heard = new Set();
  for (const i of [0, 3, 12, 20, 33]) {
    const S = new Sim(missionFor(i)), B = new Bot(S);
    while (S.state === 'play' && S.time < 90) {
      B.update(DT); S.update(DT);
      for (const e of S.events) for (const [n, g, at, r] of cuesFor(e, S)) {
        assert.ok(SFX_NAMES.includes(n), n); assert.ok(g > 0 && r > 0.2 && r < 4, `${n} ${g} ${r}`);
        const [k, pan] = spatialize(at, S.player); assert.ok(k > 0 && k <= 1 && Math.abs(pan) <= 1);
        heard.add(n);
      }
      S.events.length = 0;
    }
  }
  assert.ok(heard.size > 15, [...heard].join());
  const main = readFileSync(new URL('../../games/hammers-slammers/js/main.js', import.meta.url), 'utf8');
  for (const [, a] of main.matchAll(/sound\.play\(([^,)]*)/g)) for (const [, n] of a.replace(/=== '\w+'/g, '').matchAll(/'(\w+)'/g)) assert.ok(SFX_NAMES.includes(n), n);
  const check = (n, b) => { let m = 0; for (const v of b) { if (!Number.isFinite(v)) assert.fail(`${n} is not finite`); m = Math.max(m, Math.abs(v)); } assert.ok(m > 0.05 && m <= 1.001, `${n} peaks at ${m}`); };
  for (const n of SFX_NAMES) check(n, makeSfx(n));
  for (const n of LOOP_NAMES) check(n, makeLoop(n));
  assert.deepEqual(Object.keys(LAYERS), ['calm', 'drive', 'fury']); check('drive', makeLayer('drive'));
  assert.ok(spatialize({ x: 50, z: 0 }, { x: 0, z: 0, yaw: 0 })[1] > 0.5, 'sounds on the right pan right');
});
