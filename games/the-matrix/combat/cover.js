// Light cover for the hero. Taking cover keeps the fighter in the idle state with `f.shelter` set,
// so every other verb still works and leaves cover on its own.
import { clamp, damp, dampAngle, dist2, approach, turnTo } from '../core/util.js';
import { TUNE } from './tuning.js';
import { live, isGun, gunOf, dirTo, flat, safeMove, safeGround, isClip, stopOwn } from './body.js';

const K = TUNE.cover;

export function coverAllowed(c, a) {
  const spec = c.enc?.spec, f = a.f;
  if (!TUNE.on.cover || !spec || spec.cover === false || spec.pvp || spec.calm || f.walkOnly || a.mode !== 'ground') return false;
  if (c.can(a, 'onehand')) return false;
  if (isGun(a.weapon) && c.can(a, 'guns')) return gunOf(a.weapon).cls !== 'heavy';
  return spec.cover === true || c.foes(a).some(e => isGun(e.weapon) && !e.f?.holstered);
}

const usable = (c, col) => {
  if (col.off || !col.walk || !col.shot || col.type === 'ramp' || isClip(col) || col.tag === 'nocover' || col.tag === 'floor' || col.tag === 'ceiling') return false;
  const p = c.propOf(col); return !(p && (p.explosive || p.data?.explosive || p.mat === 'glass'));
};

// Geometry of one face. `s` runs along the face, positive to the right of someone facing it.
function face(col, ax, az) {
  const n = [ax * col.cos + az * col.sin, 0, -ax * col.sin + az * col.cos];
  const half = ax ? col.hz : col.hx, depth = ax ? col.hx : col.hz;
  return { col, n, t: [n[2], 0, -n[0]], o: [col.x + n[0] * depth, 0, col.z + n[2] * depth], half, depth: depth * 2, round: false };
}
const roundFace = (col, x, z) => { const n = flat(x - col.x, z - col.z); return { col, n, t: [n[2], 0, -n[0]], o: [col.x + n[0] * col.r, 0, col.z + n[2] * col.r], half: Infinity, depth: col.r * 2, round: true }; };
const along = (F, p) => (p[0] - F.o[0]) * F.t[0] + (p[2] - F.o[2]) * F.t[2];
const off = (F, p) => (p[0] - F.o[0]) * F.n[0] + (p[2] - F.o[2]) * F.n[2];
const spotOn = (F, s, y, gap = K.gapM) => [F.o[0] + F.t[0] * s + F.n[0] * gap, y, F.o[2] + F.t[2] * s + F.n[2] * gap];
const limit = F => Math.max(0, F.half - K.edgeInsetM);

function standable(g, p, y) {
  const gr = safeGround(g, p[0], y + 0.1, p[2], 0.5); if (!gr) return null;
  const q = [p[0], gr.y, p[2]]; return g.world.collide([...q], 0.28, 1.2) ? null : q;
}
// Is there an open corner just past this end of the face?
function openEnd(g, F, side, y) {
  if (F.round) return true;
  const p = standable(g, spotOn(F, side * (F.half + K.leanM), y), y); if (!p) return false;
  return !g.world.raycast([p[0], p[1] + 1.3, p[2]], [-F.n[0], 0, -F.n[2]], K.gapM + 1.5, 'shot');
}

function threatDir(c, a) {
  let x = 0, z = 0;
  for (const e of c.foes(a)) { if (!isGun(e.weapon)) continue; const d = dist2(a.pos, e.pos); if (d > 40 || d < 0.5) continue; const w = 1 / (d + 4); x += (e.pos[0] - a.pos[0]) / d * w; z += (e.pos[2] - a.pos[2]) / d * w; }
  return x || z ? flat(x, z) : null;
}

