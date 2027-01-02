// Captured motion, baked into body-independent channels and fitted to each body as it plays.
// Built by tests/shrek-2/anim/mocap/build.mjs. Sources are credited in assets/anim/CREDITS.md.
import { clamp, lerp, smooth } from '../core/math.js';
import { C, A, G, ARM0, ARMN, LEG0, LEGN, SIZE, mix } from './body.js';
import { Pose } from './pose.js';
import { ANIM as T } from './tuning.js';

// ---------------------------------------------------------------- layout
// Lengths of the trunk and legs are in leg lengths, of the arms in arm lengths. Angles follow pose.js.
// Arms are given from the shoulder in the chest's frame. Legs are given from the neutral ankle spot,
// in the clip's frame, or in the frame of the whole-body rotation when the clip is `free`.
export const BODY_CH = ['hx', 'hy', 'hz', 'pitch', 'yaw', 'roll', 'hipPitch', 'hipTwist', 'hipTilt', 'bend', 'twist', 'lean', 'nod', 'turn', 'tilt', 'shL', 'shR', 'fwdL', 'fwdR'];
export const ARM_CH = ['x', 'y', 'z', 'px', 'py', 'pz', 'fx', 'fy', 'fz', 'nx', 'ny', 'nz', 'curl', 'idx'];
export const LEG_CH = ['x', 'y', 'z', 'kx', 'ky', 'kz', 'pitch', 'yaw', 'roll', 'down'];
export const M = {}; BODY_CH.forEach((n, i) => (M[n] = i));
export const MA = {}; ARM_CH.forEach((n, i) => (MA[n] = i));
export const MG = {}; LEG_CH.forEach((n, i) => (MG[n] = i));
export const MA0 = BODY_CH.length, MAN = ARM_CH.length, MG0 = MA0 + 2 * MAN, MGN = LEG_CH.length, MSIZE = MG0 + 2 * MGN;
// Proportions of the performer every clip is normalised to, in arm lengths.
export const REF = { shx: 0.35, torso: 0.95, headY: 0.42, headZ: 0.05, headR: 0.2, front: 0.24 };

// ---------------------------------------------------------------- bank
// File: 'S2MO', u32 header length, JSON header, then for each clip and channel a range and one byte per frame.
export const BANK = { clips: {}, ready: false, file: 'assets/anim/motion.bin' };

export function decode(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x4f4d3253) throw new Error('not a motion bank');
  const hl = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
  const base = 8 + hl, bytes = new Uint8Array(buf);
  for (const [name, h] of Object.entries(head.clips)) BANK.clips[name] = { ...h, name, bytes, base: base + h.at, data: null, mean: null };
  BANK.ready = true;
  return BANK;
}

let loading = null;
export function loadBank(assets) {
  if (BANK.ready) return Promise.resolve(BANK);
  if (!assets?.buffer) return Promise.resolve(BANK);
  return (loading ||= Promise.resolve().then(() => assets.buffer(BANK.file)).then(decode).catch(e => { loading = null; console.warn('anim: motion unavailable', e?.message || e); return BANK; }));
}
export const clip = name => (T.on.mocap && BANK.clips[name]) || null;

// Unpack one clip on first use.
function unpack(c) {
  const { bytes, n } = c, dv = new DataView(bytes.buffer, bytes.byteOffset), d = new Float32Array(n * MSIZE), mean = new Float32Array(MSIZE);
  let o = c.base;
  for (let ch = 0; ch < MSIZE; ch++) {
    const lo = dv.getFloat32(o, true), sc = dv.getFloat32(o + 4, true); o += 8;
    let sum = 0;
    if (sc === 0) { for (let i = 0; i < n; i++) d[i * MSIZE + ch] = lo; sum = lo * n; }
    else { let q = 0; for (let i = 0; i < n; i++) { q = (q + bytes[o++]) & 255; const v = lo + q * sc; d[i * MSIZE + ch] = v; sum += v; } }
    mean[ch] = sum / n;
  }
  c.data = d; c.mean = mean;
  return d;
}
export const meanOf = c => (c.mean || (unpack(c), c.mean));

