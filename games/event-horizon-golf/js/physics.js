// Deterministic planar orbital golf simulation. Only + - * / and sqrt are
// used in the step so that a replayed shot follows the same path everywhere.
import { SIM } from './tuning.js';

export const DT = 1 / SIM.stepHz;
const TAU = 6.283185307179586;
const PI = 3.141592653589793;

// ---- deterministic trig -------------------------------------------------
export function dsin(x) {
  let t = x / TAU;
  t -= Math.floor(t + 0.5); // -0.5..0.5
  let a = t * TAU;
  if (a > PI / 2) a = PI - a;
  else if (a < -PI / 2) a = -PI - a;
  const a2 = a * a;
  return a * (1 + a2 * (-1 / 6 + a2 * (1 / 120 + a2 * (-1 / 5040 + a2 * (1 / 362880 + a2 * (-1 / 39916800))))));
}
export const dcos = x => dsin(x + PI / 2);

export function datan2(y, x) {
  const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y;
  if (ax === 0 && ay === 0) return 0;
  const mx = ax > ay ? ax : ay, mn = ax > ay ? ay : ax;
  const z = mn / mx, z2 = z * z;
  let r = z * (0.99997726 + z2 * (-0.33262347 + z2 * (0.19354346 + z2 * (-0.11643287 + z2 * (0.05265332 + z2 * -0.0117212)))));
  if (ay > ax) r = PI / 2 - r;
  if (x < 0) r = PI - r;
  return y < 0 ? -r : r;
}

const len = (x, y) => Math.sqrt(x * x + y * y);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---- shapes -------------------------------------------------------------
// A shape is a list of capsules [x1, y1, x2, y2, r]; circles have x1==x2.
export function capsule(s) {
  return s.length === 3 ? [s[0], s[1], s[0], s[1], s[2]] : s;
}
const BLEND = 16;
export function shapeDist(shape, x, y) {
  let best = 1e9;
  for (let i = 0; i < shape.length; i++) {
    const c = shape[i];
    const ex = c[2] - c[0], ey = c[3] - c[1];
    const px = x - c[0], py = y - c[1];
    const l2 = ex * ex + ey * ey;
    let t = l2 > 0 ? (px * ex + py * ey) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = len(px - ex * t, py - ey * t) - c[4];
    if (i === 0) { best = d; continue; }
    // smooth union keeps joined lobes rounded
    const h = BLEND - (d > best ? d - best : best - d);
    if (d < best) best = d;
    if (h > 0) best -= (h * h) / (BLEND * 4);
  }
  return best;
}
function shapeBounds(shape) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const c of shape) {
    x0 = Math.min(x0, c[0] - c[4], c[2] - c[4]);
    y0 = Math.min(y0, c[1] - c[4], c[3] - c[4]);
    x1 = Math.max(x1, c[0] + c[4], c[2] + c[4]);
    y1 = Math.max(y1, c[1] + c[4], c[3] + c[4]);
  }
  return [x0 - 4, y0 - 4, x1 + 4, y1 + 4];
}

// ---- course compilation -------------------------------------------------
export function orbitPos(o, tick, out) {
  const a = (o.phase || 0) * TAU + (TAU * tick) / (o.period * SIM.stepHz);
  const c = dcos(a), s = dsin(a);
  const ry = o.ry ?? o.radius;
  out.x = o.cx + c * o.radius;
  out.y = o.cy + s * ry;
  const w = TAU / o.period;
  out.vx = -s * o.radius * w;
  out.vy = c * ry * w;
  return out;
}

function rawPull(b, r) {
  let d = r - b.soft;
  if (d < b.r * 0.3) d = b.r * 0.3;
  let a = b.gm / (d * d);
  if (r > b.taper) {
    if (r >= b.reach) return 0;
    const t = (b.reach - r) / (b.reach - b.taper);
    a *= t * t * (3 - 2 * t);
  }
  return a;
}
export const pullAt = rawPull;

export function gripRadius(b, mass = 1) {
  if (b.gm <= 0 || b.noGrip) return 0;
  const m = b.kind === 'hole' ? mass : 1;
  let lo = b.r, hi = b.reach;
  if (rawPull(b, lo) * m < SIM.gripAccelU) return 0;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (rawPull(b, mid) * m >= SIM.gripAccelU) lo = mid; else hi = mid;
  }
  return lo;
}

