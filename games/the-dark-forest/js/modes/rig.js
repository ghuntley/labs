// Instruments and trials of nerve: sequencing, tuning, steadying, tracing, charging, aligning, keeping time and judging.
import { Mode } from './base.js';
import { T } from '../tuning.js';
import { clamp, damp, lerp, noise1 } from '../util.js';

const HINTS = {
  order: 'Choose the steps in the right order.',
  tune: 'Adjust the control until the reading peaks, and hold it there.',
  steady: 'Keep the marker inside the drifting band.',
  trace: 'Guide the point along the path.',
  charge: 'Hold to build power and let go inside the band.',
  align: 'Bring the moving pattern over the fixed one and hold it there.',
  pulse: 'Press as each ring closes on the centre.',
  judge: 'Judge each statement: right for true, left for false.',
};
const poly = pts => u => { const f = u * (pts.length - 1), a = Math.min(pts.length - 2, Math.floor(f)); return [lerp(pts[a][0], pts[a + 1][0], f - a), lerp(pts[a][1], pts[a + 1][1], f - a)]; };
const PATHS = {
  sketch: [poly([[-0.9, 0.1], [-0.6, 0.55], [-0.45, 0.4], [-0.15, 0.85], [0.1, 0.45], [0.3, 0.6], [0.55, 0.3], [0.7, 0.45], [0.9, 0.1]]),
    u => [Math.cos(u * 6.283) * 0.75, -0.5 + Math.sin(u * 6.283) * 0.22],
    poly([[-0.75, -0.15], [-0.6, 0.2], [-0.45, -0.15], [-0.3, 0.15], [-0.15, -0.15], [0.15, -0.15], [0.15, 0.1], [0.35, 0.3], [0.55, 0.1], [0.55, -0.15], [0.85, -0.15]])],
  spiral: [u => { const a = u * 7, r = lerp(0.4, 0.08, u); return [Math.cos(a) * r, Math.sin(a) * r]; }, u => { const a = u * 11, r = lerp(0.1, 0.92, u); return [Math.cos(a) * r, Math.sin(a) * r]; }],
};