// Channels of clip c at time t (seconds). Loops wrap; others clamp.
export function at(c, t, out) {
  const d = c.data || unpack(c), n = c.n;
  let f = t * c.fps;
  if (c.loop) { f %= n; if (f < 0) f += n; } else f = clamp(f, 0, n - 1);
  const i = Math.min(n - 1, Math.floor(f)), j = i + 1 < n ? i + 1 : c.loop ? 0 : i, w = f - i, a = i * MSIZE, b = j * MSIZE;
  for (let k = 0; k < MSIZE; k++) out[k] = d[a + k] + (d[b + k] - d[a + k]) * w;
  return out;
}
export const frameBuf = () => new Float32Array(MSIZE);

// ---------------------------------------------------------------- fitting
// Per-body constants for fitting motion.
function fitOf(B) {
  if (B.fit) return B.fit;
  const L = B.arm, shx = B.sh.x / L;
  const hc = { y: (B.eye.y - B.sh.y) / L, z: ((B.eye.z + B.head.z) / 2 - B.sh.z) / L, r: Math.max(B.headR, (B.top - B.eye.y) * 0.9) / L };
  // Torso outline sampled down from the shoulders, in arm lengths.
  const N = 16, y0 = -1.3, y1 = 0.3, w = new Float32Array(N), f = new Float32Array(N), b = new Float32Array(N);
  for (let i = 0; i < N; i++) { const [gw, gf, gb] = B.girth(B.sh.y + lerp(y0, y1, i / (N - 1)) * L); w[i] = gw / L; f[i] = (gf - B.sh.z) / L; b[i] = (gb + B.sh.z) / L; }
  return (B.fit = { shx, hc, w, f, b, N, y0, y1, r: B.armR / L, out: Math.max(0, B.hangOut - 0.14), odd: clamp(Math.max(B.stout, B.short * 0.8, (hc.r - 0.25) * 3)) });
}
const row = (F, arr, y) => { const u = clamp((y - F.y0) / (F.y1 - F.y0)) * (F.N - 1), i = Math.min(F.N - 2, u | 0); return arr[i] + (arr[i + 1] - arr[i]) * (u - i); };

// Place one captured arm on this body. `amp` scales nothing here; `clear` keeps the hand outside the torso.
export function fitArm(P, k, m, o = NONE) {
  const B = P.B, F = fitOf(B), s = k ? -1 : 1, a = MA0 + k * MAN, d = ARM0 + k * ARMN, v = P.v, L = B.arm;
  let x = m[a] * s, y = m[a + 1], z = m[a + 2];   // outward, up, forward from the shoulder
  // Where the performer held the hand, measured from the midline.
  const rx = REF.shx + x;
  // Hands in front of the body keep their place between midline and shoulder.
  if (x < 0) x *= lerp(1, F.shx / REF.shx, smooth(-x / 0.15));
  // Hands hanging beside a broad body hang further out.
  const low = smooth((-y - 0.35) / 0.45) * (1 - smooth((z - 0.25) / 0.35)) * (1 - smooth((-x - 0.05) / 0.2));
  x += (F.out + (o.out || 0)) * low;
  let X = F.shx + x, hw = 0;
  // Hands at the face follow this body's head.
  const hx = rx, hy = y - REF.headY, hz = z - REF.headZ, hd = Math.sqrt(hx * hx + hy * hy + hz * hz);
  if (hd < 0.75 && o.head !== 0) {
    hw = (1 - smooth((hd - 0.35) / 0.4)) * (o.head ?? 1);
    const k2 = lerp(1, F.hc.r / REF.headR, 0.85);
    X = lerp(X, hx * k2, hw); y = lerp(y, F.hc.y + hy * k2, hw); z = lerp(z, F.hc.z + hz * k2, hw);
  }
  // Deeper chests push forward hands forward.
  if (y < 0.25 && o.clear !== 0) {
    const gw = row(F, F.w, y), gf = row(F, F.f, y), gb = row(F, F.b, y), r = F.r * 0.9;
    const extra = Math.max(0, gf - REF.front);
    const near = 1 - smooth((Math.abs(X) - gw) / 0.5);
    if (z > 0) z += extra * near * smooth(z / 0.3) * (1 - hw) * (1 - smooth((y - 0.0) / 0.25));
    // Out of the torso's ellipse.
    const ew = gw + r, cz = (gf - gb) / 2, ed = (gf + gb) / 2 + r, ex = X / ew, ez = (z - cz) / ed, e = Math.sqrt(ex * ex + ez * ez);
    if (e < 1 && y < 0.1) {
      const fade = 1 - smooth((y + 0.05) / 0.15);
      if (z > 0.12 && Math.abs(ex) < 0.85) z = lerp(z, cz + Math.sqrt(Math.max(0, 1 - ex * ex)) * ed, fade);
      else if (e > 1e-3) { X = lerp(X, (ex / e) * ew, fade); z = lerp(z, cz + (ez / e) * ed, fade); }
    }
  }
  v[d] = s * X * L; v[d + 1] = B.sh.y + y * L; v[d + 2] = B.sh.z + z * L;
  v[d + A.px] = m[a + MA.px] + s * F.out * 0.8; v[d + A.py] = m[a + MA.py]; v[d + A.pz] = m[a + MA.pz];
  const ow = o.aim ?? 1;
  v[d + A.ow] = ow; v[d + A.free] = 0; v[d + A.flex] = 0; v[d + A.ww] = 0; v[d + A.hw] = hw * 0.7;
  for (let i = 0; i < 6; i++) v[d + A.fx + i] = m[a + MA.fx + i];
  const c = o.grip ?? m[a + MA.curl], ix = o.grip ?? m[a + MA.idx];
  v[d + A.curl] = c; v[d + A.idx] = ix; v[d + A.thumb] = c * 0.7;
}
const NONE = {};