export function compile(def) {
  const [w, h] = def.size || [1800, 1100];
  const c = {
    def, w, h, hw: w / 2, hh: h / 2,
    tee: { x: def.tee[0], y: def.tee[1] },
    cup: { x: def.cup[0], y: def.cup[1] },
    par: def.par,
    bodies: [], islands: [], rocks: [], walls: [], dust: [], drift: null, portals: [], motes: [], jets: [], gates: [],
    dynamic: false, comet: null,
  };
  for (const b of def.bodies || []) {
    const kind = b.kind || 'hole';
    const r = b.r;
    const soft = kind === 'hole' ? r * SIM.horizonSoftening : kind === 'white' ? 0 : -r * 0.2;
    // `pull` is the circular-orbit speed at `ref` units from the centre.
    const ref = b.ref || 300;
    const pull = b.pull ?? 240;
    const gm = (pull * pull * (ref - soft) * (ref - soft)) / ref;
    const body = {
      kind, x: b.x || 0, y: b.y || 0, r, soft, gm: kind === 'white' ? -gm : gm,
      reach: b.reach || 950, spin: b.spin || 0, orbit: b.orbit || null,
      look: b.look || 0, vx: 0, vy: 0, noGrip: kind === 'white' || !!b.noGrip,
      deadly: kind === 'hole' || kind === 'star' || kind === 'pulsar', index: c.bodies.length,
    };
    body.taper = body.reach * SIM.wellTaperStart;
    body.grip = gripRadius(body);
    if (body.orbit) { c.dynamic = true; orbitPos(body.orbit, 0, body); }
    c.bodies.push(body);
  }
  for (const i of def.islands || []) {
    const shape = i.shape.map(capsule);
    c.islands.push({
      surface: i.surface || 'fairway', shape, box: shapeBounds(shape),
      patches: (i.patches || []).map(p => ({ surface: p.surface, shape: p.shape.map(capsule) })),
      rail: !!i.rail, index: c.islands.length,
    });
  }
  for (const r of def.rocks || []) {
    const rock = { x: r.x || 0, y: r.y || 0, r: r.r, orbit: r.orbit || null, vx: 0, vy: 0, kind: r.kind || 'rock', index: c.rocks.length };
    if (rock.orbit) { c.dynamic = true; orbitPos(rock.orbit, 0, rock); }
    c.rocks.push(rock);
  }
  for (const wl of def.walls || []) {
    const k = capsule(wl);
    c.walls.push({ c: k, kind: wl[5] || 'wall', box: shapeBounds([k]) });
  }
  for (const d of def.dust || []) {
    const shape = d.shape.map(capsule);
    c.dust.push({ shape, box: shapeBounds(shape) });
  }
  // The drift: where an anchor can hold. Without one, the whole field qualifies.
  if (def.drift) c.drift = def.drift.map(capsule);
  for (const p of def.portals || []) {
    // One way, a -> b. `exit` (degrees) redirects; `from` is the nominal entry heading.
    const ex = p.exit === undefined ? null : (p.exit * PI) / 180, en = ((p.enter || 0) * PI) / 180;
    c.portals.push({ ax: p.a[0], ay: p.a[1], bx: p.b[0], by: p.b[1], r: p.r || 40, exit: ex, enter: en, carry: p.carry ?? SIM.portalCarrySec });
  }
  for (const g of def.gates || []) c.gates.push({ x: g[0], y: g[1], r: g[2] || 40 });
  for (const m of def.motes || []) c.motes.push({ x: m[0], y: m[1] });
  if (def.comet) c.comet = { x: def.comet[0], y: def.comet[1] };
  for (const j of def.jets || []) {
    c.jets.push({ x: j.x, y: j.y, len: j.len, width: j.width || 14, period: j.period || 10, phase: j.phase || 0, twin: j.twin !== false, on: j.on || 0, off: j.off || 0, delay: j.delay || 0 });
    c.dynamic = true;
  }
  c.cupIsland = islandAt(c, c.cup.x, c.cup.y);
  c.placedAt = 0;
  return c;
}

