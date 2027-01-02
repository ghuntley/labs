// Piloting: the probe Sita, Endeavour, and Rodrigo's scooter.
import { Mode, yawTo, pitchTo, fwd, turnToward } from './base.js';
import { T } from '../tuning.js';
import { POLE } from '../levels.js';
import { clamp, damp, approach, wrap, lerp, noise1 } from '../util.js';

// Courses in the scene frame of each set. `scale` multiplies speeds and distances.
const COURSES = {
  flyby: { craft: 'sita', s: 1, start: [0, 0, 0], rail: 2600, gates: { pods: [0, 0, -250, 'use'], first: [60, 30, -650], hull: [-40, 60, -1050], stain: [50, -20, -1450], cap: [-60, 20, -1850], mass: [0, -30, -2250] } },
  approach: { craft: 'endeavour', s: 4, k: 0.45, start: [0, 0, 0], gates: { range: [0, 0, -5000] }, via: [[500, 200, -1500], [-300, -100, -3200]] },
  scooter: { craft: 'scooter', s: 0.5, start: [0, 0, 0], gates: { rim: [0, 60, -300], flip: [0, 80, -800, 'use'], arrive: [0, 80, -1300, 'stop'] }, via: [[30, 70, -550], [-20, 80, -1050]] },
};

export class Ship extends Mode {
  constructor(g) {
    super(g); this.seq = true;
    const C = this.C = COURSES[this.kind];
    Object.assign(this.p, { vx: 0, vy: 0, vz: 0, v: 0, roll: 0 });
    this.thr = 0; this.t = 0; this.craft = C?.craft || (this.kind === 'push' ? 'scooter' : 'endeavour');
    if (C) {
      [this.p.x, this.p.y, this.p.z] = C.start; this.s = C.s;
      for (const t of g.tasks) { const [x, y, z, act] = C.gates[t.id]; Object.assign(t, { x, y, z, act: act || 'pass', r: 70 * C.s * (g.opts.assist ? 1.4 : 1) }); }
      this.via = (C.via || []).map(([x, y, z]) => ({ x, y, z, got: false }));
      this.d0 = Math.abs(g.tasks.at(-1).z);
    } else if (this.kind === 'dock') {
      this.goal = { x: POLE.ship[0], y: POLE.ship[1], z: POLE.ship[2] };
      Object.assign(this.p, { x: this.goal.x + 70, y: 190, z: this.goal.z + 50, vy: -6 });
      Object.assign(g.tasks[0], this.goal);
    } else if (this.kind === 'umbra') { this.ox = 0.8; this.oy = 0.5; this.vx = 0; this.vy = 0; }
    else { this.ox = 0.6; this.oy = -0.5; this.vx = 0; this.vy = 0; this.burn = 0; }
  }
  get pad() {
    if (this.kind === 'dock') return { act: 'Descend', alt: 'Lift', move: true };
    if (this.kind === 'umbra') return { move: true };
    if (this.C?.rail) return { act: this.near ? 'Act' : null, move: true };
    if (this.kind === 'push' || this.kind === 'burn') return { act: 'Burn', move: true };
    return { act: this.near ? 'Act' : 'Thrust', alt: 'Brake', run: 'Boost', move: true };
  }
  get hint() { return { flyby: 'Steer Sita through each imaging window as Rama rushes past.', approach: 'Close on the north pole of Rama.', dock: 'Drift over the landing mark and descend gently. Touch down slowly.', scooter: 'Race to the missile. Flip at the halfway mark and brake on arrival.', push: 'Line the bumpers up with the centre of mass and hold the burn.', umbra: 'Keep Endeavour inside Rama\'s shadow.', burn: 'Hold the burn vector steady while the last propellant goes.' }[this.kind]; }

  step(dt, inp) {
    this.t += dt;
    if (this.C) this.course(dt, inp); else if (this.kind === 'dock') this.dock(dt, inp); else this.hold(dt, inp);
  }
  idle(dt) { this.t += dt; if (this.C?.rail) this.p.z -= this.p.v * dt; else if (this.C) { this.p.v = damp(this.p.v, 0, 2, dt); this.thr = 0; } this.thr = damp(this.thr, 0, 4, dt); }

