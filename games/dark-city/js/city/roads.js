// The road network as drivers know it: links between junctions, signal timing, and the traffic itself.
// Pure simulation; traffic.js draws it. Traffic keeps to the right.
import { clamp, damp, approach, rng, wrap } from '../core/util.js';
import { TUNE } from './tuning.js';

// Signal aspects, numbered as the lamp channels of the signal model.
export const RED = 1, AMBER = 2, GREEN = 3;

// Aspect shown to traffic running along `axis` at a junction centred on (x, z).
// `escort`, when given, holds the signals near it green along its way.
export function aspect(x, z, axis, t, escort) {
  if (escort && escort.green !== false && (escort.v || 0) > 1) {
    const E = way(escort), al = (x - escort.x) * E.fx + (z - escort.z) * E.fz, ac = Math.abs((x - escort.x) * E.fz - (z - escort.z) * E.fx);
    if (ac < 14 && al > -20 && al < TUNE.escortClearM + 30) return axis === E.axis ? GREEN : RED;
  }
  const g = TUNE.signalGreenS, a = TUNE.signalAmberS, c = TUNE.signalClearS, half = g + a + c;
  let u = (t + (x + z) * 0.11 + (axis === 'x' ? half : 0)) % (half * 2); if (u < 0) u += half * 2;
  return u < g ? GREEN : u < g + a ? AMBER : RED;
}

const pt = (r, along, across = 0) => (r.axis === 'x' ? [along, r.at + across] : [r.at + across, along]);
// The way an escorted car is going, squared to the streets.
function way(e) {
  const fx = Math.sin(e.yaw || 0), fz = Math.cos(e.yaw || 0), axis = e.axis || (Math.abs(fx) > Math.abs(fz) ? 'x' : 'z');
  const d = e.dir || ((axis === 'x' ? fx : fz) < 0 ? -1 : 1);
  return { axis, dir: d, fx: axis === 'x' ? d : 0, fz: axis === 'z' ? d : 0 };
}
// Offset of the right-hand lane from the centre line.
export const laneSide = (axis, dir) => (axis === 'x' ? dir : -dir);
export const laneOffset = (width, parked) => (parked ? Math.min(1.7, width / 2 - 3.4) : clamp(width * 0.25, 1.1, 3.2));
export const canPark = r => r.width >= TUNE.parkMinRoadM && !(r.kind >= 2) && r.park !== false;

// Only some junctions carry signals; at the others drivers give way.
export const signalled = (x, z, share = TUNE.signalShare) => share >= 1 || (((Math.round(x) * 73856093) ^ (Math.round(z) * 19349663)) >>> 0) % 1000 < share * 1000;

export function buildNetwork(plan, o = {}) {
  const nodes = [], links = [], byKey = new Map();
  const node = (x, z, cross) => {
    const k = `${Math.round(x * 2)},${Math.round(z * 2)}`; let n = byKey.get(k);
    if (!n) { n = { i: nodes.length, x, z, cross, links: [], hx: 0, hz: 0 }; byKey.set(k, n); nodes.push(n); }
    return n;
  };
  const avoid = o.avoid || [];
  for (const r of plan.roads) {
    if (r.width < 4.5 || r.traffic === false) continue;
    const stops = [];
    const cr = r.cross || [];
    if (!cr.length || cr[0].at - cr[0].half - r.from > 12) stops.push({ at: r.from, half: 0 });
    for (const c of cr) stops.push({ at: c.at, half: c.half, c });
    const lc = cr[cr.length - 1];
    if (!lc || r.to - lc.at - lc.half > 12) stops.push({ at: r.to, half: 0 });
    for (let i = 0; i < stops.length - 1; i++) {
      const A = stops[i], B = stops[i + 1], len = B.at - A.at; if (len < 4) continue;
      const [ax, az] = pt(r, A.at), [bx, bz] = pt(r, B.at);
      if (avoid.some(q => Math.max(ax, bx) > q[0] && Math.min(ax, bx) < q[2] && Math.max(az, bz) > q[1] && Math.min(az, bz) < q[3])) continue;
      const na = node(ax, az, !!A.c), nb = node(bx, bz, !!B.c);
      for (const n of [na, nb]) { if (r.axis === 'x') n.hz = Math.max(n.hz, r.width / 2); else n.hx = Math.max(n.hx, r.width / 2); }
      const parked = o.park !== false && canPark(r);
      const L = { i: links.length, a: na, b: nb, road: r, axis: r.axis, len, width: r.width, parked, off: r.lane ?? laneOffset(r.width, parked),
        in0: A.c ? A.half + TUNE.stopLineM : 3, in1: B.c ? B.half + TUNE.stopLineM : 3, dx: (bx - ax) / len, dz: (bz - az) / len };
      if (L.in0 + L.in1 > len - 2) { const k = Math.max(0, len - 2) / (L.in0 + L.in1); L.in0 *= k; L.in1 *= k; }
      links.push(L); na.links.push(L); nb.links.push(L);
    }
  }
  for (const n of nodes) n.signal = n.links.length >= 3 && o.signals !== false && signalled(n.x, n.z, o.signalShare);
  return { nodes, links, length: links.reduce((s, l) => s + l.len, 0) };
}

