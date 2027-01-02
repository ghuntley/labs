import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { raw } from './story/compile.mjs';
import { direct, MOODS } from './voice/direct.mjs';
import { T } from '../../games/the-martian/core/tuning.js';
import { CHAPTERS, BEATS, createSim } from '../../games/the-martian/core/game.js';
import { VOICES } from '../../games/the-martian/story/voices.js';
import { VoiceQueue, PackStream, beatLines, summaryLine, finaleLine, optLines, partAt, dueCues, gestureOf } from '../../games/the-martian/core/voice.js';

const root = new URL('../../games/the-martian/', import.meta.url);
const cast = JSON.parse(readFileSync(new URL('./voice/cast.json', import.meta.url), 'utf8'));
const script = direct(raw());
const index = new Map();
for (const n in VOICES.ch) for (const [k, v] of Object.entries(VOICES.ch[n].l)) index.set(k.includes('/') || !+n ? k : `${n}/${k}`, v);
const playable = [...CHAPTERS.map(summaryLine), ...BEATS.flatMap(beatLines), finaleLine()];

test('every line is directed and every speaker is cast', () => {
  const moods = readFileSync(new URL('./voice/moods.py', import.meta.url), 'utf8');
  for (const m of MOODS) assert.ok(moods.includes(`'${m}':`), `no performance for ${m}`);
  const used = new Set();
  for (const l of script) for (const s of l.segs) {
    assert.ok(s.directed, `${l.id} has no direction`);
    assert.ok(cast[s.who], `${l.id}: ${s.who} is not cast`);
    assert.ok(s.text.trim(), `${l.id} is empty`);
    used.add(s.who);
  }
  assert.deepEqual([...used].sort(), Object.keys(cast).sort());
  assert.equal(new Set(Object.values(cast).map((c) => c.design)).size, Object.keys(cast).length);
});

test('the game can reach every recorded line and each has audio', () => {
  assert.deepEqual(playable.map((l) => l.id).sort(), script.map((l) => l.id).sort());
  assert.equal(index.size, playable.length);
  const byId = new Map(script.map((l) => [l.id, l]));
  for (const l of playable) {
    const v = index.get(l.id); assert.ok(v, `${l.id} has no audio`);
    assert.deepEqual(l.parts.map((p) => p[0]), byId.get(l.id).segs.map((s) => s.who), l.id);
    const [len, cs, ...marks] = v;
    assert.ok(len > 200 && cs > 15 && cs < 4000, `${l.id} ${len} ${cs}`);
    assert.equal(marks.length, l.parts.length - 1, l.id);
    marks.forEach((m, i) => assert.ok(m > (marks[i - 1] || 0) && m < cs, l.id));
  }
});

test('recordings match the current script', () => {
  const h = createHash('sha1');
  for (const l of script) for (const s of l.segs) h.update([l.id, s.who, s.mood, s.k, s.say].join('|') + '\n');
  assert.equal(VOICES.script, h.digest('hex').slice(0, 12), 'the script changed: regenerate the voices');
});

test('each chapter pack holds exactly its clips', () => {
  for (const n in VOICES.ch) {
    const c = VOICES.ch[n], f = new URL(`assets/v/${c.f}`, root);
    assert.ok(existsSync(f), c.f);
    const buf = readFileSync(f); let off = 0;
    assert.equal(createHash('sha1').update(buf).digest('hex').slice(0, 8), c.h);
    for (const [k, [len]] of Object.entries(c.l)) { assert.ok(buf[off] === 0xff && (buf[off + 1] & 0xe0) === 0xe0, `${n} ${k} is not an MP3 frame`); off += len; }
    assert.equal(off, buf.length);
  }
});

test('a chosen reply maps back to its recording', () => {
  const b = BEATS.find((q) => q.kind === 'talk' && q.items.some((i) => i.t === 'ask')), s = createSim(b, {});
  while (!s.asking) s.act('next');
  const o = s.opts[0]; s.act('choose', 0);
  const lines = optLines(b, s.reply.i, s.reply.j);
  assert.equal(lines.at(-1).parts.map((p) => p[1]).join(' '), o.reply);
});

test('parts and cues advance in order', () => {
  const parts = [['a', 'xxxx'], ['b', 'xxxx'], ['c', 'xx']];
  assert.equal(partAt(parts, 1, 10, [4, 8]), 0); assert.equal(partAt(parts, 4, 10, [4, 8]), 1); assert.equal(partAt(parts, 9, 10, [4, 8]), 2);
  assert.equal(partAt(parts, 5, 10, null), 1);
  const b = { cues: [{ at: 0 }, { at: 0.5 }, { at: 0.9 }] };
  assert.deepEqual(dueCues(b, 0, 0), [0]); assert.deepEqual(dueCues(b, 0.6, 1), [1]); assert.deepEqual(dueCues(b, 1, 1), [1, 2]);
  for (const q of BEATS) (q.cues || []).forEach((c, i, a) => assert.ok(c.at >= 0 && c.at < 1 && (!i || c.at > a[i - 1].at), q.id));
});

