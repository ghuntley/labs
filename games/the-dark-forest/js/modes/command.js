// Scattering the fleet: a command ring that drives nearby warships apart while the droplet hunts clusters.
import { Mode } from './base.js';
import { T } from '../tuning.js';
import { clamp, damp, lerp } from '../util.js';

export const FIELD = { w: 420, h: 240 };

export class Command extends Mode {
  constructor(g) {
    super(g);
    this.seq = true; this.cd = 0; this.saved = 0; this.lost = 0; this.phaseT = 0; this.pushing = false; this.R = T.cmdRadiusM * (g.opts.assist ? 1.3 : 1);
    this.ships = [];
    for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) this.ships.push({ x: (i - 5.5) * 52, y: g.R.range(-6, 6), z: (j - 2.5) * 52, vx: 0, vz: 0, m: 1 + (i + j) % 3, yaw: Math.PI, burst: 0, alive: true, out: false, seed: g.R() * 9, lit: 0.2 });
    this.drop = { x: -600, y: 0, z: -130, tgt: null, wait: 3, v: 230 };
    this.p.x = -150;
    this.lanes = [-200, 200];
  }
  get pad() { return { act: 'Disperse', alt: 'Full burn', move: true, look: false, point: true }; }
  get hint() { return 'Move the ring over crowded ships and hold to drive them apart. Full burn throws them clear.'; }
  get live() { return this.ships.filter(s => s.alive && !s.out); }
  aid() { this.cd = 0; }
  completed() { this.phaseT = 0; this.base = this.saved; }
  idle(dt) { this.pushing = false; this.warn = ''; this.prompt = ''; this.drift(dt); }
  drift(dt) {
    for (const s of this.ships) {
      if (!s.alive) continue;
      s.x += s.vx * dt; s.z += s.vz * dt; s.burst -= dt;
      const k = Math.exp(-(s.burst > 0 ? 0.3 : 0.8) * dt); s.vx *= k; s.vz *= k;
      const v = Math.hypot(s.vx, s.vz); s.lit = damp(s.lit, clamp(v / 30, 0.15, 1), 4, dt);
      if (v > 3) { const a = Math.atan2(s.vx, s.vz); s.yaw += Math.atan2(Math.sin(a - s.yaw), Math.cos(a - s.yaw)) * Math.min(1, dt * 2); }
    }
  }
  crowd(s, L) { let n = 0; for (const o of L) if (o !== s && Math.abs(o.x - s.x) < 80 && Math.abs(o.z - s.z) < 80) n++; return n; }
  step(dt, inp) {
    const g = this.g, p = this.p, t = g.next; if (!t) return;
    this.phaseT += dt; this.cd = Math.max(0, this.cd - dt); this.warn = ''; this.prompt = '';
    if (inp.wx !== undefined && inp.wx !== null && inp.drag) { p.x = damp(p.x, inp.wx, 18, dt); p.z = damp(p.z, inp.wz, 18, dt); }
    else { p.x += inp.mx * T.cmdCursorMs * 1.6 * dt; p.z -= inp.my * T.cmdCursorMs * 1.6 * dt; }
    p.x = clamp(p.x, -FIELD.w, FIELD.w); p.z = clamp(p.z, -FIELD.h, FIELD.h);
    const push = inp.act || inp.drag, burn = inp.altP && this.cd <= 0;
    if (push && !this.pushing) g.emit('order');
    this.pushing = push;
    if (burn) { this.cd = T.cmdCooldownS / g.ease; g.emit('burn', { x: p.x, y: 0, z: p.z }); } else if (inp.altP) g.emit('deny');
    const L = this.live, ph = t.i;
    for (const s of L) {
      let dx = s.x - p.x, dz = s.z - p.z; const d = Math.hypot(dx, dz);
      if (d > this.R * (burn ? 1.4 : 1)) continue;
      if (d < 1) { dx = Math.cos(s.seed); dz = Math.sin(s.seed); } else { dx /= d; dz /= d; }
      // each order has its own lean: outward from the left wing, away from the lanes, toward the rim
      let ox = dx, oz = dz;
      if (ph === 0) { ox -= 0.8; }
      else if (ph === 1) { const lane = this.lanes.reduce((a, b) => (Math.abs(b - s.x) < Math.abs(a - s.x) ? b : a)); ox = Math.sign(s.x - lane || 1) * 1.2; oz = dz * 0.4; }
      else { const r = Math.hypot(s.x, s.z * 1.6) || 1; ox = dx * 0.4 + s.x / r; oz = dz * 0.4 + s.z * 1.6 / r; }
      const n = Math.hypot(ox, oz) || 1; ox /= n; oz /= n;
      if (push) { const v = T.cmdShipMs * 1.8 * (g.boost > 0 ? 1.5 : 1); s.vx = damp(s.vx, ox * v, 3, dt); s.vz = damp(s.vz, oz * v, 3, dt); }
      if (burn) { s.vx = ox * T.cmdBurstMs; s.vz = oz * T.cmdBurstMs; s.burst = T.cmdBurstS; }
    }
    // ships keep a little room from one another
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d < 26 && d > 0.01) { const k = (26 - d) * 2 * dt; a.vx -= dx / d * k * 5; a.vz -= dz / d * k * 5; b.vx += dx / d * k * 5; b.vz += dz / d * k * 5; }
    }
    this.drift(dt);
    for (const s of L) if (Math.abs(s.x) > FIELD.w - 20 || Math.abs(s.z) > FIELD.h - 10) { s.out = true; this.saved++; s.vx *= 2; s.vz *= 2; s.burst = 6; g.add(T.ptsGate, 'Warship clear'); g.emit('gate', { n: this.saved, x: s.x, y: 0, z: s.z }); }

    // the droplet goes for the densest cluster
    const D = this.drop;
    if (D.wait > 0) D.wait -= dt;
    else {
      if (!D.tgt || !D.tgt.alive || D.tgt.out) { let best = null, bn = -1; for (const s of L) { if (s.out) continue; const n = this.crowd(s, L) + g.R() * 2 - Math.hypot(s.x - D.x, s.z - D.z) / 200; if (n > bn) { bn = n; best = s; } } D.tgt = best; }
      if (D.tgt) {
        const dx = D.tgt.x - D.x, dz = D.tgt.z - D.z, d = Math.hypot(dx, dz), st = D.v * (1 + ph * 0.35) * dt;
        if (st >= d) { const s = D.tgt; D.x = s.x; D.z = s.z; s.alive = false; this.lost++; g.emit('boom', { x: s.x, y: 0, z: s.z, s: 30, big: true }); D.tgt = null; D.wait = (1.5 - ph * 0.3) * g.ease; }
        else { D.x += dx / d * st; D.z += dz / d * st; }
      }
    }

    // progress for each order
    let k;
    if (ph === 0) { const W = L.filter(s => s.x < 0); const spread = W.filter(s => this.crowd(s, L) <= 1).length; k = W.length ? (spread + this.saved * 1.5) / Math.max(4, (W.length + this.saved) * 0.6) : 1; }
    else if (ph === 1) { const inLane = L.filter(s => this.lanes.some(l => Math.abs(l - s.x) < 45)).length; this.lane0 = Math.max(this.lane0 || 4, inLane); k = 1 - inLane / this.lane0; if (inLane) this.prompt = `${inLane} ship${inLane > 1 ? 's' : ''} still in the lanes`; }
    else { k = (this.saved - (this.base || 0)) / Math.max(3, Math.min(14, L.length * 0.5 + (this.saved - (this.base || 0)) * 0.5)); }
    // the battle moves on regardless
    k = Math.max(k, (this.phaseT - T.cmdPhaseS) / T.cmdPhaseS);
    t.k = Math.max(t.k * 0.999, clamp(k, 0, 1));
    if (t.k >= 0.999 && this.phaseT > 4) { g.complete(t, { perfect: this.phaseT < T.cmdPhaseS }); }
    else if (!L.length) g.complete(t);
    this.meters = [{ id: 'n', label: 'Escaped', v: this.saved / 40, text: String(this.saved) }, { id: 'hp', label: 'Lost', v: this.lost / 40, text: String(this.lost), warn: true }, { id: 'salvo', label: 'Full burn', v: 1 - this.cd / T.cmdCooldownS, text: this.cd > 0 ? `${Math.ceil(this.cd)}s` : 'Ready' }];
  }
  marks() { const D = this.drop; return D.tgt ? [{ x: D.tgt.x, y: 10, z: D.tgt.z, c: 'red', shape: 'box', edge: false }] : []; }
  bot(dt, B) {
    const p = this.p, L = this.live, ph = this.g.next?.i ?? 0;
    B.pickT = (B.pickT || 0) - dt;
    if (B.pickT <= 0 || !B.goal?.alive || B.goal.out) {
      B.pickT = 2.5; let best = null, bn = -1e9;
      for (const s of L) {
        let n = this.crowd(s, L);
        if (ph === 0) n += s.x < 0 ? 10 : 0;
        if (ph === 1) n += this.lanes.some(l => Math.abs(l - s.x) < 45) ? 20 : 0;
        if (ph === 2) n = Math.max(Math.abs(s.x) / FIELD.w, Math.abs(s.z) / FIELD.h) * 10;
        if (n > bn) { bn = n; best = s; }
      }
      B.goal = best; if (best) { B.gx = best.x + (ph === 0 ? 30 : ph === 2 ? -best.x * 0.15 : 0); B.gz = best.z + (ph === 2 ? -best.z * 0.2 : 5); }
    }
    if (!B.goal) return {};
    const dx = B.gx - p.x, dz = B.gz - p.z, near = Math.hypot(dx, dz) < 50;
    return { mx: clamp(dx / 30, -1, 1), my: clamp(-dz / 30, -1, 1), act: near, altP: near && this.cd <= 0 };
  }
}
