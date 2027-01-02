import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from '../../games/skyspine/vendor/three.module.min.js';
import { measure, FAR } from '../../games/stormlight/core/relief.js';
import { DRESS, DECAL, DECAL_LOOK, CLUTTER_H, dressPlan, bakeField } from '../../games/stormlight/core/dress.js';
import { makeLayout, ENVS, ENV_IDS } from '../../games/stormlight/core/layout.js';
import { parsePack } from '../../games/stormlight/js/assets.js';
import { bevelBox, DEPTH } from '../../games/stormlight/js/models.js';
import { CLUTTER_KINDS } from '../../games/stormlight/js/dress.js';
import { QUALITY, TIERS } from '../../games/stormlight/js/gfx.js';
import { Pace, lowerTier } from '../../games/stormlight/core/pace.js';
import { T } from '../../games/stormlight/core/tuning.js';

const of = g => measure(g.attributes.position.array, g.attributes.normal.array, g.index ? g.index.array : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i));
const at4 = (a, i) => Array.from(a.slice(i * 4, i * 4 + 4));

test('box faces know how far their edges are, however the box is turned', () => {
  for (const ry of [0, 0.6]) for (const bev of [0, 0.05]) {
    const G = bevelBox(2, 1, 3, bev), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(G.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.nor, 3)); g.setIndex(G.idx); g.rotateY(ry); g.translate(5, 2, -3);
    const r = of(g);
    for (let i = 0; i < r.src.length; i++) {
      const [a, b, c, d] = at4(r.edge, i), ext = [a + c, b + d].sort((x, y) => x - y).map(v => Math.round(v * 100) / 100);
      assert.ok(['1,2', '1,3', '2,3'].includes(ext.join()), `extent ${ext}`);
      assert.ok(Math.abs(r.form[i * 4 + 2] - 0.25) < 1e-3);
    }
  }
});

test('bevelled boxes are closed and face outward', () => {
  const G = bevelBox(1, 2, 3, 0.1), P = i => new THREE.Vector3().fromArray(G.pos, i * 3), edges = new Map(), k = v => v.toArray().map(x => x.toFixed(4)).join();
  for (let t = 0; t < G.idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(j => P(G.idx[t + j])), n = b.clone().sub(a).cross(c.clone().sub(a));
    assert.ok(n.dot(a.clone().add(b).add(c)) > 0);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const e = [k(p), k(q)].sort().join('|'); edges.set(e, (edges.get(e) || 0) + 1); }
  }
  for (const n of edges.values()) assert.equal(n, 2);
});

test('round solids carry their curvature and open sheets are never cut', () => {
  const r = of(new THREE.CylinderGeometry(0.5, 0.5, 4, 24));
  const side = [...r.src.keys()].filter(i => r.form[i * 4] > 0.5);
  assert.ok(side.length >= 24);
  for (const i of side) { assert.ok(Math.abs(r.form[i * 4] - 2) < 0.3, `curvature ${r.form[i * 4]}`); assert.ok(r.form[i * 4 + 1] < 0.2); }
  const s = of(new THREE.SphereGeometry(1, 24, 16)); let sum = 0; for (let i = 0; i < s.src.length; i++) sum += s.form[i * 4];
  assert.ok(Math.abs(sum / s.src.length - 1) < 0.3);
  const sheet = of(new THREE.PlaneGeometry(4, 4, 4, 4));
  for (let i = 0; i < sheet.src.length; i++) { assert.ok(sheet.form[i * 4 + 2] < 0); assert.deepEqual(at4(sheet.edge, i), [FAR, FAR, FAR, FAR]); }
});

test('every model measures to finite relief', async () => {
  const b = readFileSync(new URL('../../games/stormlight/assets/props.slk', import.meta.url));
  const P = await parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), V = P.v;
  for (const [name, [v0, nv, i0, ni, lx, ly, lz, ex, ey, ez]] of Object.entries(P.models)) {
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) { const s = v0 + i; pos.set([lx + (V.pos[s * 3] / 65535) * ex, ly + (V.pos[s * 3 + 1] / 65535) * ey, lz + (V.pos[s * 3 + 2] / 65535) * ez], i * 3); for (let c = 0; c < 3; c++) nor[i * 3 + c] = V.nrm[s * 3 + c] / 127; }
    const r = measure(pos, nor, V.idx.subarray(i0, i0 + ni), { group: i => V.mat[v0 + i], ground: 0 });
    assert.equal(r.idx.length, ni);
    for (const a of [r.uv, r.edge, r.form]) assert.ok(a.every(Number.isFinite), name);
  }
});

