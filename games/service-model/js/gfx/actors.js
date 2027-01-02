// Skinned figures. Humanoids share one 26-bone rig driven by motion capture,
// with procedural layers for the things a valet does. Other machines carry
// their own rigs and are posed in code. Model space: +y up, facing +z.
import { clamp, lerp, damp, smooth } from '../util.js';
import { loadPack, loadImage } from './assets.js';

export const LIB = { clips: null, bodies: new Map(), jobs: new Map() };
let NB = 26, PAR = [], B = {}, UPPER = null, ARMR = null, ARML = null, ARMS = null;

export function setClips(pk) {
  const { bones, par, clips } = pk.meta;
  NB = bones.length; PAR = par; B = Object.fromEntries(bones.map((b, i) => [b, i]));
  LIB.q = Float32Array.from(pk.i16(pk.meta.q), v => v / 32767); LIB.h = Float32Array.from(pk.i16(pk.meta.h), v => v / 32767 * 4);
  LIB.clips = clips; for (const k in clips) clips[k].name = k;
  UPPER = Float32Array.from(bones, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.5 : 1));
  ARMR = Float32Array.from(bones, b => (/^(clav|ua|fa|hand|fing2?)R$/.test(b) ? 1 : 0));
  ARML = Float32Array.from(bones, b => (/^(clav|ua|fa|hand|fing2?)L$/.test(b) ? 1 : 0));
  ARMS = Float32Array.from(bones, (b, i) => ARMR[i] + ARML[i]);
  LIB.B = B; LIB.PAR = PAR;
}
export function loadClips() { return LIB.clipJob ||= loadPack('anim.bin').then(setClips).catch(e => { LIB.clipJob = null; throw e; }); }

export function bodyDef(name, pk) {
  const m = pk.meta, bot = !!m.bones;
  const d = { name, J: Float32Array.from(m.J), leg: m.J[1], female: !!m.f, eye: m.eye, meta: m, bot, human: !bot || m.human };
  d.nb = bot ? m.bones.length : NB; d.par = bot ? m.par : PAR;
  d.B = bot ? Object.fromEntries(m.bones.map((b, i) => [b, i])) : B;
  d.groups = m.groups || {};
  return d;
}
export function loadBody(R, name) {
  if (!LIB.jobs.has(name)) {
    const human = name.startsWith('h:');
    const job = (human
      ? Promise.all([loadClips(), loadPack(`cast/${name.slice(2)}.bin`), loadImage(`cast/${name.slice(2)}.webp`), R.q.detail ? loadImage(`cast/${name.slice(2)}_n.webp`) : null]).then(([, pk, img, n]) => {
        if (LIB.jobs.get(name) !== job) throw new Error('disposed');
        const d = bodyDef(name, pk), m = pk.meta;
        d.gpu = R.uploadSkin(pk.u8(m.v), pk.u16(m.i), m.sc, m.r, R.texture(img, { scale: R.q.atlas }), n && R.texture(n, { srgb: false, scale: Math.max(R.q.atlas, 0.5) }));
        return d;
      })
      : Promise.all([loadClips(), loadPack(`bot/${name}.bin`), R.detailJob ||= loadImage('bot/detail.webp').then(i => { R.detail = R.texture(i, { srgb: false, repeat: 1 }); })]).then(([, pk]) => {
        if (LIB.jobs.get(name) !== job) throw new Error('disposed');
        const d = bodyDef(name, pk), m = pk.meta;
        d.gpu = R.uploadBot(pk.u8(m.v), pk.u16(m.i), m.sc, m.r);
        return d;
      })).then(d => { LIB.bodies.set(name, d); return d; });
    job.catch(() => { if (LIB.jobs.get(name) === job) LIB.jobs.delete(name); });
    LIB.jobs.set(name, job);
  }
  return LIB.jobs.get(name);
}
export function dropBodies() { LIB.jobs.clear(); LIB.bodies.clear(); }
export function maskOf(def, names = []) { let m = 1; for (const n of names) if (def.groups[n] !== undefined) m |= 1 << def.groups[n]; return m; }

