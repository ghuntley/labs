// One-shot effects. Each recipe gets the engine F and an event E:
//   { p, to, dir, s, color, dur, o, who, thing, top(), mid(), feet, h }
import * as THREE from '../gfx/three.js';
import { G, S, O } from './sprites.js';
import { I } from './icons.js';
import { RB, jag } from './ribbons.js';
import { SCAR } from './debris.js';
import { span } from './volumes.js';
import { col } from './particles.js';
import { FXT, rand, rr, rs, pick } from './tuning.js';

export const GREEN = 0x40ff50, GOLD = 0xffb030, RED = 0xff2a18, JAM = 0xb01028;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const WHITE = new THREE.Color(1, 1, 1);
const PARTY = [0xff4060, 0xffc830, 0x40b0ff, 0x60e070, 0xc070ff, 0xff8030];
const back = u => { const c = 1.9; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; };
const sat = v => Math.min(1, Math.max(0, v));
// Gravity grows with size, so that a giant's debris falls in about the time a tabletop's does.
const grav = (F, s = 1) => (F.env.space ? 0 : FXT.gravityMps2 * s / slow(s) ** 2);
const aim = (E, d = 5) => E.to || E.p.clone().addScaledVector(E.dir || E.fwd || V(0, 0, 1), d * E.s);
// Bigger things move more slowly to the eye.
function slow(s) { return Math.min(2.6, Math.max(0.7, s ** 0.22)); }
// Hits from ship-sized guns grow more slowly than the guns do, so that they do not swallow a small target.
const held = s => Math.sqrt(Math.min(4, Math.max(1, s / 2)));
const unit = () => { const z = rs(), a = rand() * 6.283, r = Math.sqrt(1 - z * z); return V(r * Math.cos(a), z, r * Math.sin(a)); };
export const dustColor = F => (F.env.sand ? 0xd8b898 : F.env.groundC ? F.env.groundC.clone().lerp(new THREE.Color(0.55, 0.5, 0.45), 0.75) : 0xb0a290);

// ------------------------------------------------------------------ energy
function laser(F, E) {
  const { p, s } = E, q = aim(E, 20), c = col(E.color ?? RED), d = q.clone().sub(p), len = d.length(); if (len < 1e-3) return; d.divideScalar(len);
  const w = (E.o.width || FXT.laserWidthM) * s, hot = c.clone().multiplyScalar(3);
  // a very short life means the caller is drawing one slice of a moving bolt
  if (E.dur && E.dur <= FXT.laserSegmentS) {
    const m = p.clone().lerp(q, 0.5);
    F.seq(Math.max(E.dur, 0.034), () => { F.streak(G.bolt, m.x, m.y, m.z, w * 2.2, d.x * len, d.y * len, d.z * len, c, 4); F.dot(G.glow, q.x, q.y, q.z, w * 6, c, 1.5, 0.6); });
    return;
  }
  if (!E.o.quiet) muzzle(F, { ...E, dir: d, color: E.color ?? RED, s: s * 0.8 });
  if ((E.dur && E.dur >= FXT.laserHoldS) || E.o.beam) { // a held beam
    const lamp = F.lamp(c, 6 * s, 6 * s); lamp?.pos.copy(q);
    F.seq(E.dur || 0.5, (u, t) => {
      const k = Math.min(1, t * 20) * (1 - sat((u - 0.8) * 5)), fl = 0.85 + 0.15 * Math.sin(t * 60);
      F.rib.line(p, q, w * 3 * k * fl, hot, 1); F.rib.line(p, q, w * 9 * k, c, 0.4, RB.taper, { len });
      F.dot(G.glow, q.x, q.y, q.z, 0.5 * s * fl, c, 3, k); F.dot(G.burst, q.x, q.y, q.z, 0.35 * s, c, 3, k, t * 9);
      if (rand() < 0.5) F.sparks(q, { n: 1, color: c, color1: c, s, speed: 4 });
    }, () => lamp?.off());
    return;
  }
  const T = E.dur || Math.min(FXT.laserMaxS * slow(s), Math.max(FXT.laserMinS, len / (FXT.laserSpeedMps * Math.sqrt(s))));
  const L = Math.min(len, Math.max(FXT.laserBoltM * s, len * 0.35)), A = V(), B = V(); E.lands = T * 0.9;
  F.seq(T * (1 + L / len), (u, t) => {
    const head = (t / T) * len, h = Math.min(len, head), tl = Math.max(0, head - L); if (tl >= len) return false;
    A.copy(p).addScaledVector(d, tl); B.copy(p).addScaledVector(d, h);
    const l = h - tl, m = (h + tl) / 2;
    F.streak(G.bolt, p.x + d.x * m, p.y + d.y * m, p.z + d.z * m, w * 2.6, d.x * l, d.y * l, d.z * l, c, 3);
    if (l > 1e-3) F.rib.line(A, B, w * 6, c, 0.4, RB.taper, { len: l });
  });
  F.after(T * 0.9, () => {
    if (E.o.hit === false) return;
    if (E.hitWho) F.V?.body?.(E.hitWho)?.hit?.(0.6);
    const f = s / held(s); // a cannon's hit stays in proportion to what it strikes
    F.flashAt(q, c, 0.45 * f, 0.18, 4); F.G(G.burst, q.x, q.y, q.z, { color: c, i: 4, s0: 0.3 * f, s1: 0.5 * f, life: 0.12 });
    F.sparks(q, { n: 8, color: c.clone().lerp(WHITE, 0.5), color1: c, s: f, speed: 5, dir: d.clone().negate(), spread: 0.9 });
    F.light(q, c, 8 * s, 6 * s, 0.15);
    if (!E.hitWho) F.scar(SCAR.scorch, q, 0.22 * s, { dir: d, heat: 1, color: c, life: 12 });
  });
}

function zap(F, E, base) {
  const { p, s } = E, q = aim(E, 4), c = col(E.color ?? base), dur = Math.max(0.25, E.dur || FXT.zapS), d = q.clone().sub(p), len = d.length(); if (len < 1e-3) return; d.divideScalar(len);
  // zaps fired in quick succession share one budget of light
  const live = (F.zaps ||= []).filter(z => z.until > F.time && z.p.distanceTo(q) < 1.5 * s), share = 1 / (1 + live.length * 1.2), me = { p: q, until: F.time + dur };
  F.zaps = F.zaps.filter(z => z.until > F.time); F.zaps.push(me);
  const w = (E.o.width || FXT.zapWidthM) * s, hot = c.clone().multiplyScalar(2.2), N = 17, P = new Float32Array(N * 3), P2 = new Float32Array(N * 3);
  const l1 = live.length ? null : F.lamp(c, 6 * s, 7 * s), l2 = live.length ? null : F.lamp(c, 3 * s, 5 * s); l1?.pos.copy(q).addScaledVector(d, -Math.min(0.7 * s, len * 0.4)); l2?.pos.copy(p).addScaledVector(d, 0.3 * s);
  let next = 0; const wild = E.o.wild ?? 1;
  if (!live.length) { F.flashAt(p, c, 0.35 * s, 0.25, 2.5); F.G(G.glint, p.x, p.y, p.z, { color: c, i: 3, s0: 0.4 * s, s1: 0.2 * s, life: 0.25, rot: 0.3 }); }
  F.seq(dur, (u, t, dt) => {
    const reach = Math.min(1, t / 0.06), k = (1 - sat((u - 0.6) / 0.4)), fl = 0.8 + 0.2 * Math.sin(t * 70) + rs(0.1);
    if (t >= next) {
      next = t + FXT.zapRegenS;
      const end = p.clone().addScaledVector(d, len * reach);
      jag(P, p, end, 4, Math.min(len * 0.025, 0.08 * s) * wild, rand); jag(P2, p, end, 4, Math.min(len * 0.08, 0.3 * s) * wild, rand);
    }
    F.rib.strip(P, N, x => w * 1.5 * k * fl * (0.6 + 0.4 * Math.sin(Math.min(1, x * 4) * 1.57)), hot, Math.max(0.5, share), RB.energy);
    F.rib.strip(P, N, w * 4 * k, c, 0.5 * share, RB.flow, { len: s, seed: 0.3 });
    F.rib.strip(P2, N, w * 0.5 * k, hot, 0.6, RB.energy);
    F.dot(G.glow, p.x, p.y, p.z, 0.25 * s * fl, c, 2 * share, k); F.dot(G.orb, p.x, p.y, p.z, 0.05 * s, c, 4 * share, k);
    if (reach >= 1) {
      F.dot(G.glow, q.x, q.y, q.z, 0.45 * s * fl, c, 1.3 * share, k, 0, 1, 0, 0, 0, 0.3 * s); F.dot(G.burst, q.x, q.y, q.z, 0.3 * s * fl, c, 1.8 * share, k, Math.floor(t * 20), 1, 0, 0, 0, 0.3 * s);
      if (rand() < dt * 25) F.sparks(q, { n: 1, color: c.clone().lerp(WHITE, 0.4), color1: c, s, speed: 5, life: 0.5 });
      if (rand() < 0.5) { const o = unit().multiplyScalar(0.35 * s).add(q); F.arc(q, o, c, w * 0.5, k, { forks: 0, levels: 3, jagK: 0.25 }); }
    }
    if (l1) l1.i = 5 * s * s * k * fl * (0.4 + 0.6 * F.flashK); if (l2) l2.i = 3 * s * s * k;
  }, () => { me.until = 0; l1?.off(); l2?.off(); });
  F.after(0.06, () => {
    F.sparks(q, { n: 14 * share, color: c.clone().lerp(WHITE, 0.5), color1: c, s, speed: 5, life: 0.5 });
    if (share > 0.5) F.smoke(q, { n: 3, s, size: 0.2, color: 0x403c3a, life: 1.4, a: 0.35, up: 0.6, speed: 0.4 });
    F.kick(0.04 * F.looming(q, 4 * s), 0.3, 0.03);
    if (!E.hitWho && !E.paired) F.scar(SCAR.scorch, q, 0.45 * s, { dir: d, heat: 1.5, color: c });
    if (E.hitWho) F.V?.body?.(E.hitWho)?.hit?.(1);
  });
}

function muzzle(F, E) {
  const { p, s } = E, c = col(E.color ?? (E.o.powder ? 0xffa040 : RED)), d = E.dir || (E.to ? E.to.clone().sub(p).normalize() : E.fwd) || V(0, 0, 1);
  F.flashAt(p, c, 0.35 * s, 0.1, 5);
  F.G(G.burst, p.x, p.y, p.z, { color: c, i: 5, s0: 0.22 * s, s1: 0.3 * s, life: 0.08 });
  const cc = c.clone();
  F.seq(0.07, u => F.streak(G.bolt, p.x + d.x * 0.2 * s, p.y + d.y * 0.2 * s, p.z + d.z * 0.2 * s, 0.07 * s, d.x * 0.5 * s, d.y * 0.5 * s, d.z * 0.5 * s, cc, 4, 1 - u));
  F.light(p, c, 6 * s, 5 * s, 0.08);
  if (E.o.powder) F.smoke(p, { n: 2, s, size: 0.1, color: 0x999999, dir: d, speed: 1, life: 0.8, a: 0.3 });
}

