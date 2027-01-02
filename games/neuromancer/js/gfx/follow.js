// The camera that follows the player on foot. It keeps clear of the set's solid geometry,
// picks a good first view whenever control is handed back, and frames around walls and people.
import { T } from '../../core/tuning.js';
import { clamp, damp, wrap, sat } from '../../core/util.js';

const TURNS = [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.85, -0.85];
const AROUND = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.4, -1.4, 2.0, -2.0];

// env: { sight(ax,ay,az,bx,by,bz) -> 0..1, open(x,z) -> may the camera stand here, others: [{x,z}] }

// How far the camera can back away from (x,y,z) along the unit vector u before something solid.
export function boom(env, x, y, z, ux, uy, uz, dist) {
  if (dist <= 0) return 0;
  const pad = T.camPadM, far = dist + pad;
  const t = env.sight(x, y, z, x + ux * far, y + uy * far, z + uz * far);
  let d = t >= 1 ? dist : Math.max(0, far * t - pad);
  if (env.open && d > 0) {
    const n = Math.max(4, Math.ceil(d / 0.2));
    for (let i = 1; i <= n; i++) { const s = d * i / n; if (!env.open(x + ux * s, z + uz * s)) { d = d * (i - 1) / n; break; } }
  }
  return Math.min(d, dist);
}

const dirOf = (yaw, pitch) => { const cp = Math.cos(pitch); return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp]; };

// Is someone standing between the lens at (cx,cz) and the player at (x,z)?
export function inTheWay(cx, cz, x, z, o, wide = 0.4) {
  const lx = x - cx, lz = z - cz, ll = Math.hypot(lx, lz) || 1;
  const a = ((o.x - cx) * lx + (o.z - cz) * lz) / ll, b = Math.abs((o.x - cx) * lz - (o.z - cz) * lx) / ll;
  return a > -0.3 && a < ll - 0.25 && b < wide + 0.15 * (1 - Math.max(0, a) / ll);
}

// How open the view is from a spot, less whatever crowds the foreground.
function outlook(env, cx, cy, cz, yaw, d) {
  let s = 0, deep = 0;
  for (const q of [-0.65, -0.4, -0.2, 0, 0.2, 0.4, 0.65]) {
    const R = d + 8, vx = Math.sin(yaw + q), vz = Math.cos(yaw + q), e = env.sight(cx, cy, cz, cx + vx * R, cy - R * 0.08, cz + vz * R) * R;
    const w = Math.abs(q) < 0.3 ? 0.8 : 0.45, N = Math.max(1.2, d * 0.9);
    if (e < N) s -= w;
    else if (Math.abs(q) > 0.3) for (const k of [-0.35, 0.3]) if (env.sight(cx, cy, cz, cx + vx * N, cy + k * N, cz + vz * N) < 1) s -= w * 0.6;
    deep += Math.min(8, Math.max(0, e - d)) / 7;
  }
  return { s: s + Math.min(deep, 6) * 0.25 - (deep < 2.5 ? (2.5 - deep) * 0.6 : 0), deep };
}

// With the player's back to a wall, step aside along it and look past them into the room.
// Returns the spot in the terms of the rig: { yaw, sh, d }, or null.
export function stepAside(env, p, goal, { dist = T.camDistM, aspect = 1.78, fov = T.fovDeg, loose = false } = {}) {
  const half = Math.atan(Math.tan(fov / 114.6) * aspect), gx = Math.sin(goal), gz = Math.cos(goal);
  let best = null;
  for (const s of [1, -1]) for (const turn of loose ? [1.2, 1.45, 1.7, 1.95] : [0.8, 1.0, 1.2, 1.4]) for (const r of [2.1, 1.7]) {
    const a = goal + Math.PI + turn * s, ux = Math.sin(a), uz = Math.cos(a);
    const r0 = boom(env, p.x, p.y, p.z, ux, 0, uz, Math.min(r, dist));
    if (r0 < 1.45) continue;
    const cx = p.x + ux * r0, cz = p.z + uz * r0;
    const toP = Math.atan2(p.x - cx, p.z - cz), toG = Math.atan2(p.x + gx * 5 - cx, p.z + gz * 5 - cz);
    const yaw = toP + clamp(wrap(toG - toP) * 0.6, -half * (loose ? 0.55 : 0.45), half * (loose ? 0.55 : 0.45));
    if (Math.abs(wrap(yaw - goal)) > (loose ? 1.3 : 0.95)) continue;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
    const d = (p.x - cx) * fx + (p.z - cz) * fz, sh = (cx - p.x) * rx + (cz - p.z) * rz, sg = Math.sign(sh) || 1;
    if (d < 0.8) continue;
    let sc = r0 * 1.0 - Math.abs(wrap(yaw - goal)) * 2.5 - Math.max(0, Math.abs(wrap(toG - yaw)) - half * 0.6) * 3 - (s > 0 ? 0 : 0.1);
    for (const o of env.others || []) { if (inTheWay(cx, cz, p.x, p.z, o, 0.5)) sc -= 1.5; if (Math.hypot(o.x - cx, o.z - cz) < 1.1) sc -= 1.5; }
    if (best && sc + 1.5 <= best.sc) continue;
    // the rig reaches this spot by way of its pivot
    if (boom(env, p.x, p.y, p.z, rx * sg, 0, rz * sg, Math.abs(sh)) < Math.abs(sh) - 0.01) continue;
    if (boom(env, p.x + rx * sh, p.y, p.z + rz * sh, -fx, 0, -fz, d) < d - 0.01) continue;
    const o = outlook(env, cx, p.y + 0.2, cz, yaw, d); sc += o.s;
    if (!best || sc > best.sc) best = { sc, yaw, sh, d, deep: o.deep };
  }
  return best;
}

