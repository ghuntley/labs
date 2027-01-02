// Flying an upcar down a sky lane.
import { T, FEEL } from './tuning.js';
import { Mode } from './modes.js';
import { CATS } from './feed.js';
import { clamp, damp, approach } from './util.js';

export const RUSH = { title: 'Sky Rush', set: 'sky', mood: 'dusk', music: 'fly', cast: [], steps: [{ t: 'play', k: 'fly', course: 'rush', coop: 1, goal: 'Race the sky lane with everyone online', barks: [] }] };

export function courseLen(s, quick = 1, dur) {
  if (s.coop) return T.rushLenM;
  const talk = (s.barks || []).reduce((a, b) => a + (dur ? dur(b) : b.x.length * T.readPerCharS) + 1, 0);
  const secs = clamp(Math.max((s.len || 1400) / T.flyMps * 1.2, talk * 1.35), T.flyMinS, T.flyMaxS);
  return Math.round(secs * T.flyMps / (quick > 1 ? 3 : 1));
}
// Whether another flyer is close enough to draft, and how far ahead they are.
export const drafting = (p, q) => Math.abs(p.z - q.z) < T.companyM && Math.abs(p.x - q.x) < T.companyM;
export const carFor = (ch, s) => (s.style === 'test' ? 'gryphon' : ch && ch < 8 ? 'familyCar' : 'gryphon');