function impact(F, E) {
  const { p, s } = E, c = col(E.color ?? 0xff9040), hot = c.clone().lerp(WHITE, 0.5);
  F.flashAt(p, c, 0.7 * s / held(s), 0.2, 5); F.G(G.burst, p.x, p.y, p.z, { color: hot, i: 5, s0: 0.4 * s, s1: 0.7 * s, life: 0.14, fade: 'fast' });
  if (F.env.sunlit < 0.5) F.pressure(p, c, 0.9 * s, 0.25, { i: 1.5 });
  F.sparks(p, { n: 16, color: hot, color1: c, s, speed: 7, dir: E.dir, spread: 0.8 });
  const struck = E.who || E.struck; if (struck) F.V?.body?.(struck)?.hit?.(0.7);
  const nat = fiery(E.color); F.G(G.fire, p.x, p.y, p.z, { color: nat ? 0xffffff : c, b2: nat ? 1 : 3, b0: 1.3, e0: 0.2, e1: 0.7, s0: 0.3 * s, s1: 0.6 * s, life: 0.35, ease: 2, fade: 'hold', b3: 0.2 * s });
  if (!F.env.space) { F.smoke(p, { n: 3, s, size: 0.25, color: 0x4a4644, life: 1.3, a: 0.4 }); F.chunks(p, { n: 4, s, size: 0.025, speed: 4, life: 1.5, color: 0x333333, heat: 1 }); }
  F.light(p, c, 14 * s, 8 * s, 0.2);
  if (!E.who && !E.struck && E.o.scar !== false) F.scar(SCAR.scorch, p, 0.35 * s, { dir: E.dir, heat: 1.2, color: c, life: 15 });
}

function sparks(F, E) {
  const { p, s } = E, c = E.color !== undefined ? col(E.color) : null;
  const a = c ? c.clone().lerp(WHITE, 0.45) : 0xffd890, b = c || 0xff5010, f = s / held(s);
  F.flashAt(p, c || 0xffa050, 0.4 * f, 0.15, E.paired ? 2.5 : 4);
  F.sparks(p, { n: E.o.n || 22, color: a, color1: b, s: f, speed: 5.5, life: E.dur || 0.7, size: 0.016, dir: E.dir, spread: 0.7 });
  F.sparks(p, { n: 8, color: a, color1: b, s: f, speed: 2, life: 1.2, size: 0.008 });
  F.light(p, c || 0xffa050, 8 * s, 6 * s, 0.18);
}

function clang(F, E) {
  const { p, s } = E, c = col(E.color ?? 0xffd8a0), hot = c.clone().lerp(WHITE, 0.6), blade = E.color !== undefined;
  F.flashAt(p, c, 0.9 * s, 0.22, 5);
  F.G(G.glint, p.x, p.y, p.z, { color: hot, i: 6, s0: 0.9 * s, s1: 0.5 * s, life: 0.2, rot: rr(0, 1.5), fade: 'fast' });
  F.G(G.flare, p.x, p.y, p.z, { color: c, i: 3, s0: 0.12 * s, asp: 10, life: 0.18, rot: 0 });
  F.G(G.burst, p.x, p.y, p.z, { color: hot, i: 5, s0: 0.35 * s, s1: 0.6 * s, life: 0.12 });
  if (s >= 1.4) F.pressure(p, c, 1.2 * s, 0.25, { i: 1.5 });
  F.sparks(p, { n: 26, color: hot, color1: blade ? c : 0xff7020, s, speed: 8, life: 0.6, up: 0.1 });
  if (blade) F.seq(0.15, u => { for (let i = 0; i < 2; i++) F.arc(p, unit().multiplyScalar(0.45 * s).add(p), c, 0.03 * s, 1 - u, { forks: 0, levels: 3, jagK: 0.3 }); });
  F.light(p, c, 16 * s, 8 * s, 0.2);
  if (s > 1.2) { F.kick(0.05, 0.4, 0.03); F.shock(p, 1.5 * s, 0.6, 0.3); }
}

function fizzle(F, E) {
  const { p, s } = E, c = col(E.color ?? GREEN);
  for (let i = 0; i < 4; i++) F.after(i * 0.09 + rr(0, 0.04), () => {
    const k = 1 - i * 0.22;
    F.flashAt(p, c, 0.25 * s * k, 0.08, 4); F.sparks(p, { n: 5 * k, color: c, color1: c, s, speed: 2, life: 0.4, size: 0.008 });
    F.seq(0.06, () => F.arc(p, unit().multiplyScalar(0.2 * s * k).add(p), c, 0.02 * s, 1, { forks: 0, levels: 3, jagK: 0.3 }));
    F.light(p, c, 3 * k, 4, 0.06);
  });
  F.after(0.3, () => F.smoke(p, { n: 3, s, size: 0.08, grow: 3, color: 0x777777, shape: S.wisp, life: 1.4, a: 0.4, up: 0.5, speed: 0.1, spread: 0.03 }));
}

// ------------------------------------------------------------------ blasts
// One rolling mass of fire. `fringe` colours the frayed halo around it.
function fireball(F, p, R, T, c, { fringe, delay = 0, rise = 0, n = 9 } = {}) {
  F.after(delay, () => {
    const tinted = c !== undefined, mode = tinted ? 2 : 0, cc = tinted ? c : 0xffffff, push = R * 0.5;
    if (fringe !== undefined) F.G(G.corona, p.x, p.y, p.z, { color: fringe, i: 1.5, i1: 0.5, s0: R * 0.7, s1: R * 2.2, ease: 3, life: T * 0.85, e0: 1, b3: push * 0.4, spin: 0.2 });
    F.G(G.fire, p.x, p.y, p.z, { vy: rise, drag: 1 / T, color: cc, b0: fringe !== undefined ? 1.9 : 1.5, e0: 0.25, b1: 0, e1: 0.75, b2: mode + 1, s0: R * 0.45, s1: R * 1.25, ease: 3.5, life: T, spin: rs(0.4), fade: 'hold', b3: push });
    for (let i = 0, k = Math.max(3, F.n(n)); i < k; i++) {
      const d = unit(), v = R * rr(1.2, 2.8) / T;
      F.G(G.fire, p.x + d.x * R * 0.15, p.y + d.y * R * 0.15, p.z + d.z * R * 0.15, { vx: d.x * v, vy: d.y * v + rise, vz: d.z * v, drag: 3 / T, color: cc, b0: rr(1, 1.4), e0: 0.15, b1: 0.05, e1: 0.8, b2: mode + (i % 2), s0: R * 0.3, s1: R * rr(0.5, 0.8), ease: 3, life: T * rr(0.55, 1), spin: rs(1), fade: 'hold', delay: rr(0, 0.12) * T, b3: push * 0.6 });
    }
  });
}

// A ball of fire hurled from p to `to`.
function hurl(F, E, done) {
  const { p, to, s } = E, T = E.dur || 0.12, at = V(), cc = col(E.color ?? 0xff7020);
  F.seq(T, u => {
    at.lerpVectors(p, to, u);
    F.dot(G.glow, at.x, at.y, at.z, 0.9 * s, cc, 3); F.dot(G.orb, at.x, at.y, at.z, 0.18 * s, cc, 5);
    for (let i = 0; i < 2; i++) F.G(G.fire, at.x, at.y, at.z, { vx: rs(s), vy: rs(s), vz: rs(s), color: 0xffffff, b0: 1, e0: 0.2, e1: 0.7, s0: 0.35 * s, s1: 0.15 * s, life: 0.25 });
  }, () => { if (!F.clearing) done({ ...E, p: to, to: null, dur: undefined }); });
}
// Natural fire colours keep the fire ramp.
function fiery(c) { if (c === undefined) return true; const h = {}; col(c).getHSL(h); return h.h > 0.01 && h.h < 0.13 && h.s > 0.5; }

function explode(F, E, big = false) {
  if (E.to && E.to.distanceTo(E.p) > E.s) return hurl(F, E, Q => explode(F, Q, big));
  const { p } = E, s = E.s * (big ? FXT.bigExplodeK : 1), R = FXT.explodeRadiusM * s, K = slow(s), T = (E.dur || FXT.explodeS) * K * (big ? 1.7 : 1);
  const space = F.env.space, c = fiery(E.color) ? undefined : E.color, lc = c ?? 0xff8a3a, floor = F.floorAt(p.x, p.y + 0.5, p.z), low = !space && p.y - floor < R;
  const fringe = E.o.fringe ?? (space && (big || s >= 20) && c === undefined ? 0xc8a0e8 : undefined);
  F.flashAt(p, c ?? 0xffb070, R * 2, 0.3 * K, 1.5); F.flashAt(p, 0xfff0e0, R, 0.12, 4);
  if (big || space) F.G(G.flare, p.x, p.y, p.z, { color: fringe ?? lc, i: 2 * F.flashK + 0.4, s0: R * 0.3, asp: 9, life: 0.45 * K, rot: 0, fade: 'fast', b3: R });
  fireball(F, p, R, T, c, { fringe, rise: space ? 0 : R * 0.7 / K, n: big ? 14 : 9 });
  if (big) for (let i = 0; i < 5; i++) { const o = unit().multiplyScalar(R * rr(0.5, 1)).add(p); if (low) o.y = Math.max(o.y, floor + R * 0.3); const dl = rr(0.08, 0.4) * T; fireball(F, o, R * rr(0.35, 0.55), T * 0.65, c, { delay: dl, rise: space ? 0 : R * 0.5 / K, n: 5 }); F.after(dl, () => { F.flashAt(o, lc, R * 0.8, 0.25, 3); F.light(o, lc, 40 * s ** 1.6, R * 8, 0.5); }); }
  F.sparks(p, { n: big ? 60 : 28, s, speed: 10 / K, life: 0.8 * K, size: 0.022 * (big ? 0.6 : 1), color: c !== undefined ? col(c).lerp(WHITE, 0.5) : 0xffc070, color1: c ?? 0xff3a10, drag: 1.5 / K, up: space ? 0 : 0.4, stretch: 0.04 * K });
  // embers drifting out of the cloud
  for (let i = 0, n = F.n(big ? 50 : 16); i < n; i++) { const d = unit().multiplyScalar(R * rr(0.5, 2.5) / K); F.G(G.dot, p.x, p.y, p.z, { vx: d.x, vy: d.y, vz: d.z, drag: 1.5 / K, grav: space ? 0 : -0.5 * s / K, turb: R / K, color: c ?? 0xff8030, i: 5, s0: R * 0.018, life: T * rr(1, 2), tw: 20 }); }
  F.chunks(p, { n: big ? 36 : 12, kind: space || E.o.metal ? [1, 1, 2, 0] : F.env.indoor ? [1, 2, 0] : [0, 0, 2], s, size: big ? 0.07 : 0.09, speed: (space ? 5 : 7) / K, color: space ? [0x6a6e74, 0x4a4c50, 0x8a8e94, 0x3a3a3c] : 0x4a443e, heat: 1, life: (space ? 2.5 : 3.5) * K, trail: !space && (big || s > 1.5) ? 0.8 * K : 0 });
  if (big && !space) F.pressure(low ? V(p.x, floor + 0.2 * s, p.z) : p, lc, R * 2.6, 0.6 * K, { flat: low, i: 0.8, w: 0.06 });
  if (!space) {
    // dark billows rolling out between the flames from the first instant
    if (F.env.sunlit > 0.4) F.smoke(p, { n: big ? 8 : 5, s, size: 0.7, grow: 1.8, speed: 2.4 / K, up: 0.8 / K, life: T * 1.6, color: 0x2e2a28, a: 0.7, heat: 0.6, spread: 0.5, drag: 2.5 / K });
    F.smoke(p, { n: big ? 16 : 8, s, size: 0.8, grow: 2.2, speed: 1.5 / K, up: 1.3 / K, life: FXT.smokeLingerS * K * 0.8, color: 0x4a4440, a: 0.65, heat: 0.6, spread: 0.6, delay: 0.35 * K, drag: 1.2 / K });
    if (low) {
      const g = V(p.x, floor + 0.1 * s, p.z);
      F.S(S.ring, g.x, g.y, g.z, { mode: O.flat, color: dustColor(F), a: 0.5, s0: R * 0.4, s1: R * 3, ease: 3, life: 1.2 * K, e0: 1 });
      F.smoke(g, { n: big ? 14 : 8, s, flat: true, shape: S.dust, color: dustColor(F), size: 0.6, speed: 5 / K, up: 0.3 / K, life: 2.2 * K, a: 0.45, drag: 1.5 / K });
      F.scar(SCAR.scorch, g, R * 1.1, { heat: 2, color: lc });
    }
  } else F.smoke(p, { n: big ? 8 : 4, s, size: 0.8, grow: 2, speed: 1.2 / K, up: 0, life: 1.8 * K, color: 0x4a4448, a: 0.3, heat: 0.9, delay: 0.3 * K, drag: 1.5 / K });
  F.light(p, lc, 50 * Math.min(s, 60) ** 1.6, R * 9, 0.7 * K);
  const near = F.looming(p, R * 3);
  F.kick((big ? 0.3 : 0.1) * near, (big ? 1 : 0.4) * near, (big ? 0.05 : 0.02) * near);
  F.shock(p, R * 3, big ? 1.5 : 0.8, 0.5 * K);
}

