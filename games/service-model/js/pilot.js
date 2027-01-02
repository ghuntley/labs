// An autopilot that plays chapters through the same inputs a person uses.
// Also provides the route the guide marker follows.
import { noInput } from './sim.js';
import { dist2 } from './util.js';

// Which connected region a point lies in is found lazily; portals join regions.
export function regions(W) {
  if (W.regions) return W.regions;
  // Union walkable rectangles that touch.
  const A = W.G.areas, id = A.map((_, i) => i), f = i => (id[i] === i ? i : (id[i] = f(id[i])));
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const a = A[i], b = A[j]; if (a[0] <= b[2] + 0.01 && b[0] <= a[2] + 0.01 && a[1] <= b[3] + 0.01 && b[1] <= a[3] + 0.01) id[f(i)] = f(j); }
  return W.regions = (x, z) => { for (let i = 0; i < A.length; i++) { const a = A[i]; if (x >= a[0] - 0.5 && x <= a[2] + 0.5 && z >= a[1] - 0.5 && z <= a[3] + 0.5) return f(i); } return -1; };
}
export const portalOpen = (g, q) => !(q.only && !q.only.includes(g.ch.id)) && !q.not?.includes(g.ch.id) && !(q.gate && g.groups[q.gate]);
// The next place to walk to on the way to (x,z): the target itself or a portal.
export function waypoint(g, x, z) {
  const reg = regions(g.W), a = reg(g.p.x, g.p.z), b = reg(x, z);
  if (a === b || a < 0 || b < 0) return { x, z };
  const seen = new Set([a]), Q = [[a, null]];
  while (Q.length) {
    const [r, first] = Q.shift();
    for (const q of g.W.portals) {
      if (!portalOpen(g, q)) continue;
      const A = g.W.spots[q.a], B = g.W.spots[q.b]; if (reg(A.x, A.z) !== r) continue;
      const nr = reg(B.x, B.z), hop = first || q;
      if (nr === b) { const s = g.W.spots[hop.a]; return { x: s.x, z: s.z, y: s.y, door: hop }; }
      if (!seen.has(nr)) { seen.add(nr); Q.push([nr, hop]); }
    }
  }
  return { x, z, lost: true };
}
export function target(g) {
  const S = g.S; if (!S || S.phase !== 'main' || !S.tg) return null;
  let best = null, bd = 1e9;
  for (const t of S.tg) if (!t.done) { const d = dist2(t, g.p); if (d < bd) { bd = d; best = t; } }
  return best;
}

// The heading to face when an escape or a guided walk begins, or null.
export function wayAhead(g, reach = 8) {
  const S = g.S, p = g.p; if (!S || S.phase !== 'main' || p.ride) return null;
  let path;
  if (S.s.t === 'follow' && S.a) path = [[S.a.x, S.a.z], ...(S.a.path || []), ...S.route.slice(S.ri + 1)];
  else if (S.s.t === 'flee' && S.tg[0]) { const w = waypoint(g, S.tg[0].x, S.tg[0].z), [x, z] = g.G.free(w.x, w.z); path = g.G.path(p.x, p.z, x, z, { limit: 8000 }) || [[x, z]]; }
  else return null;
  let q = null;
  for (const n of path) { q = n; if (Math.hypot(n[0] - p.x, n[1] - p.z) >= reach) break; }
  return q && Math.hypot(q[0] - p.x, q[1] - p.z) > 2 ? Math.atan2(q[0] - p.x, q[1] - p.z) : null;
}