// The best cover within reach. o: {dir, reach, strict} strict = only cover the direction points at.
export function findCover(c, a, o = {}) {
  if (!a.grounded && !o.air) return null;
  const g = c.g, reach = o.reach ?? K.reachM, dir = o.dir, y = a.pos[1], th = threatDir(c, a);
  const look = dir || (a === g.player ? [Math.sin(g.cam.yaw), 0, Math.cos(g.cam.yaw)] : [Math.sin(a.yaw), 0, Math.cos(a.yaw)]);
  let best = null, bs = Infinity;
  for (const col of g.world.near(a.pos[0], a.pos[2], reach)) {
    if (!usable(c, col) || col.y0 > y + 0.6) continue;
    const h = col.y1 - y, tagged = col.tag === 'cover';
    if (h < (tagged ? 0.6 : K.minM)) continue;
    const low = h <= K.lowMaxM;
    let F, s;
    if (col.type === 'cyl') { if (col.r < (tagged ? 0.25 : K.minRoundM)) continue; F = roundFace(col, a.pos[0], a.pos[2]); s = 0; }
    else {
      const lx = (a.pos[0] - col.x) * col.cos - (a.pos[2] - col.z) * col.sin, lz = (a.pos[0] - col.x) * col.sin + (a.pos[2] - col.z) * col.cos;
      const ex = Math.abs(lx) - col.hx, ez = Math.abs(lz) - col.hz; if (ex < 0 && ez < 0) continue;
      F = ex > ez ? face(col, Math.sign(lx), 0) : face(col, 0, Math.sign(lz));
      if (F.half < (tagged ? 0.25 : K.minHalfM)) continue;
      s = clamp(along(F, a.pos), -limit(F), limit(F));
    }
    if (!low && !F.round) {
      // tall cover is only worth taking near an open corner
      const L = limit(F), opts = [1, -1].filter(sd => Math.abs(sd * L - s) <= K.cornerReachM && openEnd(g, F, sd, y)).sort((p, q) => Math.abs(p * L - s) - Math.abs(q * L - s));
      if (!opts.length) continue; s = opts[0] * L;
    }
    const p = standable(g, spotOn(F, s, y), y); if (!p) continue;
    const d = dist2(a.pos, p); if (d > reach) continue;
    const to = dirTo(a.pos, p), into = -(look[0] * F.n[0] + look[2] * F.n[2]), aimAt = d > 0.4 ? to[0] * look[0] + to[2] * look[2] : into;
    if (o.strict && (aimAt < 0.6 || into < 0.3)) continue;
    const shield = th ? -(th[0] * F.n[0] + th[2] * F.n[2]) : 0.5;
    if (o.shield && shield < 0.2) continue;
    const sc = d - aimAt * (dir ? 1.6 : 0.8) - shield * 1.2 - (tagged ? 0.8 : 0) - (low ? 0.5 : 0);
    if (sc >= bs) continue;
    if (d > 0.3 && !g.world.clear([a.pos[0], y + 0.7, a.pos[2]], [p[0], p[1] + 0.7, p[2]], 'walk')) continue;
    bs = sc; best = { ...F, s, pos: p, h, low, shield };
  }
  return best;
}

export function takeCover(c, a, F) {
  const f = a.f, g = c.g; if (!F) return false;
  if (f.state !== 'idle') c.interrupt(a);
  const d = dist2(a.pos, F.pos);
  f.shelter = { ...F, age: 0, enter: d > 0.15 ? clamp(d / K.dashMps, 0.08, 0.4) : 0, from: [...a.pos], peek: false, peekT: 0, lean: 0, side: 0, away: 0, push: 0, ends: [false, false], endT: 0, blocked: 0, flank: false };
  f.shelter.enterDur = f.shelter.enter; f.aimHold = 0; f.blocking = false; f.sprinting = false;
  a.crouch = F.low; stopOwn(a);
  ends(g, f.shelter);
  c.sfx('cloth', a, { vol: 0.8 }); c.sfx(d > 1.2 ? 'roll' : 'land', a, { vol: 0.4 });
  g.event('cover', { actor: a, on: true, low: F.low, pos: [...F.pos] });
  c.count('cover', a); c.prCache = null;
  return true;
}
export function leaveCover(c, a, why = 'leave') {
  const f = a.f; if (!f?.shelter) return;
  f.shelter = null; f.coverCool = K.regrabSec; a.crouch = false; c.prCache = null;
  if (why === 'leave') c.sfx('cloth', a, { vol: 0.4 });
  c.g.event('cover', { actor: a, on: false, why });
}
function ends(g, C) {
  if (C.round) { C.ends = [true, true]; return; }
  C.ends = [-1, 1].map(sd => C.half - sd * C.s <= K.cornerM && openEnd(g, C, sd, C.pos[1]));
}

// Toggle from a button press. Returns true when the press was used.
export function toggleCover(c, a, dir, o = {}) {
  const f = a.f;
  if (f.shelter) { leaveCover(c, a); return true; }
  if (!coverAllowed(c, a)) return false;
  return takeCover(c, a, findCover(c, a, { dir, ...o }));
}

// Where the hero's gun will be once they look out.
function peekSpot(g, C, side) {
  if (!side) return C.pos;
  if (C.round) return spotOn(C, side * (C.col.r + K.leanM * 0.8), C.pos[1], 0.1);
  return spotOn(C, side * (C.half + K.leanM), C.pos[1], K.gapM * 0.8);
}
export function eyeFrom(a) {
  const C = a.f?.shelter; if (!C) return a.chest;
  const p = C.low ? C.pos : peekSpot(a.g, C, C.side || pickSide(a.g, C, a));
  return [p[0], p[1] + Math.max(1.45, C.low ? C.h + 0.2 : 0), p[2]];
}
function pickSide(g, C, a) {
  const [l, r] = C.ends; if (!l && !r) return 0; if (!l) return 1; if (!r) return -1;
  const v = a === g.player && !g.auto ? [Math.sin(g.cam.yaw), 0, Math.cos(g.cam.yaw)] : live(a.f.aimAt) ? dirTo(a.pos, a.f.aimAt.pos) : [-C.n[0], 0, -C.n[2]];
  const k = v[0] * C.t[0] + v[2] * C.t[2];
  return Math.abs(k) < 0.08 ? (C.lastSide || 1) : Math.sign(k);
}