function shockwave(F, E) {
  const { p, s } = E, th = E.thing, hull = !!(th?.def && F.env.space), c = col(E.color ?? (hull ? 0xd8b0e0 : F.env.space ? 0x90b0ff : 0xdfe8ff)), K = slow(s), T = E.dur || FXT.shockS * K;
  // around a ship the wave stays in proportion to the hull and leaves the fireball the lead
  const R = hull ? Math.min(FXT.shockRadiusM * s, Math.max(...th.size) * th.scale * 1.2) : FXT.shockRadiusM * s;
  const floor = F.floorAt(p.x, p.y + 0.5, p.z), ground = !F.env.space && (E.o.flat ?? (p.y - floor < Math.max(2.2, s * 1.5) && !(s < 0.6 && p.y - floor > 0.5)));
  // an untinted wave on the ground is mostly moving air and dust
  const lit = E.color !== undefined || F.env.space ? 1 : 0.35;
  if (ground) {
    const g = V(p.x, floor + 0.1 * Math.max(1, s), p.z);
    F.pressure(g, c, R, T, { flat: true, i: 1.6 * lit * (lit < 1 ? 1 - 0.5 * F.env.sunlit : 1), w: 0.06 }); F.pressure(g, c, R * 0.7, T, { flat: true, i: 0.9 * lit * (lit < 1 ? 1 - 0.5 * F.env.sunlit : 1), w: 0.05, delay: 0.1 });
    F.S(S.ring, g.x, g.y + 0.05, g.z, { mode: O.flat, color: dustColor(F), a: 0.55 + 0.3 * F.env.sunlit, s0: R * 0.15, s1: R * 1.25, ease: 3, life: T * 1.6, e0: 1 });
    const dusty = lit < 1 && F.env.sunlit > 0.5; F.smoke(g, { n: dusty ? 20 : 14, s: Math.max(0.5, s), flat: true, shape: S.dust, color: dustColor(F), size: dusty ? 0.6 : 0.5, speed: 10 / K, up: dusty ? 0.6 / K : 0.4 / K, life: 1.4 * K, a: dusty ? 0.65 : 0.4, drag: 2 / K });
  } else if (hull) {
    F.pressure(p, c, R * 1.2, T * 1.2, { axis: E.dir || V(0.12, 1, 0.1).normalize(), i: 0.35, w: 0.03 });
  } else if (F.env.space) {
    const ax = E.dir || V(0.12, 1, 0.1).normalize();
    F.pressure(p, c, R * 1.2, T * 1.4, { axis: ax, i: 1.1, w: 0.04 }); F.ring(p, c, R * 1.1, T * 1.4, { axis: ax, i: 0.4, w: 0.06, fill: 0.3 });
    F.pressure(p, c, R * 0.75, T, { i: 0.45, w: 0.04 });
  } else { F.pressure(p, c, R, T, { i: 0.8 * lit + 0.2, w: 0.05 }); F.pressure(p, c, R * 0.7, T * 0.9, { i: 0.45 * lit + 0.1, w: 0.04, delay: 0.08 }); }
  if (F.k > 0.4 && !hull && !(lit < 1 && F.env.sunlit > 0.5)) {
    const m = F.vol.get('shell', c); m.position.copy(ground ? V(p.x, floor, p.z) : p);
    F.seq(T, u => { const r = R * (0.1 + 0.8 * (1 - (1 - u) ** 3)); m.scale.set(r, ground ? r * 0.4 : r, r); m.u.uA.value = (1 - u) ** 1.5 * (F.env.space ? 0.3 : 0.5) * lit; }, () => F.vol.put(m));
  }
  if (!hull) F.flashAt(p, c, R * 0.3, 0.25, 2.5 * lit + 0.3); F.shock(p, R, 1.2, T); F.light(p, c, 15 * s ** 1.6 * lit, R * 2, T * 0.6);
}

function scorch(F, E) {
  const { p, s } = E, c = E.color ?? 0xff6020;
  const hit = !E.who && F.scar(SCAR.scorch, p, 0.8 * s, { heat: 1.6, color: c, dir: E.dir, n: E.o.normal, life: E.dur || FXT.scarS });
  const f = F.floorAt(p.x, p.y + 0.3, p.z), at = !hit && !E.who && f > -Infinity && p.y - f < 1.5 * Math.max(1, s) && !E.o.air ? V(p.x, f, p.z) : p;
  if (!hit && at !== p) F.scar(SCAR.scorch, at, 0.8 * s, { heat: 1.6, color: c, n: F.groundNormal(p.x, p.z, f, s), life: E.dur || FXT.scarS });
  F.flashAt(at, c, 0.8 * s, 0.4, 2);
  for (let i = 0, n = F.n(10); i < n; i++) F.G(G.dot, at.x + rs(0.4 * s), at.y + 0.05, at.z + rs(0.4 * s), { vy: rr(0.3, 1.2) * s, vx: rs(0.3), vz: rs(0.3), turb: 1, color: 0xff7020, i: 5, s0: 0.015 * s, life: rr(0.8, 1.8), delay: rr(0, 0.8), tw: 15 });
  F.smoke(at, { n: 5, s, size: 0.25, grow: 3, shape: S.wisp, color: 0x555050, up: 0.9, speed: 0.2, life: 2.4, a: 0.4, delay: 1 });
}

// ------------------------------------------------------------------ air and earth
const B = {};
B.smoke = (F, E) => { const c = E.color ?? (F.env.sunlit > 0.5 ? 0x6e6862 : 0x5a5450), life = E.dur || 3; F.smoke(E.p, { n: 9, s: E.s, color: c, size: 0.45, grow: 2.8, speed: 0.9, up: 1, life, a: 0.6, dir: E.dir, delay: 0.25 }); if (F.env.sunlit > 0.5) F.smoke(E.p, { n: 3, s: E.s, shape: S.wisp, color: c, size: 0.6, grow: 2.6, speed: 0.8, up: 1, life, a: 0.5, dir: E.dir }); };
// Half the height of the frame at p, read from the game's camera so that a cut on this same tick counts.
// In a tight insert a cloud that fills the frame would hide the subject.
function framed(F, p) { const C = F.V?.cine ? { pos: F.cam, fov: F.R.cam.fov } : F.owner?.g?.cam; return C?.pos ? Math.max(0.05, Math.hypot(C.pos.x - p.x, C.pos.y - p.y, C.pos.z - p.z) * Math.tan((C.fov || 50) * Math.PI / 360)) : 1e9; }
B.steam = (F, E) => {
  const d = E.dir || (E.to ? E.to.clone().sub(E.p).normalize() : null);
  const s = Math.min(E.s, Math.max(0.12, framed(F, E.p) * 0.6));
  F.smoke(E.p, { n: 10, s, color: E.color ?? 0xe8ecf0, size: 0.25, grow: 4.5, speed: d ? 3 : 1.2, dir: d ? d.clone().multiplyScalar(1.5) : null, up: 1.3, life: E.dur || 1.6, a: 0.5, drag: 2.2, delay: 0.3, spread: 0.1 }); };
