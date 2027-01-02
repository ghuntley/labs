// Where seated hands go: flat on the table in front, on the lap, or round the steering wheel.
import { B, SIDE, clamp, mix, smooth, wobble } from './rig.js';
import { env } from './poser.js';
import { FEEL } from './tuning.js';

// thumb, index, middle, pinky, spread
export const REST = [0.55, 0.1, 0.14, 0.2, -0.35];       // lying flat, fingers together
export const LAP = [0.55, 0.2, 0.26, 0.32, -0.35];
export const CLASP = [0.5, 0.4, 0.45, 0.5, -0.1];
export const WHEEL = [0.7, 0.72, 0.78, 0.82, -0.05];
export const TALKING = [0.3, 0.15, 0.22, 0.3, 0.1];

const sin = Math.sin, cos = Math.cos;
const H = { f: [0, 0, 1], n: [0, -1, 0], e: [0.5, -1, -0.3], g: REST, w: 1, of: 'w', ef: 'w' };
const set = (v, x, y, z) => { v[0] = x; v[1] = y; v[2] = z; return v; };
const p3 = [0, 0, 0], q3 = [0, 0, 0];

// A table to imagine when nothing is known about the room.
export const guessTable = (seat, k) => ({ y: seat + FEEL.tableAboveSeatM * (seat > 0.55 ? 1.15 : 1), edge: [0.3 * k, 0.3 * k], guess: true });
export const guessWheel = seat => ({ x: 0, y: seat + 0.36, z: 0.43, r: 0.18, tilt: 0.4, turn: 0, guess: true });

// How far in front of the hips this body's belly reaches.
const belly = F => Math.max(0.1 * F.k, F.belly - F.J[2]);
const lapDepth = (F, u) => (F.lap || 0.1 * F.k) * mix(1.12, 0.85, u);

// Decides once per seat how the body sits: which hands reach the table, and how far to scoot and lean.
export function plan(c, style, table, wheel) {
  const F = c.F, k = F.k, r = c.rig, arm = F.arm + F.fore, pick = c.anim.pick;
  const sh = B.upperArmL * 3, sx = Math.abs(r.wp[sh]), sy = r.wp[sh + 1], sz = (r.wp[sh + 2] + r.wp[B.upperArmR * 3 + 2]) / 2, torso = Math.max(0.3, sy - r.wp[1]);
  const P = { style, on: [0, 0], at: [[0, 0, 0], [0, 0, 0]], scoot: 0, lean: 0, table: null, wheel: null, clasp: false, lead: pick & 1, vary: (pick >> 1) % 3 };
  // how far forward the shoulders must come for the wrist to reach (x, y, z) comfortably
  const need = (x, y, z, ease = 0.86) => { const L = arm * ease, dx = x - sx, dy = y - sy, h = Math.sqrt(Math.max(0.01, L * L - dx * dx - dy * dy)); return z - h - sz; };
  const front = r.wp[2] + belly(F);

  if (style === 'wheel') {
    P.wheel = wheel || guessWheel(c.seat);
    const W = P.wheel, d = need(W.x + W.r * 0.95, W.y + 0.05, W.z - F.palm * 0.8, 0.84);
    P.lean = clamp(d * 0.5 / (torso * 0.8), -0.08, 0.22); P.scoot = clamp(d - P.lean * torso * 0.8, 0, 0.16);
    P.on[0] = P.on[1] = 1;
    return P;
  }
  if (table && (style === 'table' || style === 'eat' || style === 'keys' || style === 'talk')) {
    const far = Math.max(table.edge[0], table.edge[1]) - sz > arm * 0.85;
    const clasp = style === 'table' && P.vary === 2 && !far && !c.a.hands?.R && !c.a.hands?.L;
    let d = -1;
    for (let s = 0; s < 2; s++) {
      const x = (clasp ? 0.05 : style === 'keys' ? 0.14 : 0.15 + (s === P.lead ? -0.02 : 0.02) * (P.vary === 1)) * k + Math.max(0, F.waist - 0.2 * k) * (clasp ? 0 : 0.6);
      const inset = (style === 'keys' ? 0.07 : far ? 0.06 : style === 'eat' ? 0.13 : clasp ? 0.08 : 0.1 + (P.vary === 1 && s === P.lead ? 0.05 : 0)) * k;
      const z = Math.max(table.edge[s] + inset, front + 0.1 * k, 0.3 * k), y = table.top ? table.top[s] : table.y;
      set(P.at[s], SIDE[s].sg * x, y + (style === 'keys' ? 0.035 : 0.012) * k, z);
      d = Math.max(d, need(x, y + 0.04, z - F.palm * 0.9, 0.9));
    }
    const room = clamp(Math.min(table.edge[0], table.edge[1]) - front - 0.04, 0, FEEL.scootMaxM), arm2 = torso * 0.85;
    P.lean = clamp(0.06 + (Math.max(0, d) * 0.7) / arm2, 0.04, FEEL.tableLeanMaxRad);
    P.scoot = clamp(d - P.lean * arm2, 0, room);
    const short = d - P.lean * arm2 - P.scoot;
    if (short > arm * 0.14 && !table.guess && style !== 'keys') { P.lean = P.scoot = 0; } // too far away: the lap it is
    else {
      if (short > 0) for (let s = 0; s < 2; s++) P.at[s][2] = Math.max(table.edge[s] + 0.02, P.at[s][2] - short);
      P.table = table; P.on[0] = P.on[1] = 1; P.clasp = clasp;
    }
  }
  return P;
}