export class Flight extends Mode {
  constructor(g, s) {
    super(g, s); this.minT = 0;
    const K = this.K = this.L.course; this.C = K.C; this.style = s.style || '';
    this.d = 0; this.ox = 0; this.oy = 0; this.vx = 0; this.vy = 0; this.v = T.flyMps * 0.6; this.pace = T.flyMps; this.kick = 0;
    this.hp = 100; this.boost = 60; this.car = carFor(g.ch, s); this.bank = 0; this.pitch = 0;
    this.gates = K.gates.map(q => ({ ...q, done: false })); this.ads = K.ads.map(q => ({ ...q, done: false, cat: CATS[q.kind % 5] }));
    this.obs = K.obs.map(o => ({ ...o, d0: o.d, hit: false }));
    this.gust = { st: 'calm', t: T.gustEveryS, dir: 1 }; this.spared = !FEEL.firstMiss; this.passed = 0;
    this.radius = T.gateM * (this.style === 'precise' ? 0.8 : 1);
    g.p.hidden = true; g.p.pose = null;
    if (s.coop) { this.rivals = [0, 1, 2].map(i => ({ i, d: 6 + i * 5, ox: (i - 1) * 6, oy: (i % 2) * 3 - 1, v: T.flyMps * (0.95 + i * 0.06), tint: [0x40c0ff, 0xffc040, 0x60ff90][i] })); }
    this.place();
  }
  get progress() { return clamp(this.d / this.K.len, 0, 1); }
  get count() { return `${Math.max(0, Math.round(this.K.len - this.d))} m to go` + (this.chain > 1 ? ` · ${this.chain} gates in a row` : ''); }
  get verbs() { return this.style === 'auto' ? { act: 'Boost' } : { act: 'Boost', alt: 'Brake' }; }
  get meters() { return [[this.style === 'precise' ? 'Composure' : 'Shield', this.hp / 100, Math.ceil(this.hp), 'red'], ['Boost', this.boost / 100, Math.round(this.boost)]]; }
  get nextGate() { return this.gates.find(q => !q.done && q.d > this.d); }
  perk(cat) { super.perk(cat); this.boost = Math.min(100, this.boost + 50); }
  heal(n) { super.heal(n); this.boost = Math.min(100, this.boost + n); }
  join(d) { this.d = clamp(d, 0, this.K.len - 50); for (const q of [...this.gates, ...this.ads]) if (q.d < this.d) q.done = true; for (const o of this.obs) if (o.d < this.d + 60) o.hit = true; if (this.d > this.K.len / 2 && this.style === 'test') this.car = 'swarp'; this.place(); }
  beside(x, y, z) { this.join(-z - 4); this.ox = clamp(x - this.K.cx(this.d) + 5, -this.K.w, this.K.w); this.oy = clamp(y - this.K.cy(this.d), -this.K.h, this.K.h); for (const r of this.rivals || []) r.d = this.d + 10 + r.i * 8; this.place(); }
  retry() { super.retry(); this.v = this.pace * 0.7; this.boost = 50; for (const o of this.obs) if (o.d < this.d + 150) o.hit = true; }
  place() {
    const p = this.g.p, K = this.K; p.x = K.cx(this.d) + this.ox; p.y = K.cy(this.d) + this.oy; p.z = -this.d;
    p.yaw = Math.PI - Math.atan2(K.cx(this.d + 10) - K.cx(this.d), 10); p.speed = this.v;
    for (const o of this.obs) { o.x = K.cx(o.d) + o.ox; o.y = K.cy(o.d) + o.oy; o.z = -o.d; }
    for (const r of this.rivals || []) { r.x = K.cx(r.d) + r.ox; r.y = K.cy(r.d) + r.oy; r.z = -r.d; }
  }
  step(dt, I) {
    if (this.over) return;
    this.tick(dt); const g = this.g, K = this.K;
    let mx = I.mx, my = I.mz;
    const ng = this.nextGate;
    // autopilot, and a gentle hand on the easiest setting
    const assist = this.style === 'auto' ? 0.8 : FEEL.assist && g.o.difficulty === 'story' ? 0.35 : 0;
    if (assist && ng) { mx = clamp(mx + clamp((ng.ox - this.ox) * 0.15, -1, 1) * assist, -1, 1); my = clamp(my + clamp((ng.oy - this.oy) * 0.2, -1, 1) * assist, -1, 1); }

    // boost burns the meter, then hype from the feed
    let boosting = !!I.act && this.boost > 1;
    if (I.act && !boosting && g.feed.spend()) { this.boost = 50; boosting = true; g.emit('hypeBoost'); }
    else if (I.actP && !boosting) g.emit('deny');
    if (boosting && !this.boosting) g.emit('boost');
    this.boosting = boosting;
    this.boost = clamp(this.boost + (boosting ? -T.boostDrainPerS : T.boostGainPerS * (g.company ? 2 : 1)) * dt, 0, 100);
    this.kick = damp(this.kick, 0, 1.5, dt);
    // a slipstream draws a trailing flyer up alongside
    const slip = g.company && g.gap > 0 ? 1 + T.slipK * clamp(g.gap / T.companyM, 0, 1) : 1;
    const want = this.pace * slip * (boosting ? T.flyBoostK : I.alt ? T.flyBrakeK : 1) + this.kick;
    this.v = approach(this.v, want, T.flyAccel * (this.v < want ? 1 : 0.6) * dt);
    this.hp = Math.min(100, this.hp + T.regenPerS * dt);

    let push = 0;
    if (this.C.gust) {
      const G = this.gust; G.t -= dt;
      if (G.st === 'calm' && G.t <= 0) { G.st = 'warn'; G.t = T.gustWarnS; G.dir = this.r() < 0.5 ? -1 : 1; g.emit('gustWarn', { dir: G.dir }); }
      else if (G.st === 'warn' && G.t <= 0) { G.st = 'blow'; G.t = T.gustS; g.emit('gust'); }
      else if (G.st === 'blow' && G.t <= 0) { G.st = 'calm'; G.t = T.gustEveryS * this.r.range(0.8, 1.3); }
      if (G.st === 'blow') push = G.dir * T.gustMps * g.hurt;
    }
    const sp = T.flySteerMps * (this.car === 'swarp' ? 1.2 : 1);
    this.vx = damp(this.vx, mx * sp, T.flySteerResp, dt); this.vy = damp(this.vy, my * sp * 0.75, T.flySteerResp, dt);
    this.ox = clamp(this.ox + (this.vx + push) * dt, -K.w, K.w); this.oy = clamp(this.oy + this.vy * dt, -K.h, K.h);
    this.bank = damp(this.bank, -this.vx / sp, 6, dt); this.pitch = damp(this.pitch, this.vy / sp, 6, dt);
    const d0 = this.d; this.d += this.v * dt;

    for (const q of this.gates) {
      if (q.done || q.d > this.d) continue;
      q.done = true; const e = Math.hypot(q.ox - this.ox, q.oy - this.oy);
      if (e < this.radius * this.win) {
        const perfect = e < T.gateCoreM * this.win; this.chain++; this.passed++; g.stats.gates++; if (perfect) g.stats.perfect++;
        this.kick = T.gateKick; this.boost = Math.min(100, this.boost + T.boostPerGate);
        this.score(T.scoreGate + (perfect ? T.scorePerfect : 0) + Math.min(8, this.chain) * 5);
        g.emit('gate', { x: q.x, y: q.y, z: q.z, perfect, chain: this.chain });
      } else { q.missed = true; this.miss(); if (this.style === 'precise') this.hurt(T.crashCost * 0.5, 'You lost your composure'); }
    }
    for (const q of this.ads) {
      if (q.done || q.d > this.d) continue;
      q.done = true;
      if (Math.hypot(q.ox - this.ox, q.oy - this.oy) < T.adM * 1.2) {
        q.got = true; g.feed.bump('hype', 10); g.feed.bump('handle', 2); g.feed.bump('credit', 25); this.boost = Math.min(100, this.boost + 30);
        this.score(T.scorePick * 2, 'Sponsored detour'); g.stats.picks++; g.emit('sponsor', { x: q.x, y: q.y, z: q.z, cat: q.cat });
      }
    }
    for (const o of this.obs) {
      if (o.d - this.d > 400 || o.d < this.d - 60) continue;
      const before = o.d - d0; o.d += o.v * dt;
      if (o.hit || before < -3 || o.d - this.d > 3) continue;
      const e = Math.hypot(o.ox - this.ox, (o.oy - this.oy) * 1.4);
      if (e < T.hitM + 0.8) {
        o.hit = true;
        if (!this.spared) { this.spared = true; g.emit('near'); continue; }
        if (this.hurt(T.crashCost, this.style === 'precise' ? 'You lost your composure' : 'The upcar pulled over')) { this.v *= T.crashSlow; this.vx = (this.ox > o.ox ? 1 : -1) * 8; }
      } else if (o.d <= this.d && !o.near) { o.near = true; if (e < T.nearM + 1) { this.score(T.scorePerfect, 'Close call'); g.emit('near'); } }
    }
    for (const r of this.rivals || []) {
      const gap = r.d - this.d; r.d += r.v * (1 - clamp(gap / 400, -0.15, 0.15)) * dt;
      r.ox = Math.sin(r.d * 0.01 + r.i * 2) * K.w * 0.6; r.oy = Math.cos(r.d * 0.013 + r.i) * K.h * 0.5;
    }
    if (this.style === 'test' && this.car === 'gryphon' && this.progress > 0.45) { this.car = 'swarp'; g.emit('swap'); }
    if (this.C.clearAt && !this.cleared && this.progress > this.C.clearAt) { this.cleared = true; g.emit('clearing'); }
    this.place();
    if (this.d >= K.len) { if (this.misses <= 2 && this.hp > 60) this.misses = 0; else this.misses = Math.max(1, this.misses); this.finish('Arrived'); }
  }
}