  course(dt, inp) {
    const g = this.g, p = this.p, C = this.C, s = this.s, t = g.next; if (!t) return;
    const d = Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z);
    this.near = null; this.prompt = '';
    if (C.rail) {
      // on rails: strafe inside a window
      p.v = damp(p.v, t.act === 'use' && p.z < t.z + 100 ? 20 : 90 * g.pace, 1.5, dt);
      p.vx = damp(p.vx, inp.mx * 110, 5, dt); p.vy = damp(p.vy, inp.my * 110, 5, dt);
      p.x = clamp(p.x + p.vx * dt, -160, 160); p.y = clamp(p.y + p.vy * dt, -120, 120); p.z -= p.v * dt;
      p.roll = damp(p.roll, -inp.mx * 0.4, 5, dt); this.thr = 0.6;
      this.u = clamp(-p.z / C.rail, 0, 1);
      if (t.act === 'use') { this.near = t; this.prompt = t.label; if (g.takeBuf() || p.z < t.z - 150) g.complete(t); return; }
      if (p.z <= t.z) { const off = Math.hypot(t.x - p.x, t.y - p.y); if (off > t.r) g.emit('warn', { text: 'Off-axis exposure' }); g.complete(t, { perfect: off < t.r * 0.5 }); }
      return;
    }
    const turn = clamp(inp.mx + inp.lx * 20, -1, 1), climb = clamp(inp.my + inp.ly * 20, -1, 1);
    p.yaw = wrap(p.yaw - turn * T.shipTurnRadS * dt); p.pitch = clamp(p.pitch + climb * T.shipTurnRadS * 0.8 * dt, -1.2, 1.2);
    p.roll = damp(p.roll, -turn * 0.35, 3, dt);
    const fast = inp.run || inp.act && !this.wasNear || g.boost > 0, top = inp.alt ? 0 : T.shipMaxMs * s * (C.k || 1) * (fast ? 1.4 : 0.8 * g.pace);
    p.v = approach(p.v, top, T.shipAccel * s * (C.k || 1) * (inp.alt ? 4 : 2) * dt);
    this.thr = damp(this.thr, inp.alt ? 0 : fast ? 1 : 0.5, 4, dt);
    const f = fwd(p.yaw, p.pitch); p.x += f[0] * p.v * dt; p.y += f[1] * p.v * dt; p.z += f[2] * p.v * dt;
    this.flipped = this.kind === 'scooter' && g.task('flip').done;
    for (const b of this.via) if (!b.got && Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) < t.r) { b.got = true; g.stats.perfect++; g.add(T.ptsPerfect, 'On course'); g.emit('gate'); }
    this.meters = [{ id: 'd', label: 'Range', v: clamp(1 - d / this.d0, 0, 1), text: this.kind === 'scooter' ? `${(Math.max(0, -1300 - p.z) * -1 / 1300 * 50).toFixed(1)} km` : `${(1 + Math.max(0, d) / 1000 * 4).toFixed(1)} km` }];
    if (d < t.r * (t.act === 'pass' ? 1.5 : 2)) {
      if (t.act === 'pass') g.complete(t);
      else if (t.act === 'use') { this.near = t; this.prompt = t.label; if (g.takeBuf()) g.complete(t); }
      else { this.near = t; this.prompt = 'Brake and match velocity'; if (inp.alt || inp.act) { p.v = damp(p.v, 0, 4, dt); t.k += dt; if (t.k >= 1) g.complete(t); } }
    }
    this.wasNear = !!this.near;
  }
  save() { return this.C ? {} : null; }
  restore() {
    const last = this.g.tasks.filter(t => t.done).at(-1); if (!last) return;
    Object.assign(this.p, { x: last.x, y: last.y, z: last.z - 1 });
    for (const b of this.via) if (b.z > this.p.z) b.got = true;
    this.flipped = this.kind === 'scooter' && this.g.task('flip').done;
  }
  progress() {
    if (this.C) return clamp(-this.p.z / this.d0, 0, 1);
    if (this.kind === 'dock') return clamp(1 - (this.p.y - this.goal.y) / 170, 0, 1);
    const n = this.g.tasks.filter(t => t.done).length; return clamp((n + (this.g.next?.k || 0)) / this.g.tasks.length, 0, 1);
  }
  dock(dt, inp) {
    const g = this.g, p = this.p, G = this.goal;
    const lift = (inp.alt || inp.up > 0 ? 1 : 0) - (inp.act || inp.up < 0 ? 1 : 0);
    p.vx = damp(p.vx, inp.mx * 22, 1.5, dt); p.vz = damp(p.vz, -inp.my * 22, 1.5, dt);
    // gentle automatic descent unless commanded
    p.vy = damp(p.vy, lift > 0 ? 8 : lift < 0 ? -14 : -3, 1.5, dt);
    this.thr = damp(this.thr, lift > 0 ? 1 : Math.hypot(inp.mx, inp.my) > 0.1 ? 0.4 : 0.1, 6, dt);
    p.x += p.vx * dt; p.y = Math.min(260, p.y + p.vy * dt); p.z += p.vz * dt;
    const off = Math.hypot(p.x - G.x, p.z - G.z), alt = p.y - G.y, rad = T.dockRadiusM * g.ease;
    this.meters = [{ id: 'h', label: 'Altitude', v: clamp(alt / 170, 0, 1), text: `${Math.max(0, Math.round(alt))} m` }, { id: 'v', label: 'Descent', v: clamp(-p.vy / 14, 0, 1), text: `${Math.max(0, -p.vy).toFixed(1)} m/s`, warn: -p.vy > T.dockSafeMs * g.ease }, { id: 'o', label: 'Offset', v: clamp(off / 100, 0, 1), text: `${Math.round(off)} m`, warn: off > rad }];
    this.warn = alt < 40 && off > rad ? 'Not over the landing mark' : alt < 40 && -p.vy > T.dockSafeMs * g.ease ? 'Too fast. Ease off.' : '';
    if (alt < 30 && off > rad) { p.y = G.y + 30; p.vy = Math.max(0, p.vy); }
    if (alt <= 0) {
      if (-p.vy > T.dockSafeMs * 1.5 * g.ease) { g.fail('Hard landing. Come down more gently.'); return; }
      p.y = G.y; p.vx = p.vy = p.vz = 0; this.warn = ''; g.complete(g.tasks[0], { perfect: off < rad * 0.5 });
    }
  }
  hold(dt, inp) {
    const g = this.g, t = g.next; if (!t) return;
    const tol = 0.3 * g.ease;
    if (this.kind === 'push' && t.id === 'check') { this.thr = 0; this.near = t; this.prompt = t.label; if (g.takeBuf()) g.complete(t); return; }
    const drift = (this.kind === 'umbra' ? 0.9 : 0.6) / g.ease;
    this.vx = damp(this.vx, inp.mx * 1.3 + noise1(this.t * 0.4, 1) * drift + (this.kind === 'umbra' ? 0.15 : 0), 3, dt);
    this.vy = damp(this.vy, inp.my * 1.3 + noise1(this.t * 0.4, 5) * drift, 3, dt);
    this.ox = clamp(this.ox + this.vx * dt, -1.2, 1.2); this.oy = clamp(this.oy + this.vy * dt, -1.2, 1.2);
    const off = Math.hypot(this.ox, this.oy); this.inside = off < tol; this.tol = tol;
    if (this.kind === 'umbra') {
      this.thr = damp(this.thr, Math.hypot(inp.mx, inp.my), 5, dt);
      if (this.inside) t.k += dt / 6;
      this.heat = clamp((this.heat || 0) + (off > 0.9 ? dt * 0.15 / g.ease : -dt * 0.1), 0, 1);
      this.warn = off > 0.9 ? 'Hull heating. Get back into the shadow!' : '';
      if (this.heat >= 1) { g.fail('Endeavour drifted out of the shadow and overheated.'); return; }
      this.meters = [{ id: 'heat', label: 'Hull heat', v: this.heat, warn: this.heat > 0.5 }, { id: 'k', label: 'Settled', v: t.k }];
    } else {
      const on = inp.act || inp.run;
      this.thr = damp(this.thr, on ? 1 : 0, 6, dt);
      this.prompt = this.inside ? (on ? '' : 'Hold to burn') : 'Centre the burn vector';
      if (on && !this.burning) g.emit('burn'); this.burning = on;
      if (on && this.inside) t.k += dt / 6;
      this.meters = [{ id: 'k', label: this.kind === 'push' ? 'Deflection' : 'Delta-v', v: t.k }];
    }
    if (t.k >= 1) { this.warn = ''; this.prompt = ''; g.complete(t); }
  }
  bot(dt) {
    const t = this.g.next, p = this.p; if (!t) return {};
    if (this.kind === 'dock') { const ex = this.goal.x - p.x, ez = this.goal.z - p.z, off = Math.hypot(ex, ez), alt = p.y - this.goal.y; return { mx: clamp(ex * 0.05, -1, 1), my: clamp(-ez * 0.05, -1, 1), act: alt > 45 && off < 20, alt: off > 20 && alt < 60 }; }
    if (!this.C) return { mx: clamp(-this.ox * 4, -1, 1), my: clamp(-this.oy * 4, -1, 1), act: this.inside && this.kind !== 'umbra', actP: !!this.near };
    if (this.C.rail) return { mx: clamp((t.x - p.x) * 0.05, -1, 1), my: clamp((t.y - p.y) * 0.05, -1, 1), actP: !!this.near };
    if (this.near) return t.act === 'use' ? { actP: true } : { alt: true };
    const b = this.via.find(b => !b.got && b.z < p.z) || t;
    const ey = wrap(yawTo(b.x - p.x, b.z - p.z) - p.yaw), ep = pitchTo(b.x - p.x, b.y - p.y, b.z - p.z) - p.pitch;
    return { mx: clamp(-ey * 3, -1, 1), my: clamp(ep * 3, -1, 1), run: true };
  }
}