// ------------------------------------------------------------------ pose maths
const newPose = n => ({ q: new Float32Array(n * 4), h: new Float32Array(3) });
const copyPose = (d, s) => { d.q.set(s.q); d.h.set(s.h); };
function ident(P) { P.q.fill(0); for (let i = 3; i < P.q.length; i += 4) P.q[i] = 1; P.h.fill(0); return P; }
function sample(c, t, out) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : clamp(t / c.d, 0, 1);
  const x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i;
  const Q = LIB.q, H = LIB.h, a = (c.o + i) * NB * 4, b = a + NB * 4, o = out.q;
  for (let k = 0; k < NB * 4; k++) o[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3; for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + 3 + k]) * f;
  return out;
}
function blend(d, s, w, mask) {
  if (w <= 0.001) return d;
  const a = d.q, b = s.q;
  for (let i = 0; i < NB; i++) {
    const k = mask ? w * mask[i] : w; if (k <= 0.001) continue;
    const o = i * 4, sg = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
    const x = a[o] + (b[o] * sg - a[o]) * k, y = a[o + 1] + (b[o + 1] * sg - a[o + 1]) * k, z = a[o + 2] + (b[o + 2] * sg - a[o + 2]) * k, ww = a[o + 3] + (b[o + 3] * sg - a[o + 3]) * k;
    const l = 1 / (Math.hypot(x, y, z, ww) || 1); a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = ww * l;
  }
  if (!mask) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w;
  return d;
}
function rot(P, i, ax, ay, az, ang, post = true) {
  if (!ang || i === undefined) return;
  const s = Math.sin(ang / 2), q = P.q, o = i * 4;
  let bx = ax * s, by = ay * s, bz = az * s, bw = Math.cos(ang / 2), x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
  if (!post) [bx, by, bz, bw, x, y, z, w] = [x, y, z, w, bx, by, bz, bw];
  q[o] = w * bx + x * bw + y * bz - z * by; q[o + 1] = w * by - x * bz + y * bw + z * bx; q[o + 2] = w * bz + x * by - y * bx + z * bw; q[o + 3] = w * bw - x * bx - y * by - z * bz;
}
const rx = (P, b, a) => rot(P, B[b], 1, 0, 0, a), ry = (P, b, a) => rot(P, B[b], 0, 1, 0, a), rz = (P, b, a) => rot(P, B[b], 0, 0, 1, a);
// absolute local rotation, blended in by w. Euler applied X, then Y, then Z.
function setE(P, i, x, y, z, w = 1) {
  if (i === undefined || w <= 0) return;
  const cx = Math.cos(x / 2), sx = Math.sin(x / 2), cy = Math.cos(y / 2), sy = Math.sin(y / 2), cz = Math.cos(z / 2), sz = Math.sin(z / 2);
  // q = qz * qy * qx
  let qx = sx * cy * cz - cx * sy * sz, qy = cx * sy * cz + sx * cy * sz, qz = cx * cy * sz - sx * sy * cz, qw = cx * cy * cz + sx * sy * sz;
  const q = P.q, o = i * 4;
  if (w < 1) {
    if (q[o] * qx + q[o + 1] * qy + q[o + 2] * qz + q[o + 3] * qw < 0) { qx = -qx; qy = -qy; qz = -qz; qw = -qw; }
    qx = lerp(q[o], qx, w); qy = lerp(q[o + 1], qy, w); qz = lerp(q[o + 2], qz, w); qw = lerp(q[o + 3], qw, w);
    const l = 1 / (Math.hypot(qx, qy, qz, qw) || 1); qx *= l; qy *= l; qz *= l; qw *= l;
  }
  q[o] = qx; q[o + 1] = qy; q[o + 2] = qz; q[o + 3] = qw;
}
const E = (P, b, x, y, z, w) => setE(P, B[b], x, y, z, w);
// Arm placement in a side-independent way. down: 0 = T pose, 1.4 = hanging.
// fwd swings the arm forward, twist rolls it, bend folds the elbow.
function arm(P, s, down, fwd = 0, bend = 0, w = 1, twist = 0, out = 0) {
  const k = s === 'L' ? 1 : -1;
  E(P, 'clav' + s, 0, 0, 0, w);
  // Rz drops the arm, then Rx swings it forward, then Ry turns it outward
  const i = B['ua' + s];
  const q = qmul(qaxis(0, 1, 0, k * out), qmul(qaxis(1, 0, 0, -fwd), qmul(qaxis(0, 0, 1, -k * down), qaxis(1, 0, 0, twist))));
  setQ(P, i, q, w);
  E(P, 'fa' + s, 0, -k * bend, 0, w);
  E(P, 'hand' + s, 0, 0, 0, w);
}
function leg(P, s, fwd, bend, w = 1, out = 0, foot = 0) {
  const k = s === 'L' ? 1 : -1;
  setQ(P, B['th' + s], qmul(qaxis(0, 0, 1, k * out), qaxis(1, 0, 0, -fwd)), w);
  E(P, 'sh' + s, bend, 0, 0, w); E(P, 'ft' + s, foot, 0, 0, w); E(P, 'toe' + s, 0, 0, 0, w);
}
function grip(P, s, c, w = 1) { const k = s === 'L' ? 1 : -1; E(P, 'fing' + s, 0, 0, -k * c, w); E(P, 'fing2' + s, 0, 0, -k * c, w); }
export function qaxis(x, y, z, a) { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; }
export function qmul(a, b) { return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; }
function setQ(P, i, Q, w = 1) {
  if (i === undefined || w <= 0) return;
  const q = P.q, o = i * 4; let [x, y, z, ww] = Q;
  if (w < 1) {
    if (q[o] * x + q[o + 1] * y + q[o + 2] * z + q[o + 3] * ww < 0) { x = -x; y = -y; z = -z; ww = -ww; }
    x = lerp(q[o], x, w); y = lerp(q[o + 1], y, w); z = lerp(q[o + 2], z, w); ww = lerp(q[o + 3], ww, w);
    const l = 1 / (Math.hypot(x, y, z, ww) || 1); x *= l; y *= l; z *= l; ww *= l;
  }
  q[o] = x; q[o + 1] = y; q[o + 2] = z; q[o + 3] = ww;
}
function upright(P, w = 1, drop = 0) {
  for (const b of ['hips', 'spine', 'chest', 'chest2', 'neck', 'head']) E(P, b, 0, 0, 0, w);
  P.h[0] = lerp(P.h[0], 0, w); P.h[1] = lerp(P.h[1], 1 - drop, w); P.h[2] = lerp(P.h[2], 0, w);
}
function stand(P, w = 1, spread = 0.04) {
  upright(P, w); leg(P, 'L', 0, 0.03, w, spread); leg(P, 'R', 0, 0.03, w, spread);
  arm(P, 'L', 1.38, 0.03, 0.15, w); arm(P, 'R', 1.38, 0.03, 0.15, w); grip(P, 'L', 0.4, w); grip(P, 'R', 0.4, w);
}