// A way past a parked vehicle standing across the path.
function around(g, nx, nz, skip) {
  const p = g.p, dx = nx - p.x, dz = nz - p.z, L = Math.hypot(dx, dz); if (L < 1) return null;
  for (const a of g.actors.values()) {
    const H = a.K.hull; if (!H || a.hidden || !a.solid || a === skip || Math.abs(a.x - p.x) > 14 || Math.abs(a.z - p.z) > 14) continue;
    const c = Math.cos(a.yaw), s = Math.sin(a.yaw), loc = (x, z) => [x * c - z * s, x * s + z * c], wor = (x, z) => [a.x + x * c + z * s, a.z - x * s + z * c];
    const [px, pz] = loc(p.x - a.x, p.z - a.z), [ux, uz] = loc(dx / L, dz / L), hw = H[0] + 0.4, z0 = H[1] - 0.4, z1 = H[2] + 0.4;
    let hit = false;
    for (let d = 0.3; d < Math.min(L, 8); d += 0.4) { const x = px + ux * d, z = pz + uz * d; if (Math.abs(x) < hw && z > z0 && z < z1) { hit = true; break; } }
    if (!hit) continue;
    const [tx, tz] = loc(nx - a.x, nz - a.z), m = 0.8;
    let best = null, cost = 1e9;
    for (const sx of [-1, 1]) for (const cz of [H[1] - m, H[2] + m]) {
      const cx = sx * (H[0] + m), q = wor(cx, cz), d1 = Math.hypot(cx - px, cz - pz);
      if (d1 < 0.5 || g.G.blocked(q[0], q[1])) continue;
      let cross = false; for (let k = 0.1; k < 1; k += 0.1) { const x = px + (cx - px) * k, z = pz + (cz - pz) * k; if (Math.abs(x) < H[0] + 0.2 && z > H[1] - 0.2 && z < H[2] + 0.2) { cross = true; break; } }
      if (cross) continue;
      const v = d1 + Math.hypot(tx - cx, tz - cz); if (v < cost) { cost = v; best = q; }
    }
    if (best) return best;
  }
  return null;
}

