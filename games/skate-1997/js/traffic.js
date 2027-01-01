// Lane traffic on the road graph, plus free-driving vehicles for chases.
import { EDGES, signalAt, route } from './roads.js';
import { KINDS } from './vehicles.js';
import { terrain } from './city.js';
import { clamp, approach, damp, wrap, turnTo, dampAngle } from './util.js';

const MIX = ['sedan', 'sedan', 'sedan80', 'wagon', 'hatch', 'hatch', 'ute', 'van', 'fourwd', 'taxi', 'sedan', 'wagon', 'bus'];
let nextId = 1;

export function makeVehicle(kind, x, z, yaw, o = {}) {
  const k = KINDS[kind];
  return { id: nextId++, kind, x, z, y: terrain(x, z), yaw, speed: 0, hl: k.hl, hw: k.hw, h: k.h, col: 0, slope: 0, steerVis: 0, braking: false, honk: 0, ...o };
}

// Point on the lane of edge e at distance t.
const laneX = (e, t, off = e.lane) => e.a.x + e.dx * t + e.lx * off;
const laneZ = (e, t, off = e.lane) => e.a.z + e.dz * t + e.lz * off;
const trimA = e => (e.axis === 'x' ? e.a.hx : e.a.hz) + 3;
const trimB = e => (e.axis === 'x' ? e.b.hx : e.b.hz) + 3;