function rig(dur = 1, missing = []) {
  const be = { t: 0, on: null, log: [], has: (id) => !missing.includes(id), load(id) { return id === 'slow' ? new Promise(() => {}) : Promise.resolve(id === 'bad' ? null : { id, dur }); },
    start(c, at) { this.on = c.id; this.t = at; this.log.push('+' + c.id); }, stop() { this.on = null; this.log.push('-'); }, clock() { return this.t; } };
  const ev = [];
  const q = new VoiceQueue(be, { part: (l, w) => ev.push(`part ${l.id} ${w}`), end: (l, cut) => ev.push(`end ${l.id}${cut ? ' cut' : ''}`), idle: (l, cut) => ev.push(`idle ${l.id}${cut ? ' cut' : ''}`) });
  const run = async (s) => { for (let i = 0; i < Math.round(s * 100); i++) { await null; if (be.on) be.t += 0.01; q.update(0.01); } };
  return { be, q, ev, run };
}
const L = (id) => ({ id, parts: [['watney', 'hello']] });

test('the queue speaks in order with a gap and reports idle', async () => {
  const { be, q, ev, run } = rig(1, ['none']);
  q.play([L('a'), L('none'), null, L('b')], 0.5);
  await run(0.4); assert.equal(be.on, null); assert.ok(q.busy);
  await run(0.2); assert.equal(be.on, 'a');
  await run(1.05); assert.equal(be.on, null); assert.ok(q.busy);
  await run(T.voiceGapS); assert.equal(be.on, 'b');
  await run(1.1); assert.ok(!q.busy);
  assert.deepEqual(ev, ['part a watney', 'end a', 'part b watney', 'end b', 'idle b']);
});

test('interrupting, holding and resuming', async () => {
  const { be, q, ev, run } = rig(2);
  q.play(L('a')); await run(1);
  q.hold(true); assert.equal(be.on, null); await run(5); assert.equal(q.id, 'a');
  q.hold(false); assert.equal(be.on, 'a'); assert.ok(Math.abs(be.t - 1) < 0.05);
  q.play(L('b')); assert.ok(ev.includes('end a cut')); assert.ok(!ev.some((e) => e.startsWith('idle')));
  await run(0.1); assert.equal(be.on, 'b');
  q.stop(); assert.equal(be.on, null); assert.ok(!q.busy);
});

test('a backlog drops stale lines and failures never stall', async () => {
  const { be, q, ev, run } = rig(1);
  q.add(L('a'), 2); await run(0.1);
  for (const id of 'bcde') q.add(L(id), 2);
  assert.deepEqual(q.q.map((l) => l.id), ['d', 'e']);
  q.follow(L('f')); assert.deepEqual(q.q.map((l) => l.id), ['f']);
  q.play([L('bad'), L('slow'), L('g')]);
  await run(T.voiceWaitS + 1.5); assert.equal(be.on, 'g');
  assert.ok(ev.includes('end bad cut') && ev.includes('end slow cut'));
});

test('early lines of a pack play before the rest arrives', async () => {
  const p = new PackStream(10), first = p.clip(0, 4), second = p.clip(4, 4), third = p.clip(8, 2);
  p.push(new Uint8Array([1, 2, 3])); p.push(new Uint8Array([4, 5]));
  assert.deepEqual([...new Uint8Array(await first)], [1, 2, 3, 4]);
  p.push(new Uint8Array([6, 7, 8, 9]));
  assert.deepEqual([...new Uint8Array(await second)], [5, 6, 7, 8]);
  p.end(); assert.equal(await third, null); assert.ok(p.broken);
  assert.equal((await p.clip(2, 2)).byteLength, 2);
});

test('body language follows the direction of the line', () => {
  const byIdAll = new Map(script.map((l) => [l.id, l])); let n = 0;
  for (const b of BEATS) for (const k in b.gest || {}) {
    const l = byIdAll.get(`${b.id}/${k}`); assert.ok(l, `${b.id}/${k}`);
    assert.ok(['hot', 'up', 'low', 'muse'].includes(gestureOf(b, l.id))); n++;
  }
  assert.ok(n > 50); assert.equal(gestureOf(BEATS[0], '1.wake/b'), undefined);
});

test('a long queue decodes only a few lines ahead', async () => {
  const { be, q, run } = rig(1), asked = new Set(), load = be.load;
  be.load = (id) => { asked.add(id); return load(id); };
  q.play(Array.from({ length: 20 }, (_, i) => L('n' + i)));
  assert.equal(asked.size, T.voiceAheadClips);
  await run(0.5); assert.equal(be.on, 'n0'); assert.equal(asked.size, T.voiceAheadClips + 1);
});

test('lines cut off by fast play are remembered', async () => {
  const { q, run } = rig(2);
  q.add(L('a'), 2); await run(0.5);
  for (const id of 'bcd') q.add(L(id), 2);
  assert.deepEqual(q.unheard().map((l) => l.id), ['a', 'b', 'c', 'd']);
  await run(1); assert.deepEqual(q.unheard().map((l) => l.id), ['c', 'd']);
  const slow = rig(4); slow.q.add(L('e')); await slow.run(1.5); assert.ok(Math.abs(slow.q.unheard()[0].from - 1.2) < 0.05);
  q.stop(); assert.deepEqual(q.unheard(), []);
});
