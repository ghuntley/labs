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

test('conversations use the furniture a set provides', async () => {
  const THREE = await import('../../games/cryptonomicon/js/gfx/three.js');
  const { measure, survey, tableAt } = await import('../../games/cryptonomicon/js/gfx/cast/furniture.js');
  const M = await import('../../games/cryptonomicon/js/gfx/cast/staging.js');
  const { Nav } = await import('../../games/cryptonomicon/core/nav.js');
  const { CHAPTERS, POV } = await import('../../games/cryptonomicon/core/story.js');
  const geo = parts => {
    const P = [], I = [];
    for (const [w, h, d, x, y, z] of parts) { const g = new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), o = P.length / 3; P.push(...g.attributes.position.array); I.push(...[...g.index.array].map(i => i + o)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeBoundingBox(); return g;
  };
  const lib = new Map([['chair', { name: 'chair', g: geo([[0.45, 0.05, 0.45, 0, 0.4, 0], [0.45, 0.5, 0.05, 0, 0.45, 0.2]]) }], ['table', { name: 'table', g: geo([[1.6, 0.05, 0.9, 0, 0.7, 0]]) }]]);
  const c = measure('chair', lib.get('chair').g.attributes.position.array, lib.get('chair').g.index.array);
  assert.ok(Math.abs(c.h - 0.45) < 0.01); assert.equal(c.yaw, Math.PI, 'faces away from the backrest');
  const item = (name, x, z, ry) => ({ name, x, y: 0, z, ry, s: 1, size: [1, 1, 1] });
  const S = { name: 'study', v: { kind: 'meet' }, indoor: true, bounds: { x0: -6, x1: 6, z0: -6, z1: 6 }, spawn: { x: 0, z: 5 }, height: () => 0,
    cols: [{ x: 0, z: 0, hw: 0.8, hd: 0.45, c: 1, s: 0, low: true }], b: { items: [item('table', 0, 0, 0), item('chair', 0, 1, 0), item('chair', 0, -1, Math.PI)] } };
  S.nav = new Nav(S);
  const F = survey(S, lib);
  assert.equal(F.seats.length, 2); assert.ok(F.seats.every(q => q.table && M.posture(q) === 'table'));
  const ch = CHAPTERS[84], sc = ch.scenes[0], hero = POV[ch.pov].name;
  const plans = M.plan(S, F, sc, sc.stations.map((_, i) => ({ x: 3, z: 3 - i * 3 })), { hero, era: 90, theme: 'home' });
  assert.equal(plans[0].kind, 'seats'); assert.ok(plans[0].me.z > 0, 'the visitor sits nearer the door');
  for (const p of plans) assert.ok(S.nav.reach[S.nav.idx(p.x, p.z)]);
  const marks = M.huddle(S, { x: -3, z: 3 }, { x: -3, z: 1.3 }, 3);
  assert.equal(marks.length, 3);
  for (const m of marks) { assert.ok(Math.hypot(m.x + 3, m.z - 3) > 0.9); assert.ok(S.nav.reach[S.nav.idx(m.x, m.z)]); }
  assert.ok(M.clearSpot(tableAt(0, 0, 0, 0.8, 0.4, 0.8, { on: [] }), { x: 0, z: 1 }));
  // no parlour furniture in the wild
  for (const mode of ['cipher', 'haven', 'task', 'field', 'hunt', 'tunnel', 'drive']) for (const theme of ['wild', 'street', 'quay', 'shore']) {
    const k = M.kitFor({ name: 'forest', v: {}, indoor: false }, { mode, kind: 'x' }, 40, theme);
    assert.ok(!k || !k.pieces.some(p => /table|desk/.test(p[0])), `${mode} ${theme}`);
  }
});

test('walkers ease off, arrive, and match their gait to their speed', async () => {
  const G = await import('../../games/cryptonomicon/js/gfx/cast/gait.js');
  const { readActs } = await import('../../games/cryptonomicon/js/gfx/cast/acting.js');
  const { CROWD_BUDGET, crowdSize, typesOf } = await import('../../games/cryptonomicon/js/gfx/cast/crowd.js');
  const { TYPES } = await import('../../games/cryptonomicon/core/cast.js');
  const C = readActs(pack('ext/cast/act.bin')), jog = { v: 3.4 };
  for (const f of [0, 1]) {
    const l = G.gaits(C, f); assert.ok(l.length >= 3);
    for (let v = 0; v < 3.4; v += 0.05) { const [a, b, k] = G.pickGait(l, jog, v); assert.ok(a && b && k >= 0 && k <= 1 && a.v <= b.v); }
    for (const n of ['note', 'glass', 'drink', 'bench']) assert.ok(C[n + (f ? 'F' : '')], n);
  }
  const a = { x: 0, y: 0, z: 0, yaw: 0, goto: [{ x: 0, z: 4 }, { x: 3, z: 4 }] };
  G.stride(a, 0.05, 1.4, () => 0); assert.ok(a.speed > 0 && a.speed < 0.5, 'sets off gently');
  let done = false, top = 0; for (let i = 0; i < 600 && !done; i++) { done = G.stride(a, 1 / 30, 1.4, () => 0); top = Math.max(top, a.speed); }
  assert.ok(done && !a.goto && a.speed === 0 && top <= 1.4 + 1e-9 && Math.hypot(a.x - 3, a.z - 4) < 0.1);
  assert.equal(G.footing({ height: () => 0, floorAt: () => 0.15 }, 0, 0), 0.15);
  assert.equal(G.footing({ height: () => 0, floorAt: () => 2 }, 0, 0), 0);
  const S = { name: 'shanghai', v: {}, era: 40, extras: ['porter'] };
  assert.ok(crowdSize(S, 'low') <= CROWD_BUDGET.low.n && crowdSize(S, 'high') > crowdSize(S, 'low'));
  assert.equal(crowdSize({ name: 'study', v: {}, extras: [] }, 'high'), 0);
  for (const name of ['shanghai', 'london', 'manila', 'modern', 'intramuros', 'docks', 'bar', 'hall', 'plane']) for (const era of [40, 90])
    for (const t of typesOf({ name, v: { kind: name === 'plane' ? 'air' : '' }, era, extras: [] })) assert.ok(TYPES[t], t);
});
