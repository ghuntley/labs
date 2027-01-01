// Everyone with legs: pedestrians, cows, constables and the Clamp Crew.
import { T } from './tuning.js';
import { clamp, damp, dampAngle, approach, wrap, dist } from './util.js';
import { city, pushCircle, CHOWK, nearestEdge } from './city.js';
import { pointBoxDist } from './physics.js';

export const POSE = { MOVE: 0, SIT: 1, SWING1: 2, SWING2: 3, SWING3: 4, WINDUP: 5, TUMBLE: 6, CHEER: 7, HALT: 8, AIR: 9, THROW: 10, RIDE: 11, GUARD: 12, CARRY: 13, FLAT: 14, ROLL: 15, PILLION: 16 };
const CIV = ['shirt', 'shirt', 'kurta', 'saree', 'salwar', 'shirt', 'saree', 'kurta'];
let nid = 1;
export const resetFolkIds = () => { nid = 1; };

export function makePerson(x, z, o = {}) {
  return { id: nid++, kind: 'ped', x, z, y: 0, a: 0, vx: 0, vz: 0, vy: 0, hw: 0.35, hl: 0.35, v: 0, phase: (nid * 1.7) % 6, stride: 0,
    pose: 0, poseT: 0, state: 'walk', t: 0, look: 'shirt', tint: 0, hp: 100, fall: 0, item: 0, flash: 0, ...o };
}

export function moveBody(p, dt, r = 0.35) {
  p.x += p.vx * dt; p.z += p.vz * dt;
  const h = pushCircle(p.x, p.z, r, p.y);
  if (h) { p.x = h.x; p.z = h.z; const vn = p.vx * h.nx + p.vz * h.nz; if (vn < 0) { p.vx -= vn * h.nx; p.vz -= vn * h.nz; } }
  return h;
}

export function animate(p, dt) {
  const sp = Math.hypot(p.vx, p.vz);
  p.v = sp;
  p.stride = damp(p.stride, clamp(sp / 5, 0, 1.15), 12, dt);
  p.phase = (p.phase + dt * (sp > 0.3 ? 4 + sp * 1.25 : 0)) % (Math.PI * 200);
  if (p.flash > 0) p.flash -= dt * 6;
}

/** Knock someone off their feet, cartoon style. */
export function topple(p, vx, vz, up = 4) {
  p.state = 'tumble'; p.t = 0; p.vx = vx; p.vz = vz; p.vy = up; p.y = Math.max(p.y, 0.05); p.pose = POSE.TUMBLE;
}
function stepTumble(p, dt, rest = 1.6) {
  p.t += dt;
  if (p.y > 0 || p.vy > 0) {
    p.vy -= 18 * dt; p.y += p.vy * dt;
    moveBody(p, dt);
    p.fall = Math.min(1.45, p.fall + dt * 7);
    if (p.y <= 0) { p.y = 0; if (p.vy < -6) { p.vy = -p.vy * 0.3; } else { p.vy = 0; p.t = 0; } }
  } else {
    p.vx = damp(p.vx, 0, 8, dt); p.vz = damp(p.vz, 0, 8, dt); moveBody(p, dt);
    p.fall = damp(p.fall, 1.5, 12, dt); p.pose = POSE.FLAT;
    if (p.t > rest) return true;
  }
  return false;
}

// ------------------------------------------------------------------ pedestrians
export class Crowd {
  constructor(g) { this.g = g; this.list = []; this.target = T.pedCount; this.t = 0; }

  spot(minR, maxR) {
    const R = this.g.R, f = this.g.focus;
    for (let k = 0; k < 8; k++) {
      const b = R.pick(city.blocks);
      if (f.x < b.x0 - maxR || f.x > b.x1 + maxR || f.z < b.z0 - maxR || f.z > b.z1 + maxR) continue;
      const per = perim(b), s = R() * per;
      const q = onPerim(b, s, R.range(1.2, 3.2));
      const d = Math.hypot(q.x - f.x, q.z - f.z);
      if (d < minR || d > maxR || Math.hypot(q.x, q.z) < CHOWK.ring + 3) continue;
      return { b, s, q };
    }
    return null;
  }
  spawn(minR = 45) {
    const R = this.g.R, at = this.spot(minR, T.pedSpawnMaxM);
    if (!at) return;
    const p = makePerson(at.q.x, at.q.z, { b: at.b, s: at.s, off: R.range(1.3, 3.1), dir: R() < 0.5 ? 1 : -1, look: R.pick(CIV), tint: R.int(0, 9999), pace: T.pedMps * R.range(0.75, 1.3), phase: R() * 6 });
    p.item = R() < 0.25 && (p.look === 'saree' || p.look === 'salwar') ? 1 : 0;
    if (R() < 0.12) { p.state = 'idle'; p.t = R.range(3, 12); p.a = at.q.a + (R() < 0.5 ? 0 : Math.PI); }
    this.list.push(p);
    return p;
  }
  populate() { for (let i = 0; i < this.target * 3 && this.list.length < this.target; i++) this.spawn(6); }

