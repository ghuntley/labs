// One-frame drawing for games that redraw markers, glows and beams every frame.
// Call these every frame, before fx.update (or engine.update). Each call lasts one frame.
import { sprite, card, billboard, arr, mul } from './draw.js';
import { RSTYLE } from './batches.js';
import { makeBolt, drawBolt } from './behave.js';
import { drawArea } from './recipes/gameplay.js';
import { vec, rgb } from './util.js';
import * as THREE from '../three.js';

const P = v => arr(vec(v));

export function immediate(fx) {
  let q = [], cur = [];
  const push = f => { if (q.length < 2000) q.push(f); return api; };
  const api = {
    // glow(pos, radius, color, { intensity, opacity, sprite, normal })
    glow(pos, size = 0.5, color, o = {}) { const p = P(pos), c = rgb(color), n = o.normal && P(o.normal); return push(() => sprite(fx, o.sprite || 'glow', p, size, c, o.opacity ?? 1, { gain: o.intensity ?? 2, hot: o.hot ?? 0.5, normal: n, rot: o.rot, add: o.additive ?? 1 })); },
    sprite(name, pos, size, color, o = {}) { return api.glow(pos, size, color, { ...o, sprite: name }); },
    // ring(pos, radius, color, { normal, width, fill, intensity, opacity, facing, soft }). width is a share of the radius.
    ring(pos, radius = 1, color, o = {}) {
      const p = P(pos), c = mul(rgb(color), o.intensity ?? 1.5), n = P(o.normal || [0, 1, 0]), a = o.opacity ?? 1, soft = o.soft || o.noise;
      const w = o.width ?? (soft ? 0.06 : 0.05), r = radius * (soft ? 1.11 : 1.25), A = [0, o.noise ?? 0, o.fill ?? 0, soft ? 0 : 1];
      if (!o.normal && !o.facing) p[1] += 0.03;
      return push(() => (o.facing ? billboard(fx, 'ring', p, r, c, a, 0, w, A) : card(fx, 'ring', p, n, r, r, c, a, 0, w, A, undefined, o.normal ? fx.quads : fx.decals)));
    },
    // line(a, b, color, { width, intensity, opacity, style })
    line(a, b, color, o = {}) {
      const A = P(a), B = P(b), c = rgb(color), st = RSTYLE[o.style || 'line'] ?? 8, k = st === 1 ? 4 : st === 8 ? 3.5 : 1;
      return push(() => fx.ribbons.seg(...A, ...B, { width: (o.width ?? 0.05) * k, color: c, gain: o.intensity ?? (st === 8 ? 1.5 : 2), alpha: o.opacity ?? 1, style: st, uScale: 1, minPx: st === 1 ? 4 : st === 8 ? 6 : 1.5 }));
    },
    beam(a, b, color, o = {}) { return api.line(a, b, color, { width: 0.3, intensity: 0.6, ...o, style: 'beam' }); },
    path(points, color, o = {}) {
      const F = new Float32Array(points.length * 3); points.forEach((p, i) => F.set(P(p), i * 3)); const c = rgb(color);
      const st = RSTYLE[o.style || 'line'] ?? 8;
      return push(() => fx.ribbons.strip(F, points.length, { width: (o.width ?? 0.05) * (st === 8 ? 3.5 : 1), color: c, gain: o.intensity ?? (st === 8 ? 1.5 : 2), alpha: o.opacity ?? 1, style: st, uScale: 1, minPx: st === 8 ? 6 : 1.5 }));
    },
    bolt(a, b, color = [0.5, 0.65, 1], o = {}) {
      const A = P(a), B = P(b), c = rgb(color), seed = (o.seed ?? 0) + Math.floor(fx.time * (o.flicker ?? 15));
      return push(() => drawBolt(fx, makeBolt(seed, A, B, { depth: 5, jag: o.jag ?? 0.12, branches: o.branches ?? 2 }), { width: o.width ?? 0.3, color: c, gain: o.intensity ?? 1.2, alpha: o.opacity ?? 1, taper: 0 }));
    },
    // area({ pos, shape, radius, inner, length, width, angle, dir, progress, color, style })
    area(o) {
      const e = { o: { ...o }, recipe: { style: 'danger' }, pos: vec(o.pos), radius: o.radius ?? 2, color: o.color != null ? rgb(o.color) : null, intensity: o.intensity ?? 1, age: fx.time, target: o.to, to: o.to ? vec(o.to) : new THREE.Vector3() };
      return push(() => drawArea(e, fx, o.progress ?? 0, o.opacity ?? 1));
    },
    orb(pos, size = 0.5, color, o = {}) { const p = P(pos), c = mul(rgb(color), o.intensity ?? 1.5); return push(() => billboard(fx, 'orb', p, size * 2, c, o.opacity ?? 1, fx.time + (o.seed || 0), 1, [o.seed || 0, 0.6, 0.4])); },
    _next() { cur = q; q = []; },
    _flush() { for (const f of cur) f(); },
    _clear() { q = []; cur = []; },
  };
  return api;
}
