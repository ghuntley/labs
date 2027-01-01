// Enemy attacks as pure functions of time. The realm publishes a record
// { id, k, x, z, a, t0, p, s } and every client derives the same shapes from it.
//   k kind, x/z origin, a angle, t0 start (realm seconds), p parameter, s source enemy id
import { TAU, clamp } from './util.js';

// wind: telegraph seconds. act: live seconds. Shape-specific sizes in metres.
export const ATK = {
  // --- melee
  bite: { shape: 'line', wind: 0.42, act: 0.2, len: 4.2, wid: 1.1, move: true },
  cleave: { shape: 'arc', wind: 0.62, act: 0.14, r: 3.3, arc: 2.3 },
  bash: { shape: 'line', wind: 0.7, act: 0.3, len: 6, wid: 2.0, move: true },
  burst: { shape: 'disc', wind: 0.85, act: 0.15, r: 3.2 },
  stomp: { shape: 'disc', wind: 0.85, act: 0.15, r: 2.6 },
  // --- shots
  triple: { shape: 'shots', wind: 0.6, n: 3, gap: 0.16, spread: 0, mps: 11, life: 1.9, r: 0.32 },
  snipe: { shape: 'beam', wind: 0.95, lock: 0.6, act: 0.16, len: 26, wid: 0.7 },
  ring8: { shape: 'shots', wind: 0.7, n: 10, ring: true, mps: 7, life: 3, r: 0.34 },
  // --- harbourmaster
  slam: { shape: 'disc', wind: 0.95, act: 0.18, r: 4.6, big: true },
  quake: { shape: 'wave', wind: 0.95, act: 1.5, r0: 3, r1: 17, wid: 1.1 },
  charge: { shape: 'line', wind: 0.9, act: 0.55, len: 22, wid: 4.2, move: true, big: true },
  sweep: { shape: 'sweep', wind: 1.0, act: 1.7, len: 20, wid: 1.3, arc: 1.9 },
  drop: { shape: 'disc', wind: 1.15, act: 0.15, r: 2.7, big: true },
  fan: { shape: 'shots', wind: 0.6, n: 7, spread: 1.3, mps: 10, life: 2.6, r: 0.4 },
  // --- mother reel
  spiral: { shape: 'shots', wind: 0.8, n: 36, gap: 0.07, arms: 3, spin: 0.21, mps: 6, life: 3.4, r: 0.3, r0: 2.6 },
  bloom: { shape: 'shots', wind: 0.85, n: 14, ring: true, waves: 2, wgap: 0.7, mps: 7, life: 3.0, r: 0.32, r0: 2.6 },
  tape: { shape: 'beam', wind: 1.05, act: 0.35, len: 40, wid: 1.8, mid: true },
  seeker: { shape: 'shots', wind: 0.55, n: 5, spread: 0.7, gap: 0.07, mps: 12, life: 2.2, r: 0.36 },
  // --- queen
  rend: { shape: 'line', wind: 0.62, act: 0.16, len: 13, wid: 2.2, move: true },
  crescent: { shape: 'arc', wind: 0.58, act: 0.14, r: 4.6, arc: 3.2 },
  crown: { shape: 'shots', wind: 0.8, n: 18, ring: true, waves: 2, wgap: 0.6, mps: 8, life: 3, r: 0.32, r0: 1.6 },
  lances: { shape: 'beam', wind: 0.9, act: 0.25, len: 30, wid: 1.5 },
  star: { shape: 'disc', wind: 1.1, act: 0.15, r: 2.3 },
  nova: { shape: 'wave', wind: 0.8, act: 1.6, r0: 1, r1: 22, wid: 1.0 },
  eclipse: { shape: 'safe', wind: 2.8, act: 0.4, r: 4, outer: 40 },
  halo: { shape: 'sweep', wind: 0.9, act: 2.4, len: 22, wid: 1.2, arc: 2.6, twin: true },
};
export const ATK_IDS = Object.keys(ATK);

export function shotCount(d) { return d.n * (d.waves || 1); }
const spiralGap = d => d.gap * d.arms * 0.75;
// Seconds from t0 until nothing of this attack remains.
export function total(att) {
  const d = ATK[att.k];
  if (d.shape !== 'shots') return d.wind + d.act;
  const spread = d.waves ? (d.waves - 1) * d.wgap : d.arms ? (d.n / d.arms) * spiralGap(d) : (d.gap || 0) * d.n;
  return d.wind + spread + d.life;
}