// Procedural poses. Each receives (P, t, w, fig). `full` poses replace the body.
const both = (P, ...a) => { arm(P, 'L', ...a); arm(P, 'R', ...a); };
export const POSES = {
  // overlay poses (arms and trunk)
  attend: { f(P, t, w) { arm(P, 'L', 1.3, -0.35, 1.3, w, 1.2); arm(P, 'R', 1.3, -0.35, 1.3, w, 1.2); } }, // hands behind the back
  clasp: { f(P, t, w) { both(P, 1.35, 0.3, 1.0, w, 0.3, -0.35); } },
  carry: { f(P, t, w) { both(P, 1.3, 0.35, 1.35, w, -0.6, -0.1); grip(P, 'L', 0.5, w); grip(P, 'R', 0.5, w); } },
  tray: { f(P, t, w) { arm(P, 'R', 1.25, 0.25, 1.5, w, -1.4); grip(P, 'R', 0.1, w); } },
  hold: { f(P, t, w) { arm(P, 'R', 1.3, 0.3, 1.3, w, 0); grip(P, 'R', 1.1, w); } },
  staff: { f(P, t, w) { arm(P, 'R', 1.2, 0.35, 1.2, w, 0); grip(P, 'R', 1.2, w); } },
  offer: { f(P, t, w) { const b = Math.sin(t * 5) * 0.06; arm(P, 'R', 1.3, 0.45 + b, 1.25 - b, w, -0.3, 0); } },
  offerL: { f(P, t, w) { const b = Math.sin(t * 5) * 0.06; arm(P, 'L', 1.3, 0.45 + b, 1.25 - b, w, -0.3, 0); } },
  pointL: { f(P, t, w) { arm(P, 'L', 1.3, 1.45 + Math.sin(t * 7) * 0.05, 0.15, w, 0, 0.1); grip(P, 'L', 0.8, w); } },
  open: { f(P, t, w) { const b = Math.sin(t * 4) * 0.07; both(P, 1.2 + b, 0.45, 1.25 - b, w, -0.5, 0.12); } },
  explain: { f(P, t, w) { const b = Math.sin(t * 6) * 0.12, c = Math.sin(t * 4.3 + 1) * 0.1; arm(P, 'R', 1.28, 0.45 + b, 1.35 - b, w, 0.2 + c * 2, 0); arm(P, 'L', 1.3, 0.35 + c, 1.3, w, 0.4, 0); } },
  point: { f(P, t, w) { arm(P, 'R', 1.3, 1.45 + Math.sin(t * 7) * 0.05, 0.15, w, 0, 0.1); grip(P, 'R', 0.8, w); } },
  raise: { f(P, t, w) { arm(P, 'R', 0.15, 0.3, 0, w, -1.57); E(P, 'faR', 0, 1.5, 0, w); } },
  wave: { f(P, t, w) { arm(P, 'R', -0.5, 0.2, 0.3, w); E(P, 'faR', 0, 0, -1.0 - Math.sin(t * 9) * 0.35, w); } },
  cheer: { f(P, t, w) { const b = Math.sin(t * 8) * 0.2, c = Math.sin(t * 8 + 1.9) * 0.2, e = 0.15 + 0.2 * Math.sin(t * 1.3); arm(P, 'L', -0.9 + b + e, 0.2, 0.4 + b, w); arm(P, 'R', -0.9 + c + e, 0.2, 0.4 + c, w); } },
  shrug: { f(P, t, w) { both(P, 1.22, 0.25, 1.45, w, -1.0, 0.45); rz(P, 'head', 0.1 * w); } },
  hips: { f(P, t, w) { both(P, 0.75, -0.1, 1.7, w, 1.57); } },
  fold: { f(P, t, w) { arm(P, 'L', 1.3, 0.45, 1.9, w, 0, -0.5); arm(P, 'R', 1.3, 0.55, 1.9, w, 0, -0.5); } },
  reach: { f(P, t, w) { arm(P, 'R', 1.35, 1.1, 0.35, w); rx(P, 'spine', 0.12 * w); } },
  grab: { f(P, t, w) { both(P, 1.35, 1.4, 0.2, w, 0, -0.15); grip(P, 'L', 1, w); grip(P, 'R', 1, w); } },
  push: { f(P, t, w) { both(P, 1.35, 1.3, 0.5, w); rx(P, 'spine', 0.2 * w); } },
  drag: { f(P, t, w) { both(P, 1.35, 0.9, 0.2, w); rx(P, 'spine', -0.25 * w); } },
  held: { f(P, t, w) { both(P, 0.9, 0, 0.3 + Math.sin(t * 11) * 0.15, w); rz(P, 'chest', Math.sin(t * 7) * 0.08 * w); } },
  bow: { f(P, t, w) { rx(P, 'spine', 0.3 * w); rx(P, 'chest', 0.25 * w); rx(P, 'head', 0.15 * w); arm(P, 'R', 1.35, 0.4, 1.6, w, 0, -0.5); arm(P, 'L', 1.3, -0.35, 1.2, w, 1.2); } },
  nod: { f(P, t, w) { rx(P, 'head', Math.sin(t * 9) * 0.15 * w); } },
  shake: { f(P, t, w) { ry(P, 'head', Math.sin(t * 10) * 0.3 * w); } },
  think: { f(P, t, w) { arm(P, 'R', 1.3, 0.7, 2.3, w, 0, -0.4); arm(P, 'L', 1.3, 0.4, 1.7, w, 0, -0.5); rx(P, 'head', 0.12 * w); } },
  type: { f(P, t, w) { arm(P, 'L', 1.3, 0.45, 1.2 + Math.sin(t * 17) * 0.06, w, 1.2, -0.2); arm(P, 'R', 1.3, 0.45, 1.2 + Math.sin(t * 13 + 1) * 0.06, w, 1.2, -0.2); rx(P, 'head', 0.25 * w); } },
  polish: { f(P, t, w) { arm(P, 'R', 1.3, 0.8 + Math.sin(t * 10) * 0.12, 0.7 + Math.cos(t * 10) * 0.2, w, 1.2, -0.2 + Math.cos(t * 10) * 0.15); arm(P, 'L', 1.3, 0.6, 0.9, w, 1, -0.1); rx(P, 'spine', 0.15 * w); rx(P, 'head', 0.3 * w); } },
  dust: { f(P, t, w) { arm(P, 'R', 1.0, 1.5 + Math.sin(t * 12) * 0.2, 0.5, w, 0, Math.sin(t * 6) * 0.3); grip(P, 'R', 1.1, w); } },
  inspect: { f(P, t, w) { both(P, 1.3, 0.6, 1.5, w, -1.4, -0.2); rx(P, 'head', 0.45 * w); grip(P, 'L', 0.1, w); grip(P, 'R', 0.1, w); } },
  salute: { f(P, t, w) { arm(P, 'R', 0.1, 0.5, 2.3, w, -0.6); } },
  guardup: { f(P, t, w) { both(P, 0.3, 0.3, 1.6, w, -1.57); } },
  limp: { f(P, t, w) { arm(P, 'L', 1.5, Math.sin(t * 3) * 0.15, 0.05, w); } },
  torch: { f(P, t, w) { arm(P, 'R', 1.3, 0.7, 0.9, w); grip(P, 'R', 1.1, w); } },
  ears: { f(P, t, w) { both(P, 0.5, 0.9, 2.4, w, 0, -0.2); } },
  slump: { f(P, t, w) { rx(P, 'spine', 0.15 * w); rx(P, 'chest', 0.2 * w); rx(P, 'head', 0.5 * w); both(P, 1.45, 0.3, 0.1, w); } },
  steeple: { f(P, t, w) { both(P, 1.3, 0.6, 1.7, w, 0, -0.55); } },
  spread: { f(P, t, w) { both(P, 0.55 + Math.sin(t * 3) * 0.05, 0.5, 0.55, w, -1, 0.3); } },
  // full-body poses
  still: { full: 1, f(P, t, w) { stand(P, w); } },
  ready: { full: 1, f(P, t, w) { stand(P, w, 0.1); both(P, 1.2, 0.1, 0.3, w); } },
  sitg: { full: 1, f(P, t, w) { stand(P, w); P.h[1] = lerp(P.h[1], 0.16, w); leg(P, 'L', 2.1, 1.5, w, 0.15, -0.5); leg(P, 'R', 1.75, 0.5, w, 0.1, -0.2); rx(P, 'spine', 0.2 * w); both(P, 1.3, 0.8, 0.7, w, 0, -0.1); rx(P, 'head', 0.15 * w); } },
  sitc: { full: 1, f(P, t, w) { stand(P, w); P.h[1] = lerp(P.h[1], 0.58, w); leg(P, 'L', 1.55, 1.5, w, 0.08); leg(P, 'R', 1.55, 1.5, w, 0.08); both(P, 1.35, 0.35, 1.0, w, 1, -0.1); } },
  slouch: { full: 1, f(P, t, w) { stand(P, w); P.h[1] = lerp(P.h[1], 0.56, w); E(P, 'hips', -0.2, 0, 0, w); leg(P, 'L', 1.4, 1.25, w, 0.16, 0.3); leg(P, 'R', 1.38, 1.1, w, 0.14, 0.4); both(P, 1.15, 0.35, 0.9, w, 0.6); rx(P, 'head', 0.12 * w); } },
  lie: { full: 1, f(P, t, w) { stand(P, w); P.h[1] = lerp(P.h[1], 0.14, w); E(P, 'hips', -1.5708, 0, 0, w); both(P, 1.4, 0.05, 0.1, w); } },
  curl: { full: 1, f(P, t, w) { stand(P, w); P.h[1] = lerp(P.h[1], 0.2, w); setQ(P, 0, qmul(qaxis(0, 0, 1, 1.5708), qaxis(1, 0, 0, 0.2)), w); leg(P, 'L', 1.5, 1.9, w); leg(P, 'R', 1.3, 1.8, w); both(P, 1.3, 1.0, 1.5, w); rx(P, 'chest', 0.2 * w); } },
  kneel: { full: 1, f(P, t, w) { stand(P, w); P.h[1] = lerp(P.h[1], 0.6, w); leg(P, 'L', 1.5, 1.5, w); leg(P, 'R', -0.1, 1.7, w, 0, 0.6); both(P, 1.3, 0.6, 0.6, w); } },
  lopsided: { full: 1, f(P, t, w) { stand(P, w); rz(P, 'hips', 0.25 * w); arm(P, 'L', 0.1 + Math.sin(t * 5) * 0.3, 0.2, 0.4, w); leg(P, 'L', 0.1, 0.2, w, 0.5); rz(P, 'head', -0.4 * w); } },
  stomp: { full: 1, f(P, t, w) { stand(P, w); const k = Math.max(0, Math.sin(t * 7)); leg(P, 'R', 1.1 * k, 1.3 * k, w); both(P, 1.0, 0.3, 1.2, w); } },
  climb: { full: 1, f(P, t, w) { stand(P, w); const k = Math.sin(t * 8); arm(P, 'L', -0.9 + k * 0.3, 0.6, 0.6, w); arm(P, 'R', -0.9 - k * 0.3, 0.6, 0.6, w); leg(P, 'L', 0.8 + k * 0.5, 1.2, w); leg(P, 'R', 0.8 - k * 0.5, 1.2, w); } },
  caper: { full: 1, f(P, t, w) { stand(P, w); const k = Math.sin(t * 6); P.h[1] -= Math.abs(k) * 0.06 * w; arm(P, 'L', 0.2 + k * 0.5, 0.3, 0.8, w); arm(P, 'R', 0.2 - k * 0.5, 0.3, 0.8, w); leg(P, 'L', Math.max(0, k) * 0.7, Math.max(0, k), w); leg(P, 'R', Math.max(0, -k) * 0.7, Math.max(0, -k), w); rz(P, 'chest', k * 0.15 * w); } },
  tpose: { full: 1, f(P, t, w) { ident(P); P.h[1] = 1; } },
};