export class Traffic {
  constructor(world, r, count = 22) {
    this.w = world; this.r = r; this.cars = []; this.count = count; this.time = 0; this.events = [];
    this.hold = false;
  }
  populate(cx, cz, clear = 0) {
    for (let i = 0; i < this.count * 3 && this.cars.length < this.count; i++) this.spawn(cx, cz, clear, 400);
  }
  spawn(cx, cz, minD, maxD, kind) {
    for (let tries = 0; tries < 12; tries++) {
      const e = this.r.pick(EDGES), t = this.r.range(trimA(e) + 4, e.len - trimB(e) - 8);
      const x = laneX(e, t), z = laneZ(e, t), d = Math.hypot(x - cx, z - cz);
      if (d < minD || d > maxD) continue;
      if (this.cars.some(c => Math.hypot(c.x - x, c.z - z) < 16)) continue;
      if (this.avoid && this.avoid(x, z)) continue;
      const k = kind || this.r.pick(MIX);
      if (k === 'bus' && this.cars.filter(c => c.kind === 'bus').length > 1) continue;
      const c = makeVehicle(k, x, z, Math.atan2(e.dx, e.dz), { col: this.r.int(0, 9), edge: e, t, cruise: k === 'bus' ? 9 : this.r.range(10, 13.5), ai: 'lane' });
      c.speed = c.cruise * 0.7;
      this.cars.push(c);
      return c;
    }
    return null;
  }
  // Put a scripted car on a specific lane.
  spawnOn(e, t, kind, o = {}) {
    const c = makeVehicle(kind, laneX(e, t), laneZ(e, t), Math.atan2(e.dx, e.dz), { col: this.r.int(0, 9), edge: e, t, cruise: 12, ai: 'lane', ...o });
    c.speed = o.speed ?? c.cruise * 0.8;
    this.cars.push(c); return c;
  }
  remove(c) { c.dead = true; const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1); }
  clear() { for (const c of this.cars) c.dead = true; this.cars.length = 0; }

  pickNext(c) {
    const e = c.edge;
    if (c.path && c.path.length) { const n = c.path.shift(); const f = e.b.edges.find(q => q.b === n); if (f) return f; }
    let opts = e.b.edges.filter(q => q !== e.rev);
    if (!opts.length) opts = [e.rev];
    const straight = opts.find(q => q.dx === e.dx && q.dz === e.dz);
    if (straight && this.r() < (c.kind === 'bus' ? 0.8 : 0.55)) return straight;
    return this.r.pick(opts);
  }

  update(dt, focus, blockers) {
    this.time += dt;
    for (const c of this.cars) {
      if (c.ai === 'lane') this.drive(c, dt, blockers);
      else if (c.ai === 'free') this.free(c, dt);
      c.honk -= dt;
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      if (c.ai !== 'parked') {
        const y0 = terrain(c.x - fx * c.hl * 0.6, c.z - fz * c.hl * 0.6), y1 = terrain(c.x + fx * c.hl * 0.6, c.z + fz * c.hl * 0.6);
        c.y = c.ai === 'free' ? Math.max((y0 + y1) / 2, this.w.height(c.x, c.z, c.y + 0.5)) : (y0 + y1) / 2;
        c.slope = Math.atan2(y1 - y0, c.hl * 1.2);
      }
    }
    // recycle far traffic
    this.recT = (this.recT || 0) - dt;
    if (this.recT <= 0 && focus && !this.hold) {
      this.recT = 0.5;
      let n = 0;
      for (const c of [...this.cars]) {
        if (c.ai !== 'lane' || c.keep) continue;
        if (Math.hypot(c.x - focus.x, c.z - focus.z) > 230 && !c.ridden) this.remove(c); else n++;
      }
      if (n < this.count) this.spawn(focus.x, focus.z, 90, 200);
    }
  }

  drive(c, dt, blockers) {
    const e = c.edge, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    let want = c.cruise * (c.turn && !c.turn.straight ? 0.6 : 1);
    if (c.stopT > 0) { c.stopT -= dt; want = 0; }
    // gap to whatever is ahead
    let gap = 1e9;
    const look = (ox, oz, len, wid) => {
      const rx = ox - c.x, rz = oz - c.z, f = rx * fx + rz * fz;
      if (f <= 0 || f > 30) return 1e9;
      const l = Math.abs(rx * fz - rz * fx);
      return l < c.hw + wid ? f - c.hl - len : 1e9;
    };
    for (const o of this.cars) {
      if (o === c) continue;
      if (Math.abs(o.x - c.x) > 35 || Math.abs(o.z - c.z) > 35) continue;
      const same = Math.cos(o.yaw - c.yaw);
      if (same < -0.5) continue;
      if (o.edge && c.edge && !c.turn && !o.turn && o.edge !== c.edge && same < 0.5) continue;
      const g = look(o.x, o.z, o.hl, o.hw * 0.8);
      if (g < gap) { if (same < 0.5 && o.id < c.id && g > 2 && c.waitT > 3) continue; gap = g; }
    }
    if (!c.ignoreSignals && !c.turn) {
      const stopAt = e.len - trimB(e) - 2 - c.hl;
      const d = stopAt - c.t;
      const sig = signalAt(e.b, e.axis, this.time);
      if (sig && d > -1 && d < 30 && !(sig === 1 && d < c.speed * 0.8)) gap = Math.min(gap, Math.max(0, d) + 1.5);
    }
    if (blockers && !c.noYield) for (const b of blockers) {
      if (b.car === c) continue;
      const g = look(b.x, b.z, 0.4, 0.5);
      if (g < 14 && b.y < c.y + 2) {
        // drivers brake late and lean on the horn
        if (g < 9 && c.honk <= 0 && c.speed > 3) { c.honk = 3; this.events.push({ type: 'honk', car: c, x: c.x, y: c.y, z: c.z }); }
        if (g < 7 || b.speed < 3) gap = Math.min(gap, g + (c.speed > 6 ? 3 : 0.5));
      }
    }
    if (gap < 30) want = Math.min(want, Math.max(0, (gap - 2.2) * 0.9));
    c.waitT = c.speed < 0.5 ? (c.waitT || 0) + dt : 0;
    if (c.waitT > (c.keep ? 3 : 8) && c.cruise > 0) { want = Math.max(want, 3); if (c.waitT > (c.keep ? 5 : 10)) c.waitT = 0; }
    c.braking = want < c.speed - 0.5;
    c.speed = approach(c.speed, want, (want < c.speed ? (gap < 4 ? 14 : 7) : 3.2) * dt);
    const step = c.speed * dt;

    if (c.turn) {
      const T = c.turn; T.s += step / T.len;
      const s = Math.min(1, T.s), u = 1 - s;
      const nx = u * u * T.x0 + 2 * u * s * T.cx + s * s * T.x1, nz = u * u * T.z0 + 2 * u * s * T.cz + s * s * T.z1;
      const tx = 2 * u * (T.cx - T.x0) + 2 * s * (T.x1 - T.cx), tz = 2 * u * (T.cz - T.z0) + 2 * s * (T.z1 - T.cz);
      const ny = Math.atan2(tx, tz);
      c.steerVis = damp(c.steerVis, clamp(wrap(ny - c.yaw) * 20, -1, 1), 5, dt);
      c.x = nx; c.z = nz; c.yaw = ny;
      if (T.s >= 1) { c.edge = T.next; c.t = trimA(T.next); c.turn = null; }
      return;
    }
    c.t += step;
    const end = e.len - trimB(e);
    // optional swerve offset (roadworks)
    let off = e.lane;
    if (e.name === 'Wharf Rd') { const x = e.a.x + e.dx * c.t; const k = clamp(1 - (Math.abs(x + 58) - 10) / 14, 0, 1); off = e.lane + k * 1.7; }
    c.off = c.off === undefined ? off : damp(c.off, off + (c.swerve || 0), 3, dt);
    const nx = laneX(e, c.t, c.off), nz = laneZ(e, c.t, c.off);
    c.yaw = dampAngle(c.yaw, Math.atan2(e.dx, e.dz), 10, dt);
    c.steerVis = damp(c.steerVis, 0, 5, dt);
    c.x = nx; c.z = nz;
    if (c.t >= end) {
      const n = this.pickNext(c), t1 = trimA(n);
      const x1 = laneX(n, t1), z1 = laneZ(n, t1);
      let cx, cz;
      if (n.dx === e.dx && n.dz === e.dz) { cx = (nx + x1) / 2; cz = (nz + z1) / 2; }
      else if (n === e.rev) { cx = e.b.x + e.dx * 4; cz = e.b.z + e.dz * 4; }
      else { cx = e.axis === 'x' ? x1 : nx; cz = e.axis === 'x' ? nz : z1; }
      const len = (Math.hypot(cx - nx, cz - nz) + Math.hypot(x1 - cx, z1 - cz)) * 0.5 + Math.hypot(x1 - nx, z1 - nz) * 0.5;
      c.turn = { x0: nx, z0: nz, cx, cz, x1, z1, s: 0, len: Math.max(1, len), next: n };
      c.off = n.lane;
      if (n.dx === e.dx && n.dz === e.dz) c.turn.straight = true;
    }
  }

  // Free pursuit driving toward c.goal.
  free(c, dt) {
    const g = c.goal;
    let want = 0;
    if (g) {
      c.routeT = (c.routeT || 0) - dt;
      const direct = Math.hypot(g.x - c.x, g.z - c.z);
      if (c.routeT <= 0) {
        c.routeT = 0.8;
        c.direct = direct < 40 && this.w.clear(c.x, c.z, g.x, g.z, 1);
        c.route = c.direct ? null : route(c.x, c.z, g.x, g.z);
        c.ri = 1;
        if (c.route && c.route.length > 2 && Math.hypot(c.route[1][0] - c.x, c.route[1][1] - c.z) < 8) c.ri = 2;
      }
      let tx = g.x, tz = g.z;
      if (c.route) {
        while (c.ri < c.route.length - 1 && Math.hypot(c.route[c.ri][0] - c.x, c.route[c.ri][1] - c.z) < 9) c.ri++;
        [tx, tz] = c.route[c.ri];
      }
      const desired = Math.atan2(tx - c.x, tz - c.z), diff = wrap(desired - c.yaw);
      const top = c.top || 16;
      want = top * (1 - clamp(Math.abs(diff) - 0.3, 0, 1.2) * 0.6);
      const stop = c.stopAt ?? 5;
      if (direct < stop + 14) want = Math.min(want, Math.max(0, (direct - stop) * 1.3));
      if (c.reverseT > 0) { c.reverseT -= dt; want = -5; c.yaw -= diff * 0.8 * dt; }
      else {
        const rate = 2.4 * clamp(Math.abs(c.speed) / 5, 0.25, 1);
        c.yaw = wrap(turnTo(c.yaw, desired, rate * dt));
      }
      c.steerVis = damp(c.steerVis, clamp(diff * 2, -1, 1), 6, dt);
    }
    for (const o of this.cars) {
      if (o === c) continue;
      const rx = o.x - c.x, rz = o.z - c.z; if (Math.abs(rx) + Math.abs(rz) > 20) continue;
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), f = rx * fx + rz * fz, l = rx * fz - rz * fx;
      if (f > 0 && f < 12 && Math.abs(l) < 2.2) { c.yaw += (l > 0 ? -1 : 1) * 1.5 * dt; if (f < c.hl + o.hl + 1) want = Math.min(want, Math.max(2, o.speed)); }
    }
    c.braking = want < c.speed - 1;
    c.speed = approach(c.speed, want, (Math.abs(want) < Math.abs(c.speed) ? 12 : 6.5) * dt);
    c.x += Math.sin(c.yaw) * c.speed * dt; c.z += Math.cos(c.yaw) * c.speed * dt;
    const hit = this.w.collide(c, 1.1, 0.45);
    if (hit) {
      c.speed *= 0.9; c.stuck = (c.stuck || 0) + dt;
      c.yaw += wrap(Math.atan2(hit.nx, hit.nz) - c.yaw) * 0.5 * dt;
      if (c.stuck > 1 && !(c.reverseT > 0)) { c.reverseT = 1; c.stuck = 0; c.routeT = 0; }
    } else c.stuck = Math.max(0, (c.stuck || 0) - dt * 0.5);
  }
}