// Point on a lane. s runs from the entry node in the direction of travel.
export function lanePoint(L, dir, s, out = [0, 0]) {
  const u = dir > 0 ? s : L.len - s, side = laneSide(L.axis, dir) * L.off;
  out[0] = L.a.x + L.dx * u + (L.axis === 'z' ? side : 0); out[1] = L.a.z + L.dz * u + (L.axis === 'x' ? side : 0);
  return out;
}
const sIn = (L, dir) => (dir > 0 ? L.in0 : L.in1), sOut = (L, dir) => L.len - (dir > 0 ? L.in1 : L.in0);
const endNode = (L, dir) => (dir > 0 ? L.b : L.a);

// A curve through a junction, sampled for even speed.
function curve(p0, d0, p1, d1) {
  const dist = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const back = d0[0] * d1[0] + d0[1] * d1[1] < -0.5;
  const k = back ? Math.max(5, dist * 1.6) : dist * 0.42;
  const c0 = [p0[0] + d0[0] * k, p0[1] + d0[1] * k], c1 = [p1[0] - d1[0] * k, p1[1] - d1[1] * k];
  const N = 12, pts = [], acc = [0];
  for (let i = 0; i <= N; i++) {
    const t = i / N, m = 1 - t, a = m * m * m, b = 3 * m * m * t, c = 3 * m * t * t, d = t * t * t;
    pts.push([a * p0[0] + b * c0[0] + c * c1[0] + d * p1[0], a * p0[1] + b * c0[1] + c * c1[1] + d * p1[1]]);
    if (i) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  return { pts, acc, len: Math.max(acc[N], 0.1), turn: Math.abs(d0[0] * d1[1] - d0[1] * d1[0]) > 0.5 || back, back };
}
function along(C, s, out) {
  let i = 1; while (i < C.acc.length - 1 && C.acc[i] < s) i++;
  const a = C.pts[i - 1], b = C.pts[i], l = C.acc[i] - C.acc[i - 1] || 1, t = clamp((s - C.acc[i - 1]) / l, 0, 1);
  out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = Math.atan2(b[0] - a[0], b[1] - a[1]);
  return out;
}

const inside = (b, x, z, pad) => {
  const dx = x - b.x, dz = z - b.z, R = (b.w + b.d) * 0.5 + pad; if (Math.abs(dx) > R || Math.abs(dz) > R) return false;
  const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0);
  return Math.abs(dx * c - dz * s) < b.w / 2 + pad && Math.abs(dx * s + dz * c) < b.d / 2 + pad;
};