let TMP, TMP2;

export class Figure {
  constructor(def, look = {}) {
    this.def = def; this.L = look; this.gpu = def.gpu;
    const n = Math.max(def.nb, def.human ? NB : 0);
    TMP ||= newPose(32); TMP2 ||= newPose(32);
    this.cur = ident(newPose(n)); this.from = ident(newPose(n)); this.tgt = ident(newPose(n));
    this.wq = new Float32Array(n * 4); this.wt = new Float32Array(n * 3); this.off = new Float32Array(n * 3);
    this.bones = new Float32Array(32 * 12); this.root = new Float32Array(12);
    this.phase = 0; this.t = 0; this.yaw = 0; this.init = false; this.state = ''; this.fade = 1; this.fadeT = 0.2;
    this.move = 0; this.sp = 0; this.lean = 0; this.lookA = 0; this.lookP = 0; this.flinch = 0; this.n = 0; this.seed = 0; this.tempo = 1;
    this.over = {}; this.mask = maskOf(def, look.wear); this.air = 0; this.sway = 0; this.swayV = 0;
    this.o = { mask: this.mask, dye: look.dye, wear: look.grime ? [look.grime[0], look.grime[1], look.grime[2] ?? 1, look.grime[3] ?? def.meta.detail ?? 1] : def.bot ? [def.meta.grime ?? 0.15, def.meta.rust ?? 0, 1, def.meta.detail ?? 1] : undefined };
    if (this.o.wear && this.o.wear[3] === undefined) this.o.wear[3] = def.meta.detail ?? 1;
  }
  wear(names) { this.o.mask = maskOf(this.def, names); }