// Trunk and head.
export function fitTrunk(P, m, o = NONE) {
  const B = P.B, v = P.v, L = B.leg, k = o.body ?? 1;
  if (!o.upper) {
    const tr = o.travel ?? 1;
    v[C.hx] = m[M.hx] * L * tr; v[C.hz] = m[M.hz] * L * tr; v[C.hy] = m[M.hy] * L;
    v[C.pitch] = m[M.pitch]; v[C.yaw] = m[M.yaw]; v[C.roll] = m[M.roll];
    v[C.hipPitch] = m[M.hipPitch] * k; v[C.hipTwist] = m[M.hipTwist] * k; v[C.hipTilt] = m[M.hipTilt] * k;
  }
  let bend = m[M.bend], tw = m[M.twist], ln = m[M.lean];
  if (o.upper) { bend += m[M.pitch] * 0.6; ln += m[M.roll] * 0.6; tw += clamp(m[M.yaw], -0.8, 0.8) * 0.5; }
  v[C.bend] = bend * k; v[C.twist] = tw * k; v[C.lean] = ln * k;
  const h = o.neck ?? k;
  // Channels are stored relative to the chest; the solver levels the gaze against the spine.
  v[C.level] = 1;
  v[C.nod] = m[M.nod] * h + v[C.bend] * 0.55; v[C.turn] = m[M.turn] * h + v[C.twist] * 0.6; v[C.tilt] = m[M.tilt] * h + v[C.lean] * 0.4;
  for (let s = 0; s < 2; s++) {
    const a = MA0 + s * MAN;
    // The solver lifts shoulders with the arm by itself.
    const lift = clamp(m[a + 1] + 0.3, 0, 1.2) * 0.22, reach = clamp(m[a + 2] - 0.4, 0, 0.6) * 0.25;
    v[s ? C.shR : C.shL] = m[s ? M.shR : M.shL] * k - lift * 0.7; v[s ? C.fwdR : C.fwdL] = m[s ? M.fwdR : M.fwdL] * k - reach * 0.7;
  }
}