// Fills out {x, z, a, live}. Returns false when the shot is not in flight.
export function shotAt(att, i, t, out) {
  const d = ATK[att.k];
  let delay = 0, a = att.a;
  if (d.ring) {
    const wv = Math.floor(i / d.n), j = i % d.n;
    delay = wv * (d.wgap || 0);
    a += ((j + (wv % 2) * 0.5) / d.n) * TAU;
  } else if (d.arms) {
    const step = Math.floor(i / d.arms), arm = i % d.arms;
    delay = step * spiralGap(d);
    a += (arm / d.arms) * TAU + step * d.spin * (att.p < 0 ? -1 : 1) * 1.6;
  } else {
    delay = i * (d.gap || 0);
    if (d.spread) a += (i / (d.n - 1) - 0.5) * d.spread;
    else a += (att.p || 0) * 0.01;
  }
  const age = t - att.t0 - d.wind - delay;
  if (age < 0 || age > d.life) return false;
  const r = (d.r0 || 0.8) + age * d.mps;
  out.x = att.x + Math.cos(a) * r; out.z = att.z + Math.sin(a) * r; out.a = a; out.age = age;
  return true;
}
export const lineLen = att => (ATK[att.k].move && att.p > 0 ? att.p : ATK[att.k].len);

// Current angle of a sweeping beam.
export function sweepAngle(att, t) {
  const d = ATK[att.k], u = clamp((t - att.t0 - d.wind) / d.act, 0, 1), dir = att.p < 0 ? -1 : 1;
  const e = u * u * (3 - 2 * u) * 0.4 + u * 0.6;
  return att.a + dir * (e - 0.5) * d.arc;
}
export function waveR(att, t) {
  const d = ATK[att.k], u = clamp((t - att.t0 - d.wind) / d.act, 0, 1);
  return d.r0 + (d.r1 - d.r0) * u;
}
// How far along a moving strike the attacker is.
export function moveU(att, t) {
  const d = ATK[att.k];
  return clamp((t - att.t0 - d.wind) / d.act, 0, 1);
}

function segD(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l ? clamp(((px - ax) * dx + (pz - az) * dz) / l, 0, 1) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}

// Is the point inside the footprint of a non-shot attack (regardless of timing)?
export function inside(att, x, z, r = 0.3, t = att.t0 + ATK[att.k].wind) {
  const d = ATK[att.k], dx = x - att.x, dz = z - att.z, dist = Math.hypot(dx, dz);
  switch (d.shape) {
    case 'disc': return dist < d.r + r * 0.5;
    case 'safe': return dist > d.r && dist < d.outer;
    case 'arc': {
      if (dist > d.r + r * 0.5) return false;
      if (dist < 0.8) return true;
      let da = Math.atan2(dz, dx) - att.a; da = Math.atan2(Math.sin(da), Math.cos(da));
      return Math.abs(da) < d.arc / 2 + 0.1;
    }
    case 'line': case 'beam': {
      const L = d.shape === 'line' ? lineLen(att) : d.len, c = Math.cos(att.a), s = Math.sin(att.a);
      const back = d.mid ? L / 2 : 0, fwd = d.mid ? L / 2 : L;
      return segD(x, z, att.x - c * back, att.z - s * back, att.x + c * fwd, att.z + s * fwd) < d.wid / 2 + r * 0.5;
    }
    case 'wave': return Math.abs(dist - waveR(att, t)) < d.wid / 2 + r * 0.5;
    case 'sweep': {
      const a = sweepAngle(att, t), c = Math.cos(a) * d.len, s = Math.sin(a) * d.len, k = d.twin ? -1 : 0;
      return segD(x, z, att.x + c * k, att.z + s * k, att.x + c, att.z + s) < d.wid / 2 + r * 0.5;
    }
  }
  return false;
}

// Does a non-shot attack hurt during [tPrev, t]?
export function hits(att, x, z, r, tPrev, t) {
  const d = ATK[att.k];
  if (d.shape === 'shots') return false;
  const s = att.t0 + d.wind, e = s + d.act;
  if (t < s || tPrev > e) return false;
  if (d.shape === 'line' && d.move) {
    // only the stretch swept by the attacker in this interval
    const L = lineLen(att), c = Math.cos(att.a), sn = Math.sin(att.a);
    const u0 = moveU(att, tPrev) * L, u1 = Math.min(L, moveU(att, t) * L + 0.6);
    return segD(x, z, att.x + c * u0, att.z + sn * u0, att.x + c * u1, att.z + sn * u1) < d.wid / 2 + r * 0.5;
  }
  return inside(att, x, z, r, clamp(t, s, e));
}