// Five hundred metres off the southern cliff.
export class Fall extends Mode {
  constructor(g) { super(g); this.seq = true; Object.assign(this.p, { x: 0, y: 0, z: -3, vy: 0, vz: 0 }); this.stage = 'edge'; this.tilt = 0; this.tv = 0; this.t = 0; this.chute = false; this.clean = true; this.depth = 0; }
  get pad() { return { act: this.stage === 'swim' ? 'Swim' : 'Act', move: true }; }
  get hint() { return 'Jump, spread the shirt, keep upright against the drift, and lock your feet before the water.'; }
  progress() { return this.stage === 'edge' ? 0 : this.stage === 'swim' ? 0.85 + 0.15 * (1 - this.depth / 8) : clamp(-this.p.y / 500, 0, 1) * 0.85; }
  step(dt, inp) {
    const g = this.g, p = this.p, t = g.next; if (!t) return;
    this.t += dt; this.prompt = ''; this.near = null; this.warn = '';
    if (this.stage === 'edge') {
      this.near = t; this.prompt = t.label;
      if (inp.my > 0.3 || inp.act) p.z += 6 * dt;
      if (p.z > 0 || g.takeBuf()) { p.z = Math.max(p.z, 0.5); this.stage = 'air'; p.vy = 3; p.vz = 6; g.emit('jump'); g.complete(t); }
      return;
    }
    if (this.stage === 'air') {
      const term = T.fallTerminalMs * (this.chute ? 0.92 : 1) * 1.15;
      p.vy = Math.max(-term, p.vy - 5.3 * 1.6 * dt); p.vz = damp(p.vz, 1.5, 0.5, dt);
      p.y += p.vy * dt; p.z += p.vz * dt;
      const alt = 500 + p.y;
      // Coriolis drift and tumble
      p.x -= 0.026 * -p.vy * dt * 2;
      // positive tilt leans toward +x, which is screen left from the chase camera
      this.tv = damp(this.tv, (noise1(this.t * 0.6, 4) * 1.6 + 0.5) * T.fallDrift / g.ease - inp.mx * T.fallAlignRate * 1.5, 4, dt);
      p.x -= inp.mx * T.fallSteer * 0.5 * dt;
      this.tilt = clamp(this.tilt + this.tv * dt, -1.3, 1.3);
      if (Math.abs(this.tilt) > 0.7) { this.warn = 'Tumbling! Straighten up.'; this.clean = false; }
      this.meters = [{ id: 'h', label: 'Height', v: alt / 500, text: `${Math.round(alt)} m` }, { id: 'v', label: 'Speed', v: -p.vy / term, text: `${Math.round(Math.max(0, -p.vy) * 3.6 / 1.15)} km/h` }, { id: 'tilt', label: 'Balance', v: 1 - Math.abs(this.tilt) / 1.3, warn: Math.abs(this.tilt) > 0.7 }];
      if (t.id === 'chute') { this.near = t; this.prompt = t.label; if (g.takeBuf() || alt < 380) { this.chute = true; g.complete(t); } }
      else if (t.id === 'entry' && alt < 160) { this.near = t; this.prompt = t.label; if (!this.locked && g.takeBuf()) { this.chute = false; this.locked = true; this.lockedAt = alt; g.emit('lock'); t.k = 0.99; } }
      if (this.locked) { this.near = null; this.prompt = ''; this.tilt = damp(this.tilt, 0, 3, dt); }
      if (alt <= 0) {
        if (!this.locked && Math.abs(this.tilt) > 0.8 / g.ease) { g.fail('Hit the water sideways. Straighten up and lock your feet.'); return; }
        this.stage = 'swim'; this.depth = 8; this.chute = false; p.y = -500; this.meters = []; this.warn = '';
        g.complete(t, { perfect: this.locked && this.clean });
      }
      return;
    }
    this.near = t; this.prompt = t.label;
    const go = inp.act || inp.my > 0.3;
    this.depth = Math.max(0, this.depth - (go ? T.swimMs : 0.5) * dt); t.k = 1 - this.depth / 8;
    if (this.depth <= 0) { this.prompt = ''; g.complete(t); }
  }
  bot() {
    if (this.stage === 'edge') return { my: 1 };
    if (this.stage === 'swim') return { act: true };
    return { mx: clamp(this.tilt * 4 + this.tv, -1, 1), actP: !!this.near && (this.near.id === 'chute' ? this.p.y < -20 : this.p.y < -420) };
  }
}