  locomotion(P, dt, sp) {
    const L = this.L, F = this.def.female || L.fem, C = LIB.clips;
    this.sp = this.init ? damp(this.sp, sp, 14, dt) : sp;
    const v = Math.abs(this.sp) / (this.def.leg * (L.h || 1));
    const walk = C[L.walk || (F ? 'walkF' : 'walk')], jog = C[F ? 'jogF' : 'jog'], run = C[F ? 'runF' : 'run'];
    let a = walk, b = jog, k = 0;
    if (v > jog.v) { a = jog; b = run; k = clamp((v - jog.v) / (run.v - jog.v), 0, 1); }
    else k = clamp((v - walk.v * 1.3) / (jog.v * 0.9 - walk.v * 1.3), 0, 1);
    const stride = lerp(a.v * a.d, b.v * b.d, k);
    const prev = this.phase;
    this.phase += (this.sp < 0 ? -1 : 1) * dt * Math.min(v, 10) / stride;
    this.step = Math.floor(prev * 2) !== Math.floor(this.phase * 2) && v > 0.3;
    const idle = C[L.idle || (F ? 'idleF' : 'idle')];
    sample(idle, this.t, P);
    if (L.stiff) stand(P, L.stiff);
    this.move = this.init ? damp(this.move, clamp((Math.abs(sp) - 0.12) / 0.6, 0, 1), 14, dt) : +(Math.abs(sp) > 0.3);
    if (this.move > 0.01) {
      sample(a, this.phase * a.d, TMP);
      if (k > 0.01) blend(TMP, sample(b, this.phase * b.d, TMP2), k);
      blend(P, TMP, this.move);
    }
  }

