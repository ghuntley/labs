// Captured motion from the animator's bank (assets/anim/motion.bin, credited in assets/folk/CREDITS.md),
// cut into seamless loops for crowds. Every helper returns false when the bank or a clip is missing.
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { clamp } from '../../../../games/shrek-2/core/math.js';
import { C, mix } from './solver/body.js';
import { Pose, ease } from './solver/pose.js';
import { decode, BANK, clip, at, frameBuf, fitArm, layer, play, MASK, M, MA0, MAN } from './solver/motion.js';

const file = process.env.S2_MOTION || resolve(import.meta.dirname, '../../../../games/shrek-2/assets/anim/motion.bin');
if (existsSync(file)) { const b = readFileSync(file); decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
export const captured = () => BANK.ready;
export const find = (n, c) => (c.fem && clip(n + '_f')) || clip(n);

let Q1, Q2;
const scratch = P => { Q1 ||= new Pose(P.B); Q2 ||= new Pose(P.B); Q1.B = Q2.B = P.B; };
const buf = frameBuf();

const idleOf = (c, i) => (c.heavy ? 'idle_heavy' : c.small ? 'idle_lively' : `idle_${c.fem ? 'f' : 'm'}${1 + (i % 3)}`);

// Movement of a captured loop about its mean, laid over P so that u = 0 and u = 1 meet.
// The window [from, from + dur] is cross-faded with what follows it.
export function live(P, u, c, dur, o = {}) {
  const k = find(o.clip || idleOf(c, o.i || 0), c); if (!k) return false;
  const span = Math.min(dur, k.dur * 0.75), fade = Math.min(1.2, span * 0.25), from = ((o.i || 0) * 3.7 + (o.from || 0)) % (k.dur - span - fade + 1e-3);
  const t = from + u * span, L = { arms: o.arms ?? 0.3, neck: o.neck ?? 0.8, lim: 0.35, cap: 0.3, upper: !!o.upper }, w = o.w ?? 1.2;
  scratch(P);
  if (u * span < fade) {
    Q1.copy(P); layer(Q1, k, t + span, w, L); layer(P, k, t, w, L); mix(P.v, Q1.v, P.v, ease(u * span / fade));
  } else layer(P, k, t, w, L);
  P.v[C.hy] = Math.min(P.v[C.hy], 0.01 * P.B.leg);
  return true;
}

// A one-shot fidget or reaction played once inside the loop, between u0 and u1.
export function once(P, u, c, name, u0 = 0.1, u1 = 0.9, o = {}) {
  const k = find(name, c); if (!k) return false;
  if (u <= u0 || u >= u1) return true;
  const x = (u - u0) / (u1 - u0), w = ease(x / 0.22) * (1 - ease((x - 0.72) / 0.28)) * (o.w ?? 1);
  scratch(P); Q1.copy(P);
  const t = x * k.dur;
  play(Q1, k, t, 1, { upper: true, neck: o.neck ?? 0.8, mask: MASK.upper, out: c.out || 0 });
  if (!k.upper) layer(Q1, k, t, 0.8, { arms: 0, lower: true });
  mix(P.v, P.v, Q1.v, w);
  return true;
}

const pools = {};
function pool(f, fem) {
  const key = `talk_${f}_${fem ? 'f' : 'm'}`;
  if (!clip(key + '1')) return null;
  return (pools[key] ||= Object.values(BANK.clips).filter(c => c.name.startsWith(key) && /\d$/.test(c.name)).sort((a, b) => a.e - b.e));
}
const MIR = [M.hx, M.twist, M.lean, M.turn, M.tilt, M.hipTwist, M.hipTilt];
function mirror(m) {
  for (const i of MIR) m[i] = -m[i];
  let t = m[M.shL]; m[M.shL] = m[M.shR]; m[M.shR] = t; t = m[M.fwdL]; m[M.fwdL] = m[M.fwdR]; m[M.fwdR] = t;
  for (let i = 0; i < MAN; i++) { t = m[MA0 + i]; m[MA0 + i] = m[MA0 + MAN + i]; m[MA0 + MAN + i] = t; }
  for (let k = 0; k < 2; k++) for (const i of [0, 3, 6, 9]) m[MA0 + k * MAN + i] *= -1;
}

// One captured gesture at phase x of its phrase.
function gesture(Q, k, x, c, o = {}) {
  const B = Q.B, v = Q.v, amp = o.amp ?? 1, g = o.big ?? 1.15;
  at(k, x * k.dur, buf);
  for (let i = 0; i < 2; i++) {
    const a = MA0 + i * MAN, sg = i ? -1 : 1, w = clamp((buf[a + 1] + 0.9) / 0.4), gg = 1 + (g - 1) * w;
    buf[a] = sg * (buf[a] * sg * gg + B.stout * 0.12 * w); buf[a + 1] = -0.6 + (buf[a + 1] + 0.6) * gg + B.stout * 0.15 * w; buf[a + 2] = 0.3 + (buf[a + 2] - 0.3) * gg;
  }
  if (o.flip) mirror(buf);
  const F = { head: 0.6, out: c.out || 0 };
  fitArm(Q, 0, buf, F); fitArm(Q, 1, buf, F);
  v[C.bend] += clamp(buf[M.bend], -0.2, 0.2) * amp; v[C.twist] += clamp(buf[M.twist], -0.35, 0.35) * amp; v[C.lean] += clamp(buf[M.lean], -0.2, 0.2) * amp;
  v[C.nod] += clamp(buf[M.nod], -0.25, 0.25) * amp; v[C.turn] += clamp(buf[M.turn], -0.4, 0.4) * 0.6 * amp; v[C.tilt] += clamp(buf[M.tilt], -0.2, 0.2) * amp;
  v[C.shL] += clamp(buf[M.shL], -0.1, 0.25) * 0.6; v[C.shR] += clamp(buf[M.shR], -0.1, 0.25) * 0.6;
  v[C.hx] += buf[M.hx] * B.leg * 0.6 * amp; v[C.hz] += buf[M.hz] * B.leg * 0.6 * amp;
}

// A run of captured gestures around the loop. picks: [[family, share of energy 0..1], ...]
export function chatter(P, u, c, picks, o = {}) {
  const list = picks.map(([f, e]) => { const p = pool(f, c.fem); return p && p[Math.min(p.length - 1, Math.floor(e * p.length))]; });
  if (list.some(k => !k)) return false;
  const n = list.length, s = u * n, i = Math.floor(s) % n, x = s - Math.floor(s), fade = 0.25;
  const one = (Q, j, y) => gesture(Q, list[j], clamp(y), c, { ...o, flip: (j + (o.seed || 0)) % 3 === 0 });
  scratch(P);
  Q1.copy(P); one(Q1, i, x * 0.85);
  if (x < fade) { Q2.copy(P); one(Q2, (i + n - 1) % n, 0.85 + x * 0.6); mix(Q1.v, Q2.v, Q1.v, ease(x / fade)); }
  mix(P.v, P.v, Q1.v, o.w ?? 1);
  return true;
}
