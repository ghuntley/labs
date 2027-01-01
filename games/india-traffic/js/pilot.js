// Steering for every AI-driven physics car: police, rivals, crew and the demo autopilot.
import { clamp, wrap } from './util.js';
import { route, canSee, rayCast, onRoad, inYard, sameYard, nearestEdge, CHOWK } from './city.js';

const near = [];

export function makePilot(o = {}) {
  return { path: null, repath: 0, tx: 0, tz: 0, skill: 1, aggr: 0.5, stuck: 0, rev: 0, revSteer: 1, avoid: 0, cruise: 99, direct: 30, inp: { gas: 0, steer: 0, hand: false, boost: false }, ...o };
}

/** Drive car c toward (tx, tz). Returns an input object. */
export function pilot(g, c, P, tx, tz, dt, opts = {}) {
  const inp = P.inp;
  inp.hand = false; inp.boost = false;
  const dxT = tx - c.x, dzT = tz - c.z, dT = Math.hypot(dxT, dzT);
  P.repath -= dt;
  let ax = tx, az = tz;
  const see = dT < 90 && canSee(c, { x: tx, z: tz });
  const walled = !sameYard(c, { x: tx, z: tz }) || (!see && inYard(c.x, c.z));
  const road = onRoad(c.x, c.z, 1.5);
  const clear = !walled && (dT < (opts.direct ?? P.direct) || (see && (opts.direct !== undefined || sameStreet(c, tx, tz) || (!road && !onRoad(tx, tz, 2)) || (dT < 50 && onRoad((c.x + tx) / 2, (c.z + tz) / 2) && onRoad(c.x + dxT * 0.25, c.z + dzT * 0.25) && onRoad(c.x + dxT * 0.75, c.z + dzT * 0.75)))));
  if (!clear || (Math.hypot(c.x, c.z) < 45 && crossesIsland(c.x, c.z, tx, tz))) {
    if (P.repath <= 0 || !P.path || Math.hypot(P.tx - tx, P.tz - tz) > 25) {
      P.path = route(c.x, c.z, tx, tz); P.repath = 1.5; P.tx = tx; P.tz = tz; P.i = 0;
    }
    const path = P.path;
    while (P.i < path.length - 1) {
      const w = path[P.i], n = path[P.i + 1];
      const d = Math.hypot(w.x - c.x, w.z - c.z);
      // passed it if we're beyond the waypoint along the next leg
      const lx = n.x - w.x, lz = n.z - w.z, ll = Math.hypot(lx, lz) || 1;
      const along = ((c.x - w.x) * lx + (c.z - w.z) * lz) / ll, off = Math.abs(((c.x - w.x) * lz - (c.z - w.z) * lx) / ll);
      const beyond = !walled && along > 0 && off < 10;
      if (d < (walled || inYard(w.x, w.z) ? 5 : Math.min(13, 7 + Math.abs(c.v) * 0.25)) || beyond) P.i++; else break;
    }
    ax = path[P.i].x; az = path[P.i].z;
    // aim a little into the following leg to round the corner
    const n = path[P.i + 1], d = Math.hypot(ax - c.x, az - c.z);
    if (n && d < 16 && !walled) {
      const l = Math.hypot(n.x - ax, n.z - az) || 1, k = ((16 - d) / 16) * Math.min(7, l);
      ax += ((n.x - ax) / l) * k; az += ((n.z - az) / l) * k;
    }
    if (P.lane) { // keep left on straights
      const l = Math.hypot(ax - c.x, az - c.z) || 1;
      if (l > 25) { const ux = (ax - c.x) / l, uz = (az - c.z) / l; ax = c.x + ux * 25 + uz * P.lane * 0.5; az = c.z + uz * 25 - ux * P.lane * 0.5; }
    }
  } else P.path = null;

  const want = Math.atan2(ax - c.x, az - c.z);
  let err = wrap(want - c.a);
  const sp = c.v;

  // obstacle avoidance: probe a fan of headings
  let block = 99;
  const uturn = Math.abs(err) > 1.5;
  if (uturn) P.pick = P.avoid = 0;
  else if (!opts.ram || dT > 14) {
    const look = 8 + Math.max(0, sp) * 0.9;
    g.traffic.grid.query(c.x + Math.sin(c.a) * look * 0.5, c.z + Math.cos(c.a) * look * 0.5, look * 0.7 + 4, near);
    let bestA = err, bestS = -Infinity;
    const base = clamp(err, -1.2, 1.2);
    for (let k = 0; k < 9; k++) {
      const off = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.16;
      const h = c.a + base + off, fx = Math.sin(h), fz = Math.cos(h);
      let free = look;
      for (let i = 0; i < near.length; i++) {
        const o = near[i];
        if (o === c || o === opts.ignore || o.dead) continue;
        const rx = o.x - c.x, rz = o.z - c.z, f = rx * fx + rz * fz;
        if (f < 0 || f > look + o.hl) continue;
        const l = Math.abs(rx * fz - rz * fx);
        const rad = c.hw + Math.min(o.hl, o.hw + 0.6 + Math.abs(Math.sin(o.a - h)) * (o.hl - o.hw)) + 0.35;
        if (l < rad) free = Math.min(free, Math.max(0, f - o.hw - c.hl));
      }
      for (const o of g.cows) {
        const rx = o.x - c.x, rz = o.z - c.z, f = rx * fx + rz * fz;
        if (f > 0 && f < look && Math.abs(rx * fz - rz * fx) < c.hw + 1.3) free = Math.min(free, Math.max(0, f - 1.5 - c.hl));
      }
      let pen = 0;
      if (k > 0 || !onRoad(c.x + fx * look, c.z + fz * look)) {
        const L = Math.min(look, free + 2), t = rayCast(c.x, c.z, c.x + fx * L, c.z + fz * L, 1);
        if (t < 1) free = Math.min(free, Math.max(0, t * L - c.hl));
        // swerving onto the pavement is a last resort
        if (k > 0 && road && !onRoad(c.x + fx * 8, c.z + fz * 8, 0.5)) pen = 8;
      }
      const score = free - pen - Math.abs(off) * 9 - Math.abs(off - P.avoid) * 3;
      if (score > bestS) { bestS = score; bestA = base + off; block = free; P.pick = off; }
      if (k === 0 && free >= look) break;
    }
    P.avoid = P.pick;
    if (P.pick !== 0) err = bestA;
  }

  // unstick
  if (P.rev > 0) {
    P.rev -= dt; inp.gas = -1; inp.steer = P.revSteer; return inp;
  }
  if (Math.abs(sp) < 1.2 && !(opts.stop && dT < opts.stop + 3)) {
    P.stuck += dt;
    if (P.stuck > 1.0) { P.stuck = 0; P.tries = (P.tries || 0) + 1; P.rev = 0.8 + Math.min(0.8, P.tries * 0.2); P.revSteer = (err > 0 ? 1 : -1) * (P.tries % 4 === 3 ? -1 : 1); P.repath = 0; }
  } else { P.stuck = Math.max(0, P.stuck - dt); if (sp > 12) P.tries = 0; }

  inp.steer = clamp(-err * 2.6, -1, 1);
  let target = Math.min(P.cruise, opts.speed ?? 99);
  const aerr = Math.abs(err);
  if (aerr > 0.5) target = Math.min(target, 16 - aerr * 5);
  if (aerr > 1.3) target = Math.min(target, 7);
  target = Math.max(target, 6);
  if (uturn && road) {
    // three-point turn when the nose is about to meet the kerb
    const fx = Math.sin(c.a), fz = Math.cos(c.a);
    if (sp < 6 && !onRoad(c.x + fx * (c.hl + 3), c.z + fz * (c.hl + 3), 1) && onRoad(c.x - fx * (c.hl + 4), c.z - fz * (c.hl + 4), 1)) { P.rev = 0.7; P.revSteer = err > 0 ? 1 : -1; }
  }
  // slow for the next corner
  if (P.path && P.path[P.i + 1]) {
    const w = P.path[P.i], n = P.path[P.i + 1], d = Math.hypot(w.x - c.x, w.z - c.z);
    const turn = Math.abs(wrap(Math.atan2(n.x - w.x, n.z - w.z) - Math.atan2(w.x - c.x, w.z - c.z)));
    if (turn > 0.6) target = Math.min(target, (c.spec.heavy ? 8 : 10) + Math.max(0, d - 10) * 0.5);
  }
  if (block < 30) target = Math.min(target, Math.max(opts.ram ? 14 : 6 + P.aggr * 10, block * 1.3));
  if (opts.stop) {
    if (dT < opts.stop) { inp.gas = sp > 1 ? -1 : sp < -1 ? 1 : 0; inp.hand = Math.abs(sp) < 2; if (Math.abs(sp) < 1) inp.gas = 0; return inp; }
    target = Math.min(target, Math.max(4, (dT - opts.stop) * 0.9));
  }
  inp.gas = sp < target ? 1 : sp > target + 3 ? -0.8 : 0;
  if (aerr > 1.0 && sp > 13) inp.hand = true;
  if (opts.boost && aerr < 0.15 && block > 25 && sp > 10) inp.boost = true;
  return inp;
}

function sameStreet(c, tx, tz) {
  const a = nearestEdge(c.x, c.z), b = nearestEdge(tx, tz);
  if (a.d > 1 || b.d > 1) return false;
  return a.e.axis === b.e.axis && (a.e.axis === 'x' ? a.e.a.z === b.e.a.z : a.e.a.x === b.e.a.x);
}
function crossesIsland(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const t = clamp(-(ax * dx + az * dz) / l2, 0, 1);
  return Math.hypot(ax + dx * t, az + dz * t) < CHOWK.island + 2;
}
