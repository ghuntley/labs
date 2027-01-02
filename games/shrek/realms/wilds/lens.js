// Cameras and contact for the wilds scenes. Pure simulation.
import * as S from '../swamp/kit/index.js';
import { viewFov } from '../../engine/layout.js';
import { followAngle } from '../../engine/math.js';
const { clamp, mix, mix3, flat, dist, heading, offset, along, sub, unit, follow3, angle } = S;

export const LENS = { fov: 40, rate: 5, lookRate: 9, closeInMaxSec: 3, touchSec: 0.35, vertigoSec: 2.4 };

// How much further back a lens must stand on a narrow screen to keep `w` metres of width in view.
export const widen = (g, fov = LENS.fov) => { const a = g.aspect || 1.78; return a >= 1.3 ? 1 : clamp((1.5 * Math.tan(fov / 114.6)) / (a * Math.tan(viewFov(fov, a) / 114.6)), 1, 2.2); };
export const tall = g => (g.aspect || 1.78) < 1;

// A hand-placed shot. On narrow screens it backs off along its own axis unless `pin`.
// take(g, from, at, fov, { to, at2, fov2, dur, push, on, blend, ease })
export function take(g, from, at, fov = LENS.fov, o = {}) {
  const { to, at2, fov2, push, pin, wide, ...rest } = o;
  at = g.cam.point(at); from = g.pos(from);
  const k = pin ? 1 : mix(1, widen(g, fov), wide ?? 0.6);
  const back = (f, a) => (k === 1 ? f : S.safeCam(g, a, along(a, sub(f, a), k)));
  const f0 = back(from, at), a1 = at2 ? g.cam.point(at2) : at;
  const f1 = to ? back(g.pos(to), a1) : push ? mix3(f0, at, push) : f0;
  const moving = to || at2 || fov2 || push;
  return g.cam.shot({ from: f0, at, fov, blur: 0.25, ...(moving ? { to: { from: f1, at: a1, fov: fov2 }, dur: o.dur || 4 } : {}), ...rest });
}
// The same, in the frame of a place: offsets are [right, up, fwd] from `at` facing `yaw`.
export function takeAt(g, at, from, look, fov, o = {}) {
  const s = g.spot(at), yaw = o.yaw ?? s.yaw ?? 0, W = v => offset(s.pos, yaw, ...v);
  const { yaw: _, ...rest } = o;
  return take(g, W(from), W(look), fov, { ...rest, ...(o.to ? { to: W(o.to) } : {}), ...(o.at2 ? { at2: W(o.at2) } : {}) });
}

// A close or medium single from a chosen side. ang: radians off the way the actor faces. size: share of frame height the head fills.
export function single(g, a, o = {}) {
  a = g.actor(a); if (g.cine) S.settleTurns(g, [a]);
  const fov = o.fov ?? 36, hs = a.headSize, size = o.size ?? 0.3, d = o.d ?? hs / (size * 2 * Math.tan(fov / 114.6));
  const yaw = (o.abs ?? S.facingOf(a)) + (o.ang ?? 0.5), e = a.eye;
  const at = offset(e, yaw, (o.shift || 0) * hs, -(o.drop ?? (0.5 / size - 0.6) * 0.55) * hs, 0);
  let from = offset(at, yaw, 0, (o.up ?? 0) * d, d);
  if (!o.pin) from = S.vantage(g, a, at, yaw, d, (o.up ?? 0) * d, fov);
  return g.cam.shot({ from, at, fov, on: a, blur: o.blur ?? 0.4, blend: o.blend, ...(o.push ? { to: { from: mix3(from, at, o.push) }, dur: o.dur || 4 } : {}) });
}
// Two or more in one frame, from world yaw or from the side of the line between the first two.
export function group(g, list, o = {}) {
  const A = list.map(a => (a?.eye || typeof a === 'string' ? g.actor(a) : a)).filter(Boolean);
  if (g.cine) S.settleTurns(g, A.filter(a => a.eye));
  const P = A.map(a => g.pos(a));
  const yaw = o.yaw ?? (A.length > 1 ? heading(P[0], P[1]) + (o.side ?? 1) * (o.ang ?? 1.25) : S.facingOf(A[0]) + 0.5);
  return g.cam.cover(A, { yaw, fov: o.fov ?? LENS.fov, zoom: o.zoom ?? 1, lift: o.lift ?? 0.08, body: o.body ?? 3, blend: o.blend, dur: o.dur, push: o.push, blur: o.blur ?? 0.3, ...(o.pin ? { tries: [0] } : {}), ...(o.r ? { r: o.r } : {}) });
}

