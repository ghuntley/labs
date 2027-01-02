// The quieter set pieces: empathy tests, reflex tests, careful hands and flights.

import { T } from './tuning.js';
import { clamp, damp, sat, rng, wrap } from './util.js';

export const READS = { strong: 'Strong', weak: 'Weak', flat: 'Flat', late: 'Delayed', wild: 'Unreadable' };
// needle height over time for each kind of reading; t in seconds since the answer began
export function needle(kind, t, seed = 0) {
  const n = Math.sin(t * 9 + seed) * 0.02 + Math.sin(t * 23 + seed * 3) * 0.012;
  const bump = (at, h, w) => (t < at ? 0 : h * Math.min(1, (t - at) / 0.12) * Math.exp(-Math.max(0, t - at - 0.5) / w));
  let v = 0.08 + n;
  if (kind === 'strong') v += bump(0.15, 0.78, 2.2);
  else if (kind === 'weak') v += bump(0.2, 0.32, 1.6);
  else if (kind === 'late') v += bump(1.3, 0.75, 2.2);
  else if (kind === 'wild') v += 0.4 + 0.3 * Math.sin(t * 5.1) * Math.sin(t * 2.3 + 1) + 0.1 * Math.sin(t * 17);
  return sat(v);
}
export const VERDICTS = { android: 'Android', human: 'Human', unclear: 'Inconclusive' };
export function readOptions(kind) { return kind === 'wild' ? ['strong', 'flat', 'wild'] : kind === 'late' ? ['strong', 'late', 'flat'] : ['strong', 'weak', 'flat']; }

// Each task: update(dt, inp, ctx) and `done`. ctx: { near, facing, aimed }.
export function makeTask(step, seed = 1) {
  const r = rng(seed), n = step.n || 1;
  const base = { kind: step.kind, n, i: 0, t: 0, k: 0, done: false, hint: '', ev: [], at: step.at, mode: 'hold' };
  const finish = s => { s.done = true; s.ev.push('done'); };
  switch (step.kind) {
    case 'pulse': case 'jam': case 'mercy': case 'burn': case 'spare': {
      const H = { pulse: ['Hold to charge the Penfield wave', 1.4], jam: ['Press to fire the jammer', 0], mercy: ['Hold to fire', 1.3], burn: ['Hold to burn the book', 1.6], spare: ['Hold to lower your weapon', 1.8] }[step.kind];
      return Object.assign(base, { hint: H[0], need: H[1], mode: H[1] ? 'hold' : 'press', aim: step.kind === 'mercy' || step.kind === 'burn',
        update(dt, inp, c) {
          this.t += dt; if (this.done) return;
          this.ready = c.near && (!this.aim || c.facing);
          if (!this.ready) { this.k = Math.max(0, this.k - dt * 2); return; }
          if (!this.need) { if (inp.use || inp.fireP) finish(this); return; }
          if (inp.useHeld || inp.fire) { if (this.k === 0) this.ev.push('start'); this.k += dt / this.need; if (this.k >= 1) { this.k = 1; finish(this); } }
          else this.k = Math.max(0, this.k - dt * 1.5);
        } });
    }
    case 'boneli': return Object.assign(base, { mode: 'react', hint: 'Press the moment the light flashes', wait: 1.5, lit: false, lt: 0, times: [], note: '',
      update(dt, inp) {
        this.t += dt; if (this.done) return; const hit = inp.use || inp.fireP;
        if (!this.lit) { this.wait -= dt; if (hit) { this.note = 'Too soon. Wait for the light.'; this.wait = 1.2; this.ev.push('miss'); } else if (this.wait <= 0) { this.lit = true; this.lt = 0; this.note = ''; this.ev.push('flash'); } return; }
        this.lt += dt;
        if (hit || this.lt > T.boneliLimitSec) {
          this.times.push(hit ? this.lt : T.boneliLimitSec); this.note = hit ? `${Math.round(this.lt * 1000)} ms` : 'Missed'; this.lit = false; this.i++; this.k = this.i / n;
          this.ev.push(hit ? 'ok' : 'miss'); this.wait = r.range(T.boneliMinSec, T.boneliMaxSec); if (this.i >= n) finish(this);
        }
      } });
    case 'catch': return Object.assign(base, { mode: 'timing', hint: 'Press gently when the marker is inside the band', x: 0, dir: 1, c0: 0.5, note: '', cool: 0,
      update(dt, inp, c) {
        this.t += dt; this.cool -= dt; if (this.done) return; this.ready = c.near; if (!c.near) return;
        this.x += this.dir * dt * T.catchSpeed * (1 + this.i * 0.15); if (this.x > 1) { this.x = 1; this.dir = -1; } if (this.x < 0) { this.x = 0; this.dir = 1; }
        if ((inp.use || inp.fireP) && this.cool <= 0) {
          this.cool = 0.35;
          if (Math.abs(this.x - this.c0) < T.catchWindow / 2) { this.i++; this.k = this.i / n; this.c0 = r.range(0.25, 0.75); this.note = 'Easy now…'; this.ev.push('ok'); if (this.i >= n) finish(this); }
          else { this.note = 'Too sudden. Try again.'; this.ev.push('miss'); }
        }
      } });
    case 'scan': return Object.assign(base, { mode: 'scan', hint: 'Sweep your view until the signal peaks, and hold it there', sig: 0,
      update(dt, inp, c) {
        this.t += dt; if (this.done) return; this.ready = c.near;
        this.sig = c.near ? sat(1 - c.angle / 1.2) : 0;
        if (c.near && c.angle < T.scanConeDeg * Math.PI / 180) { this.k += dt / T.scanSec; if (this.k >= 1) { this.k = 1; finish(this); } } else this.k = Math.max(0, this.k - dt * 0.3);
      } });
  }
  throw new Error('unknown task ' + step.kind);
}

