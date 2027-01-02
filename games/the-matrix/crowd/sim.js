// Optional pedestrian behaviour: flow along lanes or through areas, avoidance, parting around
// actors, groups, clearings, panic and attention. Pure and deterministic for a given seed.
import { TUNE, ease } from './tuning.js';
import { rng } from './kinds.js';

const TAU = Math.PI * 2;
const wrap = a => a - Math.round(a / TAU) * TAU;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const P3 = p => (p.length === 2 ? [p[0], 0, p[1]] : p);

/** A path through points, measured along its length. */
export function makeLane(L) {
  const pts = (L.path || [L.a, L.b]).map(P3), seg = []; let len = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1e-3;
    seg.push({ a, b, s: len, l, ux: dx / l, uz: dz / l }); len += l;
  }
  return { ...L, pts, seg, len, w: L.w ?? 2, wrap: L.wrap ?? true };
}
export function laneAt(L, s, out = {}) {
  let g = L.seg[0];
  for (let i = 1; i < L.seg.length && s > L.seg[i].s; i++) g = L.seg[i];
  const t = s - g.s, u = clamp(t / g.l, 0, 1);
  out.x = g.a[0] + g.ux * t; out.z = g.a[2] + g.uz * t; out.y = g.a[1] + (g.b[1] - g.a[1]) * u; out.ux = g.ux; out.uz = g.uz;
  return out;
}

/** Sideways shift that carries a walker around a disc. along/side are the walker relative to the centre. */
export function detour(along, side, r, bias = 1) {
  const reach = r * 2.6 + 1, band = r * 2.2 + 0.3, a = Math.abs(along), s = Math.abs(side);
  if (a >= reach || s >= band) return 0;
  const want = r + s * (1 - r / band), t = clamp((a - r * 0.5) / (reach - r * 0.5), 0, 1), e = 1 - t * t * (3 - 2 * t);
  return (s < 0.05 ? bias : side < 0 ? -1 : 1) * (want - s) * e;
}