// A cloud beneath something large stays in proportion to it: a crashing van may raise a broad one, a giant's would bury the set.
const under = E => (E.foot ? Math.min(E.s, E.foot * (1.3 - 0.6 * sat((E.foot - 6) / 14))) : E.s);
B.dust = (F, E) => {
  const { p } = E, s = under(E), f = F.floorAt(p.x, p.y + 0.3, p.z), low = p.y - f < 0.6 * Math.max(1, s), c = E.color ?? dustColor(F), T = slow(s);
  if (low) { const g = V(p.x, f + 0.3 * s, p.z), ring = E.foot || 0; F.smoke(g, { ring, n: s < 0.9 ? 6 : ring ? 16 : 10, s, flat: true, shape: S.dust, color: c, size: 0.4, grow: 2.6, speed: 2.4 / T, up: 0.5 / T, life: (E.dur || 1.6) * T, a: 0.6 + 0.2 * F.env.sunlit, drag: 2.5 / T }); F.smoke(g, { ring, flat: !!ring, n: ring ? 8 : 3, s, shape: S.dust, color: c, size: 0.45, speed: 0.5 / T, up: 0.9 / T, life: 1.8 * T, a: 0.45, drag: 1.5 / T }); }
  else F.smoke(p, { n: 8, s, shape: S.dust, color: c, size: 0.4, grow: 2.6, speed: 1.5 / T, up: 0.2 / T, life: (E.dur || 1.8) * T, a: 0.55, dir: E.dir, drag: 1.5 / T });
};
// Cartoon smoke never sinks into the dark.
const toonFloor = F => 0.32 / Math.max(0.6, F.R.post?.grade?.uExp?.value || 1);
B.puff = (F, E) => {
  const { p, s } = E, c = E.color ?? 0xd8d8dc, d = E.dir;
  for (let i = 0, n = Math.max(3, F.n(6)); i < n; i++) { const v = unit().multiplyScalar(0.9 * s); if (d) v.addScaledVector(d, 1.5 * s); F.S(S.toon, p.x + v.x * 0.1, p.y + v.y * 0.1, p.z + v.z * 0.1, { b0: toonFloor(F), vx: v.x, vy: v.y + 0.3 * s, vz: v.z, drag: 4, color: c, s0: 0.12 * s, s1: rr(0.2, 0.3) * s, ease: 3, e1: 0.25, life: rr(0.45, 0.7), fade: 'none', spin: rs(2) }); }
  F.smoke(p, { n: 2, s, color: c, size: 0.2, life: 0.9, a: 0.25, speed: 0.5 });
};
B.poof = (F, E) => {
  const { p } = E, s = E.who ? Math.sqrt(E.s) : E.s, c = E.color ?? 0xe6e2ee, fl = toonFloor(F), R = Math.min((E.who ? 0.28 * E.h : 0.45) * s, framed(F, p) * 0.55);
  for (let i = 0, n = Math.max(6, F.n(14)); i < n; i++) {
    // spread evenly, so that a body is covered from every side
    const y = 1 - (2 * i + 1) / n, an = i * 2.4 + rr(0, 0.6), q = Math.sqrt(1 - y * y) * rr(0.6, 1), v = V(Math.cos(an) * q, y * (E.who ? 1.2 : 1), Math.sin(an) * q);
    F.S(S.toon, p.x + v.x * R * 0.6, p.y + v.y * R * 0.6, p.z + v.z * R * 0.6, { b0: fl, b3: R * 0.8, vx: v.x * R * 2.2, vy: v.y * R * 1.2 + 0.3 * s, vz: v.z * R * 2.2, drag: 5, color: c, s0: R * 0.4, s1: R * rr(0.6, 0.9), ease: 3, b1: 0, e1: 0.25, life: rr(0.5, 0.75) * (E.dur || 1), fade: 'none', spin: rs(1.5), delay: rr(0, 0.08) });
  }
  F.smoke(p, { n: 5, s, color: c, size: 0.5, life: 1.2, a: 0.25, speed: 1 });
  for (let i = 0; i < 6; i++) { const v = unit().multiplyScalar(2.5 * s); F.G(G.glint, p.x, p.y, p.z, { vx: v.x, vy: v.y, vz: v.z, drag: 3, color: E.color ?? 0xfff0c0, i: 3, s0: 0.15 * s, s1: 0, life: 0.6 }); }
};
B.sand = (F, E) => {
  const { p } = E, s = under(E), c = E.color ?? 0xd8bc98, T = slow(s), f = F.floorAt(p.x, p.y + 0.5, p.z), g = V(p.x, f > -Infinity && p.y - f < 3 * s ? Math.max(f, Math.min(p.y, f + 0.3 * s)) : p.y, p.z), d = E.dir || V();
  const G9 = grav(F, s) || 9.8, R0 = E.foot || 0;
  for (let i = 0, n = F.n(40); i < n; i++) { const a = rand() * 6.283, v = rr(1, 4) * s / T; F.S(S.drop, g.x + Math.cos(a) * R0, g.y + 0.1, g.z + Math.sin(a) * R0, { vx: Math.cos(a) * v * 0.7 + d.x * 3 * s, vy: rr(2, 6) * s / T, vz: Math.sin(a) * v * 0.7 + d.z * 3 * s, grav: G9, color: c, s0: rr(0.015, 0.04) * s, stretch: 0.03, life: 1.2 * T, floor: f, onHit: () => false, fade: 'hold' }); }
  for (let i = 0, n = F.n(R0 ? 14 : 10); i < n; i++) { const a = rand() * 6.283; F.S(i % 3 ? S.dust : S.smoke, g.x + Math.cos(a) * R0, g.y + 0.3 * s, g.z + Math.sin(a) * R0, { vx: (Math.cos(a) * 1.5 + d.x * 2) * s / T, vy: rr(2.5, 5) * (R0 ? 0.8 : 1) * s / T, vz: (Math.sin(a) * 1.5 + d.z * 2) * s / T, grav: 3 * s / T / T, drag: 1.5 / T, color: c, i: rr(0.9, 1.1), a: R0 ? 0.65 : 0.7, s0: 0.35 * s, s1: 1.1 * s, ease: 2, e1: 0.6, life: rr(1.2, 2) * T, fin: 0.05, spin: rs() }); }
  F.smoke(g, { n: 10, s, ring: R0, flat: true, shape: S.dust, color: c, size: 0.5, grow: 3, speed: 3 / T, up: 0.5 / T, life: 2.6 * T, a: 0.55, drag: 2 / T });
  if (s > 2 && !R0) F.chunks(g, { n: 10, s: s * 0.6, color: 0xa88868, size: 0.06, speed: 6 / T, life: 2.5 });
};
B.snow = (F, E) => {
  const { p, s } = E, c = E.color ?? 0xf4f8ff, f = F.floorAt(p.x, p.y, p.z);
  for (let i = 0, n = F.n(30); i < n; i++) { const v = unit().multiplyScalar(rr(1, 3) * s); F.I(i % 3 ? I.crumb : I.flake, p.x, p.y, p.z, { vx: v.x / slow(s), vy: (Math.abs(v.y) + s) / slow(s), vz: v.z / slow(s), grav: 3 * s / slow(s) ** 2, drag: 2.5 / slow(s), flut: 0.4 * s, mode: O.plane, color: c, s0: rr(0.02, 0.05) * s, life: rr(1.2, 2.2), floor: f, stick: 1, fade: 'hold', spin: rs(4) }); }
  const T = slow(s); F.smoke(p, { n: 7, s, color: c, size: 0.35, speed: 1.5 / T, up: 0.6 / T, life: 1.5 * T, a: 0.5, drag: 1.5 / T });
  F.chunks(p, { n: 6, s, color: 0xe8eef8, size: 0.04, speed: 3 / T, life: 1.5 });
};
B.debris = (F, E) => {
  const { p, s } = E, metal = F.env.space || (F.env.indoor && !F.env.stone);
  F.chunks(p, { n: E.o.n || 16, s, kind: E.o.kind ?? (metal ? [1, 2, 0] : [0, 0, 0, 2]), color: E.color ?? (metal ? [0x8a8e94, 0x6a6e74, 0xa0a4aa, 0x7a7068] : F.env.sand ? [0xc0a080, 0xa08870, 0x887460, 0xb09880] : [0x8a827a, 0xa59a8c, 0x6a645e, 0xb0a494]), size: 0.09, speed: 4.5 / slow(s), life: E.dur || 3.5, dir: E.dir });
  if (!F.env.space) F.smoke(p, { n: 5, s, shape: S.dust, color: dustColor(F), size: 0.35, speed: 1.2, life: 1.6, a: 0.4 });
};

// ------------------------------------------------------------------ liquids
function drops(F, p, { n = 20, c, s = 1, speed = 3, up = 1, size = 0.025, dir, spread = 1, life = 1.2, shape = S.drop, glow = 0, onHit, g = 1 }) {
  const f = F.floorAt(p.x, p.y + 0.2, p.z), G9 = grav(F, s) * g, T = slow(s); speed /= T;
  for (let i = 0, k = Math.max(2, F.n(n)); i < k; i++) {
    const v = unit().multiplyScalar(speed * s * rr(0.3, 1.1) * spread); if (!F.env.space) v.y = Math.abs(v.y) * up + (dir ? 0 : speed * 0.3 * s); if (dir) v.addScaledVector(dir, speed * s * rr(0.6, 1.2));
    const o = { vx: v.x, vy: v.y, vz: v.z, grav: G9, drag: F.env.space ? 0.8 : 0.2, color: c, s0: size * s * rr(0.5, 1.5), life: life * T * rr(0.7, 1.2), floor: f + 0.01, fade: 'hold', onHit: onHit || (() => false) };
    if (shape === S.drop) o.stretch = 0.04 * T; else { o.b0 = 0.6; o.b1 = 1; }
    if (glow) F.G(G.spark, p.x, p.y, p.z, { ...o, stretch: 0.04, i: glow }); else F.S(shape, p.x, p.y, p.z, o);
  }
}
// Lob something from p to q, then call done.
function lob(F, E, c, done, T = 0.35) {
  const { p, to, s } = E, len = p.distanceTo(to), arc = F.env.space ? 0 : len * 0.12, at = V();
  F.seq(E.dur || T, u => {
    at.lerpVectors(p, to, u); at.y += Math.sin(u * Math.PI) * arc;
    F.soft.push(at.x, at.y, at.z, 0.12 * s, c.r, c.g, c.b, 1, S.blob, u * 5, 1, 0.3, 0, 0, 0, 0, 0.5, 1, 0, 0);
    if (u > 0) F.S(S.drop, at.x, at.y, at.z, { vx: rs(s), vy: rs(s), vz: rs(s), grav: grav(F, s), color: c, s0: 0.03 * s, stretch: 0.04, life: 0.4 });
  }, () => { if (!F.clearing) done(); });
}
const far = E => E.to && E.to.distanceTo(E.p) > 1.5 * Math.max(1, E.s * 0.5);