// A camera that travels with its subjects. fn(dt) -> { pos, look, fov, roll }.
export function rig(g, fn, o = {}) {
  let init = false;
  return g.cam.drive((c, dt, rdt) => {
    const v = fn(rdt || 0), k = o.pin ? 1 : mix(1, widen(g, v.fov || LENS.fov), o.wide ?? 0.5);
    let pos = k === 1 ? v.pos : along(v.look, sub(v.pos, v.look), k);
    if (o.safe !== false) pos = S.safeCam(g, v.look, pos);
    const jump = !init || !rdt || v.cut;
    c.pos = jump ? pos : follow3(c.pos, pos, o.rate ?? LENS.rate, rdt); c.look = jump ? v.look : follow3(c.look, v.look, o.lookRate ?? LENS.lookRate, rdt);
    c.fov = v.fov || o.fov || 44; c.roll = v.roll || 0; init = true;
    if (v.cut && rdt) g.cam.cut(0);
  }, { blend: o.blend ?? 0.4, blur: o.blur ?? 0.15 });
}
// Ride with one or two actors from a fixed bearing. { yaw | rel, d, up, look, fov, lead }
export function ride(g, who, o = {}) {
  const A = [].concat(who).map(a => g.actor(a)); let yaw = null;
  return rig(g, dt => {
    const m = A.reduce((s, a) => s.map((v, i) => v + a.pos[i] / A.length), [0, 0, 0]);
    const gap = A.length > 1 ? flat(A[0].pos, A[1].pos) : 0, h = Math.max(...A.map(a => a.h));
    const want = o.yaw ?? A[0].yaw + (o.rel ?? 0.6); yaw = yaw === null || !dt ? want : followAngle(yaw, want, o.turn ?? 3, dt);
    const d = (o.d ?? h * 1.9) + gap * (o.spread ?? 0.6), y = o.look ?? h * 0.68;
    const look = offset([m[0], m[1] + y, m[2]], o.yawLead ?? A[0].yaw, 0, 0, o.lead || 0);
    return { pos: offset(look, yaw, 0, o.up ?? h * 0.15, d), look, fov: o.fov ?? 42 };
  }, o);
}

// The ground falls away: the lens pulls back while it zooms in.
export function vertigo(g, from, at, o = {}) {
  const dir = unit(sub(from, at)), d0 = dist(from, at), d1 = d0 * (o.k ?? 1.8), f0 = o.fov ?? 70, f1 = 2 * Math.atan(Math.tan(f0 / 114.6) * d0 / d1) * 57.3;
  return g.cam.shot({ from, at, fov: f0, to: { from: along(at, dir, d1), fov: f1, roll: o.roll ?? 0.25 }, dur: o.dur ?? LENS.vertigoSec, ease: 'inOut', blur: 0.1, focus: d0 });
}

