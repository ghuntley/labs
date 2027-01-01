// Axis-aligned bodies under four-way gravity. Pure.
import { T, F, gravity, jumpV } from './tuning.js';
import { RX, RY, UX, UY, toU, toV, wX, wY, approach, clamp } from './util.js';

const EPS = 1e-4;

// A collision set: static and switchable boxes bucketed along x.
export class Solids {
  constructor(boxes) {
    this.boxes = boxes;
    this.extra = [];
    this.cell = 8;
    this.minX = Infinity;
    let maxX = -Infinity;
    for (const b of boxes) { if (b.x0 < this.minX) this.minX = b.x0; if (b.x1 > maxX) maxX = b.x1; }
    if (!boxes.length) { this.minX = 0; maxX = 0; }
    this.n = Math.max(1, Math.ceil((maxX - this.minX) / this.cell) + 1);
    this.cells = Array.from({ length: this.n }, () => []);
    for (const b of boxes) for (let i = this.ci(b.x0); i <= this.ci(b.x1); i++) this.cells[i].push(b);
    this.stamp = 0;
    this.out = [];
  }
  ci(x) { return clamp(Math.floor((x - this.minX) / this.cell), 0, this.n - 1); }
  query(x0, y0, x1, y1) {
    const out = this.out; out.length = 0;
    const s = ++this.stamp;
    for (let i = this.ci(x0), e = this.ci(x1); i <= e; i++) {
      const c = this.cells[i];
      for (let k = 0; k < c.length; k++) {
        const b = c[k];
        if (b._s === s) continue;
        b._s = s;
        if (b.on !== false && b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1) out.push(b);
      }
    }
    for (const b of this.extra) if (b.on !== false && b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1) out.push(b);
    return out;
  }
  // any fully solid box in the rect
  blocked(x0, y0, x1, y1) {
    const q = this.query(x0, y0, x1, y1);
    for (let i = 0; i < q.length; i++) if (q[i].one === undefined) return true;
    return false;
  }
  // distance along a ray to the first solid, or max
  ray(x, y, dx, dy, max) {
    const ex = x + dx * max, ey = y + dy * max;
    const q = this.query(Math.min(x, ex) - 0.01, Math.min(y, ey) - 0.01, Math.max(x, ex) + 0.01, Math.max(y, ey) + 0.01);
    let best = max;
    for (const b of q) {
      if (b.one !== undefined) continue;
      let t0 = 0, t1 = best;
      if (Math.abs(dx) < 1e-9) { if (x <= b.x0 || x >= b.x1) continue; }
      else { let a = (b.x0 - x) / dx, c = (b.x1 - x) / dx; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); }
      if (Math.abs(dy) < 1e-9) { if (y <= b.y0 || y >= b.y1) continue; }
      else { let a = (b.y0 - y) / dy, c = (b.y1 - y) / dy; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); }
      if (t0 <= t1 && t0 < best) best = t0;
    }
    return best;
  }
  clear(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    return d < 1e-6 || this.ray(x0, y0, (x1 - x0) / d, (y1 - y0) / d, d) >= d - 1e-3;
  }
}

export function makeBody(x, y, g = 0, hw = T.bodyHalfWM, hh = T.bodyHalfHM) {
  return { x, y, vx: 0, vy: 0, g, hw, hh, ground: false, wall: 0, ceil: false, dropT: 0 };
}
export const extX = b => (b.g & 1 ? b.hh : b.hw);
export const extY = b => (b.g & 1 ? b.hw : b.hh);
export const getU = b => toU(b.g, b.vx, b.vy);
export const getV = b => toV(b.g, b.vx, b.vy);
export function setUV(b, u, v) { b.vx = wX(b.g, u, v); b.vy = wY(b.g, u, v); }
export const feetX = b => b.x - UX[b.g] * b.hh;
export const feetY = b => b.y - UY[b.g] * b.hh;