export function fitLeg(P, k, m, free, o = NONE) {
  const B = P.B, v = P.v, L = B.leg, s = k ? -1 : 1, g = MG0 + k * MGN, d = LEG0 + k * LEGN;
  const wide = (o.wide || 0) * L;
  let x = m[g] * L, y = m[g + 1] * L, z = m[g + 2] * L;
  if (!free) {
    const tr = o.travel ?? 1;
    if (tr !== 1) { x = m[M.hx] * L * tr + (m[g] - m[M.hx]) * L; z = m[M.hz] * L * tr + (m[g + 2] - m[M.hz]) * L; }
    y = Math.max(0, y);
  }
  v[d] = s * (B.ankle.x + wide) + x; v[d + 1] = B.ankle.y + y; v[d + 2] = B.ankle.z + z;
  v[d + G.kx] = m[g + MG.kx]; v[d + G.ky] = m[g + MG.ky]; v[d + G.kz] = m[g + MG.kz];
  const p = m[g + MG.pitch];
  v[d + G.pitch] = p; v[d + G.yaw] = m[g + MG.yaw]; v[d + G.roll] = m[g + MG.roll];
  v[d + G.toe] = free ? 0 : clamp(p, 0, 1) * clamp(m[g + MG.down] * 1.5);
  v[d + G.free] = free ? 1 : 0; v[d + G.air] = free ? 0 : smooth((m[g + 1] - 0.1) / 0.15);
}

// Write a whole captured frame into P.
export function fit(P, c, m, o = NONE) {
  fitTrunk(P, m, o);
  if (o.arms !== 0) { fitArm(P, 0, m, o); fitArm(P, 1, m, o); }
  if (!o.upper) {
    const free = !!c.free;
    fitLeg(P, 0, m, free, o); fitLeg(P, 1, m, free, o);
    P.v[C.plant] = free ? 0 : 1;
    if (free) {
      // Free legs hang from the pelvis; captured ones hang from the whole-body frame.
      P.v[C.bend] = m[M.bend]; P.v[C.hipPitch] = 0; P.v[C.hipTwist] = 0; P.v[C.hipTilt] = 0;
      // Keep a thick body above the floor.
      const B = P.B, tilt = Math.min(1, Math.abs(Math.sin(m[M.pitch])) + Math.abs(Math.sin(m[M.roll])));
      const need = lerp(0, (m[M.pitch] > 0 ? Math.max(B.front * 0.8, B.k * 0.08) : B.lieUp), tilt) - (B.hip.y + P.v[C.hy]);
      if (need > 0) P.v[C.hy] += need;
    }
  }
  return P;
}

const tmp = frameBuf();
let scratch = null;
// Pose P from clip c at time t, blended over what P holds by weight w.
export function play(P, c, t, w = 1, o = NONE) {
  if (!c || w <= 0.001) return P;
  at(c, t, tmp);
  if (w >= 0.999 && !o.mask) return fit(P, c, tmp, o);
  scratch ||= new Pose(P.B, new Float32Array(SIZE)); scratch.B = P.B; scratch.copy(P);
  fit(scratch, c, tmp, o);
  blend(P.v, scratch.v, w, o.mask);
  return P;
}
// Masks over pose channels.
export const MASK = (() => {
  const mk = fn => { const a = new Float32Array(SIZE); for (let i = 0; i < SIZE; i++) a[i] = fn(i); return a; };
  const isArm = (i, k) => i >= ARM0 + k * ARMN && i < ARM0 + (k + 1) * ARMN;
  const head = new Set([C.nod, C.turn, C.tilt]), spine = new Set([C.bend, C.twist, C.lean, C.shL, C.shR, C.fwdL, C.fwdR]);
  return {
    upper: mk(i => (i < ARM0 ? +(head.has(i) || spine.has(i)) : +(i < LEG0))),
    arms: mk(i => +(i >= ARM0 && i < LEG0)),
    armL: mk(i => +(isArm(i, 0) || i === C.shL || i === C.fwdL)),
    armR: mk(i => +(isArm(i, 1) || i === C.shR || i === C.fwdR)),
    noL: mk(i => +(i < LEG0 && !isArm(i, 0))), noR: mk(i => +(i < LEG0 && !isArm(i, 1))),
    trunk: mk(i => +(i < ARM0 && i !== C.look && i !== C.jaw && i !== C.squash && i !== C.plant && i !== C.level)),
    spine: mk(i => +(head.has(i) || spine.has(i))),
    head: mk(i => +head.has(i)),
    lower: mk(i => +(i >= LEG0 || i <= C.roll || i === C.hipPitch || i === C.hipTwist || i === C.hipTilt || i === C.plant)),
    noArms: mk(i => +(i < ARM0 ? i !== C.look && i !== C.jaw && i !== C.squash : i >= LEG0)),
  };
})();
const mixed = new Float32Array(SIZE);
export function blend(v, b, w, mask) {
  mix(mixed, v, b, w);
  if (!mask) { v.set(mixed); return v; }
  for (let i = 0; i < SIZE; i++) if (mask[i]) v[i] = mixed[i];
  return v;
}