// Move every orbiting thing to its pose at `tick`.
export function place(c, tick) {
  if (!c.dynamic || c.placedAt === tick) return;
  c.placedAt = tick;
  for (const b of c.bodies) if (b.orbit) orbitPos(b.orbit, tick, b);
  for (const r of c.rocks) if (r.orbit) orbitPos(r.orbit, tick, r);
}

const inBox = (b, x, y, m) => x > b[0] - m && x < b[2] + m && y > b[1] - m && y < b[3] + m;
export function islandAt(c, x, y, margin = 0) {
  for (let i = 0; i < c.islands.length; i++) {
    const isl = c.islands[i];
    if (inBox(isl.box, x, y, margin) && shapeDist(isl.shape, x, y) < margin) return i;
  }
  return -1;
}
export function surfaceAt(c, i, x, y) {
  if (i < 0) return 'space';
  const isl = c.islands[i];
  for (let k = 0; k < isl.patches.length; k++) if (shapeDist(isl.patches[k].shape, x, y) < 0) return isl.patches[k].surface;
  return isl.surface;
}
export const lieSurface = (c, x, y) => surfaceAt(c, islandAt(c, x, y, 1), x, y);

function inAny(list, x, y) {
  for (let i = 0; i < list.length; i++) if (inBox(list[i].box, x, y, 0) && shapeDist(list[i].shape, x, y) < 0) return true;
  return false;
}
export const inDrift = (c, x, y) => !c.drift || shapeDist(c.drift, x, y) < 0;
export const inDust = (c, x, y) => inAny(c.dust, x, y);

export const massScale = m => 1 + (m || 0) * SIM.massStep;

export function inGrip(c, x, y, mass = 1) {
  for (let i = 0; i < c.bodies.length; i++) {
    const b = c.bodies[i];
    if (!b.grip) continue;
    const g = b.kind === 'hole' && mass !== 1 ? b.grip * Math.sqrt(mass) : b.grip;
    const dx = x - b.x, dy = y - b.y;
    if (dx * dx + dy * dy < g * g) return true;
  }
  return false;
}
export const canAnchor = (c, x, y, mass = 1) => inDrift(c, x, y) && !inGrip(c, x, y, mass);

// ---- gravity ------------------------------------------------------------
export const acc = { x: 0, y: 0, well: 0 };
export function gravity(c, x, y, mass = 1, out = acc) {
  let ax = 0, ay = 0, well = 0;
  for (let i = 0; i < c.bodies.length; i++) {
    const b = c.bodies[i];
    const dx = b.x - x, dy = b.y - y;
    const r2 = dx * dx + dy * dy;
    if (r2 >= b.reach * b.reach) continue;
    const r = Math.sqrt(r2) || 1e-6;
    let a = rawPull(b, r);
    if (b.kind === 'hole') {
      a *= mass;
      const w = clamp((a - SIM.gripAccelU * 0.5) / (SIM.gripAccelU * 2.5), 0, 1);
      if (w > well) well = w;
    }
    const nx = dx / r, ny = dy / r;
    ax += a * nx; ay += a * ny;
    if (b.spin) {
      const outer = b.r * SIM.spinReach;
      if (r < outer) {
        const t = 1 - clamp((r - b.r) / (outer - b.r), 0, 1);
        const f = SIM.spinAccelU * b.spin * t;
        // Positive spin drags counter-clockwise.
        ax += ny * f; ay -= nx * f;
      }
    }
  }
  out.x = ax; out.y = ay; out.well = well;
  return out;
}