export class Traffic {
  // kinds: [{ len, wid, weight, speed }]
  constructor(net, o = {}) {
    this.net = net; this.o = o; this.r = rng(o.seed ?? 11);
    this.kinds = o.kinds || [{ len: 4.8, wid: 1.9, weight: 1, speed: 1 }];
    this.cars = []; this.time = 0; this.flow = 1; this.speedK = 1; this.want = 0;
    this.focus = null; this.range = o.range ?? TUNE.trafficRangeM;
    this.obstacles = []; this.blockers = [];
    // A car driven from outside: { x, z, yaw, v, len, wid, axis, dir, green, share }. Traffic makes room for it.
    this.escort = o.escort || null;
    this.tmp = [0, 0, 0]; this.serial = 0;
  }
  get count() { return this.cars.length; }
  populate(n, focus) {
    this.want = this.net.links.length ? Math.max(0, Math.round(n)) : 0;
    if (focus) this.focus = focus;
    while (this.cars.length > this.want) this.cars.pop();
    for (let tries = 0; this.cars.length < this.want && tries < this.want * 12; tries++) { const c = this.make(); if (this.place(c, 0)) this.cars.push(c); }
  }
  make() {
    const tot = this.kinds.reduce((s, k) => s + k.weight, 0); let p = this.r() * tot, kind = this.kinds[0];
    for (const k of this.kinds) { p -= k.weight; if (p <= 0) { kind = k; break; } }
    return { id: this.serial++, kind, len: kind.len, wid: kind.wid, seed: this.r(), v0: TUNE.trafficSpeed * (kind.speed || 1) * this.r.range(0.8, 1.15), v: 0, acc: 0, x: 0, z: 0, yaw: 0, steer: 0, dist: 0, brake: 0, wait: 0, doze: this.r.range(0.6, 1.3), wake: 1 };
  }
  // Where a point lies from the escorted car: [ahead, across].
  rel(x, z) { const e = this.escort, E = way(e), dx = x - e.x, dz = z - e.z; return [dx * E.fx + dz * E.fz, dx * E.fz - dz * E.fx]; }
  onWay(L) { const e = this.escort; return !!e && L.axis === way(e).axis && Math.abs(this.rel(L.a.x, L.a.z)[1]) < L.width / 2 + 2; }
  // May a car appear here without crowding the escorted one?
  roomy(L, dir, x, z) {
    const e = this.escort, [al, ac] = this.rel(x, z);
    if (Math.hypot(al, ac) < 22) return false;
    if (!this.onWay(L)) return true;
    if (dir === way(e).dir) {
      if (al > -30 && al < TUNE.escortAheadM + 20) return false;
      // only a few share its lane
      let n = 0; for (const q of this.cars) if (q.L && q.dir === dir && this.onWay(q.L)) n++;
      return n < (e.share ?? 2);
    }
    return al > -15;
  }
  // Finds a free spot on some lane, near the focus but no nearer than `min`.
  place(c, min = 0) {
    const links = this.net.links, f = this.focus;
    let pool = links;
    if (f) { const near = links.filter(L => this.linkDist(L, f[0], f[1]) < this.range); if (near.length) pool = near; }
    let own = null;
    if (this.escort) { own = pool.filter(L => this.onWay(L)); if (!own.length || this.r() > TUNE.escortShare) own = null; }
    for (let i = 0; i < (this.escort ? 28 : 16); i++) {
      const L = this.r.pick(own && i < 20 ? own : pool), dir = this.r() < 0.5 ? 1 : -1, a = sIn(L, dir) + c.len / 2, b = sOut(L, dir) - c.len / 2;
      if (b <= a || (c.len > 7 && L.width < 6.5)) continue;
      const s = this.r.range(a, b), [x, z] = lanePoint(L, dir, s);
      if (this.escort && !this.roomy(L, dir, x, z)) continue;
      if (f && i < 12) { const d = Math.hypot(x - f[0], z - f[1]); if (d < min || d > this.range) continue; }
      if (this.cars.some(q => q !== c && Math.hypot(q.x - x, q.z - z) < (q.len + c.len) / 2 + 6)) continue;
      if (this.blocked(x, z, 2) || this.obstacles.some(q => Math.hypot(q[0] - x, q[1] - z) < 12)) continue;
      Object.assign(c, { L, dir, s, C: null, next: null, x, z, yaw: Math.atan2(L.dx * dir, L.dz * dir), v: c.v0 * 0.6 * this.flow, acc: 0, steer: 0, wait: 0, brake: 0 });
      this.choose(c); return true;
    }
    return false;
  }
  linkDist(L, x, z) { const t = clamp((x - L.a.x) * L.dx + (z - L.a.z) * L.dz, 0, L.len); return Math.hypot(L.a.x + L.dx * t - x, L.a.z + L.dz * t - z); }
  blocked(x, z, pad = 1) { for (const b of this.blockers) if (b.h > 0.3 && inside(b, x, z, pad)) return true; return false; }