function overlaps(S, b, x, y, shrink = 0.01) {
  const ex = extX(b) - shrink, ey = extY(b) - shrink;
  return S.blocked(x - ex, y - ey, x + ex, y + ey);
}
export const stuck = (S, b) => overlaps(S, b, b.x, b.y);

// Move along one world axis. Returns true if stopped.
function sweep(S, b, axis, d) {
  if (d === 0) return false;
  const ex = extX(b), ey = extY(b);
  const nx = axis ? b.x : b.x + d, ny = axis ? b.y + d : b.y;
  const q = S.query(Math.min(b.x, nx) - ex, Math.min(b.y, ny) - ey, Math.max(b.x, nx) + ex, Math.max(b.y, ny) + ey);
  let lim = d, hit = false;
  for (let i = 0; i < q.length; i++) {
    const o = q[i];
    if (o.one !== undefined) {
      // one-way: only catches bodies of that gravity moving down through its top
      if (o.one !== b.g || b.dropT > 0) continue;
      const up = axis ? UY[b.g] : UX[b.g];
      if (up === 0 || d * up > 0) continue;
    }
    if (axis === 0) {
      if (b.y + ey <= o.y0 + EPS || b.y - ey >= o.y1 - EPS) continue;
      if (d > 0) { const gap = o.x0 - (b.x + ex); if (gap > -0.02 && gap < lim) { if (gap < -EPS && o.one !== undefined) continue; lim = Math.max(0, gap); hit = true; } }
      else { const gap = o.x1 - (b.x - ex); if (gap < 0.02 && gap > lim) { if (gap > EPS && o.one !== undefined) continue; lim = Math.min(0, gap); hit = true; } }
    } else {
      if (b.x + ex <= o.x0 + EPS || b.x - ex >= o.x1 - EPS) continue;
      if (d > 0) { const gap = o.y0 - (b.y + ey); if (gap > -0.02 && gap < lim) { if (gap < -EPS && o.one !== undefined) continue; lim = Math.max(0, gap); hit = true; } }
      else { const gap = o.y1 - (b.y - ey); if (gap < 0.02 && gap > lim) { if (gap > EPS && o.one !== undefined) continue; lim = Math.min(0, gap); hit = true; } }
    }
  }
  if (axis) b.y += lim; else b.x += lim;
  return hit;
}

function moveLocal(S, b, du, dv) {
  // returns hit on that local axis; only one of du, dv is nonzero
  const dx = wX(b.g, du, dv), dy = wY(b.g, du, dv);
  return dx !== 0 ? sweep(S, b, 0, dx) : sweep(S, b, 1, dy);
}
const free = (S, b, du, dv) => !overlaps(S, b, b.x + wX(b.g, du, dv), b.y + wY(b.g, du, dv));

export function onGround(S, b) {
  const x = b.x, y = b.y;
  const hit = moveLocal(S, b, 0, -0.04);
  b.x = x; b.y = y;
  return hit;
}