// ---- shots --------------------------------------------------------------
// shot.k: 0 drive, 1 putt
export function canPutt(c, x, y) {
  const s = lieSurface(c, x, y);
  return s === 'green' || s === 'fairway' || s === 'ice' || s === 'tee';
}
export function defaultClub(c, x, y) {
  const i = islandAt(c, x, y, 1);
  return i >= 0 && i === c.cupIsland && surfaceAt(c, i, x, y) !== 'sand' ? 1 : 0;
}
export function launchSpeed(power, club = 0, surface = 'fairway') {
  let p = clamp(power, 0, SIM.powerSteps) / SIM.powerSteps;
  if (club === 1) return SIM.puttMinU + (SIM.puttMaxU - SIM.puttMinU) * p * (0.8 + 0.2 * p);
  if (surface === 'sand') p *= SIM.sandPower;
  return SIM.driveMinU + (SIM.driveMaxU - SIM.driveMinU) * p * (1.3 - 0.3 * p);
}
export function carrySec(power, surface = 'fairway') {
  let p = clamp(power, 0, SIM.powerSteps) / SIM.powerSteps;
  if (surface === 'sand') p *= SIM.sandPower;
  return SIM.carryMinSec + (SIM.carryMaxSec - SIM.carryMinSec) * p;
}
// Nominal roll of a putt on flat green, for the readout and the opening aim.
export function puttRoll(power) {
  const s = SIM.surfaces.green;
  let v = launchSpeed(power, 1), d = 0;
  while (v > SIM.stopSpeedU) { v -= (s.decelU + v * s.dragPerSec) * DT; if (v > 0) d += v * DT; }
  return d;
}
export function puttPowerFor(dist) {
  let lo = 0, hi = SIM.powerSteps;
  for (let i = 0; i < 11; i++) { const mid = (lo + hi) / 2; if (puttRoll(mid) < dist) lo = mid; else hi = mid; }
  return Math.round(hi);
}
export const angleToStep = a => ((Math.round((a / TAU) * SIM.angleSteps) % SIM.angleSteps) + SIM.angleSteps) % SIM.angleSteps;
export const stepToAngle = s => (s / SIM.angleSteps) * TAU;

// shot: {a, p, k, t (launch tick), s (drop step or -1), m (fed mass), got}
export function launch(c, lie, shot) {
  const tick = shot.t || 0;
  place(c, tick);
  const x = lie.x, y = lie.y;
  const isl = islandAt(c, x, y, 1);
  const surface = surfaceAt(c, isl, x, y);
  const club = shot.k === 1 && isl >= 0 && surface !== 'sand' ? 1 : 0;
  const speed = launchSpeed(shot.p, club, surface);
  const a = stepToAngle(shot.a);
  const carry = club ? 0 : carrySec(shot.p, surface);
  return {
    x, y, vx: dcos(a) * speed, vy: dsin(a) * speed, px: x, py: y,
    tick, n: 0, club,
    mode: club ? 'roll' : 'fly', // fly | fall | brake | roll
    isl: club ? isl : -1, from: isl,
    carry, carry0: carry,
    state: 'live', cause: '', mass: massScale(shot.m),
    dropAt: shot.s ?? -1, dropped: false,
    portalCool: 0, gates: 0,
    motes: shot.got || 0, got: 0, comet: false, cometLive: !!shot.comet,
    launchSpeed: speed, peak: speed,
    minR: 1e9, skim: false, swept: 0, lastAng: 0, sweepBody: -1, maxSweep: 0,
    bounces: 0, portals: 0, adrift: 0, slung: 0, falling: 0, slings: 0, turn: 0, maxTurn: 0, hx: dcos(a), hy: dsin(a), boosted: 0, dist: 0, lip: false, lipping: false, dunk: false,
    landAt: -1, landX: 0, landY: 0, hole: -1, well: 0, dusty: false,
    events: null, sx: x, sy: y,
  };
}

function emit(b, type, extra) {
  if (b.events) b.events.push({ type, x: b.x, y: b.y, n: b.n, ...extra });
}
function end(b, state, cause = '') {
  b.state = state; b.cause = cause;
  emit(b, state, { cause });
}

export const airborne = b => b.mode === 'fly' || b.mode === 'fall';
export function canDrop(b) {
  return b.state === 'live' && b.mode === 'fly' && !b.dropped && b.n >= Math.ceil(SIM.dropMinSec * SIM.stepHz);
}
// Called between steps by a live player; records the step for replays.
export function requestDrop(b) {
  if (!canDrop(b)) return false;
  b.dropAt = b.n + 1;
  return true;
}

function bounce(b, nx, ny, ovx, ovy, e, kick, what, i) {
  const rvx = b.vx - ovx, rvy = b.vy - ovy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return;
  const tx = rvx - vn * nx, ty = rvy - vn * ny;
  let out = -vn * e;
  if (kick && out < kick) out = kick;
  b.vx = ovx + tx * 0.97 + nx * out;
  b.vy = ovy + ty * 0.97 + ny * out;
  b.bounces++;
  emit(b, kick ? 'bump' : 'bounce', { nx, ny, v: -vn, what, i });
}