// ------------------------------------------------------------------ flight
export const ROUTES = {
  pickup: { gates: 9, seed: 3, car: 'truck', bend: 0.5 },
  custody: { gates: 8, seed: 5, car: 'patrol', ride: 1, bend: 0.4, rider: 'crams' },
  escape: { gates: 9, seed: 8, car: 'patrol', bend: 0.6, rider: 'resch' },
  home: { gates: 8, seed: 11, car: 'truck', bend: 0.6 },
  south: { gates: 10, seed: 14, car: 'hover', bend: 0.4, rider: 'rachael2' },
};
export class Flight {
  constructor(kind) {
    const R = this.R = ROUTES[kind] || ROUTES.pickup, r = rng(R.seed); this.kind = kind;
    this.x = 0; this.y = 90; this.z = 0; this.yaw = Math.PI; this.roll = 0; this.pitch = 0; this.speed = T.flyMps * 0.6; this.i = 0; this.t = 0; this.done = false; this.passed = 0; this.ev = []; this.hold = false;
    this.gates = []; let x = 0, y = 90, z = 0, a = Math.PI;
    for (let i = 0; i < R.gates; i++) {
      a = clamp(a + r.range(-R.bend, R.bend), Math.PI - 0.8, Math.PI + 0.8); y = clamp(y + r.range(-25, 25), 60, 140);
      x += Math.sin(a) * T.gateGapM; z += Math.cos(a) * T.gateGapM; this.gates.push({ x, y, z, yaw: a });
    }
  }
  get gate() { return this.gates[Math.min(this.i, this.gates.length - 1)]; }
  update(dt, inp, auto = false) {
    this.t += dt; const g = this.gate;
    const want = Math.atan2(g.x - this.x, g.z - this.z), err = wrap(want - this.yaw), dist = Math.hypot(g.x - this.x, g.z - this.z);
    let steer = -(inp.mx || 0), climb = inp.mz || 0;
    const idle = Math.abs(steer) < 0.1 && Math.abs(climb) < 0.1;
    this.idleT = idle ? (this.idleT || 0) + dt : 0;
    // the autopilot lends a hand, and takes over when riding or left alone
    const help = this.R.ride || auto || this.done ? 1 : this.idleT > 2.5 ? 0.8 : 0.25;
    const autoS = clamp(err * 2, -1, 1), autoC = clamp((g.y - this.y) / 15, -1, 1);
    if (this.R.ride || auto || this.done) { steer = autoS; climb = autoC; } else { steer = clamp(steer + autoS * help, -1, 1); climb = clamp(climb + autoC * help, -1, 1); }
    this.yaw += steer * T.flyTurnRadPerSec * dt; this.roll = damp(this.roll, -steer * 0.35, 4, dt); this.pitch = damp(this.pitch, climb * 0.12, 4, dt);
    this.y = clamp(this.y + climb * T.flyClimbMps * dt, T.flyMinM, T.flyMaxM);
    const top = (inp.sprint || inp.fire) && !this.R.ride ? T.flyBoostMps : T.flyMps;
    // pace the flight so that it lasts about as long as the conversation
    const pace = this.hold ? clamp(this.R.gates * T.gateGapM / Math.max(1, this.owed || 1), T.flyMps * 0.7, top) : top;
    this.speed = damp(this.speed, this.done ? T.flyMps * 0.6 : top > T.flyMps ? top : pace, 1.5, dt);
    this.x += Math.sin(this.yaw) * this.speed * dt; this.z += Math.cos(this.yaw) * this.speed * dt;
    if (this.done) { this.gates[this.gates.length - 1] = { x: this.x + Math.sin(this.yaw) * 300, y: 100, z: this.z + Math.cos(this.yaw) * 300, yaw: this.yaw }; return; }
    const d3 = Math.hypot(dist, g.y - this.y), ahead = (g.x - this.x) * Math.sin(g.yaw) + (g.z - this.z) * Math.cos(g.yaw);
    if (d3 < T.gateRadiusM || (ahead < 0 && dist < 200) || (this.gt = (this.gt || 0) + dt) > 16) {
      if (this.hold && this.i === this.gates.length - 1) { // circle on while the conversation finishes
        const a = g.yaw + 0.5; this.gates.push({ x: g.x + Math.sin(a) * T.gateGapM, y: g.y, z: g.z + Math.cos(a) * T.gateGapM, yaw: a, extra: 1 });
      }
      const ok = d3 < T.gateRadiusM * 1.3; if (ok) this.passed++; this.ev.push(ok ? 'gate' : 'skip'); this.i++; this.gt = 0;
      if (this.i >= this.gates.length) { this.done = true; this.ev.push('done'); }
    }
  }
}

