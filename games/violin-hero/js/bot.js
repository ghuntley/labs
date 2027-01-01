// A stand-in violinist. Drives an Engine through the same inputs a person uses.
export const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export class Bot {
  // skill 1 = flawless. `io` receives press/release/bow/vibrato/crescendo.
  constructor(engine, { skill = 1, seed = 1, io = engine, crescendo = true, jitter = 0 } = {}) {
    this.e = engine; this.io = io; this.skill = skill; this.r = rng(seed); this.useCresc = crescendo;
    this.jitter = jitter || (skill >= 1 ? 0 : (1 - skill) * 0.22);
    this.q = []; this.i = engine.next; this.held = new Set(); this.cold = 0;
  }
  plan(n) {
    const e = this.e, r = this.r;
    if (n.st !== 0) return;
    if (this.skill < 1) {
      // Mistakes come in small clumps, like a person's.
      const p = (1 - this.skill) * 0.5 + this.cold;
      if (r() < p) { this.cold = Math.min(0.25, this.cold + 0.08); return; }
      this.cold *= 0.6;
    }
    const err = this.jitter ? Math.max(-e.win * 0.9, Math.min(e.win * 0.9, (r() + r() + r() - 1.5) * this.jitter)) : 0;
    const t = n.t + err, nx = e.notes[n.i + 1];
    const lanes = n.kind === 'open' ? (e.needsBow(n) ? [] : [n.lane]) : n.lane2 >= 0 ? [n.lane, n.lane2] : [n.lane];
    const bow = e.needsBow(n);
    let off = n.len ? n.t + n.len + 0.01 : t + 0.07;
    if (nx) {
      const chained = nx.from === n.i;
      if (n.tied) off = e.needsBow(nx) ? n.t + n.len + 0.02 : nx.t - 0.06;
      else if (chained && nx.kind === 'slur') off = nx.t + 0.03;
      else off = Math.min(off, nx.t - Math.min(0.05, (nx.t - t) / 2) - (this.jitter ? 0.06 : 0));
      if (n.tied && !e.needsBow(nx)) off = Math.min(off, nx.t - 0.05 - this.jitter);
    }
    off = Math.max(off, t + 0.02);
    const pre = bow ? Math.min(0.03, 0.02) : 0;
    for (const l of lanes) this.q.push({ t: t - pre, k: 'p', l });
    if (bow) this.q.push({ t, k: 'b', d: n.dir });
    if (n.vib && n.len) { this.q.push({ t: t + 0.15, k: 'v', on: true }); if (!n.tied) this.q.push({ t: off, k: 'v', on: false }); }
    for (const l of lanes) this.q.push({ t: off, k: 'r', l });
    this.q.sort((a, b) => a.t - b.t || (a.k === 'r' ? -1 : 0) - (b.k === 'r' ? -1 : 0));
  }
  update(t) {
    const ns = this.e.notes;
    while (this.i < ns.length && ns[this.i].t < t + 0.3) this.plan(ns[this.i++]);
    while (this.q.length && this.q[0].t <= t) {
      const a = this.q.shift();
      if (a.k === 'p') { this.io.press(a.l, a.t); this.held.add(a.l); }
      else if (a.k === 'r') this.io.release(a.l, a.t);
      else if (a.k === 'b') this.io.bow(a.d, a.t);
      else this.io.vibrato(a.on, a.t);
    }
    if (this.useCresc && this.e.ready && (this.e.charge > 0.74 || this.e.chart.length - t < 30 || this.eager)) this.io.crescendo(t);
  }
}