  /** Someone climbs out of a vehicle and legs it. */
  bail(x, z, fromX, fromZ, angry) {
    const R = this.g.R;
    const p = makePerson(x, z, { look: R.pick(CIV), tint: R.int(0, 9999), pace: 1.5, state: angry ? 'angry' : 'flee', t: 0, fx: fromX, fz: fromZ, loose: true });
    this.list.push(p);
    return p;
  }

  scare(x, z, r) {
    for (const p of this.list) if ((p.state === 'walk' || p.state === 'idle' || p.state === 'cross') && Math.hypot(p.x - x, p.z - z) < r) { p.state = 'flee'; p.t = 0; p.fx = x; p.fz = z; }
  }

  step(dt) {
    const g = this.g, f = g.focus, R = g.R;
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.3;
      this.list = this.list.filter((p) => p.keep || Math.hypot(p.x - f.x, p.z - f.z) < T.pedSpawnMaxM + 25);
      for (let i = 0; i < 4 && this.list.length < this.target; i++) this.spawn();
    }
    const threats = g.movers;
    for (const p of this.list) {
      p.t += dt;
      switch (p.state) {
        case 'walk': {
          p.pose = 0;
          p.s += p.dir * p.pace * dt;
          const q = onPerim(p.b, p.s, p.off);
          seek(p, q.x, q.z, p.pace * 1.6, dt);
          if (Math.hypot(q.x - p.x, q.z - p.z) > 6) p.s -= p.dir * p.pace * dt;
          p.x += p.vx * dt; p.z += p.vz * dt;
          if (R() < dt * 0.02) this.cross(p);
          else if (R() < dt * 0.01) { p.state = 'idle'; p.t = -R.range(2, 8); }
          break;
        }
        case 'idle':
          p.vx = p.vz = 0; p.pose = p.idlePose || 0;
          if (p.t > 0 && !p.keep) { p.state = 'walk'; }
          break;
        case 'cross': {
          const d = seek(p, p.gx, p.gz, p.pace * 1.25, dt);
          p.pose = POSE.HALT;
          p.x += p.vx * dt; p.z += p.vz * dt;
          if (d < 0.8 || p.t > 25) this.settle(p);
          break;
        }
        case 'flee': {
          const dx = p.x - p.fx, dz = p.z - p.fz, d = Math.hypot(dx, dz) || 1;
          p.vx = damp(p.vx, (dx / d) * 5.5, 6, dt); p.vz = damp(p.vz, (dz / d) * 5.5, 6, dt);
          p.a = dampAngle(p.a, Math.atan2(p.vx, p.vz), 10, dt); p.pose = 0;
          if (moveBody(p, dt)) { p.fx = p.x - p.vz - dx * 0.2 + 0.1; p.fz = p.z + p.vx; }
          if (p.t > 3.5) this.settle(p);
          break;
        }
        case 'angry':
          p.vx = p.vz = 0; p.pose = POSE.CHEER;
          p.a = dampAngle(p.a, Math.atan2(g.player.x - p.x, g.player.z - p.z), 8, dt);
          if (p.t > 2.2) { p.state = 'flee'; p.t = 1.5; p.fx = g.player.x; p.fz = g.player.z; }
          break;
        case 'dodge':
          moveBody(p, dt); p.vx = damp(p.vx, 0, 3, dt); p.vz = damp(p.vz, 0, 3, dt);
          if (p.t > 0.6) { p.state = 'angry'; p.t = 0.8; }
          break;
        case 'tumble':
          if (stepTumble(p, dt)) { p.state = 'getup'; p.t = 0; }
          break;
        case 'getup':
          p.fall = Math.max(0, p.fall - dt * 3); p.pose = 0; p.vx = p.vz = 0;
          if (p.fall <= 0) { p.state = 'angry'; p.t = 0; }
          break;
        case 'goto': {
          const d = seek(p, p.gx, p.gz, p.pace, dt);
          p.x += p.vx * dt; p.z += p.vz * dt; p.pose = 0;
          if (d < 0.6) { p.state = 'idle'; p.vx = p.vz = 0; p.arrived = true; }
          break;
        }
      }
      // react to fast movers
      if (p.state !== 'tumble' && p.state !== 'getup' && !p.ghost) {
        for (const c of threats) {
          const rx = p.x - c.x, rz = p.z - c.z;
          if (rx * rx + rz * rz > 400) continue;
          const sp = Math.hypot(c.vx, c.vz);
          if (c.y > 1.5) continue;
          if (pointBoxDist(p.x, p.z, c) < 0.3) {
            if (sp > 4) {
              const k = Math.min(1, 14 / sp);
              topple(p, c.vx * 0.7 * k + rx, c.vz * 0.7 * k + rz, 3 + Math.min(5, sp * 0.25));
              g.onRunOver(p, c, sp);
            } else { const d = Math.hypot(rx, rz) || 1; p.x += (rx / d) * 2 * dt; p.z += (rz / d) * 2 * dt; }
            break;
          }
          if (sp > 6 && p.state !== 'dodge' && !p.keep) {
            const ux = c.vx / sp, uz = c.vz / sp, fw = rx * ux + rz * uz, lat = rx * uz - rz * ux;
            if (fw > 0 && fw < sp * 0.75 && Math.abs(lat) < c.hw + 0.8 && (p.id % 4 !== 0)) {
              const s = lat >= 0 ? 1 : -1;
              p.state = 'dodge'; p.t = 0; p.pose = POSE.AIR;
              p.vx = uz * s * T.pedDodgeMps; p.vz = -ux * s * T.pedDodgeMps;
              p.a = Math.atan2(p.vx, p.vz);
              if (c.driver === 'player') g.emit('yelp', { x: p.x, z: p.z });
            }
          }
        }
      }
      animate(p, dt);
    }
  }

  cross(p) {
    const q = onPerim(p.b, p.s, 0);
    const nx = Math.sin(q.a), nz = Math.cos(q.a); // outward normal
    const e = nearestEdge(q.x + nx * 3, q.z + nz * 3);
    if (e.d > 0 || e.s < 20 || e.s > e.e.len - 20) return;
    const span = e.e.w * 2 + 2;
    const gx = q.x + nx * span, gz = q.z + nz * span;
    if (!city.blocks.some((b) => gx > b.x0 - 1 && gx < b.x1 + 1 && gz > b.z0 - 1 && gz < b.z1 + 1)) return;
    p.state = 'cross'; p.t = 0; p.gx = gx; p.gz = gz;
  }
  settle(p) {
    let best = null, bd = Infinity;
    for (const b of city.blocks) {
      const d = Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.z0 - p.z, 0, p.z - b.z1));
      if (d < bd) { bd = d; best = b; }
    }
    p.b = best; p.s = perimIndex(best, p.x, p.z); p.off = p.off || 2; p.dir = p.dir || 1; p.state = 'walk'; p.t = 0; p.pose = 0;
  }
}