  // s: {x,y,z,yaw,speed,clip,clipT,rate,pose,over:[names],look,lookP,air,upper,lean,pitch,roll}
  update(dt, s) {
    this.t += dt * this.tempo; this.step = false;
    const P = this.tgt, L = this.L;
    if (this.def.human) {
      const C = LIB.clips;
      let key = 'loco', fadeT = s.fade ?? 0.2;
      const pose = s.pose && POSES[s.pose];
      if (s.clip && C[s.clip]) { key = 'c:' + s.clip + (s.clipId || ''); sample(C[s.clip], (s.clipT ?? this.t) * (s.rate || 1), P); this.move = 0; this.sp = 0; }
      else if (pose?.full) { key = 'p:' + s.pose; sample(C.idle, this.t, P); pose.f(P, s.poseT ?? this.t, 1, this);
        if (this.def.meta.drive === 'robe' && (s.pose === 'sitc' || s.pose === 'slouch')) { P.h[1] = 0.68; E(P, 'hips', 0, 0, 0); rx(P, 'spine', 0.12); if (L.over?.includes('staff')) POSES.staff.f(P, this.t, 1); } this.move = 0; this.sp = 0; fadeT = s.fade ?? 0.3; }
      else {
        this.locomotion(P, dt, s.speed || 0);
        if (s.upper && C[s.upper]) blend(P, sample(C[s.upper], (s.upperT ?? this.t) * (s.rate || 1), TMP), s.upperW ?? 1, s.upperMask === 'R' ? ARMR : s.upperMask === 'L' ? ARML : s.upperMask === 'arms' ? ARMS : UPPER);
        this.air = this.init ? damp(this.air, s.air ? 1 : 0, 16, dt) : +!!s.air;
        if (this.air > 0.01) blend(P, sample(C.jump, 0.35, TMP), this.air * 0.8);
      }
      // weighted overlays ease in and out
      const want = s.over || (pose && !pose.full ? [s.pose] : L.over);
      for (const k in this.over) if (!want || !want.includes(k)) { this.over[k] -= dt * 6; if (this.over[k] <= 0) delete this.over[k]; }
      if (want) for (const k of want) if (POSES[k]) this.over[k] = this.init ? Math.min(1, (this.over[k] || 0) + dt * 6) : 1;
      for (const k in this.over) POSES[k].f(P, this.t, smooth(this.over[k]), this);
      if (L.armOut) { rz(P, 'uaL', L.armOut); rz(P, 'uaR', -L.armOut); }
      if (this.flinch > 0.01) { rx(P, 'chest', -0.25 * this.flinch); rx(P, 'head', -0.25 * this.flinch); this.flinch = damp(this.flinch, 0, 10, dt); }
      this.lean = damp(this.lean, s.lean || 0, 8, dt); rx(P, 'spine', this.lean);
      this.lookA = this.init ? damp(this.lookA, clamp(s.look || 0, -1.2, 1.2), 6, dt) : (s.look || 0);
      this.lookP = damp(this.lookP, clamp(s.lookP || 0, -0.6, 0.6), 6, dt);
      if (Math.abs(this.lookA) > 0.01) { rot(P, B.chest2, 0, 1, 0, this.lookA * 0.2, false); rot(P, B.neck, 0, 1, 0, this.lookA * 0.35, false); rot(P, B.head, 0, 1, 0, this.lookA * 0.45, false); }
      if (Math.abs(this.lookP) > 0.01) { rx(P, 'neck', this.lookP * 0.4); rx(P, 'head', this.lookP * 0.6); }
      if (key !== this.state) { if (this.init) { copyPose(this.from, this.cur); this.fade = 0; this.fadeT = fadeT; } this.state = key; }
      copyPose(this.cur, P);
      if (!this.init) this.fade = 1;
      else { this.fade = Math.min(1, this.fade + dt / Math.max(this.fadeT, 1e-3)); if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade)); }
      // cloth and tails lag behind motion
      const target = clamp(this.sp * 0.06, -0.3, 0.4);
      this.swayV += ((target - this.sway) * 60 - this.swayV * 9) * Math.min(dt, 0.05); this.sway += this.swayV * Math.min(dt, 0.05);
    } else {
      ident(this.cur); this.off.fill(0);
      this.sp = this.init ? damp(this.sp, s.speed || 0, 10, dt) : (s.speed || 0);
      this.phase += dt * this.sp;
      this.lookA = damp(this.lookA, clamp(s.look || 0, -1.5, 1.5), 5, dt);
      if (this.flinch > 0.01) this.flinch = damp(this.flinch, 0, 8, dt);
    }
    this.init = true;
    const drive = L.drive || DRIVES[this.def.meta.drive];
    if (drive) drive(this, this.cur, dt, s);
    if (s.fn) s.fn(this, this.cur);
    this.yaw = s.yaw || 0;
    this.solve(s);
  }
  // helpers for drivers
  e(b, x, y = 0, z = 0) { setE(this.cur, this.def.B[b], x, y, z); }
  r(b, x, y = 0, z = 0) { const i = this.def.B[b]; rot(this.cur, i, 1, 0, 0, x); rot(this.cur, i, 0, 1, 0, y); rot(this.cur, i, 0, 0, 1, z); }
  mv(b, x, y, z) { const i = this.def.B[b]; if (i === undefined) return; this.off[i * 3] = x; this.off[i * 3 + 1] = y; this.off[i * 3 + 2] = z; }

  solve(s) {
    const D = this.def, J = D.J, q = this.cur.q, wq = this.wq, wt = this.wt, par = D.par, n = D.nb;
    const sc = (this.L.h || 1) * (s.scale || 1);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), R = this.root;
    const pt = s.pitch || 0, rl = s.roll || 0;
    if (pt || rl) {
      const cp = Math.cos(pt), sp = Math.sin(pt), cr = Math.cos(rl), sr = Math.sin(rl);
      // Ry * Rx * Rz
      const m = [cr, -sr, 0, cp * sr, cp * cr, -sp, sp * sr, sp * cr, cp];
      R[0] = (cy * m[0] + sy * m[6]) * sc; R[1] = (cy * m[1] + sy * m[7]) * sc; R[2] = (cy * m[2] + sy * m[8]) * sc;
      R[4] = m[3] * sc; R[5] = m[4] * sc; R[6] = m[5] * sc;
      R[8] = (-sy * m[0] + cy * m[6]) * sc; R[9] = (-sy * m[1] + cy * m[7]) * sc; R[10] = (-sy * m[2] + cy * m[8]) * sc;
    } else { R[0] = cy * sc; R[1] = 0; R[2] = sy * sc; R[4] = 0; R[5] = sc; R[6] = 0; R[8] = -sy * sc; R[9] = 0; R[10] = cy * sc; }
    R[3] = s.x; R[7] = s.y; R[11] = s.z;
    const O = this.bones;
    for (let i = 0; i < n; i++) {
      const o = i * 4, t = i * 3; let x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
      const l = 1 / (Math.hypot(x, y, z, w) || 1); x *= l; y *= l; z *= l; w *= l;
      const p = par[i];
      if (p < 0) {
        wq[o] = x; wq[o + 1] = y; wq[o + 2] = z; wq[o + 3] = w;
        if (D.human) { wt[t] = this.cur.h[0] * D.leg; wt[t + 1] = this.cur.h[1] * D.leg; wt[t + 2] = this.cur.h[2] * D.leg + J[2]; }
        else { wt[t] = J[t] + this.off[t]; wt[t + 1] = J[t + 1] + this.off[t + 1]; wt[t + 2] = J[t + 2] + this.off[t + 2]; }
      } else {
        const po = p * 4, pb = p * 3, ax = wq[po], ay = wq[po + 1], az = wq[po + 2], aw = wq[po + 3];
        wq[o] = aw * x + ax * w + ay * z - az * y; wq[o + 1] = aw * y - ax * z + ay * w + az * x; wq[o + 2] = aw * z + ax * y - ay * x + az * w; wq[o + 3] = aw * w - ax * x - ay * y - az * z;
        const vx = J[t] - J[pb] + this.off[t], vy = J[t + 1] - J[pb + 1] + this.off[t + 1], vz = J[t + 2] - J[pb + 2] + this.off[t + 2];
        const tx = 2 * (ay * vz - az * vy), ty = 2 * (az * vx - ax * vz), tz = 2 * (ax * vy - ay * vx);
        wt[t] = wt[pb] + vx + aw * tx + (ay * tz - az * ty); wt[t + 1] = wt[pb + 1] + vy + aw * ty + (az * tx - ax * tz); wt[t + 2] = wt[pb + 2] + vz + aw * tz + (ax * ty - ay * tx);
      }
      x = wq[o]; y = wq[o + 1]; z = wq[o + 2]; w = wq[o + 3];
      const m0 = 1 - 2 * (y * y + z * z), m1 = 2 * (x * y - z * w), m2 = 2 * (x * z + y * w);
      const m3 = 2 * (x * y + z * w), m4 = 1 - 2 * (x * x + z * z), m5 = 2 * (y * z - x * w);
      const m6 = 2 * (x * z - y * w), m7 = 2 * (y * z + x * w), m8 = 1 - 2 * (x * x + y * y);
      const jx = J[t], jy = J[t + 1], jz = J[t + 2];
      const ex = wt[t] - (m0 * jx + m1 * jy + m2 * jz), ey = wt[t + 1] - (m3 * jx + m4 * jy + m5 * jz), ez = wt[t + 2] - (m6 * jx + m7 * jy + m8 * jz);
      const b = i * 12;
      for (let r = 0; r < 12; r += 4) {
        const r0 = R[r], r1 = R[r + 1], r2 = R[r + 2];
        O[b + r] = r0 * m0 + r1 * m3 + r2 * m6; O[b + r + 1] = r0 * m1 + r1 * m4 + r2 * m7; O[b + r + 2] = r0 * m2 + r1 * m5 + r2 * m8; O[b + r + 3] = r0 * ex + r1 * ey + r2 * ez + R[r + 3];
      }
    }
  }
  joint(name, out = [0, 0, 0]) {
    const i = this.def.B[name]; if (i === undefined) { out[0] = this.root[3]; out[1] = this.root[7]; out[2] = this.root[11]; return out; }
    const t = i * 3, R = this.root, x = this.wt[t], y = this.wt[t + 1], z = this.wt[t + 2];
    out[0] = R[0] * x + R[1] * y + R[2] * z + R[3]; out[1] = R[4] * x + R[5] * y + R[6] * z + R[7]; out[2] = R[8] * x + R[9] * y + R[10] * z + R[11]; return out;
  }
  // column-major matrix for a prop at a joint; `off` in the joint's bind frame, `local` a row-major 3x3
  attach(name, off = Z3, local = I3, out = new Float32Array(16), s = 1) {
    const i = this.def.B[name] ?? 0, b = i * 12, O = this.bones, J = this.def.J;
    const px = J[i * 3] + off[0], py = J[i * 3 + 1] + off[1], pz = J[i * 3 + 2] + off[2];
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) out[c * 4 + r] = (O[b + r * 4] * local[c] + O[b + r * 4 + 1] * local[3 + c] + O[b + r * 4 + 2] * local[6 + c]) * s;
    for (let r = 0; r < 3; r++) out[12 + r] = O[b + r * 4] * px + O[b + r * 4 + 1] * py + O[b + r * 4 + 2] * pz + O[b + r * 4 + 3];
    out[3] = out[7] = out[11] = 0; out[15] = 1; return out;
  }
}
const Z3 = [0, 0, 0], I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const pose = { rx, ry, rz, rot, blend, arm, leg, grip, stand, E, setE, setQ, sample: (n, t, o) => sample(LIB.clips[n], t, o), get B() { return B; } };