B.splash = (F, E) => {
  const { p, s } = E, c = E.color ?? 0xa8c8e0, f = F.floorAt(p.x, p.y + 0.3, p.z), low = p.y - f < 0.5 * s;
  drops(F, p, { n: 40, c, s, speed: 3.2, size: 0.03, dir: E.dir, spread: E.dir ? 0.5 : 1 });
  F.smoke(p, { n: 5, s, color: c, size: 0.3, speed: 1.2, up: 0.6, life: 0.8, a: 0.45, shape: S.wisp });
  if (low) { for (let i = 0; i < 3; i++) F.ring(V(p.x, f + 0.03, p.z), c, (1 + i * 0.4) * s, 0.8, { flat: true, i: 0.5, w: 0.05, fill: 0, delay: i * 0.15 }); F.scar(SCAR.wet, p, 0.7 * s, { color: col(c).multiplyScalar(0.3), life: 10 }); }
};
B.splat = (F, E) => {
  const c = col(E.color ?? JAM);
  if (far(E) && !E.o.here) return lob(F, E, c, () => B.splat(F, { ...E, p: E.to, to: null, dir: E.to.clone().sub(E.p).normalize(), who: E.hitWho, dur: undefined }));
  const { p, s } = E, T = slow(s), dark = c.clone().multiplyScalar(0.6), goo = c.clone().multiplyScalar(0.8);
  drops(F, p, { n: 22, c: goo, s, speed: 3.5, size: 0.035, shape: S.blob, life: 1.1, g: F.env.space ? 0 : 1 });
  drops(F, p, { n: 30, c: dark, s, speed: 4.5, size: 0.02 });
  // the burst itself: a crown of globs thrown outward and hanging for a moment
  const nrm = E.dir ? E.dir.clone().negate() : F.camF.clone().negate(), t1 = V().crossVectors(nrm, Math.abs(nrm.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).normalize(), t2 = V().crossVectors(nrm, t1);
  for (let i = 0, n = Math.max(6, F.n(14)); i < n; i++) {
    const a = i / n * 6.283 + rr(0, 0.4), v = t1.clone().multiplyScalar(Math.cos(a)).addScaledVector(t2, Math.sin(a)).multiplyScalar(rr(1.5, 3.5) * s / T);
    F.S(S.blob, p.x, p.y, p.z, { vx: v.x, vy: v.y, vz: v.z, drag: 6 / T, grav: grav(F, s) * 0.25, color: i % 3 ? goo : dark, s0: 0.1 * s, s1: 0.06 * s * rr(0.6, 1.4), b0: 1, b1: 1, life: rr(0.45, 0.8) * T, fade: 'hold', spin: rs(3) });
  }
  F.S(S.splat, p.x, p.y, p.z, { color: goo, s0: 0.25 * s, s1: 0.75 * s, ease: 5, b1: 0, e1: 1, life: 0.7 * T, fade: 'hold', grav: grav(F, s) * 0.1, b3: 0.3 * s });
  // drips that let go afterwards
  if (!F.env.space) for (let i = 0; i < F.n(6); i++) F.S(S.drop, p.x + rs(0.3 * s), p.y, p.z + rs(0.3 * s), { vy: -0.5 * s, grav: grav(F, s), color: c, s0: 0.025 * s, stretch: 0.06, life: 1.5, delay: rr(0.2, 1.2), floor: F.floorAt(p.x, p.y, p.z), onHit: () => false });
  if (!E.who) F.scar(SCAR.splat, p, 0.6 * s, { color: c, dir: E.dir, n: E.o.normal, life: E.dur || FXT.scarS });
  if (E.o.lens) lensSplat(F, c, E.o.lens === true ? 1 : E.o.lens);
};
B.spit = (F, E) => {
  const s = E.s, p = E.who ? E.mouth() : E.p, c = E.color ?? 0x6a4a2a, d = E.to ? E.to.clone().sub(p) : (E.dir || E.fwd || V(0, 0, 1)).clone(), len = E.to ? d.length() : 1.2; d.normalize();
  const sp = Math.max(3, len * 2.2);
  drops(F, p, { n: 26, c, s, speed: sp, spread: 0.18, dir: d, size: 0.018, life: 0.8 });
  for (let i = 0; i < F.n(6); i++) F.S(S.wisp, p.x, p.y, p.z, { vx: d.x * sp * 0.6 + rs(0.5), vy: d.y * sp * 0.6 + rs(0.5), vz: d.z * sp * 0.6 + rs(0.5), drag: 4, color: c, a: 0.5, s0: 0.05 * s, s1: 0.25 * s, life: 0.5, delay: i * 0.02, e1: 0.5 });
};
B.oil = (F, E) => {
  const { p, s } = E, c = E.color ?? 0x0c0a08;
  drops(F, p, { n: 24, c, s, speed: 3, size: 0.03, shape: S.blob, dir: E.dir, spread: E.dir ? 0.4 : 1 });
  drops(F, p, { n: 16, c, s, speed: 3.5, size: 0.02, dir: E.dir, spread: E.dir ? 0.4 : 1 });
  const f = F.floorAt(p.x, p.y, p.z); if (f > -Infinity) F.after(0.4, () => F.scar(SCAR.splat, V(p.x, f, p.z), 0.5 * s, { color: 0x080808, n: F.groundNormal(p.x, p.z, f, s) }));
};
B.foam = (F, E) => {
  const { p, s } = E, c = E.color ?? 0xf8f8f4, d = E.dir || (E.to ? E.to.clone().sub(p).normalize() : null), f = F.floorAt(p.x, p.y, p.z);
  for (let i = 0, n = F.n(26); i < n; i++) { const v = unit().multiplyScalar(rr(0.5, 2) * s); if (d) v.multiplyScalar(0.4).addScaledVector(d, rr(2, 5) * s); else v.y = Math.abs(v.y) + 0.5; F.S(S.ball, p.x, p.y, p.z, { vx: v.x, vy: v.y, vz: v.z, drag: 3, grav: F.env.space ? 0 : 2.5 * s, color: c, s0: 0.05 * s, s1: rr(0.09, 0.17) * s, ease: 3, life: rr(1, 2), floor: f + 0.05 * s, stick: 1, fade: 'pop', delay: rr(0, 0.15) }); }
  for (let i = 0, n = F.n(16); i < n; i++) { const v = unit().multiplyScalar(1.2 * s); F.S(S.bubble, p.x, p.y, p.z, { vx: v.x, vy: v.y + 0.5, vz: v.z, drag: 2, grav: -0.3 * s, turb: s, color: c, s0: rr(0.03, 0.07) * s, life: rr(1, 2.2), fade: 'pop' }); }
};
// Goo on the lens, kept to the edges of the frame.
function lensSplat(F, c, k) {
  const blobs = Array.from({ length: 7 }, (_, i) => { const a = i / 7 * 6.283 + rr(0, 0.6); return { x: Math.cos(a) * rr(0.75, 1), y: Math.sin(a) * rr(0.7, 1), r: rr(0.12, 0.25) * k, seed: rand(), v: rr(0.02, 0.08) }; });
  const at = V();
  F.seq(3, (u, t) => {
    const cam = F.R.cam, d = Math.max(cam.near * 4, 0.5), h = Math.tan(cam.fov * Math.PI / 360) * d;
    for (const b of blobs) { at.copy(F.cam).addScaledVector(F.camF, d).addScaledVector(F.camR, b.x * h * cam.aspect).addScaledVector(F.camU, (b.y - t * b.v) * h); F.soft.push(at.x, at.y, at.z, b.r * h * Math.min(1, t * 12), c.r, c.g, c.b, 0.9 * (1 - sat((u - 0.6) / 0.4)), S.blob, b.seed * 6, 1, b.seed, 0, 0, 0, 0, 1, 1, 0, 0); }
  });
}

// ------------------------------------------------------------------ flutter and fragments
function flutter(F, E, icon, { n = 30, colors = [0xffffff], size = 0.04, speed = 3, up = 2, g = 2.5, drag = 2.5, flut = 0.6, life = 3, asp = 1, icons }) {
  const { p, s } = E, f = F.floorAt(p.x, p.y + 0.2, p.z), d = E.dir;
  for (let i = 0, k = Math.max(4, F.n(n)); i < k; i++) {
    const v = unit().multiplyScalar(speed * s * rr(0.3, 1.1)); if (d) v.multiplyScalar(0.5).addScaledVector(d, speed * s * rr(0.8, 1.6)); else v.y = Math.abs(v.y) * 0.8 + up * s * rr(0.5, 1.2);
    F.I(icons ? pick(icons) : icon, p.x + rs(0.1 * s), p.y + rs(0.1 * s), p.z + rs(0.1 * s), { vx: v.x, vy: v.y, vz: v.z, grav: F.env.space ? 0 : g * s, drag, flut: flut * s, mode: O.plane, spin: rs(6), color: E.color ?? pick(colors), s0: size * s * rr(0.7, 1.3), asp, b0: 0.35, life: (E.dur || life) * rr(0.7, 1.2), floor: f, stick: 1, fade: 'hold' });
  }
}
B.confetti = (F, E) => { flutter(F, E, I.confetti, { n: 100, colors: PARTY, size: 0.075, speed: 3.5, up: 2.5, icons: [I.confetti, I.confetti, I.confetti, I.streamer] }); F.flashAt(E.p, 0xfff0d0, 0.5 * E.s, 0.15, 1.5); };
B.petals = (F, E) => flutter(F, E, I.petal, { n: 24, colors: [0xffb0c8, 0xffe0e8, 0xff7090, 0xffffff], size: 0.06, speed: 2.5, up: 1.5, g: 1.2, flut: 0.8, life: 4 });
B.papers = (F, E) => flutter(F, E, I.paper, { n: 14, size: 0.14, speed: 2.5, up: 2, g: 2, flut: 1, life: 3.5 });
B.feathers = (F, E) => { flutter(F, E, I.feather, { n: 24, size: 0.1, speed: 2.5, up: 1.2, g: 0.7, drag: 3, flut: 0.9, life: 4.5 }); F.smoke(E.p, { n: 3, s: E.s, color: 0xffffff, size: 0.25, life: 0.8, a: 0.3 }); };
B.cash = (F, E) => {
  flutter(F, E, I.bill, { n: 28, size: 0.12, speed: 3, up: 3, life: 3.5 });
  const f = F.floorAt(E.p.x, E.p.y, E.p.z), s = E.s;
  for (let i = 0; i < F.n(12); i++) F.I(I.coin, E.p.x, E.p.y, E.p.z, { vx: rs(2) * s, vy: rr(3, 5.5) * s, vz: rs(2) * s, grav: 12 * s, s0: 0.05 * s, life: 1.6, floor: f + 0.04, bounce: 0.5, fade: 'hold', spin: rs(8) });
  for (let i = 0; i < 6; i++) F.G(G.glint, E.p.x + rs(0.6 * s), E.p.y + rr(0, 1) * s, E.p.z + rs(0.6 * s), { color: GOLD, i: 4, s0: 0.2 * s, s1: 0, life: 0.5, delay: rr(0, 0.6) });
};
B.crumbs = (F, E) => {
  const { p, s } = E, f = F.floorAt(p.x, p.y, p.z);
  for (let i = 0, n = F.n(18); i < n; i++) { const v = unit().multiplyScalar(1.5 * s); if (E.dir || E.fwd) v.addScaledVector(E.dir || E.fwd, 1.2 * s); F.I(I.crumb, p.x, p.y, p.z, { vx: v.x, vy: Math.abs(v.y) + 0.5, vz: v.z, grav: 9.8 * Math.max(0.5, s), color: E.color ?? pick([0xd8a860, 0xb88040, 0xe8c890]), s0: rr(0.014, 0.028) * s, b0: 0.6, life: 1.5, floor: f + 0.005, bounce: 0.3, fade: 'hold', spin: rs(10) }); }
};
B.glass = (F, E) => {
  const { p, s } = E, c = E.color ?? 0xc8e4ff, f = F.floorAt(p.x, p.y + 0.2, p.z), T = slow(s);
  F.flashAt(p, c, 0.8 * s, 0.15, 3);
  for (let i = 0, n = F.n(36); i < n; i++) {
    const v = unit().multiplyScalar(rr(1, 4.5) * s / T); if (E.dir) v.addScaledVector(E.dir, 3 * s / T);
    F.I(I.shard, p.x + rs(0.2 * s), p.y + rs(0.2 * s), p.z + rs(0.2 * s), { vx: v.x, vy: v.y + (F.env.space ? 0 : 1.5 * s / T), vz: v.z, grav: grav(F, s), color: c, i: 1.3, s0: rr(0.03, 0.09) * s, mode: O.plane, flut: 0.001, spin: rs(12), life: rr(1, 1.8) * T, floor: f + 0.01, stick: 1, fade: 'hold' });
    if (i % 3 === 0) F.G(G.glint, p.x, p.y, p.z, { vx: v.x, vy: v.y, vz: v.z, grav: grav(F, s), color: c, i: 4, s0: 0.08 * s, life: rr(0.4, 1) * T, tw: 25 });
  }
};

// ------------------------------------------------------------------ arrivals and departures
function glitter(F, E) {
  const { p, s } = E, c = col(E.color ?? GOLD), hot = c.clone().lerp(WHITE, 0.5);
  F.flashAt(p, c, 0.7 * s, 0.35, 2);
  for (let i = 0, n = Math.max(6, F.n(28)); i < n; i++) {
    const v = unit().multiplyScalar(rr(0.5, 2.4) * s), big = i % 4 === 0;
    F.G(big ? G.glint : G.dot, p.x, p.y, p.z, { vx: v.x, vy: v.y + 0.4 * s, vz: v.z, drag: 2.5, grav: 0.5 * s, color: i % 2 ? c : hot, i: 5, s0: (big ? 0.22 : 0.03) * s * rr(0.6, 1.4), s1: 0, life: rr(0.6, 1.4) * (E.dur || 1), tw: rr(10, 25), rot: rr(-0.3, 0.3), fade: 'hold' });
  }
  F.light(p, c, 4 * s, 5 * s, 0.4);
}

// Where a body stands, for effects that wrap one.
function body(F, E) {
  const w = E.who, h = w ? E.h : (E.o.height || 1.9) * E.s;
  let base;
  if (w) base = V(w.x, w.y + (w.seat || 0), w.z);
  else { const f = F.floorAt(E.p.x, E.p.y + 0.3, E.p.z); base = V(E.p.x, f > -Infinity && E.p.y - f < 2 * E.s ? f : E.p.y - h / 2, E.p.z); }
  return { base, h, r: (w ? Math.max(h * 0.25, Math.min(w.r, h * 0.25) * 1.3) : 0.45) * E.s };
}

function transport(F, E, inward) {
  const { base, h, r } = body(F, E), c = col(E.color ?? 0xffc860), T = E.dur || FXT.beamS, top = base.clone().add(V(0, h * 1.15, 0));
  const m = F.vol.get('column', c); span(m, base, top, r, r * 0.9, 1, 5); const m2 = F.vol.get('column', c); span(m2, base, top, r * 0.6, r * 0.55, 1, 5);
  const lamp = F.lamp(c, 0, h * 3);
  const follow = () => { if (E.who && !E.who.gone) { base.set(E.who.x, E.who.y + (E.who.seat || 0), E.who.z); top.copy(base).y += h * 1.15; m.position.copy(base); m2.position.copy(base); } };
  F.seq(T + 0.3, (u, t, dt) => {
    follow(); const k = Math.sin(Math.min(1, t / (T + 0.3)) * Math.PI), w = Math.min(1, t / T);
    m.u.uA.value = Math.min(1, k * 1.6); m2.u.uA.value = m.u.uA.value * 0.7; m.u.uP.value.x = m2.u.uP.value.x = inward ? 1 - w : w;
    if (lamp) { lamp.i = 6 * k * (0.4 + 0.6 * F.flashK); lamp.pos.set(base.x, base.y + h * 0.6, base.z); }
    F.flat(G.glow, base.x, base.y + 0.03, base.z, r * 2, c, 1.2, k);
    F.dot(G.glow, base.x, base.y + h * 0.5, base.z, h * 0.7, c, 0.3, k, 0, 0.6);
    for (let i = 0, n = F.n(dt * 110 * k); i < n; i++) {
      const a = rand() * 6.283, rad = r * Math.sqrt(rand()) * 0.9, y = rand() * h, x = base.x + Math.cos(a) * rad, z = base.z + Math.sin(a) * rad;
      // horizontal filaments, as on the transporter pad
      const tang = rr(0.5, 1.5) * (rand() < 0.5 ? -1 : 1);
      if (i % 5 === 0) F.G(G.glint, x, base.y + y, z, { color: c, i: 4, s0: 0.12 * h / 1.8, s1: 0, life: 0.35, rot: 0 });
      else F.G(G.spark, x, base.y + y, z, { vx: -Math.sin(a) * tang + (inward ? -Math.cos(a) : Math.cos(a)) * 0.3, vy: inward ? -0.15 : 0.25, vz: Math.cos(a) * tang + (inward ? -Math.sin(a) : Math.sin(a)) * 0.3, color: c, i: 5, s0: 0.008 * h / 1.8, stretch: 0.12, life: rr(0.2, 0.5), fade: 'bell' });
    }
  }, () => { F.vol.put(m); F.vol.put(m2); lamp?.off(); });
  F.after(inward ? T * 0.85 : 0.05, () => { F.ring(V(base.x, base.y + 0.05, base.z), c, r * 2.5, 0.5, { flat: true, i: 1.5 }); F.flashAt(V(base.x, base.y + h / 2, base.z), c, h * 0.6, 0.3, 1.5); });
}

function appear(F, E) {
  const { base, h, r } = body(F, E), c = col(E.color ?? GOLD), T = E.dur || FXT.appearS, mid = base.clone().add(V(0, h / 2, 0)), k = h / 1.8;
  F.flashAt(mid, c, h * 0.7, 0.5, 0.8); F.G(G.glint, mid.x, mid.y, mid.z, { color: c, i: 1.6, s0: h * 0.5, s1: h * 0.2, life: 0.5, rot: 0, fade: 'fast', b3: r });
  F.pressure(V(base.x, base.y + 0.05, base.z), c, r * 3.5, 0.8, { flat: true, i: 1.8 });
  const m = F.vol.get('aura', c); span(m, base, base.clone().add(V(0, h * 1.2, 0)), r * 1.2, r * 1.5);
  const N = 20, P = new Float32Array(N * 3), hot = c.clone().multiplyScalar(2.5), pale = c.clone().lerp(WHITE, 0.4);
  const strand = (a0, w, o) => { const a = a0 + w * 7, rad = r * (1.5 - w * 0.7); P[o * 3] = base.x + Math.cos(a) * rad; P[o * 3 + 1] = base.y + w * h * 1.15; P[o * 3 + 2] = base.z + Math.sin(a) * rad; };
  F.seq(T, (u, t, dt) => {
    m.u.uA.value = Math.sin(u * Math.PI) * 0.4 * Math.min(1, framed(F, mid) / (h * 1.2));
    const head = Math.min(1.3, u * 1.6);
    for (let j = 0; j < 3; j++) { // three strands winding upward
      for (let i = 0; i < N; i++) strand(j * 2.094 + t * 2, sat(head - 0.45 * (1 - i / (N - 1))), i);
      F.rib.strip(P, N, w => 0.014 * k * w + 1e-4, hot, w => w * w * 0.8 * (1 - u * u), RB.energy); F.rib.strip(P, N, w => 0.08 * k * w + 1e-4, c, w => w * 0.4 * (1 - u * u), RB.soft);
      if (head < 1) for (let i = 0, n = F.n(dt * 40); i < n; i++) F.G(G.dot, P[N * 3 - 3], P[N * 3 - 2], P[N * 3 - 1], { vx: rs(0.3), vy: rr(0, 0.5), vz: rs(0.3), color: c, i: 4, s0: 0.014 * k, s1: 0, life: 0.7, drag: 1 });
    }
    if (rand() < dt * 16) F.G(G.glint, base.x + rs(r * 1.8), base.y + rand() * h * 1.15, base.z + rs(r * 1.8), { color: pale, i: 3, s0: rr(0.07, 0.17) * k, life: rr(0.4, 0.8), fade: 'bell', rot: 0 });
  }, () => F.vol.put(m));
  F.light(mid, c, 6 * Math.max(0.6, k * k), 8 * Math.max(0.6, k), T);
}

function shimmer(F, E) { // a wavering change of shape
  const { base, h, r } = body(F, E), c = col(E.color ?? 0xc0a0ff), T = E.dur || 1, k = h / 1.8;
  F.seq(T, (u, t, dt) => {
    const e = Math.sin(u * Math.PI);
    for (let i = 0; i < 4; i++) { const y = ((u * 2 + i / 4) % 1) * h; F.flat(G.ring, base.x, base.y + y, base.z, r * (1.2 + 0.3 * Math.sin(t * 20 + i)), c, 2.5, e, 0.1, 0.3); }
    for (let i = 0, n = F.n(dt * 80); i < n; i++) F.G(G.wisp, base.x + rs(r), base.y + rand() * h, base.z + rs(r), { vy: 0.8, vx: rs(0.5), color: c, i: 1.5, s0: 0.2 * k, s1: 0.4 * k, life: 0.5, fade: 'bell' });
    F.dot(G.glow, base.x, base.y + h / 2, base.z, h * 0.7, c, 0.8, e * (0.7 + 0.3 * Math.sin(t * 40)), 0, 0.6);
  });
  F.shock(base.clone().add(V(0, h / 2, 0)), h, 0.8, T); F.light(base.clone().add(V(0, h / 2, 0)), c, 8, 6, T);
}

function jump(F, E, out) {
  const { p, s } = E, c = col(E.color ?? 0xa8c8ff), th = E.thing, d = E.dir || (th?.fwd ? V(th.fwd.x, th.fwd.y, th.fwd.z) : V(0, 0, 1)), T = E.dur || FXT.warpJumpS;
  const L = (th?.size ? th.size[2] * th.scale : 2.2 * s), R = th?.size ? Math.min(th.size[0], th.size[1] * 1.5) * th.scale * 0.4 : 0.6 * s;
  const reach = Math.min(Math.max(L * 30, 150), Math.max(2100, L * 3)), hot = c.clone().multiplyScalar(2.5), A = V(), Bp = V(), N = 8, P = new Float32Array(N * 3), H = V();
  const at = p.clone();
  F.seq(T, (u, t) => {
    const k = out ? 1 - u * u : 1 - u * u;
    if (out) { const head = th && !th.gone ? Math.max(0, H.set(th.x, th.y, th.z).sub(at).dot(d)) : 0; A.copy(at).addScaledVector(d, reach * u * u * 0.5 - L * 0.5); Bp.copy(at).addScaledVector(d, Math.max(head + L * 0.5, reach * sat((u - 0.3) * 2))); }
    else { A.copy(at).addScaledVector(d, -reach * (1 - u) ** 2); Bp.copy(at); }
    for (let i = 0; i < N; i++) { const w = i / (N - 1); P[i * 3] = A.x + (Bp.x - A.x) * w; P[i * 3 + 1] = A.y + (Bp.y - A.y) * w; P[i * 3 + 2] = A.z + (Bp.z - A.z) * w; }
    const taper = w => R * (0.05 + 0.35 * w) * k;
    F.rib.strip(P, N, taper, hot, w => 0.3 + 0.7 * w, RB.energy); F.rib.strip(P, N, w => taper(w) * 3, c, 0.35 * k, RB.soft);
  });
  const flash = () => {
    F.flashAt(at, c, R * 4, 0.45, 2); F.G(G.flare, at.x, at.y, at.z, { color: c, i: 3 * (0.3 + 0.7 * F.flashK), s0: R * 0.6, asp: 12, life: 0.6, rot: 0, fade: 'fast', b3: R });
    F.G(G.glint, at.x, at.y, at.z, { color: c, i: 3.5, s0: R * 3.5, s1: R, life: 0.4, rot: 0, b3: R });
    F.ring(at, c, R * 3, 0.45, { axis: d, i: 0.7, w: 0.04, fill: 0 });
    for (let i = 0, n = F.n(30); i < n; i++) { const v = unit(); v.addScaledVector(d, -v.dot(d)).normalize().multiplyScalar(R * rr(4, 12)).addScaledVector(d, (out ? 1 : -1) * R * rr(0, 10)); F.G(G.spark, at.x, at.y, at.z, { vx: v.x, vy: v.y, vz: v.z, drag: 3, color: c, i: 5, s0: R * 0.04, stretch: 0.08, life: rr(0.3, 0.7) }); }
    F.light(at, c, 30 * R * R, R * 20, 0.5); F.shock(at, R * 6, 1, 0.5); F.kick(0.1 * F.looming(at, R * 8), 0.5, 0.04);
  };
  if (out) { F.after(0.12, flash); F.after(T * 0.6, () => { const e = at.clone().addScaledVector(d, reach); F.G(G.glint, e.x, e.y, e.z, { color: c, i: 6, s0: R * 8, s1: 0, life: 0.5, rot: 0 }); }); }
  else flash();
}

// ------------------------------------------------------------------ comic accents
// Accents are drawn a little in front of the head and never smaller than a readable size.
const viewH = (F, p) => F.cam.distanceTo(p) * Math.tan((F.R.cam.fov || 50) * Math.PI / 360) * 2;
const readable = (F, p, s) => Math.min(Math.max(s, viewH(F, p) * 0.025), Math.max(viewH(F, p) * 0.12, 1e-3));
// In a close-up the top of the head may be out of frame; bring the anchor down and aside so the accent shows.
const anchor = (F, p, room, out = V()) => {
  out.copy(p);
  const d = (p.x - F.cam.x) * F.camF.x + (p.y - F.cam.y) * F.camF.y + (p.z - F.cam.z) * F.camF.z; if (d <= 0) return out;
  const half = d * Math.tan((F.R.cam.fov || 50) * Math.PI / 360), y = (p.x - F.cam.x) * F.camU.x + (p.y - F.cam.y) * F.camU.y + (p.z - F.cam.z) * F.camU.z;
  const over = y + room - half * 0.92;
  if (over > 0 && over < half * 4) out.addScaledVector(F.camU, -over).addScaledVector(F.camR, Math.min(over, half * 0.5) * 0.8);
  return out;
};
// The camera may cut on the very tick an effect starts, so anchors are settled on the first frame drawn.
const later = (F, E, room, size) => { let at = null; return () => at || (at = anchor(F, E.top(), room * readable(F, E.top(), size * E.s) / size)); };
function accent(F, E, dur, draw, room = 0.3) {
  const at = E.top().clone(), q = V();
  F.seq(E.dur || dur, (u, t, dt) => { if (!E.who?.gone) E.top(at); draw(room ? anchor(F, at, room * readable(F, at, 0.1 * E.s) * 10, q) : at, u, t, dt, Math.min(1, (1 - u) * 5)); });
}
const off = (F, p, x, y, z = 0) => (z = Math.min(z, F.cam.distanceTo(p) * 0.15), V(p.x + F.camR.x * x + F.camU.x * y - F.camF.x * z, p.y + F.camR.y * x + F.camU.y * y - F.camF.y * z, p.z + F.camR.z * x + F.camU.z * y - F.camF.z * z));
const tintOf = E => (E.color !== undefined ? col(E.color) : undefined);

B.stars = (F, E) => {
  const n = 5, c = tintOf(E);
  accent(F, E, FXT.starsS, (p, u, t, dt, a) => {
    const s = readable(F, p, 0.1 * E.s) / 0.1, g = back(sat(t / 0.3));
    for (let i = 0; i < n; i++) {
      const an = t * 5 + i / n * 6.283, near = Math.sin(an), q = off(F, p, Math.cos(an) * 0.3 * s * g, (0.12 - near * 0.07 * g) * s + Math.sin(an * 2) * 0.03 * s, 0);
      F.ico(i % 2 ? I.sparkle : I.star, q.x, q.y, q.z, (i % 2 ? 0.08 : 0.11) * s * g * (1 + near * 0.18), a, Math.sin(t * 6 + i) * 0.4, i % 2 ? (c || STAR) : c);
    }
  });
};
const STAR = new THREE.Color(1, 0.9, 0.5);
B.bonk = (F, E) => {
  const at = later(F, E, 0.4, 0.3), dx = (rand() < 0.5 ? -1 : 1) * rr(0.08, 0.16), rot = rr(-0.5, 0.5), icon = rand() < 0.7 ? I.bonk : I.bonk2, c = tintOf(E); let s = 1, p = null;
  const bits = Array.from({ length: 5 }, (_, i) => ({ a: i / 5 * 6.283 + rr(0, 0.8), v: rr(0.5, 0.8) }));
  F.seq(E.dur || FXT.bonkS, (u, t) => {
    if (!p) { s = readable(F, at(), 0.3 * E.s) / 0.3; p = E.who ? off(F, at(), dx * s, 0.14 * s, 0.3 * s) : off(F, at(), dx * 0.5 * s, 0.05 * s, 0.3 * s); }
    const g = back(sat(t / 0.12)), a = 1 - sat((u - 0.6) / 0.4), sq = 1 + Math.sin(t * 50) * 0.08 * (1 - u);
    F.ico(icon, p.x, p.y, p.z, (E.who ? 0.24 : 0.3) * s * g * (1 + u * 0.2), a, rot, c, sq);
    for (const b of bits) { const r = (0.2 + b.v * (1 - (1 - u) ** 2) * 0.6) * s, q = off(F, p, Math.cos(b.a) * r, Math.sin(b.a) * r - u * u * 0.2 * s); F.ico(I.star, q.x, q.y, q.z, 0.07 * s * g, a, t * 8 + b.a); }
  });
};
function rising(F, E, icons, { n = 5, size = 0.1, colors, every = 0.18, life = 1.4, sway = 0.1, rise = 0.5, spread = 0.3 } = {}) {
  for (let i = 0; i < n; i++) {
    const x0 = ((i % 2 ? 1 : -1) * rr(0.2, 1)) * spread, ph = rand() * 6, sz = size * rr(0.75, 1.25), icon = pick(icons), c = tintOf(E) || (colors ? col(pick(colors)) : undefined), at = later(F, E, rise + 0.2, sz);
    F.seq(life, (u, t) => {
      const start = at(), s = readable(F, start, sz * E.s) / sz, q = off(F, start, (x0 + Math.sin(t * 4 + ph) * sway * u) * s, (0.1 + rise * (1 - (1 - u) ** 1.5)) * s, 0.2);
      const g = back(sat(t / 0.25)) * (1 + 0.06 * Math.sin(t * 12 + ph));
      F.ico(icon, q.x, q.y, q.z, sz * s * g, 1 - sat((u - 0.7) / 0.3), Math.sin(t * 4 + ph) * 0.25, c);
    }, null, i * every);
  }
}
B.hearts = (F, E) => rising(F, E, [I.heart], { n: E.o.n || 6, size: 0.11 });
B.notes = (F, E) => rising(F, E, [I.note, I.notes], { n: E.o.n || 5, size: 0.11, colors: [0x60b8ff, 0xffc830, 0xff70b0, 0x70e080], every: 0.25, sway: 0.2 });
B.zzz = (F, E) => {
  for (let i = 0; i < 3; i++) {
    const at = later(F, E, 0.65, 0.1);
    F.seq(2, (u, t) => { const start = at(), s = readable(F, start, 0.1 * E.s) / 0.1, q = off(F, start, (0.1 + u * 0.35 + Math.sin(t * 3) * 0.05) * s, (0.08 + u * 0.45) * s, 0.2); F.ico(I.z, q.x, q.y, q.z, (0.06 + u * 0.1) * s * back(sat(t / 0.3)), 1 - sat((u - 0.7) / 0.3), -0.2 + Math.sin(t * 2.5) * 0.15, tintOf(E)); }, null, i * 0.55);
  }
};
B.sweat = (F, E) => {
  for (let i = 0; i < 5; i++) {
    const sd = i % 2 ? 1 : -1, v = rr(0.5, 0.9), up = rr(0.6, 1.1), at = later(F, E, 0.1, 0.07);
    F.seq(0.7, (u, t) => {
      const start = at(), s = readable(F, start, 0.07 * E.s) / 0.07, x = sd * (0.12 + v * t * 0.6), y = -0.05 + up * t * 0.6 - 2.2 * t * t, vy = up * 0.6 - 4.4 * t;
      const q = off(F, start, x * s, y * s, 0.2); F.ico(I.drop, q.x, q.y, q.z, 0.065 * s * back(sat(t / 0.12)), 1 - sat((u - 0.7) / 0.3), Math.atan2(sd * v * 0.6, -vy), tintOf(E));
    }, null, i * 0.12);
  }
};
B.tears = (F, E) => { // twin fountains, in the grand cartoon manner
  const T = E.dur || 1.8, c = E.color ?? 0x70c0ff, eye = V(); let acc = 0;
  const s = E.s * (E.who ? E.h / 1.75 : 1), f = E.fwd || V(0, 0, 1), r = V(-f.z, 0, f.x);
  // arcs lean toward the screen so that both read from any side
  const side = V(F.camR.x, 0, F.camR.z).normalize().lerp(r.clone().multiplyScalar(r.dot(F.camR) < 0 ? -1 : 1), 0.4).normalize();
  accent(F, { ...E, dur: T }, T, (p, u, t, dt) => {
    if (!E.who?.gone) E.eyes(eye);
    acc += dt * 30 * Math.max(0.5, F.k);
    while (acc > 1) { acc--; for (const sd of [-1, 1]) {
      const sp = (1.1 + Math.sin(t * 9) * 0.25) * s, x = eye.x + side.x * sd * 0.05 * s, z = eye.z + side.z * sd * 0.05 * s, o = { vx: (side.x * sd + f.x * 0.2) * sp + rs(0.08 * s), vy: 1.2 * s + rs(0.12 * s), vz: (side.z * sd + f.z * 0.2) * sp + rs(0.08 * s), grav: 7 * s, life: 0.6, fade: 'hold' };
      if (rand() < 0.4) F.I(I.drop, x, eye.y, z, { ...o, s0: 0.045 * s, rot: sd * 0.5, color: E.color ?? 0xffffff }); else F.S(S.drop, x, eye.y, z, { ...o, color: c, s0: 0.012 * s, stretch: 0.04 });
    } }
  }, 0);
};
function badge(F, E, icon, { size = 0.16, dur = 1.3, x = 0.24, y = 0.08, shake = 0, pulse = 0 } = {}) {
  const c = tintOf(E);
  accent(F, E, dur, (p, u, t, dt, a) => {
    const s = readable(F, p, size * E.s), k = s / size, g = back(sat(t / 0.22)) * (1 + pulse * Math.max(0, Math.sin(t * 14))), q = off(F, p, x * k + (shake ? rs(shake) * s : 0), y * k + s * 0.5, 0.25 * k);
    F.ico(icon, q.x, q.y, q.z, s * g, a, shake ? Math.sin(t * 40) * 0.1 : Math.sin(t * 5) * 0.08, c);
  });
}
B.anger = (F, E) => { badge(F, E, I.anger, { size: 0.13, shake: 0.06, pulse: 0.25, dur: 1.5 }); const p = E.top(); for (const sd of [-1, 1]) F.smoke(off(F, p, sd * 0.15 * E.s, -0.05), { n: 3, s: E.s * 0.5, color: 0xffffff, size: 0.15, grow: 3, speed: 0.5, up: 1.5, dir: F.camR.clone().multiplyScalar(sd * 2), life: 0.8, a: 0.5, delay: 0.5 }); };
B.alert = (F, E) => badge(F, E, I.bang, { x: 0, y: 0.06, size: 0.18, dur: 1 });
B.question = (F, E) => badge(F, E, I.query, { x: 0.1, y: 0.06, size: 0.16 });
B.idea = (F, E) => { badge(F, E, I.bulb, { x: 0, y: 0.08, size: 0.16 }); const p = E.top().clone(); p.y += 0.4 * E.s; F.flashAt(p, 0xffe080, 0.5 * E.s, 0.5, 2); };
B.dizzy = (F, E) => accent(F, E, 1.6, (p, u, t, dt, a) => { const s = readable(F, p, 0.15 * E.s), q = off(F, p, 0, s * 1.4, 0.2); F.ico(I.swirl, q.x, q.y, q.z, s * back(sat(t / 0.22)), a, -t * 7, tintOf(E)); });
B.greed = (F, E) => badge(F, E, I.dollar, { size: 0.15, pulse: 0.1 });
B.doom = (F, E) => badge(F, E, I.skull, { size: 0.14, shake: 0.03 });
B.gasp = (F, E) => badge(F, E, I.lines, { x: 0, y: 0.02, size: 0.2, dur: 0.6 });
B.check = (F, E) => badge(F, E, I.tick, { x: 0, size: 0.14, dur: 1 });
B.heartbreak = (F, E) => badge(F, E, I.broken, { x: 0, y: 0.06, size: 0.16, shake: 0.03 });
B.alarm = (F, E) => {
  const c = col(E.color ?? 0xff2010), p = E.who ? E.top().clone().add(V(0, 0.15, 0)) : E.p, s = E.s;
  for (let i = 0; i < 3; i++) { F.ring(p, c, 1 * s, 0.5, { i: 2, delay: i * 0.22, w: 0.06, fill: 0 }); F.after(i * 0.22, () => { F.flashAt(p, c, 0.7 * s, 0.2, 4); F.light(p, c, 12 * s, 8 * s, 0.18); }); }
  if (E.who || E.o.icon) badge(F, E, I.bang, { x: 0, y: 0.25, size: 0.17, dur: 0.9, shake: 0.04 });
};
B.stink = (F, E) => {
  const c = E.color ?? 0x8aa040, { p, s } = E;
  F.smoke(p, { n: 7, s, color: c, size: 0.4, grow: 2.2, speed: 0.5, up: 0.4, life: 2.4, a: 0.5, shape: S.wisp, spread: 0.4, delay: 0.5 });
  for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.25; F.seq(1.6, (u, t) => { const k = readable(F, p, 0.15 * s) / 0.15, q = off(F, p, (x + Math.sin(t * 5 + i) * 0.04) * k, (0.2 + u * 0.5) * k, 0.2); F.ico(I.stink, q.x, q.y, q.z, 0.16 * k, Math.sin(u * Math.PI) * 0.9, Math.sin(t * 4 + i) * 0.15, undefined, 0.8 + 0.2 * Math.sin(t * 8)); }, null, i * 0.2); }
};