export class Pilot {
  constructor(o = {}) { this.o = o; this.t = 0; this.path = null; this.rt = 0; this.cool = 0; this.stuck = 0; this.last = null; this.pace = o.pace ?? 0.15; }
  input(g, dt) {
    const I = noInput(), p = g.p; this.t += dt; this.cool -= dt; I.cam = 0;
    const press = (k = 'useP', wait = this.pace) => { if (this.cool <= 0) { I[k] = true; this.cool = wait; } };
    if (g.down) { press(); return I; }
    if (g.card || g.shot) { if (!this.o.watch) press(); return I; }
    if (g.dlg) { if (g.dlg.line.beat && this.o.watch) return I; if (g.dlg.t > (this.o.read ?? 0.13)) press('useP', 0.05); return I; }
    if (g.ask) { if (g.ask.t > (this.o.think ?? 0.3)) { const A = g.ask; I.pick = A.opts.findIndex(o => !o.out && (A.order !== undefined ? o.i === A.order : A.free || o.ok)); } return I; }
    if (g.chore) { const C = g.chore; if (C.gap <= 0 && Math.abs(C.pos - C.c) < C.pw * 0.4) I.useP = true; return I; }
    const S = g.S; if (!S || S.phase !== 'main') return I;
    const s = S.s;
    if (s.t === 'resist') { press('useP', 0.1); return I; }
    if (s.t === 'ride') {
      const R = S.ride; if (!R || !s.drive) return I;
      const o = R.obs.find(o => !o.done && o.d > R.d - 2 && o.d < R.d + 30);
      let want = 0; if (o) want = o.k === 'bonus' ? o.off : o.off > 0 ? o.off - 3.2 : o.off + 3.2;
      I.x = Math.max(-1, Math.min(1, (want - R.off) * 2)); I.y = 1; return I;
    }
    const move = (dx, dz, run = true) => { const l = Math.hypot(dx, dz) || 1; I.x = -dx / l; I.y = dz / l; I.run = run; };
    // step out of danger
    for (const h of g.hazards) if (!h.done && dist2(h, p) < h.r + 0.6) {
      let dx = p.x - h.x, dz = p.z - h.z; if (Math.hypot(dx, dz) < 0.1) { dx = 1; dz = 0.3; }
      const goal = target(g);
      if (goal) { // sidestep across the line of travel
        let gx = goal.x - p.x, gz = goal.z - p.z; const l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l;
        const side = (dx * -gz + dz * gx) >= 0 ? 1 : -1; dx = -gz * side + gx * 0.6; dz = gx * side + gz * 0.6;
      }
      move(dx, dz); if (h.warn - h.t < 0.3) I.dodgeP = true; return I; }
    if (S.foes) for (const a of S.foes) {
      if (a.foe.st === 'wind' && a.foe.wind) { if (a.foe.wind - a.foe.t < 0.35) { const v = Math.hypot(p.vx, p.vz) || 1, s = (a.x - p.x) * -p.vz + (a.z - p.z) * p.vx > 0 ? -1 : 1; move(p.vx / v * 0.5 - p.vz / v * s, p.vz / v * 0.5 + p.vx / v * s); I.dodgeP = true; return I; } continue; }
      if (a.foe.st === 'wind' && a.foe.t > 0.3) { move(p.x - a.x, p.z - a.z); I.dodgeP = true; return I; }
      if (dist2(a, p) < 5 && p.stunCd <= 0 && p.scanCd <= 0) I.scanP = true;
    }
    let t = this.o.goal?.(g) || target(g);
    if (s.t === 'endure') {
      const c = S.zone || S.cp, near = S.foes.find(a => a.foe.st === 'chase' && dist2(a, p) < 4);
      if (near && dist2(c, p) < (S.zone ? S.zone.r - 2 : 12)) { const a = Math.atan2(p.x - near.x, p.z - near.z) + 0.8; move(Math.sin(a), Math.cos(a)); return I; }
      if (dist2(c, p) < (S.zone ? S.zone.r * 0.5 : 3)) return I;
      t = c;
    }
    if (!t) return I;
    if (s.t === 'follow' && dist2(t, p) < 3) return I;
    const w = waypoint(g, t.x, t.z);
    if (g.near && ((w.door && g.near.t === w.door) || (!w.door && g.near.t === t))) { press(); return I; }
    const d = dist2(w, p);
    if (d < 0.6 && !t.auto) { // something else is in the way of the prompt; use it or shuffle
      if (g.near) press('useP', 0.5); return I;
    }
    this.rt -= dt;
    if (!this.path || this.rt <= 0 || !this.goal || dist2(this.goal, w) > 2) {
      this.rt = 1.5; this.goal = { x: w.x, z: w.z };
      const [fx, fz] = g.G.free(w.x, w.z);
      this.path = g.G.path(p.x, p.z, fx, fz) || [[w.x, w.z]];
      if (t.auto && !w.door) this.path.push([w.x, w.z]);
    }
    while (this.path.length > 1 && Math.hypot(this.path[0][0] - p.x, this.path[0][1] - p.z) < 0.4) this.path.shift();
    let [nx, nz] = this.path[0] || [w.x, w.z];
    const round = around(g, nx, nz, t.actor); if (round) [nx, nz] = round;
    if (Math.hypot(nx - p.x, nz - p.z) < 0.15 && this.path.length === 1) { if (g.near && g.near.kind !== 'door') press('useP', 0.5); else move(w.x - p.x, w.z - p.z, false); }
    else move(nx - p.x, nz - p.z, d > 6 && !this.o.walk);
    // unstick
    if (this.last && dist2(this.last, p) < 0.01) { this.stuck += dt; if (this.stuck > 1) { this.stuck = 0; this.rt = 0; this.jig = 0.5; this.ja = Math.random() * 6.28; } } else this.stuck = 0;
    if (this.jig > 0) { this.jig -= dt; move(Math.sin(this.ja), Math.cos(this.ja)); }
    this.last = { x: p.x, z: p.z };
    return I;
  }
}