function seek(p, x, z, sp, dt) {
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  if (d < 0.05) { p.vx = p.vz = 0; return d; }
  const v = Math.min(sp, d * 4);
  p.vx = damp(p.vx, (dx / d) * v, 8, dt); p.vz = damp(p.vz, (dz / d) * v, 8, dt);
  if (v > 0.2) p.a = dampAngle(p.a, Math.atan2(dx, dz), 10, dt);
  return d;
}
export { seek };

const perim = (b) => 2 * (b.x1 - b.x0 + b.z1 - b.z0);
const Q = { x: 0, z: 0, a: 0 };
function onPerim(b, s, off) {
  const w = b.x1 - b.x0, d = b.z1 - b.z0, P = 2 * (w + d);
  s = ((s % P) + P) % P;
  const inset = (v, L) => off + (v / L) * (L - 2 * off);
  if (s < w) { Q.x = b.x0 + inset(s, w); Q.z = b.z0 + off; Q.a = Math.PI; }
  else if (s < w + d) { Q.x = b.x1 - off; Q.z = b.z0 + inset(s - w, d); Q.a = Math.PI / 2; }
  else if (s < 2 * w + d) { Q.x = b.x1 - inset(s - w - d, w); Q.z = b.z1 - off; Q.a = 0; }
  else { Q.x = b.x0 + off; Q.z = b.z1 - inset(s - 2 * w - d, d); Q.a = -Math.PI / 2; }
  return Q;
}
function perimIndex(b, x, z) {
  const w = b.x1 - b.x0, d = b.z1 - b.z0;
  const cx = clamp(x - b.x0, 0, w), cz = clamp(z - b.z0, 0, d);
  const m = Math.min(cz, w - cx, d - cz, cx);
  return m === cz ? cx : m === w - cx ? w + cz : m === d - cz ? w + d + (w - cx) : 2 * w + d + (d - cz);
}

