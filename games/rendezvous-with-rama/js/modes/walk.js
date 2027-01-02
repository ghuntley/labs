// On foot under spin gravity, and adrift in free fall.
import { Mode, yawTo, pitchTo, fwd, offAxis, turnToward } from './base.js';
import { T, FEEL } from '../tuning.js';
import { buildLevel, collide } from '../levels.js';
import { W } from '../world.js';
import { clamp, approach, damp, dampA, wrap, lerp, smooth } from '../util.js';

export const PEOPLE = new Set(['norton', 'mercer', 'calvert', 'myron', 'ernst', 'rodrigo', 'rousseau', 'jimmy', 'barnes', 'mcandrews', 'kirchoff', 'crew', 'bose', 'davidson', 'price', 'perera', 'solomons', 'taylor', 'sands', 'mackay', 'hermian', 'delegate1', 'delegate2', 'delegate3']);
// Tasks that complete on arrival.
const ARRIVE = new Set(['rim', 'edge', 'walkon', 'run1', 'run2', 'beta', 'back', 'study', 'enter', 'corridor', 'soil', 'spot', 'top']);

export function placeCast(L, cast = []) {
  let k = 0; const out = [];
  for (const id of cast) {
    if (!PEOPLE.has(id)) continue;
    const s = L.spots[k % Math.max(1, L.spots.length)] || [k * 1.5, 0]; k++;
    out.push({ id, x: s[0], z: s[1], y: L.eva ? L.spawn[1] : L.ground(s[0], s[1]), yaw: 0, speed: 0, slot: k - 1 });
  }
  return out;
}

