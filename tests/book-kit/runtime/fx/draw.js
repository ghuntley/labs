// Immediate drawing helpers for effect behaviours.
import { QKIND } from './batches.js';
import { FACE } from './particles.js';

export const P3 = (x, y, z) => [x, y, z];
export const arr = v => [v.x, v.y, v.z];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a); return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0]; };
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// Two axes spanning the plane with normal n. For horizontal n the second axis points up.
export function plane(n) {
  const r = Math.abs(n[1]) > 0.99 ? [1, 0, 0] : norm(cross([0, 1, 0], n));
  return [r, cross(n, r)];
}

// One sprite for this frame.
export function sprite(fx, name, p, size, color, a = 1, o = {}) {
  const s = fx.parts.imm(); if (!s) return null;
  s.book = fx.book(name); s.x = p[0]; s.y = p[1]; s.z = p[2]; s.s0 = s.s1 = size;
  s.r = color[0]; s.g = color[1]; s.b = color[2]; s.a = a; s.gain = o.gain ?? 1; s.extra = o.hot ?? 0.5; s.add = o.add ?? 1;
  s.rot = o.rot || 0; s.aspect = o.aspect || 1; s.bias = o.bias || 0; s.soft = o.soft ?? -1; s.lit = o.lit ? 1 : 0; s.near = o.near ?? 1; s.minPx = o.minPx ?? 1;
  if (o.light) s.light = o.light;
  if (o.normal) { s.face = FACE.flat; [s.ax, s.ay, s.az] = o.normal; }
  if (o.axis) { s.face = FACE.axis; [s.ax, s.ay, s.az] = o.axis; s.len = o.len || 0; }
  if (o.age != null) { s.age = o.age; s.phase = o.phase || 0; s.ramp = o.ramp ?? 7; s.heat = o.heat ?? 1; s.cover = o.cover ?? -1; s.life = 1e9; s.hold = true; }
  return s;
}

// Procedural quad facing the camera.
export function billboard(fx, kind, p, size, color, a = 1, p0 = 0, p1 = 0, q, r, list = fx.quads) {
  const c = fx.cam, g = list === fx.distorts ? 1 : fx.light.emit;
  return list.push(QKIND[kind], p, mul(c.right, size), mul(c.up, size), mul(color, g), a, p0, p1, q, r);
}
// Procedural quad lying in the plane with normal n.
export function card(fx, kind, p, n, w, h, color, a = 1, p0 = 0, p1 = 0, q, r, list = fx.quads, fwd) {
  let [R, U] = plane(n);
  if (fwd) { U = norm(add(fwd, n, -dot(fwd, n))); R = cross(U, n); }
  const g = list === fx.distorts ? 1 : fx.light.emit;
  return list.push(QKIND[kind], p, mul(R, w), mul(U, h), mul(color, g), a, p0, p1, q, r);
}
// Quad running from a to b, turned about that axis to face the camera.
export function axial(fx, kind, a, b, w, color, alpha = 1, p0 = 0, p1 = 0, q, r, list = fx.quads) {
  const mid = mix3(a, b, 0.5), ax = sub(b, a), toC = sub(fx.cam.pos, mid);
  let side = cross(ax, toC); side = len(side) < 1e-6 ? fx.cam.right : norm(side);
  const g = list === fx.distorts ? 1 : fx.light.emit;
  return list.push(QKIND[kind], mid, mul(side, w), mul(ax, 0.5), mul(color, g), alpha, p0, p1, q, r);
}
export function distort(fx, kind, p, size, strength, p1 = 0, q, r) {
  const k = strength * (fx.engine.comfort?.motion ?? 1);
  if (k > 0.001 && fx.distorts.max > 0) billboard(fx, kind, p, size, [1, 1, 1], k, strength, p1, q, r, fx.distorts);
}