// ------------------------------------------------------------------ contact
// Step within reach of someone, with a time limit.
export async function near(g, a, b, o = {}) {
  b = g.actor(b); a.follow(null); a.turn(null);
  const gap = o.gap ?? a.reachGap(b), yaw = o.yaw ?? heading(b.pos, a.pos), to = offset(b.pos, yaw, 0, 0, gap);
  if (flat(a.pos, to) > 0.15) {
    let done = false;
    if (flat(a.pos, to) > (o.far ?? 14)) S.warp(g, a, S.ground(g, to[0], to[2], b.pos[1]));
    else {
      a.closeIn(b, { gap, yaw, speed: o.speed, run: o.run, direct: o.direct }).then(() => { done = true; });
      await g.until(() => done, g.quick ? 0.5 : o.max ?? LENS.closeInMaxSec);
      if (!done) { a.stop(); S.warp(g, a, S.ground(g, to[0], to[2], b.pos[1])); }
    }
  }
  a.turn(b, o.now ?? !!g.cine);
  return a;
}
// Put a right where it can reach b, at once.
export function beside(g, a, b, o = {}) {
  const yaw = o.yaw ?? heading(b.pos, a.pos), p = offset(b.pos, yaw, 0, 0, o.gap ?? a.reachGap(b));
  const q = o.y !== undefined ? [p[0], o.y, p[2]] : S.ground(g, p[0], p[2], b.pos[1]);
  a.place([...q, o.face ?? heading(q, b.pos)]); a.turn(null); return a;
}
// Lay a hand on someone, easing in.
export function lay(g, a, hand, b, part, o = {}) {
  a.touch(hand, b, part, { ...o, w: 0 });
  const R = Object.values(a.reach).filter(r => r && r.on && r.w === 0);
  g.tween(o.sec ?? LENS.touchSec, u => { for (const r of R) r.w = u * (o.w ?? 1); });
  return a;
}
export function join(g, a, b, o = {}) {
  a.clasp(b, { ...o, w: 0 }); const r = Object.values(a.reach).find(r => r?.part === 'clasp');
  if (r) g.tween(o.sec ?? LENS.touchSec, u => { r.w = u; });
  return a;
}
export function letGo(...list) { for (const a of list.flat()) if (a) { a.clasp(null); a.reach = {}; } }
// A brief touch: step in, lay a hand, hold, let go.
export async function pat(g, a, b, part = 'shoulder', o = {}) {
  if (o.walk !== false) await near(g, a, b, o);
  lay(g, a, o.hand || 'near', b, part, o);
  await g.wait(o.hold ?? 1.2); if (!o.keep) letGo(a);
}
// Stroke back and forth over a part until stopped.
export function stroke(g, a, b, part = 'head', o = {}) {
  const hand = o.hand || a.nearHand(b.pos); lay(g, a, hand, b, part, o);
  let t = 0; const amp = o.amp ?? 0.08;
  const stop = g.every(dt => { t += dt * (o.hz ?? 1.6) * 6.283; const r = a.reach[hand]; if (r) r.at = [(o.at?.[0] || 0) + Math.sin(t) * amp, (o.at?.[1] || 0) + Math.abs(Math.cos(t)) * amp * 0.4, (o.at?.[2] || 0) + Math.cos(t) * amp]; });
  return () => { stop(); letGo(a); };
}
// Pin an actor in place for a staged pose, and free it again.
export function pin(a, at, pose) { a.halt(); a.stop(); a.turn(null); if (a.mode !== 'fixed') a.data.was = a.mode; a.mode = 'fixed'; if (at) a.place(at); if (pose !== undefined) a.pose(pose); return a; }
export function unpin(a, at) { a.mode = a.data.was || 'walk'; delete a.data.was; delete a.data.seat; a.pose(null); a.halt(); a.pitch = a.roll = 0; a.speed = 0; if (at) a.place(at); return a; }
// Slide a pinned actor.
export const slide = (g, a, to, dur = 0.6, e = 'inOut') => { const p = [...a.pos], q = g.pos(to); return g.tween(dur, u => { a.pos = mix3(p, q, u); }, e); };

// Lines spoken over play, each with its own staging, without blocking.
export const over = (g, spec, o) => S.banter(g, spec, o);
// Say a line and do something partway through it.
export async function line(g, id, at, fn, o) {
  const p = g.say(id, { gap: g.quick ? 0 : 0.25, ...o }), len = g.lengthOf(id);
  if (fn) { await g.wait(g.quick ? 0 : at <= 1 ? len * at : at); await fn(g); }
  await p;
}
export const len = (g, id) => g.lengthOf(id);
