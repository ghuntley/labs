// Instruments and handwork: sequencing, tuning, cranking, steadying, tracing and throwing.
import { Mode } from './base.js';
import { T } from '../tuning.js';
import { clamp, damp, lerp, noise1, wrap } from '../util.js';

const HINTS = {
  order: 'Choose the steps in the right order.',
  tune: 'Adjust the control until the reading peaks, and hold it there.',
  crank: 'Turn the wheel. If it will not budge, try the other way.',
  steady: 'Keep the marker inside the drifting band.',
  trace: 'Guide the point along the path.',
  throw: 'Aim off to one side to allow for the spin, then throw.',
};

export class Rig extends Mode {
  constructor(g) {
    super(g); this.freeLook = false; this.shareable = false;
    const R = g.R, k = this.kind;
    this.val = 0.1; this.vel = 0; this.lock = 0; this.cool = 0; this.strain = 0;
    if (k === 'order') {
      const idx = g.tasks.map(t => t.i);
      do { for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } } while (idx.every((v, i) => v === i));
      this.cards = idx; this.sel = 0; this.seq = true; this.miss = 0; this.rep = 0;
    } else if (k === 'tune') {
      let prev = 0.1; this.val = 0.1;
      for (const t of g.tasks) { let v; do v = R.range(0.15, 0.9); while (Math.abs(v - prev) < 0.25); t.goal = prev = v; }
      this.seq = true; this.tol = T.tuneTol * g.ease;
    } else if (k === 'crank') { this.seq = true; this.ang = 0; this.turned = 0; this.dir = g.o.reverse ? -1 : 1; this.lastA = null; }
    else if (k === 'steady') { this.seq = true; this.val = 0; this.band = 0; this.tol = 0.28 * g.ease; }
    else if (k === 'trace') {
      this.seq = true; this.cx = 0; this.cy = 0; this.tol = T.traceTol * g.ease * 1.3;
      g.tasks.forEach((t, i) => { t.path = this.makePath(i, g.tasks.length); });
      [this.cx, this.cy] = g.tasks[0].path[0];
    } else if (k === 'throw') { this.seq = true; this.val = 0; this.goal = -0.55; this.tol = 0.12 * g.ease; this.power = 0; this.charging = false; this.flight = -1; }
  }
  makePath(i, n) {
    const pts = [], N = 40;
    for (let j = 0; j <= N; j++) {
      const u = j / N;
      if (this.o.look === 'cut') { // an arched doorway, then a shove
        if (i === n - 1) { pts.push([0, lerp(-0.5, 0.4, u)]); continue; }
        const s = u * 4; let x, y;
        if (s < 1.3) { x = -0.5; y = lerp(-0.8, 0.3, s / 1.3); } else if (s < 2.7) { const a = Math.PI * (1 - (s - 1.3) / 1.4); x = Math.cos(a) * 0.5; y = 0.3 + Math.sin(a) * 0.5; } else { x = 0.5; y = lerp(0.3, -0.8, (s - 2.7) / 1.3); }
        pts.push([x, y]);
      } else { // weaving through a lattice
        const w = [[-0.8, -0.7], [-0.8, -0.2], [-0.3, -0.2], [-0.3, 0.3], [0.3, 0.3], [0.3, 0.7]];
        const path = i === 0 ? w : i === 1 ? [[0.3, 0.7], [0.6, 0.7]] : w.slice().reverse();
        if (i === 2) path.unshift([0.6, 0.7]);
        const f = u * (path.length - 1), a = Math.min(path.length - 2, Math.floor(f));
        pts.push([lerp(path[a][0], path[a + 1][0], f - a), lerp(path[a][1], path[a + 1][1], f - a)]);
      }
    }
    return pts;
  }
  at(t, u) { const P = t.path, f = clamp(u, 0, 1) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)); return [lerp(P[i][0], P[i + 1][0], f - i), lerp(P[i][1], P[i + 1][1], f - i)]; }
  get pad() { return { act: { order: 'Choose', crank: 'Turn', throw: 'Throw', steady: null }[this.kind] || null, alt: this.kind === 'crank' ? 'Reverse' : null, move: true, rig: true }; }
  get hint() { return HINTS[this.kind]; }
  get signal() { const t = this.g.next; return t && t.goal !== undefined ? clamp(1 - Math.abs(this.val - t.goal) / 0.5, 0, 1) : 1; }

  pick(i) {
    const g = this.g, t = g.tasks[i]; if (!t || t.done || this.cool > 0 || g.phase !== 'play' || g.blocked) return;
    if (t === g.next) { g.complete(t, { perfect: !this.miss && g.tasks.every(q => q.done || q === t) }); this.sel = 0; }
    else { this.miss++; this.cool = T.orderPenaltyS; g.emit('deny', { i }); }
  }
  save() { return { val: this.val }; }
  restore(s) {
    if (Number.isFinite(s.val)) this.val = clamp(s.val, -1, 1);
    if (this.kind === 'trace' && this.g.next) [this.cx, this.cy] = this.g.next.path[0];
  }
  idle(dt) { this.cool = Math.max(0, this.cool - dt); if (this.flight >= 0) this.flight += dt; }

  step(dt, inp) {
    const g = this.g, t = g.next; if (!t) return;
    const sp = (g.boost > 0 ? 1.5 : 1);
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
      case 'tune': {
        const d = Math.abs(inp.mx) > Math.abs(inp.my) ? inp.mx : inp.my;
        if (inp.px !== null && inp.drag) this.val = clamp((inp.px + 1) / 2, 0, 1);
        else this.val = clamp(this.val + (d * T.tuneRate * dt + inp.lx * 0.5), 0, 1);
        const err = Math.abs(this.val - t.goal);
        if (err < this.tol) { if (t.k === 0) g.emit('lock'); t.k += dt * sp / (T.tuneHoldS * 1.6); this.best = Math.min(this.best ?? 1, err); }
        else t.k = Math.max(0, t.k - dt);
        if (t.k >= 1) { g.complete(t, { perfect: this.best < this.tol * 0.35 }); this.best = 1; }
        break;
      }
      case 'crank': {
        let d = inp.mx || (inp.act ? 1 : 0) || (inp.alt ? -1 : 0);
        let turn = d * T.crankRate * Math.PI * 2 * 0.6 * dt;
        if (inp.drag && inp.px !== null) { const a = Math.atan2(inp.py, inp.px); if (this.lastA !== null) turn = -wrap(a - this.lastA); this.lastA = a; } else this.lastA = null;
        const wrong = g.o.reverse && Math.sign(turn) !== this.dir && turn !== 0;
        if (t.id === 'stuck') {
          if (turn) { this.strain += dt; this.ang = Math.sin(this.strain * 30) * 0.04; if (this.strain > 1.1) { this.strain = 0; this.ang = 0; g.complete(t); } }
        } else if (wrong) { this.strain += dt; if (this.strain > 0.5) { this.strain = 0; g.emit('deny'); g.emit('warn', { text: 'Turn it the other way' }); } }
        else if (turn) {
          const before = Math.floor(this.turned * 8);
          this.ang += turn * sp; this.turned += Math.abs(turn) * sp / (Math.PI * 2);
          if (Math.floor(this.turned * 8) !== before) g.emit('ratchet');
          t.k = this.turned / T.crankTurns;
          if (t.k >= 1) { this.turned = 0; g.complete(t); }
        }
        break;
      }
      case 'steady': {
        const tt = g.playT;
        this.band = Math.sin(tt * 0.7 + t.i) * 0.55;
        this.vel += (noise1(tt * 0.8, t.i) * T.steadyDrift * 2.2 / g.ease + inp.mx * 4.5) * dt;
        this.vel *= Math.exp(-1.8 * dt);
        this.val = clamp(this.val + this.vel * dt + inp.lx * 1.5, -1, 1);
        if (inp.drag && inp.px !== null) this.val = damp(this.val, inp.px, 6, dt);
        if (Math.abs(this.val) >= 1) this.vel = 0;
        this.inside = Math.abs(this.val - this.band) < this.tol;
        t.k = this.inside ? t.k + dt * T.steadyRate * sp * (g.tasks.length > 1 ? 1 : 0.6) : Math.max(0, t.k - dt * 0.08);
        if (t.k >= 1) g.complete(t);
        break;
      }
      case 'trace': {
        if (inp.drag && inp.px !== null) { this.cx = damp(this.cx, inp.px, 14, dt); this.cy = damp(this.cy, inp.py, 14, dt); }
        else { this.cx = clamp(this.cx + inp.mx * 1.1 * dt + inp.lx * 2, -1, 1); this.cy = clamp(this.cy + inp.my * 1.1 * dt + inp.ly * 2, -1, 1); }
        const short = this.o.look === 'cut' ? t.i > 0 : t.i === 1, rate = T.traceRate * (short ? 3 : this.o.look === 'cut' ? 0.6 : 0.8) * sp;
        const ahead = this.at(t, t.k + 0.06), here = this.at(t, t.k);
        this.on = Math.min(Math.hypot(ahead[0] - this.cx, ahead[1] - this.cy), Math.hypot(here[0] - this.cx, here[1] - this.cy)) < this.tol;
        const pushing = inp.drag || Math.hypot(inp.mx, inp.my) > 0.2 || inp.act || inp.lx || inp.ly;
        if (this.on && pushing) { if (t.k === 0) g.emit('work', { id: t.id }); t.k = Math.min(1, t.k + rate * dt); }
        if (t.k >= 1) { g.complete(t); const n = g.next; if (n) [this.cx, this.cy] = n.path[0]; }
        break;
      }
      case 'throw': {
        if (t.id === 'aim') {
          if (inp.drag && inp.px !== null) this.val = clamp(inp.px, -1, 1); else this.val = clamp(this.val + inp.mx * 0.8 * dt + inp.lx, -1, 1);
          if (Math.abs(this.val - this.goal) < this.tol) { t.k += dt / 0.8; if (t.k >= 1) g.complete(t); } else t.k = 0;
        } else if (this.flight < 0) {
          if (inp.act || inp.drag) { this.charging = true; this.power = Math.min(1, this.power + dt * 0.7); }
          else if (this.charging) {
            this.charging = false;
            if (this.power > 0.45 / g.ease) { this.flight = 0; g.emit('throw'); this.clean = Math.abs(this.power - 0.75) < 0.12; } else { g.emit('deny'); g.emit('warn', { text: 'Hold longer for a harder throw' }); }
            this.power = 0;
          }
          this.prompt = 'Hold to wind up, release to throw';
        } else { this.prompt = ''; this.flight += dt; t.k = this.flight / 3; if (t.k >= 1) g.complete(t, { perfect: this.clean }); }
        break;
      }
    }
  }
  bot(dt, B) {
    const t = this.g.next; if (!t) return {};
    switch (this.kind) {
      case 'order': B.wait = (B.wait || 0) + dt; if (B.wait > 0.6) { B.wait = 0; return { pick: t.i }; } return {};
      case 'tune': { const e = t.goal - this.val; return { mx: Math.abs(e) < 0.008 ? 0 : clamp(e * 8, -1, 1) }; }
      case 'crank': return { mx: t.id === 'stuck' ? 1 : this.dir };
      case 'steady': return { mx: clamp((this.band - this.val) * 5 - this.vel * 1.5, -1, 1) };
      case 'trace': { const [x, y] = this.at(t, t.k + 0.05); return { px: x, py: y, drag: true }; }
      case 'throw': if (t.id === 'aim') return { mx: clamp((this.goal - this.val) * 6, -1, 1) }; return { act: this.flight < 0 && this.power < 0.75 };
    }
    return {};
  }
}