// Moves the trunk toward what the hands must reach.
export function settleIn(c, P) {
  if (P.scoot > 0.001) {
    const r = c.rig;
    if (P.wheel) { r.wp[2] += P.scoot; r.fk(0, 22); }
    else { c.plant(); r.wp[2] += P.scoot; r.fk(0, 22); c.step(0, 0, 0, (P.scoot * 0.7) / c.k); c.step(1, 0, 0, (P.scoot * 0.7) / c.k); c.settle(); }
  }
  if (P.lean) { c.spine(P.lean); c.head(-P.lean * 0.7); }
}

function put(c, s, x, y, z, w) { if (w <= 0.001) return; H.w = w; const b = c.busy; c.to(s, x, y, z, H); c.busy = b; }

// Point on top of thigh s, u of the way to the knee, `side` metres outward.
export function lapAt(c, s, u, side, o) {
  const r = c.rig, F = c.F, S = SIDE[s], a = S.thigh * 3, b = S.shin * 3, w = r.wp;
  let dx = w[b] - w[a], dy = w[b + 1] - w[a + 1], dz = w[b + 2] - w[a + 2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
  // up, square to the thigh
  let ux = -dx * dy, uy = 1 - dy * dy, uz = -dz * dy; const m = Math.hypot(ux, uy, uz) || 1; ux /= m; uy /= m; uz /= m;
  const d = lapDepth(F, u) - Math.abs(side) * 0.35;
  o[0] = mix(w[a], w[b], u) + ux * d + S.sg * side; o[1] = mix(w[a + 1], w[b + 1], u) + uy * d; o[2] = mix(w[a + 2], w[b + 2], u) + uz * d;
  return o;
}

export function onLap(c, s, P, w = 1, lift = 0) {
  const F = c.F, k = F.k, r = c.rig, S = SIDE[s], a = S.thigh * 3, b = S.shin * 3;
  const len = Math.max(0.2, r.wp[b + 2] - r.wp[a + 2]);
  // clear of the belly
  const u0 = clamp((r.wp[2] + belly(F) + 0.07 * k - r.wp[a + 2]) / len, 0.5, 0.85);
  const slope = (r.wp[b + 1] - r.wp[a + 1]) / F.thigh;
  const together = P.style === 'lap' && (c.anim.fem ? P.vary !== 1 : P.vary === 2) && F.waist < 0.23 * k;
  let u = clamp(u0 + (P.style === 'slump' ? 0.12 : 0.1) + (s === P.lead ? 0.06 : 0) * (P.vary === 1), 0.5, 0.9);
  if (together) {
    u = clamp(u0 + 0.08, 0.5, 0.85); lapAt(c, s, u, 0, p3); lapAt(c, 1 - s, u, 0, q3);
    const gap = Math.abs(p3[0] - q3[0]);
    if (gap < 0.36 * k) {
      set(H.f, -0.75, slope - 0.1, 0.65); set(H.n, -0.35, -1, 0); set(H.e, 0.45, -0.6, -0.6); H.g = CLASP;
      return put(c, s, (p3[0] + q3[0]) / 2 + S.sg * 0.045 * k, Math.max(p3[1], q3[1]) - 0.01 + (s === P.lead ? 0.025 * k : 0) + lift, p3[2], w);
    }
  }
  lapAt(c, s, u, -0.01 * k, p3);
  set(H.f, -0.3, slope - 0.12, 1); set(H.n, -0.25, -1, slope * 0.5); set(H.e, 0.5 + c.wide * 3, -0.6, -0.6); H.g = LAP;
  put(c, s, p3[0], p3[1] + lift, p3[2], w);
}

export function onTable(c, s, P, w = 1, lift = 0, dx = 0, dz = 0) {
  const p = P.at[s], k = c.k;
  if (P.clasp) { set(H.f, -0.8, 0.05, 0.6); set(H.n, -0.8, -0.6, 0); set(H.e, 0.8, -0.5, -0.4); H.g = CLASP; return put(c, s, p[0], p[1] + 0.025 * k + lift, p[2], w); }
  set(H.f, -0.35, -0.06, 1); set(H.n, -0.12, -1, 0); set(H.e, 0.7 + c.wide * 3, -0.7, -0.5); H.g = REST;
  put(c, s, p[0] + SIDE[s].sg * dx, p[1] + lift, p[2] + dz, w);
}

// A hand that holds something rests it on the table.
export function holdOnTable(c, s, P, hold, w = 1) {
  const p = P.at[s], g = hold.grip, cup = g === 'upright' || g === 'swing' || (g === 'point' && hold.ax[0][2] === 1);
  if (cup) { set(H.f, -0.4, 0, 1); set(H.n, -1, 0, -0.4); } else if (g === 'point') { set(H.f, -0.35, 0, 1); set(H.n, -0.2, -1, 0); } else { set(H.f, -0.35, 0, 1); set(H.n, -0.15, 1, 0); }
  set(H.e, 0.7 + c.wide * 3, -0.7, -0.5); H.g = hold.g;
  put(c, s, p[0], p[1] + (cup ? hold.lift : 0.04), p[2], w);
}

export function onWheel(c, s, P, w = 1) {
  const W = P.wheel, sg = SIDE[s].sg, st = clamp(W.turn, -0.9, 0.9);
  // ten to two, turning with the wheel; positive turn brings the top toward +X
  const a = sg * 1.2 + st, ca = cos(a), sa = sin(a), ct = cos(W.tilt), tt = sin(W.tilt);
  const x = W.x + sa * W.r, y = W.y + ca * W.r * ct, z = W.z + ca * W.r * tt;
  // fingers run through the wheel, palm toward the hub, thumb up the rim
  set(H.f, -sa * sg * 0.25, -ca * ct * 0.25 - tt + 0.15, -ca * tt * 0.25 + ct);
  set(H.n, -sa * sg, -ca * ct, -ca * tt);
  set(H.e, 0.55 + c.wide * 3, -1, -0.2); H.g = WHEEL;
  put(c, s, x, y, z, w);
}

export function rest(c, s, P, w = 1) {
  if (w <= 0.001) return;
  if (P.wheel) onWheel(c, s, P, w); else if (P.on[s]) onTable(c, s, P, w); else onLap(c, s, P, w);
}

// A seated speaker lifts one hand now and then and sets it down again.
export function gesture(c, s, P, amount, t, energy, w = 1) {
  if (amount < 0.01 || s !== P.lead) return rest(c, s, P, w);
  const k = c.k, sg = SIDE[s].sg, ph = wobble(t * 0.45, c.seed + 11);
  const up = smooth(-0.35, 0.25, ph) * amount * w;
  rest(c, s, P, w);
  if (up < 0.01) return;
  const r = c.rig; r.grip(q3, s);
  const beat = sin(t * 7) * 0.012 * (0.4 + energy), sway = wobble(t * 1.3, c.seed + 5) * 0.05;
  const base = P.on[s] ? P.at[s][1] : q3[1] + 0.08 * k;
  set(H.f, -0.25 + sway * 3, 0.35, 1); set(H.n, -0.8, 0.55, 0); set(H.e, 0.6, -1, -0.3); H.g = TALKING;
  const z = P.on[s] ? P.at[s][2] - 0.04 * k : Math.max(q3[2] + 0.06 * k, r.wp[2] + belly(c.F) + 0.14 * k);
  put(c, s, q3[0] + sg * (0.04 + sway) * k, base + (0.13 + beat) * k, z, up);
}

// Eating: the right hand goes between plate and mouth.
export function bite(c, P, t, toMouth, w0 = 1, w1 = 1) {
  const p = (((t + c.seed) / 3) % 1 + 1) % 1, up = env(p, 0.15, 0.4, 0.5, 0.75);
  rest(c, 0, P, w0);
  if (w1 <= 0.001) return;
  if (P.on[1]) { const q = P.at[1]; set(H.f, -0.4, -0.2, 1); set(H.n, -0.8, -0.6, 0); set(H.e, 0.7, -0.8, -0.4); H.g = PINCH; put(c, 1, q[0] * 0.7, q[1] + 0.03, q[2] + 0.03, w1); }
  else onLap(c, 1, P, w1);
  const b = c.busy; toMouth(c, 1, up * w1, 0, 0.09, -0.09); c.busy = b;
}
const PINCH = [0.6, 0.5, 0.55, 0.6, 0];

export function keysPlay(c, P, t, w0 = 1, w1 = 1) {
  for (let s = 0; s < 2; s++) {
    const q = P.at[s], x = wobble(t * 0.9, s * 7) * 0.1, b = Math.max(0, sin((t * 3 + s * 0.37) * Math.PI * 2)) * 0.025;
    set(H.f, -0.1, -0.15, 1); set(H.n, 0, -1, 0); set(H.e, 0.6, -1, -0.3);
    KEYS[1] = 0.3 + b * 8; KEYS[2] = 0.5 - b * 8; H.g = KEYS;
    put(c, s, q[0] + x, q[1] + b, q[2], s ? w1 : w0);
  }
}
const KEYS = [0.4, 0.3, 0.4, 0.4, 0.3];
