// Bit, the programmable drone. Runs entirely in the browser.
import { T } from './tuning.js';
import { compile, run, COMMANDS, CodeError } from './lang.js';
import { inside } from './arena.js';

const TAU = Math.PI * 2;

export class Drone {
  constructor(game) {
    this.g = game;
    this.x = 0; this.z = 0; this.face = 0; // face in radians, sim convention
    this.energy = T.droneEnergyMax;
    this.prog = null; this.src = ''; this.vm = null; this.task = null; this.pending = null;
    this.gap = 0.8; this.line = 0; this.error = null; this.runs = 0; this.runHits = new Set();
    this.enabled = true; this.vars = null;
  }
  load(src) {
    const c = compile(src);
    if (!c.ok) return c;
    this.prog = c; this.src = src; this.error = null;
    this.restart(0.2);
    return c;
  }
  restart(gap = T.droneRunGapSec) { this.vm = null; this.task = null; this.pending = null; this.gap = gap; this.line = 0; this.vars = null; }
  place(x, z) { this.x = x; this.z = z; this.task = null; }

  sense(name, [r]) {
    const g = this.g;
    switch (name) {
      case 'enemies': return g.targets().filter(f => Math.hypot(f.x - this.x, f.z - this.z) <= r + f.r).length;
      case 'distance': { const f = this.nearest(); return f ? Math.round(Math.hypot(f.x - this.x, f.z - this.z) * 10) / 10 : 99; }
      case 'health': return Math.round(g.p.hp);
      case 'energy': return Math.round(this.energy);
      case 'relays': return g.hackables().length;
    }
    return 0;
  }
  nearest(fromX = this.x, fromZ = this.z, max = 18) {
    let best = null, bd = max;
    for (const f of this.g.targets()) { const d = Math.hypot(f.x - fromX, f.z - fromZ); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  credit(ids) {
    for (const id of ids) this.runHits.add(id);
    this.g.stat('runHits', this.runHits.size, true);
  }

  update(dt) {
    const g = this.g, p = g.p;
    this.energy = Math.min(T.droneEnergyMax, this.energy + T.droneRegen * (g.mods.droneRegen || 1) * (g.w.eureka > 0 ? 2 : 1) * dt);
    // leash: never get left far behind
    const far = Math.hypot(this.x - p.x, this.z - p.z);
    if (!this.vm && g.fighting()) this.flyTo(p.x - 1.3, p.z - 0.8, dt, 1.2);
    if (far > T.droneLeash * 1.6 && !this.task?.hack) { this.task = null; this.pending = null; this.anchor(); }
    if (!this.enabled || !this.prog || this.error || p.down || !g.fighting()) { if (this.prog && !g.fighting()) this.flyTo(p.x - 1.3, p.z - 0.8, dt, 1); return; }

    if (this.task) { if (this.task.step(dt)) return; this.task = null; }
    if (!this.vm) {
      if ((this.gap -= dt) > 0) return;
      if (!this.prog.ast.body.length) return;
      this.anchor();
      this.vm = run(this.prog.ast, (n, a) => this.sense(n, a));
      this.vars = this.vm.state.vars; this.runHits = new Set(); this.acted = 0; this.runs++;
      g.stat('runs', 1);
    }
    for (let i = 0; i < 40; i++) {
      let ins = this.pending;
      if (!ins) {
        let r;
        try { r = this.vm.next(); } catch (e) {
          if (!(e instanceof CodeError) && !(e instanceof RangeError)) throw e;
          this.error = { msg: e.message, line: e.line || this.vm.state.line };
          g.emitFx({ type: 'codeError', ...this.error });
          this.vm = null; return;
        }
        if (r.done) { this.restart(this.acted ? T.droneRunGapSec : 1.5); return; }
        ins = r.value;
        this.line = ins.line;
        if (ins.tick) { if (ins.spin && ++this.spins > 30) { this.spins = 0; return; } if (!ins.spin) return; continue; }
      }
      const spec = COMMANDS[ins.cmd], cost = spec.cost;
      if (ins.cmd === 'shield' && !g.shieldReady()) { this.hold(0.1); return; }
      if (this.energy < cost) { this.pending = ins; this.waiting = true; return; }
      this.pending = null; this.waiting = false; this.spins = 0;
      this.energy -= cost; this.acted++;
      this.exec(ins.cmd, ins.args, spec);
      if (this.task) return;
    }
  }
  anchor() {
    const p = this.g.p;
    this.x = p.x; this.z = p.z; this.spins = 0;
    const f = this.nearest(p.x, p.z);
    this.face = f ? Math.atan2(f.z - p.z, f.x - p.x) : p.face;
  }
  flyTo(x, z, dt, k = 1) {
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return true;
    const s = Math.min(d, Math.max(T.droneSpeed * k, d * 4) * dt * (d > 6 ? 1.5 : 1));
    this.x += (dx / d) * s; this.z += (dz / d) * s;
    return d - s < 0.05;
  }
  hold(sec) { let t = sec; this.task = { step: dt => (t -= dt) > 0 }; }

  exec(cmd, [n], spec) {
    const g = this.g;
    switch (cmd) {
      case 'wait': this.hold(n); return;
      case 'move': {
        let left = Math.abs(n); const sgn = Math.sign(n) || 1;
        this.task = { step: dt => {
          const s = Math.min(left, T.droneSpeed * dt); left -= s;
          const nx = this.x + Math.cos(this.face) * s * sgn, nz = this.z + Math.sin(this.face) * s * sgn;
          if (inside(nx, nz, 0.3)) { this.x = nx; this.z = nz; } else return false;
          return left > 1e-6;
        } };
        return;
      }
      case 'turn': case 'aim': {
        // Positive turns go left (anticlockwise seen from above), as in maths.
        let delta;
        if (cmd === 'turn') delta = (-n * Math.PI) / 180;
        else { const f = this.nearest(); delta = f ? Math.atan2(f.z - this.z, f.x - this.x) - this.face : 0; delta = ((((delta + Math.PI) % TAU) + TAU) % TAU) - Math.PI; }
        let left = Math.abs(delta); const sgn = Math.sign(delta), rate = (T.droneTurnDegPerSec * Math.PI) / 180;
        if (left < 1e-3) return;
        this.task = { step: dt => { const s = Math.min(left, rate * dt); left -= s; this.face += s * sgn; return left > 1e-6; } };
        return;
      }
      case 'home': { let t = 1.5; this.task = { step: dt => !this.flyTo(g.p.x, g.p.z, dt, 1.6) && (t -= dt) > 0 }; return; }
      case 'zap': {
        const f = this.nearest(this.x, this.z, 14);
        if (f) { this.face = Math.atan2(f.z - this.z, f.x - this.x); g.droneHit(f, T.droneZapDamage); this.credit([f.id]); g.emitFx({ type: 'dzap', x: this.x, z: this.z, tx: f.x, tz: f.z, id: f.id }); }
        else { this.energy += spec.cost * 0.75; }
        this.hold(spec.sec); return;
      }
      case 'laser': {
        const ids = g.droneLaser(this.x, this.z, this.face);
        this.credit(ids); if (ids.length) g.stat('laser', ids.length);
        this.hold(spec.sec); return;
      }
      case 'nova': { const ids = g.droneNova(this.x, this.z); this.credit(ids); this.hold(spec.sec); return; }
      case 'shield': g.addShield(T.droneShield); this.hold(spec.sec); return;
      case 'hack': {
        let best = null, bd = Infinity;
        for (const h of g.hackables()) { const d = Math.hypot(h.x - this.x, h.z - this.z); if (d < bd) { bd = d; best = h; } }
        if (!best) { this.energy += spec.cost; this.hold(0.2); return; }
        let t = 3, work = spec.sec;
        const ref = best;
        this.task = { hack: true, step: dt => {
          const h = g.hackables().find(o => o.id === ref.id && o.kind === ref.kind);
          if (!h || (t -= dt) <= 0) return false;
          if (Math.hypot(h.x - this.x, h.z - this.z) > 1.6) { this.flyTo(h.x, h.z, dt, 1.8); return true; }
          this.face = Math.atan2(h.z - this.z, h.x - this.x); this.hacking = h;
          if ((work -= dt) > 0) return true;
          this.hacking = null; g.hack(h, T.hackPerCall, true); return false;
        } };
        const inner = this.task.step;
        this.task.step = dt => { const more = inner(dt); if (!more) this.hacking = null; return more; };
        return;
      }
    }
  }
}