function collide(c, b) {
  for (let i = 0; i < c.rocks.length; i++) {
    const r = c.rocks[i];
    const dx = b.x - r.x, dy = b.y - r.y, rr = r.r + SIM.ballRadiusU;
    const d2 = dx * dx + dy * dy;
    if (d2 < rr * rr) {
      const d = Math.sqrt(d2) || 1;
      b.x = r.x + (dx / d) * rr; b.y = r.y + (dy / d) * rr;
      bounce(b, dx / d, dy / d, r.vx, r.vy, SIM.rockBounce, r.kind === 'bumper' ? SIM.bumperKickU : 0, 'rock', i);
    }
  }
  for (let i = 0; i < c.walls.length; i++) {
    const W = c.walls[i];
    if (!inBox(W.box, b.x, b.y, SIM.ballRadiusU)) continue;
    const w = W.c;
    const ex = w[2] - w[0], ey = w[3] - w[1];
    const l2 = ex * ex + ey * ey;
    let t = l2 > 0 ? ((b.x - w[0]) * ex + (b.y - w[1]) * ey) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = w[0] + ex * t, qy = w[1] + ey * t;
    const dx = b.x - qx, dy = b.y - qy, rr = w[4] + SIM.ballRadiusU;
    const d2 = dx * dx + dy * dy;
    if (d2 < rr * rr) {
      const d = Math.sqrt(d2) || 1;
      b.x = qx + (dx / d) * rr; b.y = qy + (dy / d) * rr;
      bounce(b, dx / d, dy / d, 0, 0, SIM.wallBounce, W.kind === 'bumper' ? SIM.bumperKickU : 0, 'wall', i);
    }
  }
}

export function step(c, b) {
  if (b.state !== 'live') return b;
  b.px = b.x; b.py = b.y;
  b.tick++; b.n++;
  if (c.dynamic) place(c, b.tick);
  if (b.dropAt === b.n && b.mode === 'fly' && !b.dropped && b.n > Math.ceil(SIM.dropMinSec * SIM.stepHz)) {
    b.dropped = true; b.carry = 0; b.mode = 'fall';
    emit(b, 'drop');
  }

  if (b.mode === 'roll') stepRoll(c, b);
  else if (b.mode === 'brake') stepBrake(c, b);
  else stepFly(c, b);
  if (b.state !== 'live') return b;

  collide(c, b);

  for (let i = 0; i < c.motes.length; i++) {
    const bit = 1 << i;
    if (b.motes & bit) continue;
    const m = c.motes[i];
    const dx = b.x - m.x, dy = b.y - m.y;
    if (dx * dx + dy * dy < SIM.moteRadiusU * SIM.moteRadiusU) {
      b.motes |= bit; b.got |= bit;
      emit(b, 'mote', { i });
    }
  }
  if (b.cometLive && !b.comet && c.comet) {
    const dx = b.x - c.comet.x, dy = b.y - c.comet.y;
    if (dx * dx + dy * dy < SIM.cometRadiusU * SIM.cometRadiusU) { b.comet = true; emit(b, 'comet'); }
  }

  const sp = len(b.vx, b.vy);
  if (sp > b.peak) b.peak = sp;
  b.dist += len(b.x - b.px, b.y - b.py);

  if (b.x < -c.hw || b.x > c.hw || b.y < -c.hh || b.y > c.hh) end(b, 'lost', 'space');
  else if (b.n > SIM.maxFlightSec * SIM.stepHz) {
    if (b.mode === 'roll' || b.mode === 'brake') rest(b);
    else end(b, 'lost', 'orbit');
  }
  return b;
}

function rest(b) {
  b.vx = 0; b.vy = 0;
  // Settle on a whole tenth so every peer agrees on the next lie.
  b.x = Math.round(b.x * 10) / 10; b.y = Math.round(b.y * 10) / 10;
  end(b, 'rest');
}