// Integrate a body. `assist` enables player-only forgiveness.
export function moveBody(S, b, dt, assist = false) {
  const steps = Math.max(1, Math.ceil((Math.max(Math.abs(b.vx), Math.abs(b.vy)) * dt) / 0.3));
  const h = dt / steps;
  let u = getU(b), v = getV(b);
  const wasGround = b.ground;
  b.wall = 0; b.ceil = false;
  let landed = false;
  for (let i = 0; i < steps; i++) {
    if (u !== 0) {
      const x0 = b.x, y0 = b.y;
      if (moveLocal(S, b, u * h, 0)) {
        let freed = false;
        const dir = Math.sign(u);
        if (assist && F.stepUp && wasGround && v <= 0.1) {
          for (let s = 0.1; s <= T.stepUpM + 1e-6; s += 0.05) {
            if (free(S, b, dir * 0.08, s) && free(S, b, 0, s)) {
              b.x = x0 + wX(b.g, 0, s); b.y = y0 + wY(b.g, 0, s);
              moveLocal(S, b, u * h, 0); moveLocal(S, b, 0, -s); freed = true; break;
            }
          }
        } else if (assist && F.ledgeCatch && !wasGround && v < 4 && b.catchOk !== false) {
          for (let s = 0.1; s <= T.ledgeCatchM + 1e-6; s += 0.1) {
            if (free(S, b, dir * 0.12, s) && free(S, b, 0, s)) {
              b.x += wX(b.g, dir * 0.05, s); b.y += wY(b.g, dir * 0.05, s);
              if (v < 0) v = 0;
              b.caught = (b.caught || 0) + s;
              freed = true; break;
            }
          }
        }
        if (!freed) { b.wall = dir; u = 0; }
      }
    }
    if (v !== 0) {
      if (moveLocal(S, b, 0, v * h)) {
        if (v > 0) {
          let freed = false;
          if (assist && F.cornerNudge) {
            for (let s = 0.06; s <= T.cornerNudgeM + 1e-6 && !freed; s += 0.06) for (const d of [1, -1]) {
              if (u * d < -0.1) continue;
              if (free(S, b, d * s, 0.1) && free(S, b, d * s, 0)) { b.x += wX(b.g, d * s, 0); b.y += wY(b.g, d * s, 0); freed = true; break; }
            }
          }
          if (!freed) { b.ceil = true; v = 0; }
        } else { landed = true; b.impact = -v; v = 0; }
      }
    }
  }
  setUV(b, u, v);
  b.ground = v <= 0.01 && (landed || onGround(S, b));
  if (b.dropT > 0) b.dropT -= dt;
  return b;
}

// Push a body out of anything solid, preferring small moves.
export function unstick(S, b) {
  if (!stuck(S, b)) return true;
  for (let r = 0.1; r <= 4; r += 0.1) {
    for (const [du, dv] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = b.x + wX(b.g, du * r, dv * r), y = b.y + wY(b.g, du * r, dv * r);
      if (!overlaps(S, b, x, y)) { b.x = x; b.y = y; return true; }
    }
  }
  return false;
}

export function setGravity(S, b, g) {
  if (b.g === g) return;
  b.g = g; b.ground = false;
  unstick(S, b);
}

// Shared walking integration for heroes, bots and foes.
export function walk(b, wish, dt, { speed = T.runMps, gmul = 1, hold = true, control = 1 } = {}) {
  let u = getU(b), v = getV(b);
  const target = wish * speed;
  const acc = speed / T.accelS, dec = speed / T.stopS;
  let rate;
  if (b.ground) {
    if (wish === 0) rate = dec;
    else if (u * wish < 0) rate = acc * T.turnMul;
    else if (Math.abs(u) > speed + 0.01) rate = speed / T.carryDecayS * 2;
    else rate = acc;
  } else {
    rate = acc * T.airControl * control;
    if (wish === 0) rate = b.noDrag ? 0 : dec * 0.25 * control;
    else if (u * wish > 0 && Math.abs(u) > speed) rate = (speed / T.carryDecayS) * 0.5;
  }
  if (control > 0 || b.ground) u = approach(u, target, rate * dt * (b.ground ? Math.max(control, 0.15) : 1));
  v = fall(v, dt, gmul, hold);
  setUV(b, u, v);
}

export function fall(v, dt, gmul = 1, hold = true) {
  let G = gravity() * gmul;
  if (F.apexHang && hold && gmul > 0.5 && Math.abs(v) < jumpV() * T.apexBandFrac) G *= T.apexGravityMul;
  else if (v < 0) G *= gmul < 0.5 ? 1 : T.fallGravityMul;
  return Math.max(v - G * dt, -T.maxFallMps * (gmul < 0.5 ? 0.3 : 1));
}

export { RX, RY, UX, UY };
