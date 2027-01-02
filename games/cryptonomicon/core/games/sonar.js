// Sidescan sonar: sweep the survey box and mark the real returns.
import { Mission, pct } from '../mission.js';
import { clamp } from '../util.js';

const S = {
  crates: { title: 'Sidescan sonar', what: 'crates', shape: 'box', n: 4, help: 'Steer the survey track across the seabed. Mark the hard, square returns that crates make and ignore round rocks.' },
  wreck: { title: 'Survey corridor', what: 'wreck debris', shape: 'long', n: 3, help: 'Sweep the corridor. Mark the long, straight hull sections and ignore round rocks.' },
  earth: { title: 'Earth-imaging sonar', what: 'chambers', shape: 'long', n: 4, help: 'Sweep the mountainside. Mark the straight, man-made galleries and ignore natural hollows.' },
};
export class Sonar extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'sonar'; const L = this.L = S[this.arg] || S.crates; this.title = L.title; this.help = L.help;
    this.W = 40; this.H = 24; this.seen = new Uint8Array(this.W * this.H); this.x = 3; this.y = 12; this.swath = 4; this.things = [];
    const place = real => { for (let k = 0; k < 200; k++) { const t = { x: this.r.range(8, 37), y: this.r.range(3, 21), real, a: this.r() * 3.14, found: false, shape: real ? L.shape : 'rock' }; if (this.things.every(o => Math.hypot(o.x - t.x, o.y - t.y) > 6)) return this.things.push(t); } };
    for (let i = 0; i < L.n; i++) place(true); for (let i = 0; i < 6; i++) place(false);
    this.need = this.things.filter(t => t.real).length; this.got = 0; this.pings = this.easy ? 99 : 6; this.reveal();
  }
  get progress() { return pct(this.got, this.need); }
  reveal() { for (let y = 0; y < this.H; y++) for (let x = Math.max(0, (this.x - 2) | 0); x < Math.min(this.W, this.x + 2); x++) if (Math.abs(y + 0.5 - this.y) < this.swath + 1) this.seen[y * this.W + x] = 1; }
  vis(t) { return !!this.seen[(t.y | 0) * this.W + (t.x | 0)]; }
  tick(dt, I) {
    let mx = I.mx || 0, my = I.mz || 0;
    if (this.dest && !mx && !my) { const dx = this.dest.x - this.x, dy = this.dest.y - this.y, d = Math.hypot(dx, dy); if (d < 0.3) this.dest = null; else { mx = dx / d; my = dy / d; } } else if (mx || my) this.dest = null;
    if (mx || my) { this.x = clamp(this.x + mx * 9 * dt, 1, this.W - 1); this.y = clamp(this.y + my * 7 * dt, 2, this.H - 2); this.reveal(); }
  }
  ops = {
    go(x, y) { this.dest = { x: clamp(x, 1, this.W - 1), y: clamp(y, 2, this.H - 2) }; },
    mark(x, y) {
      const t = this.things.filter(t => !t.found && this.vis(t)).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      if (!t || Math.hypot(t.x - x, t.y - y) > 2.5) return this.ops.go.call(this, x, y);
      t.found = true;
      if (t.real) { this.got++; this.good(); if (this.got >= this.need) { this.bonus = Math.min(6, this.pings) * 30; this.win(); } }
      else { this.pings--; this.bad(); if (this.pings <= 0) this.lose('Too many false contacts. The survey was called off.'); }
    },
    here() { const t = this.things.find(t => !t.found && this.vis(t) && Math.hypot(t.x - this.x, t.y - this.y) < 4.5); if (t) this.ops.mark.call(this, t.x, t.y); else this.deny(); },
  };
  solve() { const t = this.things.find(t => t.real && !t.found); if (t) { this.seen[(t.y | 0) * this.W + (t.x | 0)] = 1; this.ops.mark.call(this, t.x, t.y); } }
}