function touchdown(c, b, i) {
  const sname = surfaceAt(c, i, b.x, b.y);
  const v = len(b.vx, b.vy) || 1e-6;
  let kept = (SIM.landBaseU + SIM.landKeep * v) * SIM.surfaces[sname].keep * (b.dropped ? SIM.dropLandKeep : 1);
  if (kept > v * 0.9) kept = v * 0.9;
  b.vx *= kept / v; b.vy *= kept / v;
  b.mode = 'roll'; b.isl = i;
  if (b.landAt < 0) { b.landAt = b.n; b.landX = b.x; b.landY = b.y; }
  emit(b, 'land', { v, i, surface: sname });
}

function stepBrake(c, b) {
  const sp = len(b.vx, b.vy);
  const next = sp - (sp * SIM.anchorDragPerSec + SIM.anchorDecelU) * DT;
  if (next <= SIM.stopSpeedU) return rest(b);
  b.vx *= next / sp; b.vy *= next / sp;
  const nx = b.x + b.vx * DT, ny = b.y + b.vy * DT;
  const i = islandAt(c, nx, ny);
  if (i >= 0) { b.x = nx; b.y = ny; b.mode = 'roll'; b.isl = i; if (b.landAt < 0) { b.landAt = b.n; b.landX = nx; b.landY = ny; } return; }
  if (!canAnchor(c, nx, ny, b.mass)) return rest(b);
  b.x = nx; b.y = ny;
}