export class Walk extends Mode {
  constructor(g) {
    super(g);
    const L = this.L = buildLevel(g.beat.set, g.o);
    const p = this.p = { x: L.spawn[0], y: L.spawn[1], z: L.spawn[2], yaw: L.yaw, pitch: 0, vx: 0, vy: 0, vz: 0, ground: true, speed: 0 };
    this.cast = placeCast(L, g.o.cast);
    for (const c of this.cast) c.yaw = L.face ? Math.atan2(L.face[0] - c.x, L.face[1] - c.z) : Math.atan2(p.x - c.x, p.z - c.z);
    this.coyote = 0; this.jbuf = 0; this.jumped = false; this.stride = 0; this.near = null; this.glide = null; this.land = 0;
    this.shareable = true; this.roams = true;
    if (L.crabPath) { const [a, b] = L.crabPath; this.crab = { x: a[0], z: a[1], yaw: Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])) || 0, u: 0, moving: false, go: (g.o.props || []).includes('crabwalk') }; if (!this.crab.go) this.crab.yaw = 0.35; }
    this.low = L.prone ? 1 : 0;
    for (const t of g.tasks) {
      const c = this.cast.find(c => c.id === t.id), a = L.anchors[t.id];
      if (a) Object.assign(t, { x: a.x, y: a.y, z: a.z, a });
      else if (c) Object.assign(t, { x: c.x, y: c.y + 1.5, z: c.z, a: { reach: L.room ? 2.8 : 4 }, who: c });
      else throw new Error(`no anchor for ${t.id} in ${L.id}`);
      t.reach = (t.a.reach || T.reachM) * (g.opts.assist ? 1.3 : 1);
      t.auto = ARRIVE.has(t.id) && !t.opt;
    }
    this.track();
  }
  get pad() { return { act: 'Use', alt: this.L.slow ? null : 'Jump', run: 'Run', look: true, move: true }; }
  get hint() { return this.g.tasks.some(t => t.a.ang !== undefined) ? 'Circle each column until the image inside comes into view.' : this.o.kind === 'follow' ? 'Stay close behind the crab.' : (this.g.tasks.some(t => t.opt) ? 'Follow the markers. Blue rings are optional discoveries.' : 'Follow the markers.'); }
  canShare(t) { return !t.a.move && !t.a.lip && !t.a.on && !t.auto; }
  track() { if (this.crab) for (const t of this.g.tasks) if (t.a.on) { t.x = this.crab.x; t.y = t.a.y; t.z = this.crab.z; } }
  get eyeH() { return T.eyeM - this.low * 1.15; }
  get eye() { return { x: this.p.x, y: this.p.y + this.eyeH, z: this.p.z, yaw: this.p.yaw, pitch: this.p.pitch }; }
  // Holograms show only from one side.
  facing(t) { if (t.a.ang === undefined) return 1; const a = Math.atan2(this.p.x - t.x, this.p.z - t.z); return clamp(1 - Math.abs(wrap(a - t.a.ang)) / 0.9, 0, 1); }

  save() {
    const p = this.p, at = this.glide ? this.glide.to : [p.x, this.L.ground(p.x, p.z), p.z], r = v => Math.round(v * 100) / 100;
    return { p: [...at, p.yaw].map(r), c: this.cast.map(c => [r(c.x), r(c.z)]), crab: this.crab?.u || 0 };
  }
  restore(s) {
    const ok = a => Array.isArray(a) && a.every(Number.isFinite);
    this.gaze = null;
    if (!ok(s.p) || s.p.length !== 4) return;
    this.glide = null;
    if (this.L.prone) this.low = this.g.task('radio')?.done ? 0 : this.g.task('back')?.done ? 0.5 : 1;
    const [x, , z, yaw] = s.p; Object.assign(this.p, { x, z, yaw, y: this.L.ground(x, z) }); collide(this.L, this.p, T.bodyR);
    this.cast.forEach((c, i) => { if (ok(s.c?.[i])) { [c.x, c.z] = s.c[i]; c.y = this.L.ground(c.x, c.z); } });
    if (this.crab && Number.isFinite(s.crab)) {
      const c = this.crab, [a, b] = c.path || this.L.crabPath; c.u = clamp(s.crab, 0, 1); c.x = lerp(a[0], b[0], c.u); c.z = lerp(a[1], b[1], c.u); this.track();
    }
  }
  completed(t) {
    if (t.a.gaze) {
      this.gaze = { to: { x: t.a.gaze[0], y: t.a.gaze[1], z: t.a.gaze[2] }, t: 2 };
      if (t.a.lip) { const [x, z] = t.a.lip, p = this.p; this.glide = { from: [p.x, p.y, p.z], to: [x, this.L.ground(x, z), z], u: 0, d: 1.3, walk: true }; }
    }
    if (t.a.move) { const [x, y, z] = t.a.move; this.glide = { from: [this.p.x, this.p.y, this.p.z], to: [x, y, z], u: 0, d: Math.abs(y - this.p.y) > 10 ? 3.2 : 1.4 }; this.g.emit('glide', { id: t.id }); }
    if (this.crab && this.o.props?.includes('crabpit')) {
      if (t.id === 'rim') this.crab.go = true;
      if (t.id === 'greet') { this.crab.path = [[this.crab.x, this.crab.z], [-14, 70]]; this.crab.u = 0; this.crab.go = true; }
    }
  }
  stepCrab(dt) {
    if (this.L.prone) this.low = damp(this.low, this.g.task('radio')?.done ? 0 : this.g.task('back')?.done ? 0.5 : 1, 2.5, dt);
    const c = this.crab; if (!c) return;
    if (this.L.prone && this.g.task('radio')?.done) { // circling the wreck
      c.u += dt * 0.35; c.moving = true; const a = 1.2 - c.u, r = 3.6;
      c.x = damp(c.x, Math.cos(a) * r, 3, dt); c.z = damp(c.z, -1.5 + Math.sin(a) * r, 3, dt); c.yaw = dampA(c.yaw, yawTo(Math.sin(a), -Math.cos(a)), 4, dt); return;
    }
    const [a, b] = c.path || this.L.crabPath, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const far = Math.hypot(c.x - this.p.x, c.z - this.p.z);
    const follow = this.o.kind === 'follow';
    c.moving = c.go && len > 0 && c.u < 1 && (!follow || far < 22);
    if (c.moving) {
      c.u = Math.min(1, c.u + dt * (follow ? 3.4 : 5) / len);
      c.x = lerp(a[0], b[0], c.u); c.z = lerp(a[1], b[1], c.u); c.yaw = dampA(c.yaw, yawTo(b[0] - a[0], b[1] - a[1]), 4, dt);
    }
    this.track();
  }
  stepCast(dt) {
    const L = this.L, p = this.p;
    for (const c of this.cast) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
      const stays = L.stay || this.g.tasks.some(t => t.who === c && !t.done);
      let sp = 0;
      if (!stays && !this.glide) {
        const want = 3 + c.slot * 1.3;
        if (d > want + 1.5 || (c.speed > 0.2 && d > want)) {
          sp = clamp((d - want) * 1.2, 1.2, 14);
          const side = (c.slot % 2 ? 1 : -1) * 0.5;
          const ang = Math.atan2(dx, dz) + side * clamp((d - want) / 10, 0, 1);
          c.yaw = dampA(c.yaw, ang, 6, dt);
          c.x += Math.sin(c.yaw) * sp * dt; c.z += Math.cos(c.yaw) * sp * dt;
          collide(L, c, 0.3);
          if (d > 45) { c.x = p.x - dx / d * 6; c.z = p.z - dz / d * 6; collide(L, c, 0.3); }
          c.y = L.ground(c.x, c.z);
        }
      }
      if (!sp && !L.face) c.yaw = dampA(c.yaw, Math.atan2(dx, dz), 3, dt);
      c.speed = damp(c.speed, sp, 8, dt);
    }
  }
  // The eye is drawn to what has just been found, unless the player looks elsewhere.
  stepGaze(dt, inp) {
    const G = this.gaze; if (!G) return;
    if ((G.t -= dt) <= 0 || inp.lx || inp.ly || (!this.glide && G.t < 1.2 && (inp.mx || inp.my))) { this.gaze = null; return; }
    const e = this.eye, off = offAxis(e, G.to); turnToward(e, G.to, Math.min(2.5 * dt, off * 4 * dt + 0.002)); this.p.yaw = e.yaw; this.p.pitch = clamp(e.pitch, -1.45, 1.45);
  }
  idle(dt, inp) { super.idle(dt, inp); this.stepGaze(dt, inp); this.stepGlide(dt); this.stepCrab(dt); this.stepCast(dt); this.p.speed = 0; this.p.vx = this.p.vz = 0; this.near = null; }
  stepGlide(dt) {
    const G = this.glide, p = this.p; if (!G) return false;
    G.u = Math.min(1, G.u + dt / G.d); const e = smooth(G.u);
    p.x = lerp(G.from[0], G.to[0], e); p.z = lerp(G.from[2], G.to[2], e); p.y = lerp(G.from[1], G.to[1], e) + (G.d < 2 && !G.walk ? Math.sin(G.u * Math.PI) * 1.2 : 0);
    p.vx = p.vy = p.vz = 0; p.speed = 0;
    if (G.u >= 1) { this.glide = null; p.ground = true; }
    return true;
  }

  step(dt, inp) {
    const L = this.L, p = this.p, g = this.g;
    this.look(inp); this.stepGaze(dt, inp);
    this.stepCrab(dt); this.stepCast(dt);
    if (this.stepGlide(dt)) { this.near = null; return; }

    // ---- locomotion
    const surf = this.surf = L.surface(p.x, p.z);
    const k = (L.fast || 1) * (L.slow || 1) * (surf === 'sponge' ? T.spongeDrag : surf === 'rough' ? 0.8 : 1) * (g.boost > 0 ? 1.25 : 1);
    const mag = Math.min(1, Math.hypot(inp.mx, inp.my));
    const top = (inp.run && !L.slow && this.low < 0.2 ? T.runMs : T.walkMs) * k * (1 - this.low * 0.6);
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), n = Math.hypot(inp.mx, inp.my) || 1;
    const wx = (inp.mx * c - inp.my * s) / n * mag * top, wz = (-inp.mx * s - inp.my * c) / n * mag * top;
    const grip = surf === 'ice' ? T.iceFriction : surf === 'slick' ? 0.3 : 1;
    let acc = top / (mag > 0.05 ? T.accelS : T.stopS) * grip * (wx * p.vx + wz * p.vz < 0 ? T.turnGain : 1);
    if (!p.ground) acc = mag > 0.05 ? T.runMs / T.accelS * T.airControl * 0.3 : 0;
    const ex = wx - p.vx, ez = wz - p.vz, el = Math.hypot(ex, ez), st = acc * dt;
    if (el <= st) { p.vx = wx; p.vz = wz; } else { p.vx += ex / el * st; p.vz += ez / el * st; }

    // ---- jumping, with coyote time and buffering
    this.coyote = p.ground ? (FEEL.coyote ? T.coyoteMs / 1000 : 1e-6) : Math.max(0, this.coyote - dt);
    this.jbuf = inp.altP ? (FEEL.jumpBuffer ? T.jumpBufferMs / 1000 : 1e-6) : Math.max(0, this.jbuf - dt);
    if ((this.jbuf > 0 || inp.altP) && (p.ground || this.coyote > 0) && !L.slow) {
      p.vy = T.jumpSpeedMs; p.ground = false; this.coyote = 0; this.jbuf = 0; this.jumped = true; g.emit('jump');
    }
    if (this.jumped && !inp.alt && p.vy > 0 && FEEL.variableJump && p.vy < T.jumpSpeedMs * 0.8) { p.vy *= T.jumpCut; this.jumped = false; }
    if (!p.ground) {
      p.vy -= L.g * dt;
      // Coriolis in the local frame: spin axis lies along local -z.
      if (FEEL.coriolis && L.F) { const w = 2 * W.omega * T.coriolisGain * (L.F.turned ? -1 : 1); const ax = -w * p.vy, ay = w * p.vx; p.vx += ax * dt; p.vy += ay * dt; }
    }

    const ox = p.x, oz = p.z;
    p.x += p.vx * dt; p.z += p.vz * dt;
    collide(L, p, T.bodyR);
    if (L.noWalk?.(p.x, p.z) || (p.ground && L.ground(p.x, p.z) - p.y > T.stepUpM)) {
      const nx = p.x, nz = p.z, ok = (x, z) => !L.noWalk?.(x, z) && L.ground(x, z) - p.y <= T.stepUpM;
      if (ok(nx, oz)) { p.z = oz; p.vz = 0; } else if (ok(ox, nz)) { p.x = ox; p.vx = 0; } else { p.x = ox; p.z = oz; p.vx = p.vz = 0; }
    }
    const gy = L.ground(p.x, p.z);
    if (p.ground) {
      if (gy < p.y - T.stepUpM) { p.ground = false; p.vy = 0; } else p.y = gy;
    } else {
      p.y += p.vy * dt;
      if (p.y <= gy) { this.land = clamp(-p.vy / 6, 0, 1); g.emit('land', { k: this.land, surf }); p.y = gy; p.vy = 0; p.ground = true; this.jumped = false; }
    }
    this.land = Math.max(0, this.land - dt * 3);
    p.speed = Math.hypot(p.x - ox, p.z - oz) / dt;
    if (p.ground) { this.stride += p.speed * dt; if (this.stride > 1.6 + p.speed * 0.18) { this.stride = 0; g.emit('step', { surf, k: clamp(p.speed / 9, 0.3, 1) }); } }

    // ---- interaction
    let best = null, bs = 1e9; const eye = this.eye;
    for (const t of g.tasks) {
      if (t.who) { t.x = t.who.x; t.y = t.who.y + 1.5; t.z = t.who.z; }
      if (!g.open(t)) continue;
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d > t.reach || Math.abs(t.y - p.y) > 12) continue;
      if (t.auto) { g.complete(t); return; }
      if (t.a.hold) { t.k += dt / t.a.hold; this.near = t; if (t.k >= 1) g.complete(t); return; }
      if (this.facing(t) < 0.35) continue;
      const off = offAxis(eye, t), sc = off + d / t.reach;
      if ((off < T.reachConeRad || d < 2.5) && sc < bs) { bs = sc; best = t; }
    }
    this.near = best;
    if (g.buf > 0) { if (best) { g.takeBuf(); g.complete(best); this.near = null; } }
  }
  progress() {
    const req = this.g.required, n = req.filter(t => t.done).length, t = this.g.next;
    if (!t) return 1;
    const d = Math.hypot(t.x - this.p.x, t.z - this.p.z);
    this.d0 = this.d0t === t ? Math.max(this.d0, d) : (this.d0t = t, Math.max(d, 1));
    return (n + clamp(1 - d / this.d0, 0, 1) * 0.9) / req.length;
  }
  bot(dt, B) {
    const t = this.g.next; if (!t) return {};
    let tx = t.x, tz = t.z;
    if (t.a.ang !== undefined) { tx += Math.sin(t.a.ang) * 2.6; tz += Math.cos(t.a.ang) * 2.6; }
    const d = Math.hypot(tx - this.p.x, tz - this.p.z);
    const out = B.steer(this.p, tx, tz, dt);
    if (B.goal !== t) { B.goal = t; B.tries = 0; B.side = 0; }
    if (this.near === t && !t.a.hold) return { actP: true, act: true };
    if (t.a.hold && d < t.reach * 0.5) return {};
    if (B.side > 0) { B.side -= dt; return { mx: B.way, my: 0.3 }; }
    if (B.stuck > 0.5 && (B.tries || 0) < 4) { // step around whatever blocks the way
      B.stuck = 0; B.tries = (B.tries || 0) + 1; B.side = 0.5 + B.tries * 0.3; B.way = B.tries % 2 ? 1 : -1;
    }
    if (B.stuck > 1.2) { // hop past whatever blocks the way
      B.stuck = 0; B.tries = 0; B.hops++; const a = t.a.ang ?? 0, r = t.a.ang !== undefined ? 2.6 : Math.min(2, t.reach * 0.6);
      const q = { x: t.x + Math.sin(a) * r, z: t.z + Math.cos(a) * r }; collide(this.L, q, T.bodyR);
      this.p.x = q.x; this.p.z = q.z; this.p.y = this.L.ground(q.x, q.z); this.p.ground = true;
    }
    return { lx: out.lx, ly: out.ly, my: out.turn > 1.2 ? 0.1 : 1, run: d > 15 };
  }
}