// Choose where to look from when control is handed to the player.
// p: {x,y,z} pivot. o: { yaw, goal (yaw toward the next objective or null), dist, pitch, hold, ceil, aspect }
export function chooseView(env, p, { yaw, goal = null, dist = T.camDistM, pitch = 0.16, hold = false, ceil = 50, aspect = 1.78, aside = true }) {
  const base = goal ?? yaw, want = Math.min(dist, 2.6);
  let best = null;
  const list = (goal === null ? AROUND : TURNS).map(o => base + o);
  if (goal !== null && Math.abs(wrap(yaw - goal)) < 1.2) list.push(yaw);
  for (const a of list) {
    const [ux, uy, uz] = dirOf(a, pitch);
    const d = boom(env, p.x, p.y, p.z, ux, uy, uz, dist);
    const cx = p.x + ux * d, cy = Math.min(ceil, p.y + uy * d), cz = p.z + uz * d;
    const off = Math.abs(wrap(a - base)), moved = Math.abs(wrap(a - yaw));
    let s = goal !== null ? -Math.max(0, off - 0.2) * 2.4 - off * 0.4 - moved * 0.15 : -off * (hold ? 1.6 : 0.7);
    s -= Math.max(0, 1 - d / want) * 5;
    for (const o of env.others || []) if (inTheWay(cx, cz, p.x, p.z, o, 0.5)) s -= 1.2;
    if (best && s + 1.5 <= best.s) continue;
    const o = outlook(env, cx, cy, cz, a, d); s += o.s;
    if (!best || s > best.s) best = { s, yaw: yaw + wrap(a - yaw), d, deep: o.deep, sh: 0 };
  }
  if (aside && best.d < T.camAsideM && aspect > 1) {
    const A = stepAside(env, p, base, { dist, aspect }) || (best.d < 1 ? stepAside(env, p, base, { dist, aspect, loose: true }) : null);
    if (A) return { s: A.sc, yaw: yaw + wrap(A.yaw - yaw), d: A.d, deep: A.deep, sh: A.sh };
  }
  return best;
}

export class Follow {
  constructor() { this.reset(); }
  reset() { this.d = null; this.side = 1; this.sh = 0; this.lift = 0; this.lead = [0, 0]; this.swapT = 0; this.probe = null; this.tight = 0; this.aside = null; }
  // Hold a wide offset chosen for an opening view until the player has walked clear of it.
  open(v, x, z) { this.aside = v.sh ? { sh: v.sh, d: v.d, x, z, k: 1 } : null; this.side = v.sh < 0 ? -1 : 1; this.probe = null; }