// The highest roof under a straight lane from a to b, `pad` metres to either side.
export function roofUnder(towers, ax, az, bx, bz, pad = 6) {
  let top = 0; const dx = bx - ax, dz = bz - az;
  for (const t of towers) {
    if (t.top <= top) continue;
    let t0 = 0, t1 = 1;
    for (let i = 0; i < 2 && t0 <= t1; i++) {
      const o = i ? az : ax, d = i ? dz : dx, lo = (i ? t.z - t.d / 2 : t.x - t.w / 2) - pad, hi = (i ? t.z + t.d / 2 : t.x + t.w / 2) + pad;
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) t0 = 2; continue; }
      const u = (lo - o) / d, v = (hi - o) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    }
    if (t0 <= t1) top = t.top;
  }
  return top;
}

// A lane for passing traffic beside gate G, running LANE_M either way, that clears every roof beneath it.
// `towers` are { x, z, w, d, top }. Of several offsets the lowest clear one wins.
export const LANE_M = 400;
export function trafficLane(towers, G, off, y) {
  const fx = Math.sin(G.yaw), fz = Math.cos(G.yaw), side = Math.sign(off) || 1;
  let lane = null;
  for (const o of [off, off * 0.8, off * 1.25, side * 26, side * 40, side * 60, side * 120]) {
    const x = G.x + fz * o, z = G.z - fx * o, roof = roofUnder(towers, x - fx * LANE_M, z - fz * LANE_M, x + fx * LANE_M, z + fz * LANE_M), h = Math.max(y, roof + 8);
    if (!lane || h < lane.y - 1) lane = { x, y: h, z, fx, fz };
    if (h <= y) break;
  }
  return lane;
}