export class Rig extends Mode {
  constructor(g) {
    super(g); this.freeLook = false; this.shareable = false; this.seq = true;
    this.stage({ hero: !!this.L.marks['@hero'] });
    if (this.hero) Object.assign(this.p, { x: this.hero.x, y: this.hero.y, z: this.hero.z });
    const R = g.R, k = this.kind;
    this.val = 0.1; this.vel = 0; this.cool = 0; this.miss = 0; this.cx = 0; this.cy = 0; this.total = 0;
    if (k === 'order') {
      const idx = g.tasks.map(t => t.i);
      do { for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } } while (idx.every((v, i) => v === i));
      this.cards = idx; this.sel = 0; this.rep = 0;
    } else if (k === 'tune') {
      let prev = 0.1;
      for (const t of g.tasks) { let v; do v = R.range(0.15, 0.9); while (Math.abs(v - prev) < 0.25); t.goal = prev = v; }
      this.tol = T.tuneTol * g.ease;
    } else if (k === 'steady') { this.val = 0; this.band = 0; this.tol = 0.28 * g.ease; }
    else if (k === 'trace') {
      this.tol = T.traceTol * g.ease;
      const P = PATHS[g.o.look] || PATHS.sketch;
      g.tasks.forEach((t, i) => { t.path = Array.from({ length: 81 }, (_, j) => P[i % P.length](j / 80)); });
      [this.cx, this.cy] = g.tasks[0].path[0];
    } else if (k === 'charge') { this.val = 0; this.lo = T.chargeLo - (g.ease - 1) * 0.3; this.hi = Math.min(1, T.chargeHi + (g.ease - 1) * 0.2); this.charging = false; this.after = 0; }
    else if (k === 'align') {
      this.tol = T.alignTol * g.ease;
      g.tasks.forEach((t, i) => { const a = R() * 6.283; t.off = [Math.cos(a) * 0.7, Math.sin(a) * 0.7]; t.seed = i * 7 + 3; });
      [this.cx, this.cy] = g.tasks[0].off;
    } else if (k === 'pulse') { this.beat = 0; this.hits = 0; this.need = g.tasks.length > 1 ? T.pulseBeats : T.pulseBeats + 2; this.win = T.pulseWindowMs / 1000 * g.ease; this.period = T.pulseBeatS * (g.o.look === 'cradle' ? 1 : 0.85); this.last = -1; this.flash = 0; }
    else if (k === 'judge') { this.cards = [0, 1]; this.rep = 0; this.said = 0; }
  }
  at(t, u) { const P = t.path, f = clamp(u, 0, 1) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)); return [lerp(P[i][0], P[i + 1][0], f - i), lerp(P[i][1], P[i + 1][1], f - i)]; }
  get pad() { return { act: 'Act', move: true, rig: true }; }
  get hint() { return HINTS[this.kind]; }
  get signal() { const t = this.g.next; if (!t) return 1; if (this.kind === 'align') return clamp(1 - Math.hypot(this.cx, this.cy), 0, 1); return t.goal !== undefined ? clamp(1 - Math.abs(this.val - t.goal) / 0.5, 0, 1) : 1; }
  // Share of the whole task done, for the scene behind the panel.
  get done() { const n = this.g.tasks.length; return (this.g.tasks.filter(t => t.done).length + (this.g.next?.k || 0)) / n; }

  pick(i) {
    const g = this.g; if (this.cool > 0 || g.phase !== 'play' || g.blocked) return;
    if (this.kind === 'judge') {
      const t = g.next; if (!t || (i !== 0 && i !== 1)) return;
      this.said = i ? 1 : -1;
      if ((t.id[0] === 't') === (i === 1)) g.complete(t, { perfect: !this.miss && t === g.tasks.at(-1) });
      else { this.miss++; this.cool = T.judgePenaltyS; g.emit('deny', { i }); }
      return;
    }
    const t = g.tasks[i]; if (!t || t.done) return;
    if (t === g.next) { g.complete(t, { perfect: !this.miss && g.tasks.every(q => q.done || q === t) }); this.sel = 0; }
    else { this.miss++; this.cool = T.orderPenaltyS; g.emit('deny', { i }); }
  }
  completed() { this.enter(); }
  enter() {
    const n = this.g.next; this.miss2 = 0;
    if (this.kind === 'trace' && n) [this.cx, this.cy] = n.path[0];
    if (this.kind === 'align' && n) [this.cx, this.cy] = n.off;
    if (this.kind === 'charge') { this.val = 0; this.charging = false; this.after = 1.2; }
    if (this.kind === 'pulse') { this.hits = 0; this.beat = -0.5; this.last = -1; }
  }
  save() { return { val: this.val }; }
  restore(s) { if (Number.isFinite(s.val) && this.kind === 'tune') this.val = clamp(s.val, 0, 1); this.enter(); this.after = 0; }
  idle(dt) { this.cool = Math.max(0, this.cool - dt); if (this.kind === 'charge') { this.charging = false; this.val = Math.max(0, this.val - dt); } }

  step(dt, inp) {
    const g = this.g, t = g.next; if (!t) return;
    const sp = g.boost > 0 ? 1.5 : 1;
    this.cool = Math.max(0, this.cool - dt);
    switch (this.kind) {
      case 'order': {
        const left = this.cards.filter(c => !g.tasks[c].done);
        if (inp.pick >= 0) { this.pick(inp.pick); return; }
        this.rep -= dt;
        if (Math.abs(inp.my) > 0.5) { if (this.rep <= 0) { this.sel = (this.sel + (inp.my < 0 ? 1 : -1) + left.length) % left.length; this.rep = 0.25; g.emit('tick'); } } else this.rep = 0;
        this.sel = clamp(this.sel, 0, left.length - 1);
        if (g.takeBuf()) this.pick(left[this.sel]);
        break;
      }
      case 'judge': {
        if (inp.pick >= 0) { this.pick(inp.pick); return; }
        if (Math.abs(inp.mx) > 0.6) { if (!this.rep) { this.rep = 1; this.pick(inp.mx > 0 ? 1 : 0); } } else if (Math.abs(inp.mx) < 0.3) this.rep = 0;
        break;
      }
      case 'tune': {
        const d = Math.abs(inp.mx) > Math.abs(inp.my) ? inp.mx : inp.my;
        if (inp.px !== null && inp.drag) this.val = clamp((inp.px + 1) / 2, 0, 1);
        else this.val = clamp(this.val + d * T.tuneRate * dt, 0, 1);
        const err = Math.abs(this.val - t.goal);
        if (err < this.tol) { if (t.k === 0) g.emit('lock'); t.k += dt * sp / T.tuneHoldS; this.best = Math.min(this.best ?? 1, err); }
        else t.k = Math.max(0, t.k - dt);
        if (t.k >= 1) { g.complete(t, { perfect: this.best < this.tol * 0.35 }); this.best = 1; }
        break;
      }
      case 'steady': {
        const tt = g.playT;
        this.band = Math.sin(tt * 0.7 + t.i) * 0.55;
        this.vel += (noise1(tt * 0.8, t.i) * T.steadyDrift * 2.6 / g.ease + inp.mx * 4.5) * dt;
        this.vel *= Math.exp(-1.8 * dt);
        this.val = clamp(this.val + this.vel * dt, -1, 1);
        if (inp.drag && inp.px !== null) this.val = damp(this.val, inp.px, 6, dt);
        if (Math.abs(this.val) >= 1) this.vel = 0;
        this.inside = Math.abs(this.val - this.band) < this.tol;
        t.k = this.inside ? t.k + dt * T.steadyRate * sp * (g.tasks.length > 2 ? 1.2 : 1) : Math.max(0, t.k - dt * 0.08);
        if (t.k >= 1) g.complete(t);
        break;
      }
      case 'trace': {
        if (inp.drag && inp.px !== null) { this.cx = damp(this.cx, inp.px, 14, dt); this.cy = damp(this.cy, inp.py, 14, dt); }
        else { this.cx = clamp(this.cx + inp.mx * 1.1 * dt, -1, 1); this.cy = clamp(this.cy + inp.my * 1.1 * dt, -1, 1); }
        const ahead = this.at(t, t.k + 0.04), here = this.at(t, t.k);
        this.on = Math.min(Math.hypot(ahead[0] - this.cx, ahead[1] - this.cy), Math.hypot(here[0] - this.cx, here[1] - this.cy)) < this.tol;
        const pushing = inp.drag || Math.hypot(inp.mx, inp.my) > 0.2 || inp.act;
        if (this.on && pushing) { if (t.k === 0) g.emit('work', { id: t.id }); t.k = Math.min(1, t.k + T.traceRate * sp * dt); }
        else if (inp.act && !inp.drag && !inp.mx && !inp.my) { this.cx = damp(this.cx, here[0], 8, dt); this.cy = damp(this.cy, here[1], 8, dt); }
        if (t.k >= 1) g.complete(t);
        break;
      }
      case 'align': {
        if (inp.drag && inp.px !== null) { this.cx = damp(this.cx, clamp(inp.px, -1, 1), 10, dt); this.cy = damp(this.cy, clamp(inp.py, -1, 1), 10, dt); }
        else {
          const d = Math.hypot(this.cx, this.cy), fine = d < 0.25 ? 0.5 : 1;
          this.cx = clamp(this.cx + inp.mx * T.alignRate * fine * dt, -1, 1); this.cy = clamp(this.cy + inp.my * T.alignRate * fine * dt, -1, 1);
          if (d < this.tol * 1.5 && !inp.mx && !inp.my) { this.cx = damp(this.cx, 0, 6, dt); this.cy = damp(this.cy, 0, 6, dt); }
        }
        this.on = Math.hypot(this.cx, this.cy) < this.tol;
        if (this.on) { if (t.k === 0) g.emit('lock'); t.k += dt * sp / T.alignHoldS; } else t.k = Math.max(0, t.k - dt);
        if (t.k >= 1) g.complete(t);
        break;
      }
      case 'charge': {
        if (this.after > 0) { this.after -= dt; break; }
        const hold = inp.act || inp.drag;
        if (hold) { if (!this.charging) g.emit('charge'); this.charging = true; this.val += dt * sp / T.chargeS; }
        if (this.val >= 1.05) { this.val = 0; this.charging = false; this.after = 0.6; this.miss2 = 1; g.emit('deny'); g.emit('warn', { text: 'Overcharged. Let go inside the band.' }); }
        else if (!hold && this.charging) {
          this.charging = false;
          if (this.val >= this.lo && this.val <= this.hi + 0.02) { g.emit('release', { i: t.i }); g.complete(t, { perfect: !this.miss2 && Math.abs(this.val - (this.lo + this.hi) / 2) < 0.06 }); }
          else { if (this.val > 0.1) { this.miss2 = 1; g.emit('deny'); g.emit('warn', { text: this.val < this.lo ? 'Hold longer' : 'Too late. Let go inside the band.' }); } this.val = 0; }
        }
        t.k = Math.min(0.95, this.val);
        break;
      }
      case 'pulse': {
        const before = Math.floor(this.beat); this.beat += dt / this.period; this.flash = Math.max(0, this.flash - dt * 4);
        if (Math.floor(this.beat) > before && this.beat >= 0) g.emit('beat');
        const n = Math.round(this.beat), err = Math.abs(this.beat - n) * this.period;
        if (inp.actP || inp.altP || (inp.drag && !this.held)) {
          g.takeBuf();
          if (n >= 0 && err <= this.win && n !== this.last) { this.last = n; this.hits++; this.flash = 1; this.good = true; g.emit('hit', { n: this.hits }); }
          else if (n !== this.last || err > this.win) { this.miss2 = (this.miss2 || 0) + 1; this.good = false; this.flash = 0.6; if (this.miss2 > 2 && this.hits > 0) { this.hits--; this.miss2 = 1; } g.emit('deny'); }
        }
        this.held = inp.drag;
        t.k = this.hits / this.need;
        if (this.hits >= this.need) g.complete(t, { perfect: !this.miss2 });
        break;
      }
    }
  }
  bot(dt, B) {
    const t = this.g.next; if (!t) return {};
    switch (this.kind) {
      case 'order': case 'judge': B.wait = (B.wait || 0) + dt; if (B.wait > 0.7) { B.wait = 0; return { pick: this.kind === 'judge' ? (t.id[0] === 't' ? 1 : 0) : t.i }; } return {};
      case 'tune': { const e = t.goal - this.val; return { mx: Math.abs(e) < 0.008 ? 0 : clamp(e * 8, -1, 1) }; }
      case 'steady': return { mx: clamp((this.band - this.val) * 5 - this.vel * 1.5, -1, 1) };
      case 'trace': { const [x, y] = this.at(t, t.k + 0.03); return { px: x, py: y, drag: true }; }
      case 'align': return { mx: clamp(-this.cx * 6, -1, 1), my: clamp(-this.cy * 6, -1, 1) };
      case 'charge': return { act: this.after <= 0 && this.val < (this.lo + this.hi) / 2 };
      case 'pulse': return { actP: this.beat > 0.9 && Math.abs(this.beat - Math.round(this.beat)) * this.period < 0.03 && Math.round(this.beat) !== this.last };
    }
    return {};
  }
}