/** Whether (x, z) lies in a zone: [x, z, r] disc or [x0, z0, x1, z1, halfWidth] corridor. */
export function inZone(Z, x, z, pad = 0) {
  if (Z.length < 5) return (x - Z[0]) ** 2 + (z - Z[1]) ** 2 < (Z[2] + pad) ** 2;
  const dx = Z[2] - Z[0], dz = Z[3] - Z[1], t = clamp(((x - Z[0]) * dx + (z - Z[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return (x - Z[0] - dx * t) ** 2 + (z - Z[1] - dz * t) ** 2 < (Z[4] + pad) ** 2;
}
/** Push (x, z) out of a zone. Writes into o. */
export function outOfZone(Z, x, z, pad, o, bias = 1) {
  o[0] = x; o[1] = z;
  if (Z.length < 5) {
    const dx = x - Z[0], dz = z - Z[1], d = Math.hypot(dx, dz), r = Z[2] + pad;
    if (d >= r) return false;
    if (d < 1e-4) { o[0] = Z[0] + r * bias; return true; }
    o[0] = Z[0] + dx / d * r; o[1] = Z[1] + dz / d * r; return true;
  }
  let dx = Z[2] - Z[0], dz = Z[3] - Z[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const t = clamp((x - Z[0]) * dx + (z - Z[1]) * dz, 0, l), cx = Z[0] + dx * t, cz = Z[1] + dz * t, r = Z[4] + pad;
  if (Math.hypot(x - cx, z - cz) >= r) return false;
  const side = (x - cx) * -dz + (z - cz) * dx, sg = Math.abs(side) < 1e-3 ? bias : Math.sign(side);
  o[0] = cx - dz * sg * r; o[1] = cz + dx * sg * r; return true;
}

class Grid {
  constructor(cell = 2) { this.cell = cell; this.m = new Map(); }
  key(i, j) { return (i + 4096) * 8192 + (j + 4096); }
  fill(list) {
    this.m.clear();
    for (const a of list) { if (a.hidden) continue; const k = this.key(Math.floor(a.x / this.cell), Math.floor(a.z / this.cell)); const c = this.m.get(k); if (c) c.push(a); else this.m.set(k, [a]); }
  }
  near(x, z, r, out) {
    out.length = 0; const c = this.cell;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) { const l = this.m.get(this.key(i, j)); if (l) for (const a of l) out.push(a); }
    return out;
  }
}

const _l = {}, _o = [0, 0], _n = [];

export class Sim {
  /**
   * o: {lanes, area | areas, spots, y, face, speed, anim, groups, avoid, blocks, ground, world, wander, pause, seed}
   */
  constructor(n, o = {}) {
    this.o = o; this.r = rng((o.seed ?? 7) * 31 + n); this.t = 0; this.speed = 1;
    this.lanes = (o.lanes || []).map(makeLane);
    this.areas = (o.areas || (o.area ? [o.area] : [])).map(a => (Array.isArray(a) ? { box: a } : { ...a, box: a.box || a.area }));
    this.spots = o.spots || [];
    this.blocks = (o.blocks || []).slice(); this.zones = [];
    this.actors = []; this.threats = []; this.alarm = 0; this.watch = null;
    this.grid = new Grid(); this.agents = [];
    this.avoid = o.avoid !== false;
    this.populate(n);
  }

  groundAt(x, z, y) {
    const g = this.o.ground;
    if (typeof g === 'function') return g(x, z, y);
    if (g && this.o.world) { const h = this.o.world.ground(x, y + 0.5, z, 0.6); return h ? h.y : y; }
    return y;
  }
  free(x, z, pad = 0.3) { for (const b of this.blocks) if (inZone(b, x, z, pad)) return false; return !this.o.accept || this.o.accept(x, z); }

  agent(i) {
    const r = this.r;
    return { i, x: 0, y: this.o.y ?? 0, z: 0, yaw: 0, vx: 0, vz: 0, v: 0, pace: (this.o.speed || TUNE.walkMps) * r.range(0.82, 1.18), mode: 'still', clip: null, k: r(),
      lane: null, s: 0, home: 0, lat: 0, dodge: 0, edge: 1, dir: 1, push: 0, lead: null, slot: 0, fear: 0, react: 0, state: 'calm', wait: 0, goal: null, hx: 0, hz: 0, hyaw: 0, jumped: true, hidden: false, look: null, moved: 0 };
  }

  populate(n) {
    const r = this.r, o = this.o, A = this.agents;
    // share people out: explicit counts first, the rest by length or area
    const src = [];
    for (const s of this.spots) src.push({ spot: s, n: 1 });
    for (const L of this.lanes) src.push({ lane: L, n: L.n, w: L.len * Math.max(L.w, 0.5) * (L.density ?? 1) });
    for (const a of this.areas) src.push({ area: a, n: a.n, w: (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) * (a.density ?? 1) });
    let left = n; for (const s of src) if (s.n !== undefined) { s.n = Math.min(left, Math.round(s.n)); left -= s.n; }
    const open = src.filter(s => s.n === undefined), W = open.reduce((t, s) => t + s.w, 0) || 1;
    // legacy callers expect an even split over lanes
    const even = o.even ?? !o.lanes?.some(l => l.n !== undefined || l.density !== undefined);
    let acc = 0, given = 0;
    for (const s of open) { acc += even && !this.areas.length ? 1 / open.length : s.w / W; const upto = Math.round(acc * left); s.n = upto - given; given = upto; }
    const groups = o.groups ?? TUNE.groupChance;
    for (const s of src) {
      let lead = null, size = 0;
      for (let j = 0; j < s.n; j++) {
        const a = this.agent(A.length); A.push(a);
        if (s.spot) {
          const p = P3(s.spot.pos || s.spot.at || s.spot); a.x = p[0]; a.y = p[1]; a.z = p[2]; a.yaw = s.spot.yaw ?? p[3] ?? r() * TAU; a.clip = s.spot.clip || s.spot.anim || null; a.fixed = !!s.spot.fixed; a.tag = s.spot.tag;
        } else if (s.lane) {
          const L = s.lane; a.lane = L; a.tag = L.tag;
          a.s = ((j + r() * 0.9) / s.n) * L.len; a.home = (r() - 0.5) * L.w;
          a.dir = L.dir === 1 || L.dir === -1 ? L.dir : r() < (L.dir ?? 0.5) ? 1 : -1;
          a.pace *= L.pace || 1; a.clip = L.clip || L.anim || null;
          if (L.still) { a.mode = 'still'; a.yaw = L.yaw !== undefined ? L.yaw + (o.jitter ?? 0) * (r() - 0.5) : r() * TAU; }
          else {
            a.mode = 'walk';
            if (lead && size > 0 && L.w >= 1.2) {
              a.lead = lead; a.dir = lead.dir; a.pace = lead.pace; a.s = clamp(lead.s - 0.15 * lead.dir * r(), 0, L.len);
              const side = lead.home > 0 ? -1 : 1; a.slot = side * TUNE.groupGapM * (size === 1 && lead.pair ? 0 : 1);
              a.home = lead.home + a.slot; if (!a.slot) a.s = clamp(lead.s - 0.9 * lead.dir, 0, L.len);
              lead.pair = true; if (a.slot) lead.mate ||= a; size--;
            } else if (r() < groups * 0.6) { lead = a; size = r() < 0.8 ? 1 : 2; } else lead = null;
          }
          a.lat = a.home; this.placeOnLane(a);
          if (a.mode === 'walk') a.yaw = Math.atan2(_l.ux * a.dir, _l.uz * a.dir);
        } else {
          const R = s.area, b = R.box; a.area = R; a.tag = R.tag; a.y = R.y ?? o.y ?? 0; a.clip = R.clip || R.anim || null;
          const wander = R.wander ?? o.wander ?? false;
          for (let t = 0; t < 12; t++) {
            if (lead && size > 0) { const an = r() * TAU, d = 0.75 + r() * 0.3; a.x = clamp(lead.x + Math.sin(an) * d, b[0], b[2]); a.z = clamp(lead.z + Math.cos(an) * d, b[1], b[3]); }
            else { a.x = b[0] + r() * (b[2] - b[0]); a.z = b[1] + r() * (b[3] - b[1]); }
            if (this.free(a.x, a.z) && !A.some(q => q !== a && q.area === R && Math.abs(q.x - a.x) < 0.5 && Math.abs(q.z - a.z) < 0.5)) break;
          }
          const f = R.face || o.face;
          a.yaw = f ? Math.atan2(f[0] - a.x, f[f.length - 1] - a.z) + (r() - 0.5) : r() * TAU;
          if (lead && size > 0) {
            size--; a.lead = lead;
            if (wander) { a.pace = lead.pace; } else { a.yaw = Math.atan2(lead.x - a.x, lead.z - a.z); if (!lead.pair) { lead.yaw = Math.atan2(a.x - lead.x, a.z - lead.z); lead.hyaw = lead.yaw; if (!lead.clip) lead.clip = 'talk'; } lead.pair = true; if (!a.clip) a.clip = r() < 0.4 ? 'talk' : 'listen'; }
          } else if ((wander || (!o.anim && !a.clip && !f)) && r() < groups) { lead = a; size = r() < 0.7 ? 1 : 2; } else lead = null;
          if (wander) { a.mode = 'walk'; a.pace *= R.pace || 1; this.pickGoal(a); }
        }
        a.y = this.groundAt(a.x, a.z, a.y);
        a.hx = a.x; a.hz = a.z; a.hyaw = a.yaw; a.base = a.mode; a.clip0 = a.clip;
      }
    }
    for (const a of A) if (a.mode === 'still') this.settle(a);
  }
  placeOnLane(a) {
    laneAt(a.lane, a.s, _l);
    a.x = _l.x - _l.uz * a.lat; a.z = _l.z + _l.ux * a.lat; a.y = _l.y;
  }
  pickGoal(a) {
    const b = a.area.box, r = this.r;
    for (let t = 0; t < 8; t++) { const x = b[0] + r() * (b[2] - b[0]), z = b[1] + r() * (b[3] - b[1]); if (this.free(x, z, 0.5) && Math.hypot(x - a.x, z - a.z) > 3) { a.goal = [x, z]; return; } }
    a.goal = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  }
  settle(a) {
    if (a.fixed) return;
    for (const Z of [...this.blocks, ...this.zones]) if (outOfZone(Z, a.x, a.z, 0.25 + a.k * 0.3, _o, a.k < 0.5 ? 1 : -1)) { a.x = _o[0]; a.z = _o[1]; }
  }

  /** Keep zones clear. snap moves people out at once. */
  clear(zones, snap = false) {
    this.zones = zones ? (typeof zones[0] === 'number' ? [zones] : zones.slice()) : [];
    if (snap) { for (const a of this.agents) { if (a.mode === 'still') { a.x = a.hx; a.z = a.hz; this.settle(a); } else if (a.lane) { a.push = this.laneShift(a); a.lat = a.home + a.push; this.placeOnLane(a); a.y = this.groundAt(a.x, a.z, a.y); } else this.settle(a); a.jumped = true; } }
  }
  /** Frighten people near pos (or everyone). */
  panic(pos, o = {}) {
    const th = { x: pos ? pos[0] : 0, z: pos ? pos[pos.length - 1] : 0, r: pos ? o.r ?? 30 : Infinity, t: o.dur ?? TUNE.panicSec, level: o.level ?? 1, src: o.follow || null, cower: o.cower ?? TUNE.cowerChance };
    this.threats.push(th); return th;
  }
  calm() { this.threats.length = 0; for (const a of this.agents) { a.react = 0; if (a.fear > 0) this.recover(a); } }
  /** Everyone within r stops and looks at pos. */
  attend(pos, o = {}) { this.watch = pos ? { pos, r: o.r ?? 45, stop: o.stop ?? true, turn: o.turn ?? true, clip: o.clip, share: o.share ?? 1 } : null; }

  laneShift(a) {
    laneAt(a.lane, a.s, _l);
    const bx = _l.x - _l.uz * a.home, bz = _l.z + _l.ux * a.home, bias = a.k < 0.5 ? 1 : -1;
    let sh = 0;
    const one = (cx, cz, r) => { const dx = bx - _l.uz * sh - cx, dz = bz + _l.ux * sh - cz; sh += detour(dx * _l.ux + dz * _l.uz, -dx * _l.uz + dz * _l.ux, r, bias); };
    for (const Z of this.blocks) if (Z.length < 5) one(Z[0], Z[1], Z[2] + 0.3);
    for (const Z of this.zones) {
      if (Z.length < 5) one(Z[0], Z[1], Z[2] + 0.3);
      else { const l = Math.hypot(Z[2] - Z[0], Z[3] - Z[1]), n = Math.max(1, Math.ceil(l / Math.max(Z[4], 0.5))); for (let i = 0; i <= n; i++) one(Z[0] + (Z[2] - Z[0]) * i / n, Z[1] + (Z[3] - Z[1]) * i / n, Z[4] + 0.3); }
    }
    if (this.avoid) for (const c of this.actors) if (Math.abs(c[1] - a.y) < 2) one(c[0], c[2], c[3] ?? TUNE.actorGapM);
    return sh;
  }

  step(dt) {
    if (dt <= 0) return;
    // long steps (fast-forward) are split, within reason
    const n = Math.min(4, Math.ceil(dt / 0.07)), h = dt / n;
    for (const a of this.agents) { a.moved = 0; a.jumped = false; }
    for (let i = 0; i < n; i++) this.tick(h);
  }

  tick(dt) {
    this.t += dt; const r = this.r;
    for (const th of this.threats) { th.t -= dt; if (th.src) { const p = th.src.pos || th.src; th.x = p.x ?? p[0]; th.z = p.z ?? p[2]; } }
    if (this.threats.length) this.threats = this.threats.filter(t => t.t > 0);
    this.grid.fill(this.agents);
    const W = this.watch; let wp = W && (W.pos.pos || W.pos); if (wp && wp.x !== undefined) wp = (this.wp ||= [0, 0, 0]), wp[0] = W.pos.x, wp[1] = W.pos.y, wp[2] = W.pos.z;
    for (const a of this.agents) {
      if (a.hidden || a.manual) continue;
      // fear
      let th = null, lvl = this.alarm;
      for (const t of this.threats) { const d = Math.hypot(a.x - t.x, a.z - t.z); if (d < t.r && t.level >= lvl * 0.99) { th = t; lvl = Math.max(lvl, t.level); } }
      if (lvl > 0 && !a.fixed) {
        if (a.fear <= 0 && a.react <= 0) a.react = r.range(...TUNE.panicReactSec) + (th && th.r < Infinity ? Math.hypot(a.x - th.x, a.z - th.z) * 0.03 : 0);
        if (a.react > 0) { a.react -= dt; if (a.react <= 0) this.frighten(a, th, lvl); }
        else { a.fear = Math.max(a.fear, 1.5); a.level = lvl; }
      } else if (a.fear > 0) { a.fear -= dt; a.react = 0; if (a.fear <= 0) this.recover(a); }
      else a.react = 0;

      const watching = W && a.fear <= 0 && a.k <= W.share && Math.hypot(a.x - wp[0], a.z - wp[2]) < W.r;
      a.look = watching ? wp : null;
      const halt = watching && W.stop;
      a.clip = a.fear > 0 ? a.fclip : watching && W.clip ? W.clip : a.clip0;

      const x0 = a.x, z0 = a.z;
      if (a.mode === 'walk') {
        if (a.lane) this.walkLane(a, dt, halt); else this.walkFree(a, dt, halt);
      } else if (!a.fixed) {
        // standing people give way and drift back
        _o[0] = a.hx; _o[1] = a.hz; let tx = a.hx, tz = a.hz;
        const bias = a.k < 0.5 ? 1 : -1;
        for (const Z of this.blocks) if (outOfZone(Z, tx, tz, 0.25 + a.k * 0.3, _o, bias)) { tx = _o[0]; tz = _o[1]; }
        for (const Z of this.zones) if (outOfZone(Z, tx, tz, 0.25 + a.k * 0.3, _o, bias)) { tx = _o[0]; tz = _o[1]; }
        if (this.avoid) for (const c of this.actors) if (Math.abs(c[1] - a.y) < 2 && outOfZone([c[0], c[2], (c[3] ?? TUNE.actorGapM) * 0.8], tx, tz, 0, _o, bias)) { tx = _o[0]; tz = _o[1]; }
        const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
        if (d > 0.01) { const s = Math.min(d, Math.min(2.5, d * 5 + 0.3) * dt); a.x += dx / d * s; a.z += dz / d * s; }
        a.v = 0;
      }
      if (a.mode === 'still' || halt || a.v < 0.1) {
        const want = watching && W.turn ? Math.atan2(wp[0] - a.x, wp[2] - a.z) : a.mode === 'still' && a.fear <= 0 ? a.hyaw : a.yaw;
        a.face = want;
        if (!a.stepTurns) a.yaw += clamp(wrap(want - a.yaw), -4 * dt, 4 * dt);
      } else a.face = null;
      if (!a.jumped && a.mode === 'walk') a.moved += Math.hypot(a.x - x0, a.z - z0);
      if (this.o.ground) a.y = this.groundAt(a.x, a.z, a.y);
    }
  }

  frighten(a, th, lvl) {
    const r = this.r; a.fear = 3; a.level = lvl; a.react = 0;
    const cower = r() < (th?.cower ?? TUNE.cowerChance) * (a.base === 'still' ? 2.5 : 0.5);
    if (cower || (a.base === 'still' && !a.lane && !a.area && !this.o.flee)) { a.mode = 'still'; a.hx = a.x; a.hz = a.z; a.hyaw = a.yaw; a.fclip = cower ? 'cower' : 'nervous'; a.v = 0; return; }
    if (a.base === 'still' && a.lane && !this.o.fleeStill) { a.fclip = lvl > 0.5 ? (r() < 0.5 ? 'cower' : 'nervous') : 'nervous'; return; }
    a.fclip = lvl > 0.6 ? 'flee' : lvl > 0.3 ? 'run' : 'hurry';
    a.mode = 'walk'; a.wait = 0; a.lead = null;
    if (a.lane) {
      if (th && th.r < Infinity) { laneAt(a.lane, a.s, _l); const d = (a.x - th.x) * _l.ux + (a.z - th.z) * _l.uz; if (Math.abs(d) > 0.5) a.dir = d > 0 ? 1 : -1; }
    } else {
      const b = a.area?.box || [a.x - 20, a.z - 20, a.x + 20, a.z + 20];
      let dx = th && th.r < Infinity ? a.x - th.x : r() - 0.5, dz = th && th.r < Infinity ? a.z - th.z : r() - 0.5; const l = Math.hypot(dx, dz) || 1;
      a.goal = [clamp(a.x + dx / l * 40, b[0], b[2]), clamp(a.z + dz / l * 40, b[1], b[3])];
      a.area ||= { box: b };
    }
  }
  recover(a) {
    a.fear = 0; a.fclip = null;
    if (a.base === 'still') { a.mode = 'still'; a.hx = a.x; a.hz = a.z; a.hyaw = a.yaw; a.v = 0; }
    else if (a.area && !a.lane) this.pickGoal(a);
  }
  wantSpeed(a) {
    if (a.fear > 0) return (a.fclip === 'flee' ? TUNE.fleeMps : a.fclip === 'run' ? 3 : 1.9) * (0.85 + a.k * 0.3) * this.speed;
    return a.pace * this.speed;
  }

  walkLane(a, dt, halt) {
    const L = a.lane; laneAt(L, a.s, _l);
    const fx = _l.ux * a.dir, fz = _l.uz * a.dir;
    let want = halt ? 0 : this.wantSpeed(a), side = 0;
    if (a.wait > 0) { a.wait -= dt; want = 0; if (a.wait <= 0) a.clip0 = L.clip || L.anim || null; }
    else if (this.o.pause && a.fear <= 0 && !a.lead && this.r() < this.o.pause * dt * 0.05) { a.wait = this.r.range(...TUNE.pauseSec); }
    if (a.lead && a.fear <= 0) {
      const gap = (a.lead.s - a.s) * a.dir - (a.slot ? 0.1 : 0.9);
      if (Math.abs(gap) < 5) want = halt ? 0 : clamp(a.lead.v + gap * 0.8, 0, a.pace * 1.4 * this.speed);
      if (a.lead.dir !== a.dir) a.dir = a.lead.dir;
    }
    if (this.avoid && want > 0) {
      this.grid.near(a.x + fx, a.z + fz, TUNE.avoidM, _n);
      for (const b of _n) {
        if (b === a || b === a.lead || b.lead === a || (a.lead && b.lead === a.lead)) continue;
        const dx = b.x - a.x, dz = b.z - a.z, al = dx * fx + dz * fz; if (al < -0.2 || al > TUNE.avoidM + 0.6) continue;
        const sd = -dx * _l.uz + dz * _l.ux; // in lane-lateral terms
        if (Math.abs(sd) > 0.7) continue;
        const closing = a.v - (b.vx * fx + b.vz * fz);
        if (closing < 0.05 && al > 0.6) continue;
        const k = (1 - Math.max(al, 0) / (TUNE.avoidM + 0.6)) * (1 - Math.abs(sd) / 0.7);
        side -= (Math.abs(sd) < 0.08 ? (a.dir) : Math.sign(sd)) * k * TUNE.avoidGain;
        if (al > 0 && al < 0.9 && Math.abs(sd) < 0.45) want = Math.min(want, Math.max(0.3, b.vx * fx + b.vz * fz));
      }
    }
    const acc = TUNE.accelMps2 * (a.fear > 0 ? 3 : 1) * dt;
    a.v += clamp(want - a.v, -acc * 1.5, acc);
    a.s += a.v * a.dir * dt;
    if (a.s > L.len || a.s < 0) {
      if (L.wrap) {
        a.s = ((a.s % L.len) + L.len) % L.len; a.jumped = true; a.dodge = 0;
      } else { a.s = clamp(a.s, 0, L.len); a.dir = -a.dir; a.v *= 0.3; }
    }
    a.dodge = clamp((a.dodge || 0) + side * dt * 2, -1, 1) * (1 - ease(0.5, dt));
    const lim = L.w / 2 + (L.slack ?? 0.6);
    a.dodge = clamp(a.home + a.dodge, -lim, lim) - a.home;
    const target = this.laneShift(a);
    // stepping around an actor or obstacle takes precedence over jostling
    if (target !== 0) a.dodge *= 1 - ease(4 + Math.abs(target) * 6, dt);
    a.push = a.jumped ? target : a.push + clamp(target - a.push, -2.2 * dt, 2.2 * dt);
    const lat0 = a.lat; a.lat = a.home + a.push + a.dodge;
    this.placeOnLane(a);
    const vl = a.jumped ? 0 : (a.lat - lat0) / dt;
    a.vx = _l.ux * a.dir * a.v - _l.uz * vl; a.vz = _l.uz * a.dir * a.v + _l.ux * vl;
    if (a.v > 0.1) { const t = Math.atan2(a.vx, a.vz); a.yaw = a.jumped ? t : a.yaw + clamp(wrap(t - a.yaw), -5 * dt, 5 * dt); }
    // fade at the open ends of a looping lane
    a.edge = L.wrap && L.fade !== false && this.o.fadeEnds !== false ? clamp(Math.min(a.s, L.len - a.s) / 1.5, 0, 1) : 1;
  }

  walkFree(a, dt, halt) {
    let want = halt ? 0 : this.wantSpeed(a);
    if (a.lead && a.fear <= 0 && a.lead.mode === 'walk') {
      const l = a.lead, sx = Math.cos(l.yaw) * 0.7, sz = -Math.sin(l.yaw) * 0.7;
      a.goal = [l.x + sx + Math.sin(l.yaw) * 0.5, l.z + sz + Math.cos(l.yaw) * 0.5];
      const d = Math.hypot(a.goal[0] - a.x, a.goal[1] - a.z); want = halt ? 0 : clamp(l.v + (d - 0.5) * 1.2, 0, a.pace * 1.5);
    } else if (a.wait > 0) { a.wait -= dt; want = 0; }
    if (!a.goal) this.pickGoal(a);
    let dx = a.goal[0] - a.x, dz = a.goal[1] - a.z; const d = Math.hypot(dx, dz) || 1e-3; dx /= d; dz /= d;
    if (d < 0.6 && !a.lead) {
      if (a.fear > 0) want = 0;
      else { this.pickGoal(a); if (this.r() < (this.o.pause ?? TUNE.pauseChance) * 2) a.wait = this.r.range(...TUNE.pauseSec); }
    }
    let sx = dx * want, sz = dz * want;
    if (this.avoid) {
      this.grid.near(a.x, a.z, TUNE.avoidM, _n);
      for (const b of _n) {
        if (b === a) continue;
        const ox = a.x - b.x, oz = a.z - b.z, l = Math.hypot(ox, oz) || 1e-3; if (l > TUNE.avoidM) continue;
        const k = (1 - l / TUNE.avoidM) ** 2 * TUNE.avoidGain * (b === a.lead || b.lead === a ? 0.4 : 1);
        sx += ox / l * k; sz += oz / l * k;
      }
      for (const c of this.actors) { const ox = a.x - c[0], oz = a.z - c[2], l = Math.hypot(ox, oz) || 1e-3, R = (c[3] ?? TUNE.actorGapM) + 1.2; if (l < R) { const k = (1 - l / R) * 4; sx += ox / l * k; sz += oz / l * k; } }
    }
    for (const list of [this.blocks, this.zones]) for (const Z of list) if (Z.length < 5) { const ox = a.x - Z[0], oz = a.z - Z[1], l = Math.hypot(ox, oz) || 1e-3, R = Z[2] + 1; if (l < R) { const k = (1 - l / R) * 5; sx += ox / l * k - oz / l * k * 0.5; sz += oz / l * k + ox / l * k * 0.5; } }
    const e = ease(a.fear > 0 ? 5 : 3, dt);
    a.vx += (sx - a.vx) * e; a.vz += (sz - a.vz) * e;
    a.x += a.vx * dt; a.z += a.vz * dt;
    if (this.o.world && this.o.collide) { const p = [a.x, a.y, a.z]; if (this.o.world.collide(p, TUNE.radiusM)) { a.x = p[0]; a.z = p[2]; if (!a.lead && this.r() < 0.05) this.pickGoal(a); } }
    a.v = Math.hypot(a.vx, a.vz);
    if (a.v > 0.15) a.yaw += clamp(wrap(Math.atan2(a.vx, a.vz) - a.yaw), -5 * dt, 5 * dt);
  }
}