function stepFly(c, b) {
  const g0 = gravity(c, b.x + b.vx * DT * 0.5, b.y + b.vy * DT * 0.5, b.mass);
  b.vx += g0.x * DT; b.vy += g0.y * DT;
  b.well = g0.well;

  let drain = inGrip(c, b.x, b.y, b.mass) ? SIM.gripDrain : 1;
  if (c.dust.length && inAny(c.dust, b.x, b.y)) {
    const k = 1 - SIM.dustDragPerSec * DT;
    b.vx *= k; b.vy *= k;
    drain *= SIM.dustDrain;
    if (!b.dusty) { b.dusty = true; emit(b, 'dust'); }
  } else b.dusty = false;

  const sp = len(b.vx, b.vy);
  if (sp > SIM.maxSpeedU) { b.vx *= SIM.maxSpeedU / sp; b.vy *= SIM.maxSpeedU / sp; }
  b.x += b.vx * DT; b.y += b.vy * DT;
  if (sp > 1) {
    // accumulated heading change (small-angle cross product)
    const hx = b.vx / sp, hy = b.vy / sp;
    const cr = b.hx * hy - b.hy * hx;
    if (cr < 0.5 && cr > -0.5) { b.turn += cr; const t = b.turn < 0 ? -b.turn : b.turn; if (t > b.maxTurn) b.maxTurn = t; }
    b.hx = hx; b.hy = hy;
  }

  if (b.mode === 'fly') {
    b.carry -= DT * drain;
    if (b.carry <= 0) { b.carry = 0; b.mode = 'fall'; }
  }

  for (let i = 0; i < c.bodies.length; i++) {
    const o = c.bodies[i];
    const dx = b.x - o.x, dy = b.y - o.y;
    const r = len(dx, dy);
    if (o.kind === 'hole') {
      const q = r / o.r;
      if (q < b.minR) b.minR = q;
      if (r < o.r) { b.hole = i; return end(b, 'lost', 'horizon'); }
      if (q < 8) {
        const ang = datan2(dy, dx);
        if (b.sweepBody === i) {
          let da = ang - b.lastAng;
          if (da > PI) da -= TAU; else if (da < -PI) da += TAU;
          b.swept += da;
          const s = b.swept < 0 ? -b.swept : b.swept;
          if (s > b.maxSweep) b.maxSweep = s;
          b.lastAng = ang;
        } else if (b.sweepBody < 0 || q < 5) { b.sweepBody = i; b.swept = 0; b.lastAng = ang; }
      }
      if (!b.skim && q < SIM.skimRadii) { b.skim = true; emit(b, 'skim', { i }); }
      // Periapsis inside the slingshot band: pay out speed and carry.
      const bit = 1 << i;
      const radial = q < SIM.slingRadii ? dx * (b.vx - o.vx) + dy * (b.vy - o.vy) : 0;
      if (radial < 0) b.falling |= bit;
      else if (radial > 0 && (b.falling & bit) && !(b.slung & bit)) {
        b.slung |= bit;
        const k = clamp(1 - (q - 1) / (SIM.slingRadii - 1), 0, 1) * 0.75 + 0.25;
        const gain = 1 + SIM.slingBoost * k;
        b.vx *= gain; b.vy *= gain;
        if (b.mode === 'fly') { b.carry += SIM.slingCarrySec * k; if (b.carry > b.carry0) b.carry0 = b.carry; }
        b.slings++;
        emit(b, 'sling', { i, k });
      }
    } else if (o.deadly) {
      if (r < o.r) { b.hole = i; return end(b, 'lost', 'star'); }
    } else {
      const rr = o.r + SIM.ballRadiusU;
      if (r < rr) {
        const nx = dx / (r || 1), ny = dy / (r || 1);
        b.x = o.x + nx * rr; b.y = o.y + ny * rr;
        bounce(b, nx, ny, o.vx, o.vy, SIM.rockBounce, o.kind === 'white' ? 260 : 0, 'body', i);
      }
    }
  }

  for (let i = 0; i < c.jets.length; i++) if (jetHit(c.jets[i], b.tick, b.x, b.y)) return end(b, 'lost', 'jet');

  if (b.portalCool > 0) b.portalCool--;
  else for (let i = 0; i < c.portals.length; i++) {
    const p = c.portals[i];
    if (len(b.x - p.ax, b.y - p.ay) >= p.r) continue;
    emit(b, 'enter', { i, x: p.ax, y: p.ay });
    if (p.exit !== null) {
      const v = len(b.vx, b.vy);
      let off = datan2(b.vy, b.vx) - p.enter;
      if (off > PI) off -= TAU; else if (off < -PI) off += TAU;
      const a = p.exit + clamp(off, -0.8, 0.8) * SIM.portalSpread;
      b.vx = dcos(a) * v; b.vy = dsin(a) * v;
    }
    if (!b.dropped) { b.carry = (b.carry > p.carry ? b.carry : p.carry); b.mode = 'fly'; if (b.carry > b.carry0) b.carry0 = b.carry; }
    b.x = p.bx; b.y = p.by; b.from = -1;
    b.px = b.x; b.py = b.y;
    b.portalCool = Math.round(SIM.portalCooldownSec * SIM.stepHz);
    b.portals++; b.sweepBody = -1;
    emit(b, 'portal', { i });
    break;
  }

  for (let i = 0; i < c.gates.length; i++) {
    const g = c.gates[i], bit = 1 << i;
    if (b.gates & bit) continue;
    if (len(b.x - g.x, b.y - g.y) < g.r) {
      b.gates |= bit; b.boosted++;
      b.vx *= SIM.gateBoost; b.vy *= SIM.gateBoost;
      if (!b.dropped) { b.carry += SIM.gateCarrySec; b.mode = 'fly'; if (b.carry > b.carry0) b.carry0 = b.carry; }
      emit(b, 'gate', { i });
    }
  }

  // Turf catches any ball that crosses it once it has left its own island.
  if (b.mode === 'fly') {
    const i = islandAt(c, b.x, b.y);
    if (b.from >= 0 && i !== b.from) b.from = -1;
    else if (i >= 0 && b.from < 0) { b.carry = 0; return touchdown(c, b, i); }
  }
  if (b.mode === 'fall') {
    const i = islandAt(c, b.x, b.y);
    if (i >= 0) touchdown(c, b, i);
    else if (!inGrip(c, b.x, b.y, b.mass)) {
      if (inDrift(c, b.x, b.y)) {
        b.mode = 'brake';
        if (b.landAt < 0) { b.landAt = b.n; b.landX = b.x; b.landY = b.y; }
        emit(b, 'anchor', { v: sp });
      } else if (++b.adrift > SIM.voidGraceSec * SIM.stepHz) return end(b, 'lost', 'space');
    }
  }
}

export function jetAngle(j, tick) {
  return j.phase * TAU + (TAU * tick) / (j.period * SIM.stepHz);
}
// 0 off, 1 on; fractions in between are the warning lead-in for rendering.
export function jetPhase(j, tick) {
  if (!j.on) return 1;
  const cyc = (j.on + j.off) * SIM.stepHz;
  const t = (((tick + j.delay * SIM.stepHz) % cyc) + cyc) % cyc;
  return t / SIM.stepHz;
}
export function jetOn(j, tick) {
  return !j.on || jetPhase(j, tick) < j.on;
}
export function jetHit(j, tick, x, y) {
  if (!jetOn(j, tick)) return false;
  const a = jetAngle(j, tick), cs = dcos(a), sn = dsin(a);
  const dx = x - j.x, dy = y - j.y;
  let along = dx * cs + dy * sn;
  if (j.twin && along < 0) along = -along;
  if (along < 0 || along > j.len) return false;
  const across = -dx * sn + dy * cs;
  return (across < 0 ? -across : across) < j.width;
}