  choose(c) {
    const n = endNode(c.L, c.dir), opts = [];
    for (const L of n.links) {
      if (L === c.L) continue;
      const dir = L.a === n ? 1 : -1, straight = L.axis === c.L.axis;
      const [mx, mz] = lanePoint(L, dir, sIn(L, dir) + 6);
      let w = straight ? 2.2 : 1;
      if (this.blocked(mx, mz, 1.5)) w = 0.01;
      if (c.len > 7 && L.width < 6.5) w *= 0.05;
      if (endNode(L, dir).links.length === 1) w *= 0.3;
      if (this.escort) {
        // keep straight on near the escorted car, and do not crowd into its lane
        const E = way(this.escort), al = this.rel(n.x, n.z)[0];
        if (this.onWay(c.L) && !straight && al > -40 && al < 120) w *= 0.02;
        if (this.onWay(L) && dir === E.dir && al > -40 && al < TUNE.escortAheadM + 30 && !straight) w *= 0.02;
      }
      // drift back toward the focus so that the few cars are seen
      if (this.focus) { const e = endNode(L, dir), d = Math.hypot(e.x - this.focus[0], e.z - this.focus[1]); if (d > this.range) w *= 0.25; }
      opts.push({ L, dir, w });
    }
    let pick = { L: c.L, dir: -c.dir };
    if (opts.length) { let p = this.r() * opts.reduce((s, q) => s + q.w, 0); pick = opts[opts.length - 1]; for (const q of opts) { p -= q.w; if (p <= 0) { pick = q; break; } } }
    const p0 = lanePoint(c.L, c.dir, sOut(c.L, c.dir)), p1 = lanePoint(pick.L, pick.dir, sIn(pick.L, pick.dir));
    c.next = { L: pick.L, dir: pick.dir, node: n, C: curve(p0, [c.L.dx * c.dir, c.L.dz * c.dir], p1, [pick.L.dx * pick.dir, pick.L.dz * pick.dir]) };
  }

  // Where the car will be `d` metres further on.
  ahead(c, d, out) {
    if (c.C) { const s = c.s + d; if (s < c.C.len) return along(c.C, s, out); return lanePoint(c.L, c.dir, sIn(c.L, c.dir) + s - c.C.len, out); }
    const s = c.s + d, e = sOut(c.L, c.dir);
    if (s <= e) return lanePoint(c.L, c.dir, s, out);
    const N = c.next; if (s - e < N.C.len) return along(N.C, s - e, out);
    return lanePoint(N.L, N.dir, sIn(N.L, N.dir) + s - e - N.C.len, out);
  }

