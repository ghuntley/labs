import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CHAPTERS } from '../../games/forever-war/js/story/index.js';
import { chapterLines, lineKey, spoken, pages } from '../../games/forever-war/js/lines.js';
import { Voice, parsePack, envelope } from '../../games/forever-war/js/voice.js';
import { Director } from '../../games/forever-war/js/director.js';
import { fresh } from '../../games/forever-war/js/campaign.js';
import { T } from '../../games/forever-war/js/tuning.js';

const dir = new URL('../../games/forever-war/assets/voice/', import.meta.url);
const pack = id => { const b = readFileSync(new URL(`${id}.bin`, dir)); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

test('every spoken line has a recording in its chapter pack', () => {
  assert.deepEqual(readdirSync(dir).sort(), CHAPTERS.map(c => `${c.id}.bin`).sort());
  let total = 0;
  for (const c of CHAPTERS) {
    const p = pack(c.id), lines = chapterLines(c);
    assert.deepEqual(Object.keys(p.index).sort(), lines.map(l => l.key).sort(), c.id);
    for (const l of lines) {
      const [o, n, s] = p.index[l.key], at = p.base + o;
      assert.ok(n > 500 && at + n <= p.buf.byteLength, `${c.id}: ${l.text}`);
      const h = new Uint8Array(p.buf, at, 2);
      assert.ok(h[0] === 0xff && (h[1] & 0xe0) === 0xe0, `${c.id}: ${l.key} is MP3`);
      const pace = l.text.length / s;
      assert.ok(s > 0.2 && pace < 32 && (l.text.length < 30 || pace > 5), `${c.id}: ${s}s for "${l.text}"`);
      total += s;
    }
  }
  assert.ok(total > 1800);
});

test('every line is directed and every speaker is cast', () => {
  const cast = readFileSync(new URL('./audio/cast.py', import.meta.url), 'utf8');
  const moods = new Set([...cast.matchAll(/^ {4}'(\w+)':\s+D\(/gm)].map(m => m[1]));
  const who = new Set([...cast.matchAll(/'(\w[\w. -]*)': V\(/g)].map(m => m[1]));
  for (const [, a, b] of cast.match(/^ALIAS = .*$/m)[0].matchAll(/'([^']+)': '([^']+)'/g)) { assert.ok(who.has(b), b); who.add(a); }
  for (const m of moods) assert.ok(new RegExp(`'${m}':\\s+\\('`).test(cast), `${m} has a direction`);
  const given = new Map(readFileSync(new URL('./audio/direction.txt', import.meta.url), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => { const s = l.split('  #')[0].trim(), i = s.indexOf(' '); return [s.slice(0, i), s.slice(i).trim().replace(/ \*$/, '')]; }));
  const keys = new Map();
  for (const c of CHAPTERS) for (const l of chapterLines(c)) {
    assert.ok(!/\{\w+\}/.test(l.text), `fixed wording: ${l.text}`);
    assert.ok(who.has(l.who), `no voice for ${l.who}`);
    assert.ok(given.has(l.key), `no direction for ${l.key} ${l.who}: ${l.text}`);
    given.get(l.key).split(' // ').forEach((seg, i) => {
      const m = /^(?:@(\d+) )?(\w+):\s*(?:\{[^}]*\})?\s*(.+)$/.exec(seg.trim());
      assert.ok(m && moods.has(m[2]) && (i > 0) === !!m[1], `${l.key}: ${seg}`);
    });
    const id = `${l.who}|${l.text}`; assert.equal(keys.get(l.key) ?? id, id, 'key collision'); keys.set(l.key, id);
  }
});

test('a quoted choice is spoken by Mandella when voices are on', async () => {
  assert.equal(spoken({ t: '"Take two."' }), 'Take two.'); assert.equal(spoken({ t: 'Keep walking.' }), null);
  const heard = [], d = new Director(CHAPTERS, fresh(), { line: l => l && heard.push(l), radio: (w, t, _, src) => heard.push(src) }, { speak: true });
  await d.start(0);
  while (!d.line?.opts) await d.advance(0);
  await d.advance(0);
  assert.ok(d.line.said && d.line.w === 'M');
  const keys = new Set(chapterLines(CHAPTERS[0]).map(l => l.key));
  for (const l of heard) assert.ok(keys.has(lineKey(l.w, l.t)), l.t);
});

test('long cards turn in short pages without losing a word', () => {
  let long = 0;
  for (const c of CHAPTERS) for (const b of c.beats) if (b.k === 'card') {
    const P = pages(b.text); if (P.length > 1) long++;
    assert.equal(P.map(p => p.text).join(' '), b.text);
    P.forEach((p, i) => { assert.ok(p.text.length <= 170 && !/\bDr\.$/.test(p.text), p.text); assert.ok(i ? p.at > P[i - 1].at && p.at < 1 : p.at === 0); });
  }
  assert.ok(long >= 1);
});

// Just enough Web Audio to follow playback.
function fakeSound() {
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} });
  const ctx = { currentTime: 0, state: 'running', srcs: [],
    createGain: () => ({ gain: param(), connect() {} }),
    createBufferSource() { const s = { connect() {}, start(t, off) { s.t = t; s.off = off; }, stop(t) { s.end = t; } }; ctx.srcs.push(s); return s; },
    decodeAudioData: (b, ok) => ok({ duration: b.byteLength / 1000 }) };
  return { ctx, voiceBus: {}, vol: { voice: 1 }, muted: false, under(on) { this.ducked = on; } };
}
const settle = () => new Promise(r => setTimeout(r));
function fakePack() {
  const head = new TextEncoder().encode(JSON.stringify({ [lineKey('M', 'Hello.')]: [0, 2000, 2], [lineKey('N', 'Later.')]: [2000, 3000, 3] }));
  const b = new ArrayBuffer(4 + head.length + 5000); new DataView(b).setUint32(0, head.length, true); new Uint8Array(b, 4).set(head); return b;
}