// Overlap between a circle and a vehicle box. Returns push-out info or null.
export function carHit(c, x, z, r) {
  const dx = x - c.x, dz = z - c.z;
  if (Math.abs(dx) > c.hl + r + 1 || Math.abs(dz) > c.hl + r + 1) return null;
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  const lf = dx * fx + dz * fz, ll = dx * fz - dz * fx; // ll along (fz, -fx)
  const qf = clamp(lf, -c.hl, c.hl), ql = clamp(ll, -c.hw, c.hw);
  const of = lf - qf, ol = ll - ql; const d = Math.hypot(of, ol);
  if (d >= r) return null;
  let nf, nl, pen;
  if (d > 1e-5) { nf = of / d; nl = ol / d; pen = r - d; }
  else { const pf = c.hl - Math.abs(lf), pl = c.hw - Math.abs(ll); if (pf < pl) { nf = Math.sign(lf) || 1; nl = 0; pen = pf + r; } else { nf = 0; nl = Math.sign(ll) || 1; pen = pl + r; } }
  return { nx: nf * fx + nl * fz, nz: nf * fz - nl * fx, pen, front: nf > 0.5, lf, ll };
}
export function carDist(c, x, z) {
  const dx = x - c.x, dz = z - c.z, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  const lf = Math.max(0, Math.abs(dx * fx + dz * fz) - c.hl), ll = Math.max(0, Math.abs(dx * fz - dz * fx) - c.hw);
  return Math.hypot(lf, ll);
}