export class Eva extends Mode {
  constructor(g) {
    super(g);
    const L = this.L = buildLevel(g.beat.set, g.o);
    const p = this.p = { x: L.spawn[0], y: L.spawn[1], z: L.spawn[2], yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, speed: 0 };
    if (L.lookAt) { const [x, y, z] = L.lookAt; p.yaw = yawTo(x - p.x, z - p.z); p.pitch = pitchTo(x - p.x, y - p.y, z - p.z); }
    this.cast = (g.o.cast || []).map((id, i) => ({ id, x: p.x + 3, y: p.y + 0.5, z: p.z + 2 + i, yaw: 0, speed: 0 }));
    this.gates = (L.gates || []).map(z => ({ z, open: 0, go: false }));
    this.shareable = true; this.roams = true; this.thrust = 0; this.clock = g.o.timer ? T.evaClockS : 0; this.push = 0;
    for (const t of g.tasks) {
      const a = L.anchors[t.id]; if (!a) throw new Error(`no anchor for ${t.id} in ${L.id}`);
      Object.assign(t, { x: a.x, y: a.y, z: a.z, a, reach: (a.reach || 4) * (g.opts.assist ? 1.3 : 1), auto: ARRIVE.has(t.id) && !t.opt });
      t.work = a.gate !== undefined || (L.id === 'bomb' && t.id !== 'plate') || t.id === 'pull' ? T.evaWorkS : 0;
    }
  }
  get pad() { return { act: 'Use', alt: 'Rise', down: 'Sink', run: 'Boost', look: true, move: true }; }
  get hint() { return this.L.id === 'lock' ? 'Float down the corridor and hold Use to crank each lock.' : this.L.id === 'bomb' ? 'Hold Use at each fitting to work on it. Beat the light-speed clock.' : 'Drift on your jets. Rise and sink to change height.'; }
  canShare(t) { return !t.auto && !t.a.aim; }
  completed(t) { if (t.a.gate !== undefined) this.gates[t.a.gate].go = true; if (t.a.gate2 !== undefined) this.gates[t.a.gate2].go = true; }
  cue(fx) { if (fx === 'thrust') this.push = 5; }
  save() { const p = this.p; return { p: [p.x, p.y, p.z, p.yaw, p.pitch].map(v => Math.round(v * 100) / 100) }; }
  restore(s) {
    for (const q of this.gates) if (q.go) q.open = 1;
    if (!Array.isArray(s.p) || s.p.length !== 5 || !s.p.every(Number.isFinite)) return;
    [this.p.x, this.p.y, this.p.z, this.p.yaw, this.p.pitch] = s.p; collide(this.L, this.p, 0.5, true);
    this.cast.forEach((c, i) => Object.assign(c, { x: this.p.x + 3, y: this.p.y, z: this.p.z + 2 + i }));
  }
  idle(dt, inp) { super.idle(dt, inp); this.stepGates(dt); this.thrust = 0; this.near = null; }
  stepGates(dt) { for (const q of this.gates) if (q.go) q.open = Math.min(1, q.open + dt * 0.8); }
  step(dt, inp) {
    const L = this.L, p = this.p, g = this.g;
    this.look(inp); this.stepGates(dt);
    const f = fwd(p.yaw, p.pitch), r = [Math.cos(p.yaw), 0, -Math.sin(p.yaw)];
    const up = inp.up || (inp.alt ? 1 : 0);
    let ax = f[0] * inp.my + r[0] * inp.mx, ay = f[1] * inp.my + up, az = f[2] * inp.my + r[2] * inp.mx;
    const m = Math.hypot(ax, ay, az), boost = inp.run || g.boost > 0, max = (boost ? T.evaBoostMs : T.evaMaxMs) * (L.id === 'lock' ? 1.3 : 1);
    const acc = T.evaAccelMs2 * (boost ? 2 : 1.4);
    if (m > 0.05) { const k = acc * dt / Math.max(1, m); p.vx += ax * k; p.vy += ay * k; p.vz += az * k; if (this.thrust < 0.05) g.emit('jet'); }
    this.thrust = damp(this.thrust, m > 0.05 ? 1 : 0, 10, dt);
    if (this.push > 0) { this.push -= dt; p.vx += 1.5 * dt; }
    let sp = Math.hypot(p.vx, p.vy, p.vz);
    const drag = Math.exp(-(m > 0.05 ? 0.3 : T.evaDampPerS * 1.6) * dt);
    p.vx *= drag; p.vy *= drag; p.vz *= drag;
    if (sp > max) { const k = approach(sp, max, 10 * dt) / sp; p.vx *= k; p.vy *= k; p.vz *= k; }
    const ox = p.x, oy = p.y, oz = p.z;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (collide(L, p, 0.5, true)) { p.vx *= 0.8; p.vy *= 0.8; p.vz *= 0.8; }
    for (const q of this.gates) if (q.open < 0.7 && p.z < q.z + 2 && oz >= q.z + 1.9) { p.z = q.z + 2; p.vz = 0; }
    p.speed = Math.hypot(p.x - ox, p.y - oy, p.z - oz) / dt;
    for (const c of this.cast) {
      const tx = p.x + r[0] * 3.5 + f[0] * 2, ty = p.y - 0.6, tz = p.z + r[2] * 3.5 + f[2] * 2;
      c.x = damp(c.x, tx, 1.2, dt); c.y = damp(c.y, Math.max(L.bounds.y0 ?? -1e9, ty), 1.2, dt); c.z = damp(c.z, tz, 1.2, dt);
      c.yaw = dampA(c.yaw, Math.atan2(p.x - c.x, p.z - c.z), 2, dt);
    }
    if (g.o.timer) {
      this.clock = Math.max(0, this.clock - dt / g.ease);
      this.meters = [{ id: 'clock', label: 'Reply from Mercury', v: this.clock / T.evaClockS, text: `${Math.floor(this.clock * 5 / 60)}:${String(Math.floor(this.clock * 5) % 60).padStart(2, '0')}` }];
    }
    let best = null, bs = 1e9;
    for (const t of g.tasks) {
      if (!g.open(t)) continue;
      const d = Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z);
      if (d > t.reach) { t.k = Math.max(0, t.k - dt); continue; }
      if (t.auto) { g.complete(t); return; }
      const off = offAxis(p, t);
      if (t.a.aim) { if (off < 0.22) { t.k += dt / T.scanHoldS; best = t; if (t.k >= 1) { g.complete(t); return; } } else t.k = Math.max(0, t.k - dt); continue; }
      if (d + off < bs) { bs = d + off; best = t; }
    }
    this.near = best;
    if (best && !best.a.aim) {
      if (best.work) {
        if (inp.act) { if (best.k === 0) g.emit('work', { id: best.id }); best.k += dt / best.work * g.ease; if (best.k >= 1) g.complete(best, { perfect: g.o.timer ? this.clock > 20 : false }); }
        else best.k = Math.max(0, best.k - dt * 0.5);
      } else if (g.takeBuf()) g.complete(best);
    }
  }
  bot(dt, B) {
    const t = this.g.next; if (!t) return {};
    const p = this.p, d = Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z);
    // go over the top of the missile rather than through it
    const over = this.L.id === 'bomb' && Math.sign(t.x) !== Math.sign(p.x) && Math.abs(p.x) > 1 && p.y < 4;
    const e = turnToward(p, over ? { x: p.x, y: 6, z: p.z } : t, 3 * dt);
    if (t.a.aim) return {};
    if (d < t.reach * 0.7) return t.work ? { act: true } : { actP: true, act: true };
    if (B.stuck > 2) { B.stuck = 0; B.hops++; const k = (t.reach * 0.6) / d; p.x = t.x + (p.x - t.x) * k; p.y = t.y + (p.y - t.y) * k; p.z = t.z + (p.z - t.z) * k; }
    return { my: e < 0.6 ? 1 : 0, run: d > 20 };
  }
}