// Called before the trigger is read. Returns false while the hero is still coming out from cover.
export function coverTrigger(c, a, want, dt) {
  const f = a.f, C = f.shelter; if (!C) return true;
  if (C.enter > 0) return !want;
  if (want && !(f.reload > 0)) {
    if (!C.peek) {
      const side = C.low ? 0 : pickSide(c.g, C, a);
      if (!C.low && !side) { leaveCover(c, a, 'fire'); return true; }
      C.peek = true; C.side = C.lastSide = side; C.rise = side ? K.leanSec : K.riseSec;
      a.crouch = false;
      c.g.event('peek', { actor: a, side });
    }
    C.peekT = K.peekHoldSec;
  } else if (C.peek && ((C.peekT -= dt) <= 0 || f.reload > 0)) { C.peek = false; C.side = 0; a.crouch = C.low; f.aimHold = 0; }
  if (C.rise > 0) { C.rise -= dt; return false; }
  return true;
}

// Movement while in cover. Returns false once the hero has left it.
export function updateCover(c, a, inp, dt, dir, mag, armed) {
  const g = c.g, f = a.f, C = f.shelter;
  C.age += dt;
  if (C.col.off || !a.grounded || !c.enc || dist2(a.pos, C.pos) > 2.5 && C.enter <= 0) { leaveCover(c, a, 'lost'); return false; }
  const faceYaw = Math.atan2(-C.n[0], -C.n[2]);

  if (C.enter > 0) {
    C.enter -= dt; const u = 1 - clamp(C.enter / C.enterDur, 0, 1), e = 1 - (1 - u) ** 2;
    const x = C.from[0] + (C.pos[0] - C.from[0]) * e, z = C.from[2] + (C.pos[2] - C.from[2]) * e;
    a.speed = Math.hypot(x - a.pos[0], z - a.pos[2]) / Math.max(dt, 1e-4); a.moveDir = dirTo(C.from, C.pos);
    a.pos[0] = x; a.pos[2] = z; a.pos[1] = C.pos[1]; a.vel[0] = a.vel[2] = 0;
    a.yaw = dampAngle(a.yaw, faceYaw, 20, dt);
    if (C.enter <= 0) { a.speed = 0; c.shake(a, 0.06); }
    return true;
  }

  // input relative to the face
  const away = dir ? dir[0] * C.n[0] + dir[2] * C.n[2] : 0, lat = dir ? dir[0] * C.t[0] + dir[2] * C.t[2] : 0;
  C.away = away > K.leaveDot && mag > 0.4 ? C.away + dt : 0;
  if (C.away > K.leaveSec || (inp.down.sprint && dir && C.age > 0.4 && away > -0.5 && inp.hit.sprint)) { leaveCover(c, a); return false; }

  let moved = 0;
  if (!C.side && Math.abs(lat) > 0.35 && C.away === 0) {
    const sp = (C.low ? K.moveMps : K.moveTallMps) * Math.min(1, Math.abs(lat) * mag * 1.2) * (C.peek ? 0.7 : 1), step = Math.sign(lat) * sp * dt;
    if (C.round) {
      const an = Math.atan2(C.n[0], C.n[2]) + step / (C.col.r + K.gapM), F = roundFace(C.col, C.col.x + Math.sin(an), C.col.z + Math.cos(an));
      const p = standable(g, spotOn(F, 0, C.pos[1]), C.pos[1]);
      if (p) { Object.assign(C, F, { pos: p }); moved = step; }
    } else {
      const L = limit(C), s = clamp(C.s + step, -L, L), p = s !== C.s ? standable(g, spotOn(C, s, C.pos[1]), C.pos[1]) : null;
      if (p) { moved = s - C.s; C.s = s; C.pos = p; C.push = 0; }
      else if (Math.abs(lat) > 0.8 && !C.peek) {
        // keep pushing past the end: round the corner of low cover, or walk on
        if ((C.push += dt) > K.roundSec) {
          C.push = 0;
          const sd = Math.sign(lat);
          if (C.low && C.depth >= K.minHalfM * 2 && C.ends[sd > 0 ? 1 : 0]) {
            const n2 = [C.t[0] * sd, 0, C.t[2] * sd], ax = Math.round(n2[0] * C.col.cos - n2[2] * C.col.sin), az = Math.round(n2[0] * C.col.sin + n2[2] * C.col.cos);
            const F = face(C.col, ax, az), s2 = clamp(along(F, a.pos), -limit(F), limit(F)), q = standable(g, spotOn(F, s2, C.pos[1]), C.pos[1]);
            if (q) { Object.assign(C, F, { s: s2, pos: q, from: [...a.pos], enter: 0.25, enterDur: 0.25, peek: false }); a.crouch = true; ends(g, C); return true; }
          }
          leaveCover(c, a); return false;
        }
      }
    }
  } else C.push = 0;
  if ((C.endT -= dt) <= 0 || moved) { C.endT = 0.25; ends(g, C); C.flank = c.foes(a).some(e => isGun(e.weapon) && !e.f?.holstered && dist2(e.pos, a.pos) < 25 && !shields(a, e.pos) && g.world.clear(e.eye, a.chest)); }

  // settle on the spot, or out to the side while leaning
  C.lean = approach(C.lean, C.side, dt / K.leanSec);
  const out = C.lean ? peekSpot(g, C, Math.sign(C.lean)) : C.pos, k = Math.abs(C.lean);
  const tx = C.pos[0] + (out[0] - C.pos[0]) * k, tz = C.pos[2] + (out[2] - C.pos[2]) * k, px = a.pos[0], pz = a.pos[2];
  if (Math.hypot(tx - px, tz - pz) > 0.3) safeMove(g, a, (tx - px) * Math.min(1, dt * 20), (tz - pz) * Math.min(1, dt * 20)); else { a.pos[0] = tx; a.pos[2] = tz; }
  a.pos[1] = damp(a.pos[1], C.pos[1], 20, dt);
  const vx = (a.pos[0] - px) / Math.max(dt, 1e-4), vz = (a.pos[2] - pz) / Math.max(dt, 1e-4);
  a.speed = Math.min(6, Math.hypot(vx, vz)); if (a.speed > 0.05) a.moveDir = flat(vx, vz);
  a.vel[0] = a.vel[2] = 0; f.kv[0] = f.kv[2] = 0; f.sprinting = false;
  a.crouch = C.low && !C.peek;

  let yaw = faceYaw;
  if (C.peek && armed) {
    const main = a === g.player && !g.auto && !f.botAim;
    yaw = (f.aiming && main) || !live(f.aimAt) ? (main ? g.cam.yaw : live(f.aimAt) ? Math.atan2(f.aimAt.pos[0] - px, f.aimAt.pos[2] - pz) : faceYaw) : Math.atan2(f.aimAt.pos[0] - px, f.aimAt.pos[2] - pz);
  } else if (!C.low) {
    // at a corner, angle toward the opening
    const sd = pickSide(g, C, a); yaw = faceYaw - sd * 0.6;
  }
  a.yaw = C.peek ? dampAngle(a.yaw, yaw, 30, dt) : turnTo(a.yaw, yaw, TUNE.move.fightTurnRadPerSec * dt);
  return true;
}