test('every carved surface has a height map', () => {
  for (const k of Object.keys(DEPTH)) for (const s of ['', '_n', '_h']) assert.ok(existsSync(new URL(`../../games/stormlight/assets/tex/${k}${s}.webp`, import.meta.url)), k + s);
});

test('dressing is repeatable, scales with quality and keeps the start clear', () => {
  for (const k of Object.keys(DECAL)) assert.ok(DECAL_LOOK[k]);
  assert.deepEqual(Object.keys(CLUTTER_H).sort(), [...CLUTTER_KINDS].sort());
  for (const env of ENV_IDS) {
    assert.ok(DRESS[env], env); const E = ENVS[env];
    for (const k of DRESS[env].flat) assert.ok(CLUTTER_H[k] <= 0.15, `${k} is too tall for open floor`);
    for (const seed of [0, 1, 2]) {
      const L = makeLayout(env, seed), room = !E.out && !E.round ? { X: L.hx + 1.5, Z: L.hz + 1.5, h: 6 } : null;
      const a = dressPlan(L, 1, room), lo = dressPlan(L, 0.3, room);
      assert.deepEqual(a, dressPlan(L, 1, room));
      assert.ok(lo.floor.length <= a.floor.length && lo.wall.length <= a.wall.length);
      if (env !== 'sky') assert.ok(a.floor.length > 0 && a.clutter.length > 0, env);
      for (const c of a.clutter) {
        assert.ok(CLUTTER_H[c.kind] !== undefined);
        assert.ok(Math.hypot(c.x - L.start.x, c.z - L.start.z) > 1.4);
        if (room) assert.ok(Math.abs(c.x) < room.X && Math.abs(c.z) < room.Z);
      }
      for (const w of a.wall) assert.ok(w.y > 0 && w.y < room.h);
    }
  }
});

test('the baked field shades around footprints and spreads light', () => {
  const N = 64, d = bakeField(32, N, [{ x: 4, z: 0, hx: 1, hz: 1 }], [{ x: -8, z: 0, r: 4, c: [1, 0.5, 0] }]);
  const px = (x, z) => { const i = (Math.floor((z / 32 + 0.5) * N) * N + Math.floor((x / 32 + 0.5) * N)) * 4; return Array.from(d.slice(i, i + 4)); };
  assert.ok(px(4, 0)[3] > 100); assert.equal(px(10, 10)[3], 0);
  assert.ok(px(-8, 0)[0] > px(-8, 0)[1] && px(-8, 0)[0] > px(-5, 0)[0]); assert.equal(px(8, 8)[0], 0);
});

test('cost rises with each tier and play stays in focus', () => {
  for (const k of ['detail', 'pom', 'pomRange', 'pomShadow', 'contact', 'gi', 'vol', 'dof', 'clutter']) for (let i = 1; i < TIERS.length; i++) assert.ok(QUALITY[TIERS[i]][k] >= QUALITY[TIERS[i - 1]][k], k);
  assert.ok(T.dofPlay < T.dofTalk && T.dofPlayRangeM > 20);
});

test('slow frames lower resolution and then the tier, and a capped display is left alone', () => {
  const run = (fps, sec, tier = 'high') => {
    const P = new Pace(); let scale = 1;
    for (let t = 0; t < sec; t += 1 / fps) { const r = P.feed(1 / fps, scale); if (r) { scale = r.scale; if (r.lower) tier = lowerTier(TIERS, tier); } }
    return { scale, tier };
  };
  assert.deepEqual(run(60, 60), { scale: 1, tier: 'high' });
  const saver = run(30, 120); assert.equal(saver.tier, 'high'); assert.ok(saver.scale > 0.95);
  const slow = run(28, 60); assert.equal(slow.tier, 'high'); assert.ok(slow.scale < 0.61);
  assert.equal(run(15, 25).tier, 'medium'); assert.equal(run(15, 200).tier, 'low');
  assert.equal(new Pace().feed(5, 1), null);
});