test('playback leads in, ducks, pauses, resumes and yields to the next line', async t => {
  const real = globalThis.fetch; globalThis.fetch = async u => ({ ok: !String(u).includes('missing'), arrayBuffer: async () => fakePack() }); t.after(() => { globalThis.fetch = real; });
  const s = fakeSound(), v = new Voice(s);
  await v.load('one');
  assert.equal(v.length('M', 'Hello.'), 2);
  assert.equal(v.say('M', 'Unrecorded.'), 0);
  assert.equal(v.say('M', 'Hello.', T.voiceLeadS), 2 + T.voiceLeadS);
  assert.ok(v.main.busy && s.ducked);
  await settle();
  const a = s.ctx.srcs[0]; assert.equal(a.t, T.voiceLeadS); assert.equal(v.played, 1);
  s.ctx.currentTime = 1 + T.voiceLeadS; v.hold(true);
  assert.ok(Math.abs(a.end - s.ctx.currentTime - T.voiceCutS) < 1e-9 && !s.ducked && v.main.busy);
  s.ctx.currentTime = 10; v.hold(false);
  const b = s.ctx.srcs[1]; assert.ok(Math.abs(b.off - 1) < 1e-9 && s.ducked); assert.equal(v.played, 1);
  a.onended(); assert.ok(v.main.busy, 'a stale ending is ignored');
  v.say('N', 'Later.'); await settle();
  assert.equal(v.last, lineKey('N', 'Later.'));
  s.ctx.srcs[2].onended(); assert.ok(!v.main.busy && !s.ducked);

  s.vol.voice = 0; assert.equal(v.say('M', 'Hello.'), 0); s.vol.voice = 1;
  s.muted = true; assert.equal(v.say('M', 'Hello.'), 0); s.muted = false;
  await v.load('missing'); assert.equal(v.pack, null); assert.equal(v.say('M', 'Hello.'), 0);
});

test('a page turns in the pause nearest its place in the text', async t => {
  const real = globalThis.fetch; globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => fakePack() }); t.after(() => { globalThis.fetch = real; });
  const s = fakeSound(), pcm = new Float32Array(10000).map((_, i) => (i > 5200 && i < 5800 ? 0 : 0.5));
  s.ctx.decodeAudioData = (b, ok) => ok({ duration: 10, sampleRate: 1000, getChannelData: () => pcm });
  const v = new Voice(s); await v.load('one'); v.say('M', 'Hello.'); await settle();
  assert.equal(envelope(v.main.cur.buf).length, 500);
  s.ctx.currentTime = 2.5; assert.equal(v.main.progress, 0.25);
  assert.ok(Math.abs(v.main.pauseNear(0.5) - 0.55) < 0.01);
  assert.equal(v.main.pauseNear(0.2), 0.2);
});