// ------------------------------------------------------------------ cows
const COW_SPOTS = [[-112, 32, -3.6], [-60, 108, -2], [4, 150, 0], [-160, 0, 3], [30, 108, 3], [-222, -60, -3], [170, 214, -2], [-50, -104, 2.5], [118, 60, -2.5], [-112, -150, 2], [280, 214, 3], [-280, 214, 0], [60, 322, -3], [-222, 160, 3], [226, 60, 4], [-20, 214, 3]];
export function makeCows(g) {
  const R = g.R, cows = [];
  COW_SPOTS.forEach(([x, z, o], i) => {
    const e = nearestEdge(x, z).e;
    const c = makeCow(x + e.dz * o, z - e.dx * o, R() * 6.28, i);
    c.sit = c.sitT = R() < 0.55 ? 1 : 0;
    cows.push(c);
  });
  const gs = city.spots.gaushala;
  for (let i = 0; i < 5; i++) { const c = makeCow(gs.x - 22 + i * 9, gs.z + 14 + (i % 2) * 8, i * 1.3, i + 3); c.home = true; c.sit = c.sitT = i % 2; cows.push(c); }
  return cows;
}
export function makeCow(x, z, a, i) {
  return { id: nid++, kind: 'cow', x, z, a, hx: x, hz: z, vx: 0, vz: 0, hw: 0.5, hl: 1.1, v: 0, sit: 0, sitT: 0, look: 0, phase: 0, stride: 0, t: 5 + (i % 7) * 3, tint: i, fixed: true, mood: 0 };
}
export function stepCow(g, c, dt) {
  c.t -= dt; c.mood = Math.max(0, c.mood - dt);
  let tvx = 0, tvz = 0;
  if (c.follow) {
    const L = c.follow, d = dist(c, L);
    c.sitT = 0;
    if (d > 3.2 && !c.hold && c.sit < 0.1) {
      const sp = clamp((d - 2.5) * 1.2, 1.5, c.maxMps || 5.2);
      let tx = L.x, tz = L.z;
      if (c.trail && c.trail.length) { // walk the leader's footsteps around corners
        while (c.trail.length > 1 && Math.hypot(c.trail[0].x - c.x, c.trail[0].z - c.z) < 2) c.trail.shift();
        tx = c.trail[0].x; tz = c.trail[0].z;
      }
      const a = Math.atan2(tx - c.x, tz - c.z);
      c.a = dampAngle(c.a, a, 4, dt);
      tvx = Math.sin(c.a) * sp; tvz = Math.cos(c.a) * sp;
    } else if (c.trail) c.trail.length = 0;
  } else {
    if (c.t <= 0) {
      c.t = g.R.range(8, 20);
      if (c.sitT) { if (g.R() < 0.4) c.sitT = 0; }
      else if (g.R() < 0.4) c.sitT = 1;
      else { c.gx = c.hx + g.R.range(-5, 5); c.gz = c.hz + g.R.range(-5, 5); }
    }
    if (c.gx !== undefined && !c.sitT && c.sit < 0.1) {
      const d = Math.hypot(c.gx - c.x, c.gz - c.z);
      if (d < 0.5) c.gx = undefined;
      else { c.a = dampAngle(c.a, Math.atan2(c.gx - c.x, c.gz - c.z), 1.5, dt); tvx = Math.sin(c.a) * 0.8; tvz = Math.cos(c.a) * 0.8; }
    }
  }
  c.sit = approach(c.sit, c.sitT, dt * 0.9);
  c.vx = damp(c.vx, tvx, 4, dt); c.vz = damp(c.vz, tvz, 4, dt);
  if (Math.abs(c.vx) + Math.abs(c.vz) > 0.01) moveBody(c, dt, 0.7);
  c.v = Math.hypot(c.vx, c.vz);
  c.stride = damp(c.stride, clamp(c.v / 2, 0, 1), 6, dt);
  c.phase += dt * c.v * 3.2;
  const grazing = !c.follow && !c.sitT && c.v < 0.1 && Math.sin(g.time * 0.2 + c.id) > 0.3;
  c.look = damp(c.look, c.mood > 0 ? -0.35 : grazing ? 0.6 : 0, 3, dt);
}