function stepRoll(c, b) {
  const isl = c.islands[b.isl];
  const surf = SIM.surfaces[surfaceAt(c, b.isl, b.x, b.y)];
  let vx = b.vx, vy = b.vy;
  gravity(c, b.x, b.y, b.mass);
  vx += acc.x * SIM.turfPull * DT; vy += acc.y * SIM.turfPull * DT;

  if (b.isl === c.cupIsland) {
    const dx = c.cup.x - b.x, dy = c.cup.y - b.y, d = len(dx, dy);
    const sp = len(vx, vy);
    if (d < SIM.cupRadiusU) {
      if (sp < SIM.cupCaptureU) {
        b.x = c.cup.x; b.y = c.cup.y; b.vx = b.vy = 0;
        b.dunk = b.landAt > 0;
        return end(b, 'sunk');
      } else if (!b.lipping) {
        b.lipping = true; b.lip = true;
        vx *= SIM.lipKeep; vy *= SIM.lipKeep;
        emit(b, 'lip');
      }
    } else {
      b.lipping = false;
      if (d < SIM.cupPullRadiusU && sp < SIM.cupCaptureU) {
        vx += (dx / d) * SIM.cupPullU * DT; vy += (dy / d) * SIM.cupPullU * DT;
      }
    }
  }

  const sp = len(vx, vy);
  const dec = surf.decelU * DT + sp * surf.dragPerSec * DT;
  if (sp <= dec || sp < SIM.stopSpeedU) return rest(b);
  const k = (sp - dec) / sp;
  b.vx = vx * k; b.vy = vy * k;
  b.x += b.vx * DT; b.y += b.vy * DT;

  const d = shapeDist(isl.shape, b.x, b.y);
  if (d > 0) {
    if (isl.rail) {
      const e = 1.5;
      let nx = shapeDist(isl.shape, b.x + e, b.y) - shapeDist(isl.shape, b.x - e, b.y);
      let ny = shapeDist(isl.shape, b.x, b.y + e) - shapeDist(isl.shape, b.x, b.y - e);
      const nl = len(nx, ny) || 1; nx /= nl; ny /= nl;
      b.x -= nx * (d + 0.5); b.y -= ny * (d + 0.5);
      bounce(b, -nx, -ny, 0, 0, SIM.railBounce, 0, 'rail', b.isl);
      return;
    }
    const j = islandAt(c, b.x, b.y);
    if (j >= 0) { b.isl = j; return; }
    b.isl = -1; b.sweepBody = -1;
    if (canAnchor(c, b.x, b.y, b.mass)) { b.mode = 'brake'; emit(b, 'anchor', { v: sp }); }
    else { b.mode = 'fall'; b.carry = 0; emit(b, 'leave'); }
  }
}

// Run a whole shot. `path` collects x,y pairs; NaN,NaN marks a portal jump.
export function simulate(c, lie, shot, opts = {}) {
  const b = launch(c, lie, shot);
  const every = opts.every || 4;
  const path = opts.path ? [b.x, b.y] : null;
  const modes = opts.path ? [0] : null;
  if (opts.events) b.events = [];
  const limit = opts.limit || Infinity;
  while (b.state === 'live' && b.n < limit) {
    const mode = b.mode, pc = b.portals;
    step(c, b);
    if (path) {
      const m = b.mode === 'fly' ? 0 : b.mode === 'fall' ? 1 : 2;
      if (b.portals !== pc) { path.push(NaN, NaN, b.x, b.y); modes.push(m, m); }
      else if (b.n % every === 0 || b.state !== 'live' || mode !== b.mode) { path.push(b.x, b.y); modes.push(m); }
    }
  }
  if (path) { b.path = path; b.modes = modes; }
  return b;
}
