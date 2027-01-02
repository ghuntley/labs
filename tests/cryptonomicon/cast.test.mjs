import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import * as THREE from '../../games/cryptonomicon/js/gfx/three.js';
import { parsePack } from '../../games/cryptonomicon/js/gfx/assets.js';
import { decode, graft, subdivide } from '../../games/cryptonomicon/js/gfx/cast/body.js';
import { LIPS, MOODS, Face, performance } from '../../games/cryptonomicon/js/gfx/cast/face.js';
import { CHAPTERS } from '../../games/cryptonomicon/core/story.js';
import { packCues } from '../../games/cryptonomicon/core/voice.js';
import { lookFor, heroLook, extraLook } from '../../games/cryptonomicon/core/cast.js';

const dir = new URL('../../games/cryptonomicon/assets/', import.meta.url);
const pack = f => { const b = inflateSync(readFileSync(new URL(f, dir))); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const names = readdirSync(new URL('cast/', dir)).filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4));
const cache = new Map(), get = n => { if (!cache.has(n)) cache.set(n, decode(pack(`cast/${n}.bin`))); return cache.get(n); };
const cues = ['barks', ...CHAPTERS.map(c => c.id)].flatMap(k => packCues(k).filter(c => c.who !== 'narr' && !c.via).map(c => [k, c]));

test('every head has eyes, a mouth and facial shapes, and every body a default head', () => {
  for (const n of names) {
    const d = get(n);
    assert.ok(d.I.every(i => i < d.n), n);
    if (!n.startsWith('h_')) { assert.ok(names.includes('h_' + d.m.head), n); assert.ok(d.m.seam.length > 8, n); assert.ok(d.J.every(j => j < 26)); continue; }
    assert.ok(d.C.includes(1) && d.C.includes(2), n); assert.ok(d.nm > 300, n); assert.equal(d.D.length, d.K * d.nm * 3);
    assert.ok(d.J.every(j => j < 28)); assert.ok(d.m.seam.length > 24, n);
  }
});

test('a borrowed head meets the body at the neck', () => {
  for (const [b, h] of [['marine', 'goto'], ['suit', 'avi'], ['glory', 'glory'], ['khaki', 'lawrence'], ['woman', 'aunt']]) {
    const B = get(b), H = graft(B, get('h_' + h));
    let worst = 0;
    for (let i = 0; i < H.n; i++) {
      if (H.S[i * 2] < 255) continue;
      let best = 9; for (const v of B.m.seam) best = Math.min(best, Math.hypot(H.P[i * 3] - B.P[v * 3], H.P[i * 3 + 1] - B.P[v * 3 + 1], H.P[i * 3 + 2] - B.P[v * 3 + 2]));
      worst = Math.max(worst, best);
    }
    assert.ok(worst < 0.04, `${b}+${h}: ${worst}`);
    for (let i = 0; i < H.n; i++) assert.ok(Math.abs(H.W[i * 4] + H.W[i * 4 + 1] + H.W[i * 4 + 2] + H.W[i * 4 + 3] - 1) < 0.02);
  }
});

test('subdivision keeps facial shapes attached', () => {
  const H = graft(get('marine'), get('h_bobby')), S = subdivide(H, H.m.opaque);
  assert.ok(S.n > H.n * 2 && S.nm > H.nm); assert.ok(S.I.every(i => i < S.n)); assert.ok(S.P.every(Number.isFinite));
  assert.equal(S.D.length, S.K * S.nm * 3);
});

test('leads keep one face through costume changes and crowds vary', () => {
  const faces = new Set(CHAPTERS.filter(c => c.pov === 'lawrence').map(c => lookFor('Lawrence Waterhouse', 40, c.id).head));
  assert.equal(faces.size, 1);
  const leads = ['randy', 'shaftoe', 'lawrence', 'goto', 'comstock', 'bischoff'].map(p => heroLook(p, 20).head).concat(['Avi', 'Amy Shaftoe', 'Doug Shaftoe', 'Alan Turing', 'Enoch Root', 'Rudy von Hacklheber'].map(n => lookFor(n).head));
  assert.equal(new Set(leads).size, leads.length);
  assert.equal(new Set([0, 1, 2, 3].map(i => extraLook('marine', i, 40).head)).size, 4);
});

test('every line spoken on screen has lip movement and an expression', () => {
  const pk = pack('lips.bin'); LIPS.meta = pk.meta; LIPS.d = pk.u8(pk.meta.d);
  for (const [k, c] of cues) {
    assert.ok(MOODS[c.mood], c.mood);
    const p = performance(k, c); assert.ok(p.track?.length > 5, `${k}:${c.id}`);
    assert.ok(p.track.some(b => b >> 4), `${k}:${c.id} never opens`);
  }
});

test('a face follows its line and settles afterwards', () => {
  const u = { uMorph: { value: Array.from({ length: 8 }, () => new THREE.Vector2()) }, uNM: { value: 0 } };
  const a = { look: {}, t: 0, state: 'move' }, f = new Face(a, u, get('h_bobby').m.sh);
  const [k, c] = cues.find(([, c]) => c.mood === 'angry'); let t = 0;
  a.line = performance(k, c, () => t); let peak = 0;
  for (; t < 1.5; t += 1 / 60) { f.update(1 / 60); peak = Math.max(peak, f.w.aa + f.w.ee + f.w.oh + f.w.oo); }
  assert.ok(peak > 0.3 && f.w.browDown > 0.5 && u.uNM.value > 0);
  t = -1; for (let i = 0; i < 600; i++) f.update(1 / 60);
  assert.equal(a.line, null); assert.ok(f.w.aa < 0.01 && f.w.browDown < 0.05);
  a.heard = performance(...cues.find(([, c]) => c.mood === 'joy')); f.update(0.1); assert.equal(f.mood, 'warm');
});