// Does the hero's cover stand between them and a shooter at `from`?
export function shields(a, from) {
  const C = a.f?.shelter; if (!C || C.enter > 0.1 || !from) return false;
  const p = C.pos, d = dist2(p, from); if (d < K.minShieldM) return false;
  if (from[1] - p[1] > d * 0.6 + 1) return false;                       // fired on from above
  const to = dirTo(p, from), facing = -(to[0] * C.n[0] + to[2] * C.n[2]);
  if (facing < K.shieldDot) return false;
  if (C.round) return facing > 0.75;
  // where the line of fire crosses the face
  const s = along(C, p) + (to[0] * C.t[0] + to[2] * C.t[2]) / facing * K.gapM;
  return Math.abs(s) <= C.half + 0.15;
}

// Point on the far side of the cover for a round from `from` to strike.
export function strikePoint(c, a, from) {
  const C = a.f.shelter, g = c.g, to = dirTo(C.pos, from), jit = (g.rand() - 0.5) * 0.8;
  const y = C.pos[1] + clamp(C.h - 0.15 - g.rand() * 0.4, 0.3, 1.6);
  const inside = [C.pos[0] - C.n[0] * (K.gapM + Math.min(C.depth / 2, 0.4)) + C.t[0] * jit, y, C.pos[2] - C.n[2] * (K.gapM + Math.min(C.depth / 2, 0.4)) + C.t[2] * jit];
  const back = Math.min(dist2(inside, from), C.depth + 2), o = [inside[0] + to[0] * back, y, inside[2] + to[2] * back];
  const hit = g.world.raycast(o, [-to[0], 0, -to[2]], back + 0.5, 'shot');
  return hit ? hit.pos : inside;
}
export const ducked = a => !!a.f?.shelter && !a.f.shelter.peek && a.f.shelter.enter <= 0.1;
