import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CHAPTERS } from '../../games/children-of-time/js/story.js';
import { T } from '../../games/children-of-time/js/tuning.js';
import { Voice, envelope, spoken, lineKey, packName, parseVoices } from '../../games/children-of-time/js/voice.js';
import { script } from './voice/script.mjs';

const game = new URL('../../games/children-of-time/', import.meta.url);
const read = id => { const b = readFileSync(new URL(packName(id), game)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };

test('every spoken line has a direction and a recording in its chapter pack', () => {
  const lines = script();
  assert.equal(readdirSync(new URL('voice/', game)).length, CHAPTERS.length);
  let total = 0;
  for (const c of CHAPTERS) {
    const p = parseVoices(read(c.id)), mine = lines.filter(l => l.ch === c.id);
    assert.equal(Object.keys(p.index).length, mine.length, c.id);
    for (const l of mine) {
      const e = p.index[l.key]; assert.ok(e, `${c.id}: ${l.text}`);
      const cps = l.text.length / e[2];
      assert.ok(e[2] > 0.2 && cps < 30 && (l.text.length < 30 || cps > 5), `${c.id}: ${e[2]}s for "${l.text}"`);
      const head = new Uint8Array(p.clip(l.key), 0, 2);
      assert.ok(head[0] === 0xff && (head[1] & 0xe0) === 0xe0, 'mp3 frame');
      total += e[2];
    }
  }
  assert.ok(total > 3600);
});

test('spoken lines cover narration, dialogue, choices, discoveries and barks', () => {
  const kinds = new Set(CHAPTERS.flatMap(spoken).map(l => l[2]));
  assert.deepEqual([...kinds].sort(), ['after', 'ask', 'bark', 'card', 'reply', 'say', 'task']);
});

function rig(prefs = { voice: 1, muted: false }) {
  const srcs = [], holds = [];
  const node = () => ({ connect(n) { return n; }, gain: { setTargetAtTime() {} } });
  const ctx = {
    state: 'running', currentTime: 0, createGain: node,
    createBufferSource() { const s = { ...node(), start(_, at) { s.at = at; srcs.push(s); }, stop() { s.stopped = true; } }; return s; },
    decodeAudioData(b, ok) { ok({ duration: 2 }); },
  };
  const pack = { index: { [lineKey('Lain', 'Hello')]: [0, 1, 2, 'J'], [lineKey('', 'Next')]: [0, 1, 2, 'L'] }, clip: () => new ArrayBuffer(1) };
  const v = new Voice({ ctx, vox: node(), hold: on => holds.push(on) }, prefs, id => (id === 'bad' ? Promise.reject(new Error('x')) : Promise.resolve(pack)));
  return { v, ctx, srcs, holds, prefs };
}
const settle = () => new Promise(r => setTimeout(r, 0));

test('a line plays, ducks the mix, pauses, resumes and ends', async () => {
  const { v, ctx, srcs, holds } = rig();
  const h = (v.open('1.1'), v.say('Lain', 'Hello'));
  assert.equal(v.status, 'waiting'); await settle();
  assert.equal(v.status, 'speaking'); assert.equal(v.mood('Lain', 'Hello'), 'J'); assert.deepEqual(holds, [true]);
  ctx.currentTime = 0.5; v.pause(); assert.equal(v.status, 'paused'); assert.ok(srcs[0].stopped);
  ctx.currentTime = 9; v.resume(); assert.equal(srcs[1].at, 0.5); assert.equal(v.time(h), 0.5);
  srcs[0].onended(); assert.equal(h.done, false);
  srcs[1].onended(); assert.ok(h.done && !h.failed); assert.equal(v.played, 1); assert.equal(holds.at(-1), false);
});

test('a new line cuts the old one, and unknown or muted lines stay silent', async () => {
  const { v, srcs, prefs } = rig(); await v.open('1.1');
  const a = v.say('Lain', 'Hello'); await settle();
  const b = v.say('', 'Next'); assert.ok(a.cut && srcs[0].stopped); await settle();
  assert.equal(v.say('', 'Nothing'), null); assert.ok(b.cut);
  const c = v.say('', 'Next'); await settle(); prefs.voice = 0; v.tick(0.1);
  assert.ok(c.failed); assert.equal(v.say('', 'Next'), null);
});

test('missing or slow packs fall back to text', async () => {
  const { v } = rig();
  v.open('bad'); const h = v.say('', 'Next'); await settle();
  assert.ok(h.failed); assert.equal(v.status, 'missing');
  v.load = () => new Promise(() => {}); v.open('2.1');
  const s = v.say('', 'Next'); v.tick(T.voiceWaitS + 0.1); assert.ok(s.failed);
});

test('the mouth follows the loudness of the line', async () => {
  const d = new Float32Array(1000); d.fill(0.5, 500);
  const buf = { duration: 1, sampleRate: 1000, getChannelData: () => d };
  const env = envelope(buf); assert.equal(env.length, 50); assert.equal(env[0], 0); assert.equal(env[40], 1);
  const { v, ctx } = rig(); ctx.decodeAudioData = (b, ok) => ok(buf); await v.open('1.1');
  assert.equal(v.mouth(null), null);
  const h = v.say('Lain', 'Hello'); await settle();
  ctx.currentTime = 0.2; assert.equal(v.mouth(h), 0); ctx.currentTime = 0.7; assert.equal(v.mouth(h), 1);
  v.stop(); assert.equal(v.mouth(h), null);
});

test('a line waits for waking sound, and the next pack is fetched early', async () => {
  const { v, ctx } = rig(); let loads = 0; const load = v.load; v.load = id => { loads++; return load(id); };
  ctx.state = 'suspended'; ctx.resume = async () => { ctx.state = 'running'; };
  v.open('1.1'); v.say('Lain', 'Hello'); await settle(); assert.equal(v.status, 'speaking');
  v.ahead('1.2'); assert.equal(loads, 2); await v.open('1.2'); assert.equal(loads, 2); assert.equal(v.status, 'ready');
  ctx.state = 'suspended'; ctx.resume = () => new Promise(() => {});
  const h = v.say('Lain', 'Hello'); v.tick(T.voiceWaitS + 0.1); assert.ok(h.failed); assert.equal(v.say('Lain', 'Hello'), null);
  ctx.state = 'running'; assert.ok(v.say('Lain', 'Hello'));
});
