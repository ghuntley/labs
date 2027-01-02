import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { parsePack } from '../../games/cryptonomicon/js/gfx/assets.js';
import { decode } from '../../games/cryptonomicon/js/gfx/cast/body.js';
import { heroLook, lookFor } from '../../games/cryptonomicon/core/cast.js';

const dir = new URL('../../games/cryptonomicon/assets/', import.meta.url);
const has = f => existsSync(new URL(f, dir));
const pack = f => { const b = inflateSync(readFileSync(new URL(f, dir))); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const head = n => decode(pack(`cast/h_${n}.bin`));
const LEADS = ['randy', 'shaftoe', 'lawrence', 'goto', 'bischoff'].map(p => heroLook(p, 20).head).concat(['Avi', 'Amy Shaftoe', 'Doug Shaftoe', 'Enoch Root', 'Alan Turing', 'Glory', 'Mary cCmndhd'].map(n => lookFor(n).head));

test('the leads have detailed faces and skin has its shared maps', () => {
  for (const n of LEADS) assert.equal(head(n).m.hero, 1, n);
  for (const f of ['pores.webp', 'scatter.png']) assert.ok(has(`ext/cast/${f}`), f);
});

test('added cast assets stay within budget', () => {
  const d = new URL('ext/cast/', dir);
  const total = readdirSync(d).reduce((s, f) => s + statSync(new URL(f, d)).size, 0);
  assert.ok(total < 14e6, `${total} bytes`);
});

test('every head has measured eyes', async () => {
  const { EYES } = await import('../../games/cryptonomicon/js/gfx/cast/eyedata.js');
  for (const f of readdirSync(new URL('cast/', dir)).filter(f => /^h_.*\.bin$/.test(f))) {
    const e = EYES[f.slice(2, -4)]; assert.ok(e, f);
    const [r, x0, x1, top, bot] = e;
    assert.ok(r > 0.012 && r < 0.022 && x1 - x0 > 0.015 && x1 - x0 < 0.035 && top - bot > 0.005 && top - bot < 0.016, `${f} ${e}`);
  }
  assert.ok(has('ext/cast/eye.webp'));
});

test('groomed leads have whole locks that sit on the head', async () => {
  const { GROOMS, HAIR_BUDGET, ribbons } = await import('../../games/cryptonomicon/js/gfx/cast/hair.js');
  assert.ok(has('ext/cast/strands.webp'));
  assert.equal(HAIR_BUDGET[0].share, 0);
  for (const n of GROOMS) {
    const pk = pack(`ext/cast/hair_${n}.bin`), h = head(n);
    const G = { m: pk.meta, P: Float32Array.from(pk.i16(pk.meta.p), v => v / 32767 * 2), N: Float32Array.from(pk.i8(pk.meta.n), v => v / 127), M: pk.u8(pk.meta.m) };
    const locks = G.m.groups.reduce((s, [c]) => s + c, 0), pts = G.m.groups.reduce((s, [c, k]) => s + c * k, 0);
    assert.equal(G.M.length, locks * 5, n); assert.equal(G.P.length, pts * 3, n);
    for (let i = 0; i < G.P.length; i += 3) assert.ok(Math.hypot(G.P[i], G.P[i + 1] - h.m.eye[1], G.P[i + 2] - h.m.eye[2]) < 0.6, n);
    if (n === 'avi') {
      const J = new Float32Array(78); J.set(h.m.at, 15);
      const f = { head: h, J, eye: h.m.eye }, all = ribbons(G, f, 1), some = ribbons(G, f, 0.35), hat = ribbons(G, f, 1, true);
      assert.ok(some.index.count < all.index.count && hat.index.count < all.index.count);
    }
  }
});

test('every mood in the script has body language', async () => {
  const M = await import('../../games/cryptonomicon/js/gfx/cast/acting.js');
  const { CHAPTERS } = await import('../../games/cryptonomicon/core/story.js');
  const { packCues } = await import('../../games/cryptonomicon/core/voice.js');
  const pk = pack('ext/cast/act.bin'), C = M.readActs(pk);
  assert.deepEqual(pk.meta.bones, pack('anim.bin').meta.bones);
  for (const ch of CHAPTERS) for (const c of packCues(ch.id)) if (c.kind === 'line') assert.ok(M.MANNER[c.mood], `${c.mood} in ${ch.id}`);
  const names = [...Object.values(M.SAY).flat(), ...Object.values(M.HEAR).flat(), ...M.STAND, ...M.FIDGET, 'laugh', 'laugh2', 'shrug', 'nod', 'nod2', 'deny', 'deny2',
    ...Object.values(M.POSTURE).flatMap(p => [...p.rest, ...p.say, p.think, p.fret])];
  for (const n of names) for (const f of [0, 1]) assert.ok(M.clipFor(n, f, C), n);
  for (const [n, c] of Object.entries(C)) {
    assert.ok(c.n > 1 && (c.o + c.n) * 104 <= c.Q.length, n);
    for (const t of c.at || []) assert.ok(t >= 0 && t <= c.d, n);
    const y = c.H[c.o * 3 + 1]; assert.ok(c.seat ? y < 0.8 : y > 0.85 && y < 1.1, `${n} ${y}`);
  }
  const kit = { sample: (c, t, o) => { o.q.fill(c.o); }, copy: (d, s) => { d.q.set(s.q); }, blend: () => {} };
  const a = { name: 'Avi', look: {}, def: {}, line: null, heard: null }, act = new M.Acting(a, kit, C), out = { q: new Float32Array(104), h: new Float32Array(3) };
  act.update(0.1, out); assert.ok(M.STAND.includes(act.name));
  a.line = { mood: 'angry', cue: { text: 'Get out.' } }; act.set('say'); act.update(0.1, out);
  assert.ok(M.SAY.angry.includes(act.name));
  a.line = null; act.set('hear'); act.update(0.1, out); assert.ok(M.SAY.angry.includes(act.name), 'holds through a short gap');
  for (let i = 0; i < 20; i++) act.update(0.1, out);
  assert.equal(act.mode, 'hear');
  a.line = { mood: 'calm', gesture: 'shrug' }; act.set('say'); act.update(0.1, out); assert.equal(act.name, 'shrug');
  for (let i = 0; i < 30; i++) act.update(0.1, out);
  assert.ok(M.SAY.calm.includes(act.name), 'carries on after a shrug');
  act.sit('table'); for (let i = 0; i < 200; i++) { act.update(0.1, out); assert.ok(act.cur.seat, act.name); }
});