// Add the movement of a clip about its own mean on top of P.
const ADD = [[M.hx, C.hx, 1], [M.hy, C.hy, 1], [M.hz, C.hz, 1], [M.hipPitch, C.hipPitch, 0], [M.hipTwist, C.hipTwist, 0], [M.hipTilt, C.hipTilt, 0],
  [M.bend, C.bend, 0], [M.twist, C.twist, 0], [M.lean, C.lean, 0], [M.nod, C.nod, 0], [M.turn, C.turn, 0], [M.tilt, C.tilt, 0],
  [M.shL, C.shL, 0], [M.shR, C.shR, 0], [M.fwdL, C.fwdL, 0], [M.fwdR, C.fwdR, 0]];
export function layer(P, c, t, w = 1, o = NONE) {
  if (!c || w <= 0.001) return P;
  const mu = o.ref || meanOf(c), v = P.v, B = P.B, cap = o.cap ?? 9; at(c, t, tmp);
  for (let i = o.upper ? 6 : 0, n = o.lower ? 6 : ADD.length; i < n; i++) { const [a, b, len] = ADD[i]; v[b] += clamp(tmp[a] - mu[a], -cap, cap) * w * (len ? B.leg : 1) * (i >= 9 && i < 12 ? o.neck ?? 1 : 1); }
  if (!o.upper) { v[C.yaw] += (tmp[M.yaw] - mu[M.yaw]) * w; v[C.bend] += (tmp[M.pitch] - mu[M.pitch]) * w; }
  const aw = (o.arms ?? 1) * w * B.arm;
  if (aw > 0) for (let k = 0; k < 2; k++) {
    if (o.only !== undefined && o.only !== k) continue;
    const a = MA0 + k * MAN, d = ARM0 + k * ARMN;
    const lim = o.lim ?? 9;
    for (let i = 0; i < 3; i++) v[d + i] += clamp(tmp[a + i] - mu[a + i], -lim, lim) * aw;
  }
  return P;
}

// Mirror a captured frame in place.
const MIR = [M.hx, M.yaw, M.roll, M.hipTwist, M.hipTilt, M.twist, M.lean, M.turn, M.tilt], MIRA = [MA.x, MA.px, MA.fx, MA.nx], MIRG = [MG.x, MG.kx, MG.yaw];
export function mirrorF(m) {
  for (const i of MIR) m[i] = -m[i];
  let t = m[M.shL]; m[M.shL] = m[M.shR]; m[M.shR] = t; t = m[M.fwdL]; m[M.fwdL] = m[M.fwdR]; m[M.fwdR] = t;
  for (let i = 0; i < MAN; i++) { t = m[MA0 + i]; m[MA0 + i] = m[MA0 + MAN + i]; m[MA0 + MAN + i] = t; }
  for (let i = 0; i < MGN; i++) { t = m[MG0 + i]; m[MG0 + i] = m[MG0 + MGN + i]; m[MG0 + MGN + i] = t; }
  for (let k = 0; k < 2; k++) { for (const i of MIRA) m[MA0 + k * MAN + i] *= -1; for (const i of MIRG) m[MG0 + k * MGN + i] *= -1; }
  return m;
}
// Clips named prefix1, prefix2 ...
const families = {};
export function family(prefix) {
  if (!T.on.mocap || !BANK.ready) return null;
  let f = families[prefix];
  if (f === undefined) { f = []; for (let i = 1; BANK.clips[prefix + i]; i++) f.push(BANK.clips[prefix + i]); if (!f.length) f = BANK.clips[prefix] ? [BANK.clips[prefix]] : null; families[prefix] = f; }
  return f;
}