  // c: { x, y, z (pivot at head height), floor, yaw, pitch, dist, shoulder, ceil, env, snap, lead:[x,z], fov, motion, release }
  frame(c, dt) {
    const { env, yaw, pitch, dist } = c, snap = c.snap || this.d === null;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
    const [ux, uy, uz] = dirOf(yaw, pitch);
    // lean toward where the player is heading or what threatens them
    const lx = c.lead?.[0] || 0, lz = c.lead?.[1] || 0;
    if (snap) this.lead = [lx, lz]; else { this.lead[0] = damp(this.lead[0], lx, T.camLeadLag, dt); this.lead[1] = damp(this.lead[1], lz, T.camLeadLag, dt); }
    let px = c.x, pz = c.z;
    const ll = Math.hypot(this.lead[0], this.lead[1]);
    if (ll > 0.01) { const k = boom(env, c.x, c.y, c.z, this.lead[0] / ll, 0, this.lead[1] / ll, ll) / ll; px += this.lead[0] * k; pz += this.lead[1] * k; }
    const py = c.y;

    let wide = 0, most = dist; const A = this.aside;
    if (A) {
      const gone = Math.hypot(c.x - A.x, c.z - A.z);
      A.k = Math.min(A.k, c.release ? Math.max(0, A.k - dt * 1.5) : 1 - sat((gone - 0.8) / 2.5));
      if (A.k <= 0.001) this.aside = null; else { const e = A.k * A.k * (3 - 2 * A.k); wide = Math.abs(A.sh) * e; most = dist + (Math.min(dist, A.d) - dist) * e; }
    }
    const reachS = Math.max(c.shoulder, wide);

    // probes are reused while nothing has moved
    this.swapT -= dt;
    const P = this.probe, still = P && !snap && Math.abs(P.x - px) + Math.abs(P.z - pz) + Math.abs(P.y - py) < 0.01 && Math.abs(P.yaw - yaw) < 0.002 && Math.abs(P.pitch - pitch) < 0.002 && Math.abs(P.dist - dist) < 0.01 && P.wide === wide && (P.age += dt) < 0.5;
    if (!still) {
      const side = (s, w) => {
        const r = w ? boom(env, px, py, pz, rx * s, 0, rz * s, w) : 0;
        return { r, d: boom(env, px + rx * s * r, py, pz + rz * s * r, ux, uy, uz, most) };
      };
      let here = side(this.side, reachS);
      if (!wide && c.shoulder > 0.2 && (here.d < dist * 0.75 || here.r < c.shoulder * 0.6 || snap) && (snap || this.swapT <= 0)) {
        const there = side(-this.side, reachS), gain = there.d + there.r - here.d - here.r;
        if (gain > (snap ? 0.5 : 1.0)) { this.side = -this.side; here = there; this.swapT = 2.5; }
      }
      // with little room behind, rise a little over the shoulder
      const tight = sat(1 - Math.hypot(here.d, wide) / Math.min(dist, 2.4));
      let lift = 0; const r = Math.max(Math.min(wide, here.r), Math.min(here.r, c.shoulder) * clamp(here.d / 2.4, 0.6, 1));
      if (tight > 0.05 && pitch < 0.6) {
        const up = Math.min(T.camLiftM * tight, Math.max(0, c.ceil - py - 0.1));
        if (up > 0.05) lift = boom(env, px, py, pz, 0, 1, 0, up);
      }
      if (lift > 0 || r !== here.r) here = { r, d: boom(env, px + rx * this.side * r, py + lift, pz + rz * this.side * r, ux, uy, uz, most) };
      this.probe = { x: px, y: py, z: pz, yaw, pitch, dist, wide, here, tight, lift, age: 0 };
    }
    const { here, tight, lift } = this.probe;
    this.tight = snap ? tight : damp(this.tight, tight, 4, dt);
    this.lift = snap || lift < this.lift ? lift : damp(this.lift, lift, 4, dt);
    const want = here.r * this.side;
    this.sh = snap ? want : damp(this.sh, want, Math.abs(want) < Math.abs(this.sh) && want * this.sh >= 0 ? 10 : 3, dt);
    const ax = px + rx * this.sh, az = pz + rz * this.sh;
    const room = Math.max(here.d, Math.min(dist, 0.3));
    // pull in at once past anything solid, ease back out
    this.d = snap || room < this.d - 0.6 ? room : damp(this.d, room, room < this.d ? 25 : 3, dt);
    const d = this.d, cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cx = ax + ux * d, cz = az + uz * d, cy = clamp(py + uy * d + this.lift, c.floor + 0.3, Math.max(c.floor + 0.5, c.ceil));
    // The usual aim looks a little above the head. Close in, the aim eases down so the head stays in frame.
    const full = Math.max(dist, 1), slope0 = (-sp * 4 + 0.3 - full * sp) / (full * cp + 4);
    const gap = Math.atan(slope0) - Math.atan(-sp / cp);
    const back = Math.max(0.5, d * cp), up = cy - py;
    const held = Math.tan(Math.atan(-up / back) + gap + 0.1 * this.tight);
    const slope = slope0 + (Math.min(slope0, held) - slope0) * sat(this.tight * 1.5) * 0.7;
    const reach = back + 4;
    const fov = c.fov + T.camTightFovDeg * this.tight * (c.motion ?? 1);
    return { pos: [cx, cy, cz], at: [cx + fx * reach, cy + slope * reach, cz + fz * reach], fov, d: Math.hypot(cx - c.x, cy - py, cz - c.z), tight: this.tight };
  }
}