// ------------------------------------------------------------------ drivers
const S = Math.sin, C = Math.cos;
function gait(f, legs, stride, lift, swing) {
  const amp = clamp(Math.abs(f.sp) / 1.2, 0, 1), ph = f.phase / stride * Math.PI * 2;
  legs.forEach((l, i) => {
    const a = ph + (i % 2) * Math.PI + (l.ph || 0), side = l.side;
    f.e(l.a, 0, S(a) * swing * amp * side, Math.max(0, C(a)) * lift * amp * side);
    if (l.b) f.e(l.b, 0, 0, -Math.max(0, C(a)) * lift * 0.6 * amp * side);
  });
  return amp;
}
function legsOf(f) {
  if (f.legs) return f.legs;
  f.legs = f.def.meta.bones.filter(b => /^leg\d+$/.test(b)).map((b, i) => ({ a: b, b: f.def.B[b + 'b'] !== undefined ? b + 'b' : null, side: f.def.J[f.def.B[b] * 3] > 0 ? 1 : -1, ph: (i >> 1) * Math.PI }));
  return f.legs;
}
export const DRIVES = {
  coat(f) { f.e('tail', f.sway * 0.9 + 0.03); },
  robe(f, P, dt, s) { // many-legged walkers under a robe
    const amp = clamp(Math.abs(f.sp) / 1.5, 0, 1), ph = f.phase * 5;
    for (const l of legsOf(f)) { const a = ph + l.ph + (l.side > 0 ? 0 : Math.PI); f.e(l.a, S(a) * 0.35 * amp, 0, Math.max(0, C(a)) * 0.25 * amp * l.side); }
    f.e('skirt', f.sway * 0.5 + S(ph) * 0.04 * amp, 0, C(ph) * 0.04 * amp);
    if (s.ride) { f.e('skirt', 0.1); for (const l of legsOf(f)) f.e(l.a, 0.5, 0, 0.5 * l.side); }
    // seated, the robe gathers up and the legs fold beneath it
    const sat = s.pose === 'sitc' || s.pose === 'slouch' ? 1 : 0; f.sat = f.sat === undefined ? sat : damp(f.sat, sat, 8, dt);
    f.mv('skirt', 0, 0.3 * f.sat, 0.12 * f.sat); for (const l of legsOf(f)) f.mv(l.a, 0, 0.28 * f.sat, 0);
  },
  walker(f, P, dt, s) {
    const m = f.def.meta, amp = gait(f, legsOf(f), m.stride || 1.4, 0.35, 0.3);
    f.mv('body', 0, S(f.phase / (m.stride || 1.4) * 12.566) * 0.03 * amp + S(f.t * 1.5) * 0.008 - (s.down || 0) * 0.4, 0);
    f.e('body', (s.rear || 0) * -0.35 + f.flinch * -0.1, 0, 0);
    if (s.lift !== undefined) f.mv('lift', 0, s.lift, 0);
    f.e('head', s.lookP || 0, f.lookA);
    if (s.act) f.r('head', S(f.t * 20) * 0.05);
  },
  roller(f, P, dt, s) {
    f.mv('body', 0, S(f.t * 2.2) * 0.01 + Math.abs(S(f.phase * 9)) * 0.006, 0);
    f.e('body', clamp(f.sp * 0.05, -0.15, 0.15) - f.flinch * 0.2 + (s.down || 0) * 0.5, 0, s.down ? 0.2 * s.down : 0);
    f.e('head', s.lookP || 0, f.lookA || (s.scan ? S(f.t * 0.8) * 0.8 : 0));
    f.e('arm', s.act ? -0.6 * s.act : S(f.t * 1.3) * 0.05);
    f.e('armL', s.act ? -0.5 * s.act : 0); f.e('armR', s.act ? -0.5 * s.act : 0);
    for (const b of f.def.meta.bones) if (b[0] === 'w') f.e(b, f.phase / (f.def.meta.wheel || 0.2));
  },
  hover(f, P, dt, s) { f.mv('body', 0, S(f.t * 2 + f.seed) * 0.05, 0); f.e('body', clamp(f.sp * 0.08, -0.3, 0.3), 0, S(f.t * 1.3 + f.seed) * 0.04); f.e('head', 0, f.lookA); },
  vehicle(f, P, dt, s) {
    // five hub bolts: turning more than a fifth of their spacing per frame would read as standing still or going backwards
    const r = f.def.meta.wheel || 0.5, most = dt > 0.1 ? 9 : 0.3;
    f.roll = ((f.roll || 0) + clamp(dt * f.sp / r, -most, most)) % 6.2832;
    for (const b of f.def.meta.bones) if (b[0] === 'w') f.e(b, f.roll);
    f.mv('body', 0, S(f.t * 23) * 0.004 + S(f.phase * 1.7) * 0.02 * clamp(f.sp / 5, 0, 1), 0);
    f.e('turret', 0, s.aim ?? f.lookA); f.e('gun', -(s.elev || 0)); f.mv('gun', 0, 0, -(s.recoil || 0) * 0.4);
  },
  king(f, P, dt, s) {
    const t = f.t, br = S(t * 1.1);
    f.mv('body', 0, br * 0.08 + (s.rise || 0) - (s.down || 0) * 1.5, 0);
    f.e('body', (s.lean || 0) + br * 0.015 + (s.quake || 0) * S(t * 40) * 0.03, 0, (s.quake || 0) * C(t * 33) * 0.03);
    f.e('head', (s.lookP ?? 0.25) + S(t * 0.7) * 0.05, f.lookA + S(t * 0.4) * 0.2);
    for (let i = 0; i < 5; i++) { const a = S(t * 0.9 + i * 1.7) * 0.12 + (s.act || 0) * 0.5; f.e('arm' + i, -a, S(t * 0.6 + i) * 0.15); f.e('arm' + i + 'b', -0.2 - a); }
    f.e('mawL', 0, (s.open || 0) * 1.1); f.e('mawR', 0, -(s.open || 0) * 1.1);
  },
  judge(f, P, dt, s) {
    const t = f.t, o = [S(t * 0.7) * 0.05, (s.lift || 0) + S(t * 1.2) * 0.04, s.reach || 0], e = [(s.lean || 0.1) + S(t * 0.9) * 0.03, f.lookA * 0.5, (s.limp || 0) * 0.5 + S(t * 13) * 0.1 * (s.limp || 0)];
    f.mv('body', ...o); f.e('body', ...e);
    // the far end of the armature stays fixed in the wall
    const ai = f.def.B.anchor;
    if (ai !== undefined) {
      const q = f.cur.q, ix = -q[0], iy = -q[1], iz = -q[2], iw = q[3], J = f.def.J, jx = J[ai * 3], jy = J[ai * 3 + 1], jz = J[ai * 3 + 2];
      const vx = jx - o[0], vy = jy - o[1], vz = jz - o[2], tx = 2 * (iy * vz - iz * vy), ty = 2 * (iz * vx - ix * vz), tz = 2 * (ix * vy - iy * vx);
      q[ai * 4] = ix; q[ai * 4 + 1] = iy; q[ai * 4 + 2] = iz; q[ai * 4 + 3] = iw;
      f.mv('anchor', vx + iw * tx + (iy * tz - iz * ty) - jx, vy + iw * ty + (iz * tx - ix * tz) - jy, vz + iw * tz + (ix * ty - iy * tx) - jz);
    }
    f.e('head', s.lookP || 0, f.lookA * 0.6, S(t * 0.8) * 0.05);
    const g = s.act || 0;
    f.e('armL', -0.5 - g * 0.8 + S(t * 1.7) * 0.1 * (s.talk || 0.3), 0, g * 0.9); f.e('armR', -0.5 - g * 0.8 + S(t * 1.3 + 2) * 0.1 * (s.talk || 0.3), 0, -g * 0.9);
    f.e('foreL', -0.9 + g * 0.5); f.e('foreR', -0.9 + g * 0.5);
    f.e('legL', S(t * 1.4) * 0.15); f.e('legR', S(t * 1.1 + 1) * 0.15);
  },
  critter(f, P, dt, s) {
    const amp = clamp(Math.abs(f.sp), 0, 1);
    f.mv('body', 0, Math.abs(S(f.phase * 14)) * 0.02 * amp, 0);
    for (const l of legsOf(f)) f.e(l.a, 0, S(f.phase * 30 + l.ph + (l.side > 0 ? 0 : 3)) * 0.5 * amp);
    f.e('tail', 0, S(f.t * 5) * 0.4); f.e('head', S(f.t * 7) * 0.1);
    f.e('wingL', 0, 0, S(f.t * 9 + f.seed) * 0.7); f.e('wingR', 0, 0, -S(f.t * 9 + f.seed) * 0.7);
  },
  machine(f, P, dt, s) { // press, hatch, turntable
    if (s.press !== undefined) f.mv('ram', 0, -s.press * (f.def.meta.travel || 1.5), 0);
    if (s.open !== undefined) { f.mv('door', s.open * (f.def.meta.travel || 3), 0, 0); f.e('doorL', 0, -s.open * 1.6); f.e('doorR', 0, s.open * 1.6); f.e('lid', -s.open * 1.5); }
    f.e('spin', 0, f.t * (s.spin ?? 1)); f.e('spinX', f.t * (s.spin ?? 1)); f.e('spinZ', 0, 0, f.t * (s.spin ?? 1));
  },
};