// ------------------------------------------------------------------ light
B.flash = (F, E) => {
  const { p, s } = E, c = col(E.color ?? 0xffffff), T = E.dur || 0.35;
  F.flashAt(p, c, 1.4 * s, T, 3.5); F.flashAt(p, 0xffffff, 0.5 * s, T * 0.5, 5);
  F.G(G.glint, p.x, p.y, p.z, { color: c, i: 5 * (0.4 + 0.6 * F.flashK), s0: 1.3 * s, s1: 0.6 * s, life: T, rot: 0, fade: 'fast' });
  F.G(G.flare, p.x, p.y, p.z, { color: c, i: 3 * (0.4 + 0.6 * F.flashK), s0: 0.15 * s, asp: 12, life: T, rot: 0, fade: 'fast' });
  F.light(p, c, 20 * s ** 1.6, 12 * s, T); F.kick(0.15 * F.looming(p, 3 * s), 0, 0.03);
};

// ------------------------------------------------------------------ extras
B.lightning = (F, E) => {
  const c = col(E.color ?? 0xa8c0ff), q = E.to || E.p, p = E.to ? E.p : E.p.clone().add(V(rs(8), 40 * E.s, rs(8))), T = E.dur || 0.5, w = 0.4 * E.s * (E.to ? 0.3 : 1);
  const len = p.distanceTo(q), P = new Float32Array(65 * 3), forks = []; let hold = -1;
  const hot = c.clone().multiplyScalar(4);
  F.seq(T, (u, t) => {
    if (t > hold) { hold = t + 0.09; jag(P, p, q, 6, len * 0.1, rand); forks.length = 0; for (let i = 0; i < 5; i++) { const k = (8 + rand() * 40) | 0, o = V(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]), e = o.clone().addScaledVector(q.clone().sub(p), 0.2).add(unit().multiplyScalar(len * 0.15)), Q = new Float32Array(17 * 3); jag(Q, o, e, 4, len * 0.04, rand); forks.push(Q); } }
    const a = (1 - u * u) * (1 - F.flashK * 0.4 * (Math.sin(t * 40) > 0.5 ? 1 : 0));
    F.rib.strip(P, 65, w, hot, a, RB.energy); F.rib.strip(P, 65, w * 5, c, a * 0.4, RB.soft);
    for (const Q of forks) F.rib.strip(Q, 17, x => w * 0.6 * (1 - x), hot, a * 0.7, RB.energy);
    F.dot(G.glow, q.x, q.y, q.z, w * 20, c, 3, 1 - u);
  });
  F.light(q, c, 200, 60 * E.s, T); F.kick(0.25, 0.3, 0.05); F.sparks(q, { n: 20, color: c, color1: c, s: E.s * 2, speed: 6 });
  if (F.R.sky?.u && !E.to) { const fl = F.R.sky.u.uFlash; F.seq(T, u => { fl.value = (1 - u) * 0.5 * F.flashK; }, () => { fl.value = 0; }); }
};
B.firework = (F, E) => {
  const c = E.color ?? pick(PARTY), c2 = pick(PARTY), { p, s } = E;
  F.flashAt(p, c, 4 * s, 0.4, 4);
  for (let i = 0, n = F.n(90); i < n; i++) { const v = unit().multiplyScalar(9 * s * rr(0.85, 1)); F.G(G.spark, p.x, p.y, p.z, { vx: v.x, vy: v.y, vz: v.z, drag: 1.6, grav: 2.5 * s, color: i % 3 ? c : c2, i: 8, i1: 4, s0: 0.16 * s, stretch: 0.16, life: rr(1.4, 2.1), fade: 'hold' }); if (i % 3 === 0) F.G(G.glow, p.x, p.y, p.z, { vx: v.x, vy: v.y, vz: v.z, drag: 1.6, grav: 2.5 * s, color: i % 2 ? c : c2, i: 1.5, s0: 0.6 * s, s1: 0.2 * s, life: 1.5, tw: 12 }); }
  F.smoke(p, { n: 4, s: s * 3, color: 0x666666, life: 3, a: 0.2 }); F.light(p, c, 100 * s, 50 * s, 0.8);
};
B.skid = (F, E) => { // twin black streaks from p to `to`
  const q = aim(E, 6), d = q.clone().sub(E.p), len = d.length(); if (len < 0.01) return;
  if (F.env.space || E.o.air) { // burnt into the vacuum itself, somehow
    const side = V().crossVectors(d, V(0, 1, 0)).normalize().multiplyScalar(0.8 * E.s), T = E.dur || 4;
    for (const sd of [-1, 1]) for (let i = 0; i < 2; i++) {
      const o = side.clone().multiplyScalar(sd * (1 + i * 0.25)), N = 12, P = new Float32Array(N * 3), dark = new THREE.Color(0.02, 0.02, 0.02), lit = new THREE.Color(0.5, 0.5, 0.55);
      F.seq(T, (u, t) => { const g = Math.max(0.02, Math.min(1, t / 0.5)); for (let k = 0; k < N; k++) { const w = k / (N - 1) * g; P[k * 3] = E.p.x + d.x * w + o.x; P[k * 3 + 1] = E.p.y + d.y * w + o.y; P[k * 3 + 2] = E.p.z + d.z * w + o.z; } const a = 1 - sat((u - 0.7) / 0.3); F.rib.strip(P, N, w => 0.09 * E.s * (0.3 + w), F.env.space ? lit : dark, a * (F.env.space ? 0.5 : 0.9), F.env.space ? RB.streak : RB.smoke, { len: E.s }); });
    }
    return;
  }
  const m = E.p.clone().lerp(q, 0.5); m.y = F.floorAt(m.x, m.y + 1, m.z);
  F.scar(SCAR.skid, m, 1.1 * E.s, { len: len / 2, along: d, n: F.groundNormal(m.x, m.z, m.y, 1), life: E.dur || FXT.scarS });
  for (let i = 0; i < 6; i++) F.after(i * 0.05, () => F.smoke(E.p.clone().lerp(q, i / 6), { n: 2, s: E.s, color: F.env.sand ? dustColor(F) : 0xaaaaaa, size: 0.4, life: 1.5, a: 0.3 }));
};
B.coins = (F, E) => { const f = F.floorAt(E.p.x, E.p.y, E.p.z); for (let i = 0; i < F.n(16); i++) F.I(I.coin, E.p.x, E.p.y, E.p.z, { vx: rs(1.8) * E.s, vy: rr(3, 5) * E.s, vz: rs(1.8) * E.s, grav: 12 * E.s, s0: 0.06 * E.s, life: 1.5, floor: f + 0.05, bounce: 0.5, fade: 'hold', delay: i * 0.02 }); glitter(F, { ...E, color: GOLD, s: E.s * 0.7 }); };
B.jam = (F, E) => B.splat(F, { ...E, color: E.color ?? JAM });
B.magic = (F, E) => { glitter(F, E); F.pressure(E.p, E.color ?? GOLD, 1.2 * E.s, 0.6, { i: 1.5 }); for (let i = 0; i < F.n(30); i++) { const a = i * 0.5; F.G(G.glint, E.p.x + Math.cos(a) * 0.5 * E.s, E.p.y - 0.5 * E.s + i * 0.04 * E.s, E.p.z + Math.sin(a) * 0.5 * E.s, { vy: 0.5, color: E.color ?? GOLD, i: 4, s0: 0.12 * E.s, s1: 0, life: 0.6, delay: i * 0.02 }); } };

export const BURSTS = Object.assign(B, {
  sparks, laser, muzzle, impact, clang, fizzle, scorch, shockwave, glitter, appear, shimmer,
  zap: (F, E) => zap(F, E, GREEN), zapGold: (F, E) => zap(F, E, GOLD),
  explode: (F, E) => explode(F, E, false), bigExplode: (F, E) => explode(F, E, true),
  beamIn: (F, E) => transport(F, E, true), beamOut: (F, E) => transport(F, E, false),
  warpOut: (F, E) => jump(F, E, true), warpIn: (F, E) => jump(F, E, false),
});
// Effects that belong at the head of whoever they are played on.
export const AT_HEAD = new Set(['stars', 'bonk', 'hearts', 'notes', 'zzz', 'sweat', 'tears', 'anger', 'alert', 'question', 'idea', 'dizzy', 'heartbreak', 'greed', 'doom', 'gasp', 'check']);