  // Gap to whatever lies in the way, and its speed.
  lead(c) {
    let gap = 1e9, vl = 0;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), look = 8 + c.v * 2.5;
    for (const q of this.cars) {
      if (q === c) continue;
      const dx = q.x - c.x, dz = q.z - c.z, d2 = dx * dx + dz * dz; if (d2 > (look + 10) ** 2) continue;
      const fwd = dx * fx + dz * fz; if (fwd <= 0) continue;
      const lat = Math.abs(dx * fz - dz * fx), same = Math.cos(q.yaw - c.yaw);
      const sameLane = q.L === c.L && q.dir === c.dir && !q.C === !c.C;
      if (!sameLane && (lat > (c.wid + q.wid) * 0.5 + 0.3 || (same < -0.5 && !c.C && !q.C))) continue;
      if (!sameLane && same < 0.3 && c.wait > 4 && q.wait > 4 && c.id < q.id) continue; // break a deadlock
      const g = (sameLane ? q.s - c.s : fwd) - (c.len + q.len) / 2;
      if (g < gap) { gap = g; vl = q.v * Math.max(0, same); }
    }
    if (this.escort) {
      const e = this.escort, E = way(e), el = e.len || 5, ew = e.wid || 1.9, ev = Math.max(0, e.v || 0);
      const dx = e.x - c.x, dz = e.z - c.z, fwd = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
      const same = fx * E.fx + fz * E.fz;
      if (fwd > -el / 2 && fwd < look + 30 && lat < (c.wid + ew) / 2 + 0.4) {
        const g = fwd - (c.len + el) / 2 - (same > 0.7 ? TUNE.escortBehindM : 2);
        if (g < gap) { gap = Math.max(0.1, g); vl = same > 0.7 ? ev : 0; }
      }
      // wait at the junction until it has gone by
      if (!c.C && c.next.node.links.length >= 3 && (c.L.axis !== E.axis || c.next.C.turn)) {
        const n = c.next.node, toLine = sOut(c.L, c.dir) - c.s - c.len / 2, [al, ac] = this.rel(n.x, n.z);
        if (toLine > -0.5 && Math.abs(ac) < 14 && al > -16 && al < (ev > 1 ? TUNE.escortClearM : 16) && toLine + 1.5 < gap) { gap = toLine + 1.5; vl = 0; }
      }
    }
    for (const ob of this.obstacles) {
      const dx = ob[0] - c.x, dz = ob[1] - c.z, fwd = dx * fx + dz * fz, rad = ob[2] ?? 0.6;
      if (fwd <= 0 || fwd > look + 6) continue;
      if (Math.abs(dx * fz - dz * fx) > c.wid / 2 + rad + 0.3) continue;
      const g = fwd - c.len / 2 - rad - 1; if (g < gap) { gap = g; vl = 0; }
    }
    if (this.blockers.length) for (let d = c.len / 2; d < look + c.len / 2; d += 2.5) {
      if (d - c.len / 2 > gap) break;
      const p = this.ahead(c, d, this.tmp);
      if (this.blocked(p[0], p[1], 1.2)) { gap = d - c.len / 2 - 1; vl = 0; break; }
    }
    if (!c.C) {
      const n = c.next.node, toLine = sOut(c.L, c.dir) - c.s - c.len / 2;
      if (n.signal && toLine > -0.5) {
        const a = aspect(n.x, n.z, c.L.axis, this.time, this.escort);
        const stop = a === RED || (a === AMBER && toLine > c.v * c.v / (2 * TUNE.trafficBrake) + 1);
        if (stop && toLine + 1.5 < gap) { gap = toLine + 1.5; vl = 0; }
      } else if (!n.signal && n.links.length >= 3 && toLine > 0 && toLine < 12 && c.wait < 5) {
        // give way to anyone already crossing
        for (const q of this.cars) if (q !== c && q.C && q.at === n && q.from !== c.L.axis) { if (toLine + 1.5 < gap) { gap = toLine + 1.5; vl = 0; } break; }
      }
    }
    return [gap, vl];
  }

  // frozen: the city sleeps and every driver nods off.
  update(dt, frozen = false) {
    if (dt <= 0) return;
    this.flow = approach(this.flow, frozen ? 0 : 1, dt / TUNE.freezeS);
    this.time += dt * this.flow;
    const A = TUNE.trafficAccel, Bk = TUNE.trafficBrake;
    for (const c of this.cars) {
      c.wake = approach(c.wake, frozen ? 0 : 1, dt / (TUNE.freezeS * c.doze));
      if (c.wake <= 0 && c.v <= 0) { c.acc = 0; continue; }
      let v0 = c.v0 * this.speedK * c.wake, push = 1;
      if (this.escort) {
        const e = this.escort, E = way(e), ev = Math.max(0, e.v || 0);
        // gone off the end of the road: start again elsewhere
        if (!c.C && c.next.C.back && sOut(c.L, c.dir) - c.s < 12 && this.place(c, this.range * 0.6)) continue;
        if (c.L.axis === E.axis && c.dir === E.dir && this.onWay(c.L)) {
          const al = this.rel(c.x, c.z)[0];
          if (al > -4 && al < TUNE.escortAheadM + 40) {
            // in front: draw away rather than be run down
            const short = TUNE.escortAheadM - al;
            v0 = Math.max(v0, (ev + clamp(short * 0.4, -2, 8)) * c.wake); if (short > 0) push = 3;
            if (al < (c.len + (e.len || 5)) / 2 + 3 && ev > 0.5) { c.v = Math.max(c.v, ev + 2); }
          } else if (al <= -4) v0 = Math.max(v0 * 0.8, Math.min(ev, 16) * c.wake);
        }
      }
      if (c.C && c.C.turn) v0 = Math.min(v0, c.C.back ? 3 : TUNE.trafficTurnSpeed);
      else if (!c.C && c.next.C.turn) { const d = sOut(c.L, c.dir) - c.s; v0 = Math.min(v0, Math.sqrt(TUNE.trafficTurnSpeed ** 2 + 2 * 2.5 * Math.max(0, d))); }
      const [gap, vl] = this.lead(c);
      // intelligent driver model
      let a;
      if (v0 < 0.05) a = -Bk;
      else {
        const s0 = 2.2, want = s0 + Math.max(0, c.v * 1.1 + c.v * (c.v - vl) / (2 * Math.sqrt(A * Bk)));
        a = A * push * (1 - (c.v / v0) ** 4 - (gap < 1e8 ? (want / Math.max(gap, 0.1)) ** 2 : 0));
        a = clamp(a, -Bk * 1.8, A * push);
      }
      const v = Math.max(0, c.v + a * dt);
      c.acc = damp(c.acc, (v - c.v) / dt, 8, dt); c.v = v;
      c.brake = damp(c.brake, a < -0.8 || v < 0.3 ? 1 : 0, 10, dt);
      const ds = v * dt; c.s += ds; c.dist += ds;
      c.wait = v < 0.2 && !frozen ? c.wait + dt : 0;
      this.advance(c, dt);
      // stranded behind a building that has moved in, or left far behind
      const far = this.focus && Math.hypot(c.x - this.focus[0], c.z - this.focus[1]) > this.range * 1.35;
      c.chk = (c.chk || 0) + dt;
      if (!frozen && c.chk > 1) {
        c.chk = 0;
        if (far || c.wait > 45 || (this.blockers.length && this.blocked(c.x, c.z, -0.5))) this.place(c, this.range * 0.6);
      }
    }
  }
  advance(c, dt) {
    let yaw;
    if (c.C && c.s >= c.C.len) { c.s = sIn(c.L, c.dir) + c.s - c.C.len; c.C = null; this.choose(c); }
    if (!c.C && c.s >= sOut(c.L, c.dir)) { const N = c.next; c.s -= sOut(c.L, c.dir); c.from = c.L.axis; c.at = N.node; c.C = N.C; c.L = N.L; c.dir = N.dir; }
    if (c.C) { const p = along(c.C, c.s, this.tmp); c.x = p[0]; c.z = p[1]; yaw = p[2]; }
    else { const p = lanePoint(c.L, c.dir, c.s, this.tmp); c.x = p[0]; c.z = p[1]; yaw = Math.atan2(c.L.dx * c.dir, c.L.dz * c.dir); }
    const dy = wrap(yaw - c.yaw), turn = dy * (1 - Math.exp(-10 * dt));
    c.yaw = wrap(c.yaw + turn);
    c.steer = damp(c.steer, c.v > 0.3 ? clamp(turn / dt * 3 / c.v, -0.5, 0.5) : c.steer, 6, dt);
  }
  // Settles at once into sleep or motion.
  snap(frozen) { this.flow = frozen ? 0 : 1; for (const c of this.cars) { c.wake = this.flow; if (frozen) { c.v = 0; c.acc = 0; } } }
}

// Cars left at the kerb.
export function parking(net, o = {}) {
  const r = rng((o.seed ?? 11) + 77), out = [], k = o.density ?? 0.35;
  for (const L of net.links) {
    if (!L.parked) continue;
    for (const dir of [1, -1]) for (let s = sIn(L, dir) + 8; s < sOut(L, dir) - 8; s += r.range(6.5, 9)) {
      if (r() > k) continue;
      const [x, z] = lanePoint({ ...L, off: L.width / 2 - 1.25 }, dir, s);
      if (o.clear?.some(q => x > q[0] && x < q[2] && z > q[1] && z < q[3])) continue;
      out.push({ x, z, yaw: Math.atan2(L.dx * dir, L.dz * dir) + r.range(-0.02, 0.02), seed: r() });
    }
  }
  return out;
}
