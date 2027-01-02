// An autopilot that plays any scene. Used by tests, ?autoplay and trailer capture.
import { NO_INPUT } from './sim.js';
import { clamp, rng } from './util.js';

export class Bot {
  constructor(g, o = {}) { this.g = g; this.o = { talkS: 0.3, gap: 0.4, ...o }; this.R = rng(o.seed || 5); this.cd = 0; this.route = null; this.re = 0; this.flip = false; }
  toward(I, x, z, dt) {
    const g = this.g, p = g.p; this.re -= dt;
    if (!this.route || this.re <= 0 || Math.hypot(this.tx - x, this.tz - z) > 1) { this.route = g.L.path(p.x, p.z, x, z); this.tx = x; this.tz = z; this.re = 1.5; }
    while (this.route.length > 1 && Math.hypot(this.route[0].x - p.x, this.route[0].z - p.z) < 0.35 * g.L.scale) this.route.shift();
    const w = this.route[0]; let dx = w.x - p.x, dz = w.z - p.z;
    if (Math.hypot(dx, dz) < 0.3 * g.L.scale) { dx = x - p.x; dz = z - p.z; }
    I.yaw = Math.atan2(dx, dz); I.mz = 1; I.run = true;
    return I;
  }
  think(dt) {
    const g = this.g, I = { ...NO_INPUT, yaw: g.yaw };
    this.cd -= dt;
    if (g.failed) return I;
    if (g.line) { if (g.line.t > this.o.talkS) g.advance(true); return I; }
    if (g.intro && this.o.talkS < 1) g.advance(true);
    const B = g.beat; if (!B) return I;
    if (B !== this.B) { this.B = B; this.cd = this.o.gap; this.route = null; }
    const ready = this.cd <= 0, tap = () => { this.cd = this.o.gap; I.actP = I.act = true; };
    switch (B.k) {
      case 'use': case 'find': {
        const open = B.targets.filter(t => !t.done); if (!open.length) break;
        const t = open.slice().sort((a, b) => g.dist(a) - g.dist(b))[0];
        if (t.f === 'hide' && g.dose < 1) { I.altP = true; break; }
        if (B.seated) { if (ready) { this.cd = this.o.gap; g.touch(t); } break; }
        if (B.near && ready) { tap(); break; }
        if (!B.near) this.toward(I, t.x, t.z, dt);
        if (B.b.keep && g.notes > 0 && g.facts.some(f => !f.kept && !f.lost && f.life < 10)) g.jot();
        break;
      }
      case 'go': case 'flee': case 'swim': case 'sneak': case 'follow': case 'loop': {
        const t = B.k === 'loop' ? (B.laps >= 2 ? B.side : B.end) : B.targets[0];
        if (B.k === 'sneak' && B.st !== 'calm') break;
        this.toward(I, t.x, t.z, dt);
        if (B.glare && B.glare.st !== 'calm') I.alt = true;
        if (B.k === 'swim' && ready) tap();
        break;
      }
      case 'choice': if (ready && B.t > 0.4) { this.cd = this.o.gap; const o = this.o.pick === undefined ? B.opts[0] : B.opts[Math.floor(this.R() * B.opts.length)]; g.choose(o.i); } break;
      case 'deduce': if (ready && B.t > 0.4) { this.cd = this.o.gap; g.choose(B.opts.find(o => !o.it.bad).i); } break;
      case 'note': if (ready && B.t > 0.4) { this.cd = this.o.gap; g.choose(0); } break;
      case 'feed': if (ready && B.t > 0.4) { this.cd = this.o.gap; g.choose(B.opts.find(o => o.good).i); } break;
      case 'code': if (ready) { this.cd = this.o.gap * 0.5; g.choose(+B.code[B.typed.length]); } break;
      case 'dose': case 'forget': case 'eyes': I.act = true; I.actP = B.t < 0.05; break;
      case 'act': if (ready && B.ready <= 0) tap(); break;
      case 'hold': I.mx = clamp(-B.x * 6 - B.v, -1, 1); break;
      case 'recall': case 'shoot': case 'link': {
        const m = B.want || B.motes.find(m => !m.done && B.t >= m.born);
        if (m) { I.aim = { x: m.x, y: m.y }; if (ready && B.over) tap(); }
        break;
      }
      case 'sketch': {
        const m = B.motes.find(m => !m.done); if (!m) break;
        I.aim = { x: m.x, y: m.y };
        if (B.strain > 0.85) this.rest = true; else if (B.strain < 0.2) this.rest = false;
        I.act = !this.rest; break;
      }
      case 'fight': {
        const f = B.foe; if (B.over) break;
        if (f.st === 'wind' && f.t < 0.25) { I.altP = true; break; }
        if (g.dist(f) > 2) this.toward(I, f.x, f.z, dt); else if (ready) tap();
        break;
      }
      case 'ride': I.mx = clamp(-B.tilt * 4 - B.v * 2, -1, 1); break;
      case 'drive': {
        const ahead = B.obs.filter(o => o.s > B.s - 4 && o.s < B.s + 60), keep = this.lane ?? B.x;
        const cost = x => ahead.reduce((s, o) => s + Math.max(0, 3 - Math.abs(o.x - x)) * 10 * (2 - (o.s - B.s) / 40) + (o.s - B.s < 25 && (o.x - B.x) * (o.x - x) < 0 ? 40 : 0), 0) + Math.abs(x - B.x) * 0.3 + (x === keep ? 0 : 0.5);
        this.lane = [-5, -2.5, 0, 2.5, 5].sort((a, b) => cost(a) - cost(b))[0];
        I.mx = clamp((this.lane - B.x) * 0.8, -1, 1); break;
      }
      case 'fly': { const o = B.orbs.find(o => !o.done); if (o) { I.mx = clamp((o.x - B.x) * 0.3, -1, 1); I.mz = clamp((o.y - B.y) * 0.3, -1, 1); } break; }
      case 'rhythm': { const n = B.notes.find(n => !n.st); if (n && n.t <= B.clock + dt) I.lanes = [n.lane]; break; }
    }
    return I;
  }
}