// ------------------------------------------------------------------ fighters
export const FOES = {
  goon: { hp: T.goonHp, look: 'goon', mps: T.goonMps, windup: T.goonWindupSec, dmg: T.goonDamage, reach: T.goonReachM, item: 1 },
  thrower: { hp: 50, look: 'goon', mps: 4.6, windup: T.throwerWindupSec, dmg: T.throwerDamage, reach: 16, ranged: true, item: 0 },
  brute: { hp: T.bruteHp, look: 'brute', mps: 3.9, windup: T.bruteWindupSec, dmg: T.bruteDamage, reach: 2.5, item: 1, armor: true },
  cop: { hp: 60, look: 'cop', mps: 6.4, windup: 0.55, dmg: 6, reach: 1.8, item: 1 },
};
export function makeFoe(type, x, z, o = {}) {
  const F = FOES[type];
  return makePerson(x, z, { kind: 'foe', type, F, hp: F.hp, maxHp: F.hp, look: F.look, item: F.item, state: 'chase', cd: 0.3 + (nid % 5) * 0.2, tint: nid * 7, orbit: nid % 2 ? 1 : -1, ...o });
}

export function stepFoes(g, dt) {
  const pl = g.player;
  let melee = 0, ranged = 0;
  for (const f of g.foes) if (f.state === 'windup' || f.state === 'strike') f.F.ranged ? ranged++ : melee++;
  const tokens = T.meleeTokens - (T.on.adaptive && pl.hp < 30 ? 1 : 0);
  for (const f of g.foes) {
    const F = f.F;
    f.t += dt; f.cd -= dt;
    const d = dist(f, pl), toPl = Math.atan2(pl.x - f.x, pl.z - f.z);
    switch (f.state) {
      case 'idle':
        f.vx = f.vz = 0; f.pose = POSE.MOVE;
        if (d < (f.wake || 22)) { f.state = 'chase'; g.emit('alert', { x: f.x, z: f.z }); for (const o of g.foes) if (o.state === 'idle' && o.group === f.group) o.state = 'chase'; }
        break;
      case 'chase': {
        if (pl.down || f.passive) { f.vx = damp(f.vx, 0, 5, dt); f.vz = damp(f.vz, 0, 5, dt); f.pose = 0; break; }
        const want = F.ranged ? 10 : F.reach * 0.8;
        const hasRoom = F.ranged ? ranged < T.rangedTokens : melee < tokens;
        let sp = F.mps * (f.slow || 1), mx = Math.sin(toPl), mz = Math.cos(toPl);
        const hold = !hasRoom ? (F.ranged ? 9 : 3.4) : f.cd > 0.6 ? (F.ranged ? 9 : 2.6) : want;
        if (pl.car && f.type !== 'cop') { // keep clear-ish of a moving car, swat at a slow one
          if (Math.abs(pl.car.v) > 8 && d < 10) { mx = -mx; mz = -mz; }
        }
        let tvx = 0, tvz = 0;
        if (mx * Math.sin(toPl) + mz * Math.cos(toPl) < 0) { tvx = mx * sp; tvz = mz * sp; }
        else if (d > hold + 0.3) { tvx = mx * sp; tvz = mz * sp; }
        else if (F.ranged && d < 6) { tvx = -mx * sp; tvz = -mz * sp; }
        else if (hold > want) { tvx = mz * f.orbit * 1.8 - (d < hold - 1 ? mx * 2 : 0); tvz = -mx * f.orbit * 1.8 - (d < hold - 1 ? mz * 2 : 0); }
        // separation
        for (const o of g.foes) if (o !== f && o.state !== 'ko') { const ox = f.x - o.x, oz = f.z - o.z, od = Math.hypot(ox, oz); if (od < 1.1 && od > 0.01) { tvx += (ox / od) * 3; tvz += (oz / od) * 3; } }
        f.vx = damp(f.vx, tvx, 8, dt); f.vz = damp(f.vz, tvz, 8, dt);
        const hitWall = moveBody(f, dt, 0.4);
        if (hitWall && d > 4) { f.vx += -hitWall.nz * f.orbit * 4; f.vz += hitWall.nx * f.orbit * 4; moveBody(f, dt, 0.4); }
        f.a = dampAngle(f.a, toPl, 10, dt);
        f.pose = f.v < 2.5 && !F.ranged ? POSE.GUARD : 0;
        const reach = F.reach + (pl.car ? pl.car.hw + 0.5 : 0);
        if (f.type === 'cop' && pl.car) break; // constables just grab at the door; busting is handled by the police
        if (d < reach && f.cd <= 0 && hasRoom && (!F.ranged || g.canSee(f, pl))) {
          f.state = 'windup'; f.t = 0; f.vx = f.vz = 0;
          F.ranged ? ranged++ : melee++;
          g.emit('windup', { x: f.x, z: f.z, foe: f });
        }
        break;
      }
      case 'windup': {
        f.pose = POSE.WINDUP; f.poseT = clamp(f.t / F.windup, 0, 0.99);
        if (f.t < F.windup * 0.6) f.a = dampAngle(f.a, toPl, 8, dt);
        if (f.t >= F.windup) {
          f.state = 'strike'; f.t = 0;
          if (F.ranged) { g.toss(f, pl, 'tomato', F.dmg); f.pose = POSE.THROW; }
          else {
            f.pose = F.armor ? POSE.SWING3 : POSE.SWING1;
            f.vx = Math.sin(f.a) * 5; f.vz = Math.cos(f.a) * 5;
            const reach = F.reach + 0.5 + (pl.car ? pl.car.hw + 0.6 : 0);
            if (d < reach && Math.abs(wrap(toPl - f.a)) < 1.2) g.hurtPlayer(F.dmg, f);
            else g.emit('whiff', { x: f.x, z: f.z });
          }
        }
        break;
      }
      case 'strike':
        f.poseT = clamp(f.t / 0.4 + 0.3, 0, 0.99);
        f.vx = damp(f.vx, 0, 10, dt); f.vz = damp(f.vz, 0, 10, dt); moveBody(f, dt);
        if (f.t > 0.45) { f.state = 'chase'; f.cd = T.goonRecoverSec * (F.ranged ? 3 : 1.4) + g.R() * 0.8; }
        break;
      case 'stagger':
        f.vx = damp(f.vx, 0, 7, dt); f.vz = damp(f.vz, 0, 7, dt); moveBody(f, dt);
        f.pose = POSE.TUMBLE;
        if (f.t > 0.35) { f.state = 'chase'; f.cd = Math.max(f.cd, 0.25); }
        break;
      case 'tumble':
        if (stepTumble(f, dt, f.hp <= 0 ? 1e9 : 0.9)) { f.state = 'getup'; f.t = 0; }
        if (f.hp <= 0 && f.y <= 0 && f.t > 0.2) { f.state = 'ko'; f.t = 0; }
        break;
      case 'getup':
        f.fall = Math.max(0, f.fall - dt * 3.5); f.pose = 0;
        if (f.fall <= 0) { f.state = 'chase'; f.cd = 0.8; }
        break;
      case 'ko':
        f.fall = 1.5; f.pose = POSE.FLAT; f.vx = f.vz = 0;
        if (f.t > 6) f.gone = true;
        break;
      case 'leave':
        f.vx = -Math.sin(toPl) * 4; f.vz = -Math.cos(toPl) * 4; f.a = toPl + Math.PI; f.pose = 0; moveBody(f, dt);
        if (f.t > 6) f.gone = true;
        break;
    }
    if (f.hp > 0 && f.state !== 'tumble') for (const c of g.movers) {
      if (Math.abs(c.x - f.x) > 8 || Math.abs(c.z - f.z) > 8) continue;
      const sp = Math.hypot(c.vx, c.vz);
      if (sp > 5 && pointBoxDist(f.x, f.z, c) < 0.4) { g.hurtFoe(f, sp * 6, c.vx * 0.8, c.vz * 0.8, true); if (c.driver === 'player') g.onRunOver(f, c, sp); break; }
    }
    animate(f, dt);
  }
  if (g.foes.some((f) => f.gone)) g.foes = g.foes.filter((f) => !f.gone);
}
