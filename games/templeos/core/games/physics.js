// Mass-and-spring programs after TempleOS's CMathODE: Rocket, RocketScience, MassSpring, Squirt, RainDrops, Span, Strut.
import { Sim, inp, topCam, sideCam, cursor, cursorXY, clickAt, bar } from '../sim.js';
import { G } from '../tuning.js';
import { clamp, damp, smooth, fbm, wrap, fmtTime } from '../util.js';

/** A small 2D mass-spring world. */
export class Truss {
  constructor(g = 0, drag = .5) { this.m = []; this.s = []; this.g = g; this.drag = drag; }
  mass(x, y, o = {}) { const m = { x, y, vx: 0, vy: 0, w: 1, fx: 0, fy: 0, ...o }; this.m.push(m); return m; }
  link(a, b, o = {}) { const s = { a, b, L: Math.hypot(b.x - a.x, b.y - a.y), k: 400, c: 8, ...o }; this.s.push(s); return s; }
  step(dt, sub = 8, each) {
    const h = dt / sub;
    for (let n = 0; n < sub; n++) {
      for (const m of this.m) { m.fx = m.ex || 0; m.fy = (m.ey || 0) - this.g * m.w; }
      for (const s of this.s) {
        if (s.broken || s.off) continue;
        const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, d = Math.hypot(dx, dy) || 1e-6, nx = dx / d, ny = dy / d, x = d - s.L;
        if (s.wire && x < 0) { s.f = 0; continue; }
        const rv = (s.b.vx - s.a.vx) * nx + (s.b.vy - s.a.vy) * ny, f = s.k * x + s.c * rv; s.f = s.k * x;
        if (s.ten !== undefined && (s.f > s.ten || -s.f > s.comp)) { s.broken = true; this.onBreak?.(s); continue; }
        s.a.fx += nx * f; s.a.fy += ny * f; s.b.fx -= nx * f; s.b.fy -= ny * f;
      }
      each?.(h);
      const dr = Math.exp(-this.drag * h);
      for (const m of this.m) { if (m.fixed) continue; m.vx = (m.vx + m.fx / m.w * h) * dr; m.vy = (m.vy + m.fy / m.w * h) * dr; m.x += m.vx * h; m.y += m.vy * h; }
    }
  }
  near(x, y, r = 1, f = () => true) { let b = null, bd = r; for (const m of this.m) { const d = Math.hypot(m.x - x, m.y - y); if (d < bd && f(m)) { bd = d; b = m; } } return b; }
  linked(a, b) { return this.s.some(s => !s.broken && ((s.a === a && s.b === b) || (s.a === b && s.b === a))); }
}
const hills = (seed, amp = 50) => (x, z) => (z < -12 ? smooth((-z - 12) / 150) * fbm(x * .008, z * .008, 4, seed) * amp * 2 : 0);
const scatterBack = (s, kinds, n, w = 100) => { for (let i = 0; i < n; i++) s.prop(s.r.pick(kinds), s.r.sym(w), s.r.range(-110, -14), { s: s.r.range(.8, 1.8), ry: s.r() * 6, lod: 1 }); };

// ------------------------------------------------------------------ Rocket
export class Rocket extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.rocket; this.goal = this.n(K.pads, 1);
    this.world = { env: 'golden', shadow: 50, ground: { h: hills(2, 60), kind: 'desert', size: 700 }, envOver: { az: 120, el: 20, look: { fog: [.0008, .02, 0, 1500] } } };
    scatterBack(this, ['rock2', 'boulder', 'cactus', 'drybush'], 90, 120);
    this.pads = [{ x: -40, y: 0 }, { x: -5, y: 10 }, { x: 25, y: 4 }, { x: 45, y: 18 }].slice(0, this.goal + 1);
    if (this.quick) this.pads[1] = { x: -28, y: 0 };
    this.pads.forEach((p, i) => { if (p.y > 0) this.box(p.x, p.y / 2, 0, 10, p.y, 8, 'concrete'); this.prop('disc', p.x, 0, { y: p.y, s: 5, sy: 2, tint: i ? '#c8a030' : '#808890' }); });
    this.prop('tower', -52, -6, { s: .8 });
    this.me = this.add({ m: 'rocket', x: -40, y: .9, z: 0, vx: 0, vy: 0, a: 0, w: 0, s: 1 }); this.at = 0; this.landed = true; this.fuel = 100; this.crashes = 0;
    this.cam = sideCam(110, 60, [3, 24, 0], { tilt: .1 }); this.ctl = { stick: true, a: 'Thrust', b: 'Steady' };
    this.hint = 'Thrust up, tilt with left and right, and set down gently on each lit pad.';
  }
  floor(x) { for (const p of this.pads) if (Math.abs(x - p.x) < 5) return p; return { x, y: 0, ground: true }; }
  reset() { const p = this.pads[this.at]; Object.assign(this.me, { x: p.x, y: p.y + .9, vx: 0, vy: 0, a: 0, w: 0, hide: false }); this.landed = true; this.fuel = 100; }
  step(dt, I) {
    const K = this.K, me = this.me, tgt = this.pads[this.at + 1];
    if (tgt) { this.circle(tgt.x, tgt.y + .4, 0, 5, '#60ff90', .15); this.tag('Landing pad', tgt.x, tgt.y + 12, 0, 'done', '▼'); }
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.reset(); return; }
    const th = (I.a || I.y > .3) && this.fuel > 0;
    if (th) this.landed = false;
    if (this.quick && me.y > 6) { this.award(300); this.tone = 0; me.emit = null; return this.win('Lift-off!'); }
    if (!this.landed) {
      me.w += -I.x * 6 * dt; me.w *= Math.exp(-(I.b || I.y < -.3 ? 8 : 2.5) * dt);
      if (!I.x) me.w -= me.a * (this.assist || I.touch ? 4 : 1.2) * dt; // gentle self-righting
      me.a = wrap(me.a + me.w * dt);
      if (th) { me.vx -= Math.sin(me.a) * K.thrust * dt; me.vy += Math.cos(me.a) * K.thrust * dt; this.fuel = Math.max(0, this.fuel - 4 * dt); }
      me.vy -= K.gravity * dt; me.x += me.vx * dt; me.y += me.vy * dt;
      if (Math.abs(me.x) > 70) { me.x = clamp(me.x, -70, 70); me.vx *= -.5; } if (me.y > 80) { me.y = 80; me.vy = Math.min(0, me.vy); }
      const f = this.floor(me.x);
      if (me.y < f.y + .9) {
        const sp = Math.hypot(me.vx, me.vy), deep = me.y < f.y - 1;
        if (!deep && sp < K.landMps * (this.assist ? 1.6 : 1.2) && Math.abs(me.a) < .4) {
          Object.assign(me, { y: f.y + .9, vx: 0, vy: 0, a: 0, w: 0 }); this.landed = true; this.sfx('land'); this.fx('dust', me.x, f.y, 0, { n: 10, s: 2 });
          if (f === tgt) { this.at++; this.award(300 + Math.round(this.fuel) * 3, me); this.fuel = 100; this.sfx('chime'); this.say('Touchdown!', 1.5); this.progress = this.at / this.goal; if (this.at >= this.goal) this.win(`All pads reached${this.crashes ? ` after ${this.crashes} crash${this.crashes > 1 ? 'es' : ''}` : ' without a scratch'}.`, this.crashes ? (this.crashes < 3 ? 2 : 1) : 3); }
          else if (f.ground) { this.fuel = Math.max(this.fuel, 40); }
        } else { this.crashes++; this.fx('boom', me.x, me.y + 2, 0, { s: 2.5 }); this.sfx('boom'); me.hide = true; this.wait = 1.5; this.say(deep ? 'Clipped the tower' : sp > K.landMps * 1.2 ? `Too fast: ${sp.toFixed(1)} m/s` : 'Too tilted', 1.5); }
      }
    }
    me.rz = me.a; this.tone = th ? 60 : 0;
    me.emit = th && !me.hide ? { k: 'jet', s: 1.8, rate: 80, vx: Math.sin(me.a) * 15, vy: -Math.cos(me.a) * 15 } : null;
    if (this.state !== 'play') { this.tone = 0; me.emit = null; }
  }
  hud() { const v = Math.hypot(this.me.vx, this.me.vy); return [['Pads', `${this.at}/${this.goal}`], bar('Fuel', this.fuel / 100, '#ffa040'), ['Speed', v.toFixed(1) + (v < this.K.landMps * 1.2 ? ' ✓' : '')]]; }
  bot() {
    const me = this.me, t = this.pads[this.at + 1]; if (!t || this.wait > 0) return inp();
    const dx = t.x - me.x, top = Math.max(...this.pads.slice(this.at, this.at + 2).map(p => p.y)) + 12;
    const ty = Math.abs(dx) > 3 || Math.abs(me.vx) > 2 ? (Math.abs(dx) > 3 ? top : Math.max(t.y + 6, me.y)) : t.y;
    const wantVy = clamp((ty - me.y) * .8, ty === t.y ? -3 : -6, 8), wantVx = clamp(dx * .5, -9, 9);
    const ax = (wantVx - me.vx) * 1.5, ay = (wantVy - me.vy) * 3 + this.K.gravity;
    const want = clamp(-Math.atan2(ax, Math.max(ay, 4)), -.5, .5), e = want - me.a;
    return inp({ x: clamp(-(e * 8 - me.w * 2), -1, 1), a: ay > this.K.gravity * .5 && (wantVy - me.vy) > -.2 || this.landed });
  }
}

// ------------------------------------------------------------------ RocketScience
export class RocketScience extends Sim {
  constructor(o) {
    super(o); this.goal = this.n(G.rocketscience.goal, 1);
    this.world = { env: 'day', shadow: 60, ground: { h: hills(5, 40), kind: 'grass', size: 800 } }; scatterBack(this, ['pine', 'oak', 'bush'], 80, 140);
    this.prop('disc', 0, 0, { s: 4, sy: 3, tint: '#707880' }); this.prop('bunker', -14, -10);
    this.gain = 1; this.hits = 0; this.shots = 0; this.cam = sideCam(130, 75, [0, 32, 0], { tilt: .08 }); this.ctl = { stick: true, a: 'Launch' };
    this.hint = 'The autopilot leads its target. Tune the anti-spin gain, then launch when the plane is in reach.'; this.ui2(); this.reset();
  }
  ui2() { this.setUI({ kind: 'tools', items: [{ id: '-', label: 'Gain −' }, { id: 'g', label: `Anti-spin ${this.gain.toFixed(2)}`, off: true }, { id: '+', label: 'Gain +' }, { id: 'go', label: 'Launch' }] }); }
  reset() {
    if (this.rk) this.rk.dead = true; if (this.pl) this.pl.dead = true;
    const dir = this.r.sign(); this.rk = this.me = this.add({ m: 'rocket', x: 0, y: .9, z: 0, vx: 0, vy: 0, a: Math.PI / 2, w: 0, s: .7 });
    this.pl = this.add({ m: 'jet', x: -dir * (this.quick ? 40 : 70), y: this.r.range(35, 58), z: 0, vx: dir * this.r.range(10, 16) * (1 + this.hits * .12), vy: 0, s: .7, ry: dir * Math.PI / 2, ph0: this.r() * 6 });
    this.fly = 0; this.est = 0;
  }
  step(dt, I) {
    const r = this.rk, p = this.pl; let g = this.gain;
    if (I.cmd === '+' || (I.x > .5 && !this.held)) g *= 1.78; if (I.cmd === '-' || (I.x < -.5 && !this.held)) g /= 1.78; this.held = Math.abs(I.x) > .5;
    g = clamp(g, .1, 10); if (g !== this.gain) { this.gain = g; this.ui2(); this.sfx('click'); }
    p.x += p.vx * dt; p.vy = Math.cos(this.t + p.ph0) * 3 * (this.hits > 1 ? 2 : 0); p.y += p.vy * dt; p.rx = -p.vy * .03;
    if (!this.fly) {
      if (Math.abs(p.x) > 75) p.x = -Math.sign(p.vx) * 70;
      if (I.pa || I.cmd === 'go' || I.click) { this.fly = .001; this.shots++; this.sfx('missile'); this.fx('smoke', 0, 1, 0, { s: 3 }); }
      return;
    }
    this.fly += dt; const A = 40 + this.fly * 3; // thrust rises as fuel burns off
    let dx = p.x - r.x, dy = p.y - r.y; const d = Math.hypot(dx, dy) || 1, v = ((r.vx - p.vx) * dx + (r.vy - p.vy) * dy) / d;
    this.est = (-v + Math.sqrt(v * v + 2 * A * d)) / A;
    const tx = p.x + p.vx * this.est, ty = p.y + p.vy * this.est, err = wrap(Math.atan2(ty - r.y, tx - r.x) - r.a);
    const noz = clamp(err * 3 - r.w * this.gain * .8, -.4, .4);
    r.w += noz * 14 * dt; r.w *= Math.exp(-.5 * dt); r.a = wrap(r.a + r.w * dt);
    r.vx += Math.cos(r.a) * A * dt; r.vy += (Math.sin(r.a) * A - 9) * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.rz = r.a - Math.PI / 2;
    r.emit = { k: 'trail', s: 1, rate: 50 }; r.halo = { c: '#ffa040', s: 4, k: 3 };
    this.line([r.x, r.y, 0], [tx, ty, 0], '#ff6040', .08); this.circle(tx, ty, 0, 1.5, '#ff6040', .12, 12, 'z');
    if (d < 4) { this.hits++; this.fly = 0; this.fx('boom', p.x, p.y, 0, { s: 3, ground: false }); this.sfx('boom'); this.award(200, p); this.progress = this.hits / this.goal; if (this.hits >= this.goal) { r.hide = p.hide = true; this.win(`Intercepts: ${this.hits}. Launches: ${this.shots}.`, this.shots <= this.goal ? 3 : this.shots <= this.goal + 2 ? 2 : 1); } else this.reset(); }
    else if (this.fly > 7 || r.y < 0) { this.say(this.gain < .4 ? 'Too little damping: it wobbles.' : this.gain > 5 ? 'Too much damping: it turns lazily.' : 'Missed. Launch a little earlier.', 2); this.sfx('no'); this.reset(); }
  }
  hud() { return [['Intercepts', `${this.hits}/${this.goal}`], ['Launches', this.shots], ['t impact', this.est.toFixed(2)]]; }
  bot() { return inp({ pa: !this.fly && Math.abs(this.pl.x) < 45 }); }
}

// ------------------------------------------------------------------ MassSpring
export class MassSpring extends Sim {
  constructor(o) {
    super(o); this.goal = this.n(G.massspring.goal, 2); this.W = new Truss(0, .6);
    this.world = { env: 'studio', shadow: 16, ground: { flat: 'concrete', size: 200, mat: { color: 0x50586a } } };
    this.cam = topCam(26, 17, 1.2); this.ctl = { stick: true, a: 'Place', b: 'Link', c: 'Shake', pointer: true }; this.sel = null; this.links = 0; this.mode = 'auto';
    this.node(0, 0, true);
    this.setUI({ kind: 'tools', items: [{ id: 'shake', label: 'Shake' }, { id: 'clear', label: 'Clear' }] });
    this.hint = 'Click empty space to add a mass; it springs to the nearest one. Click two masses to link them. Build a web, then shake it.';
  }
  node(x, z, fixed) { const m = this.W.mass(x, z, { fixed }); m.e = this.add({ m: 'orb', x, y: .6, z, s: fixed ? 1.4 : 1.1, tint: fixed ? '#c0a040' : '#40b0e0' }); return m; }
  link(a, b) { if (a === b || this.W.linked(a, b)) return; this.W.link(a, b, { L: 4, k: 30, c: 1.5 }); this.links++; this.award(20); this.sfx('boing', .6); }
  step(dt, I) {
    const c = cursor(this, I, dt, 12, 8, 12), W = this.W;
    if (I.click || I.pa || I.pb || I.rclick) {
      const m = W.near(c.x, c.z, 1.2);
      if (m) { if (this.sel && this.sel !== m) { this.link(this.sel, m); this.sel = null; } else { this.sel = this.sel ? null : m; this.sfx('click'); } }
      else if (W.m.length < 40) { const n = this.sel || W.near(c.x, c.z, 99), q = this.node(c.x, c.z); this.link(n, q); this.sel = null; }
    }
    if (I.pc || I.cmd === 'shake') { for (const m of W.m) if (!m.fixed) { m.vx += this.r.sym(12); m.vy += this.r.sym(12); } this.shook = true; this.sfx('whoosh'); }
    if (I.cmd === 'clear') { for (const m of W.m) m.e.dead = true; this.W = new Truss(0, .6); this.links = 0; this.sel = null; this.shook = false; this.node(0, 0, true); return; }
    W.step(dt, 4);
    for (const m of W.m) { if (Math.abs(m.x) > 13) m.vx -= m.x * dt * 5; if (Math.abs(m.y) > 9) m.vy -= m.y * dt * 5; m.e.x = m.x; m.e.z = m.y; }
    for (const s of W.s) { // zig-zag spring
      const dx = s.b.x - s.a.x, dz = s.b.y - s.a.y, d = Math.hypot(dx, dz) || 1, st = clamp(Math.abs(d - s.L) / 3, 0, 1), col = st > .5 ? '#ff7040' : '#e0e0e0'; let px = s.a.x, pz = s.a.y;
      for (let i = 1; i <= 10; i++) { const t = i / 10, o = i === 10 ? 0 : (i % 2 ? .3 : -.3), x = s.a.x + dx * t - dz / d * o, z = s.a.y + dz * t + dx / d * o; this.line([px, .6, pz], [x, .6, z], col, .05); px = x; pz = z; }
    }
    if (this.sel) { this.circle(this.sel.x, .6, this.sel.y, 1, '#ffe040', .06, 16); this.line([this.sel.x, .6, this.sel.y], [c.x, .6, c.z], '#ffe040', .03); }
    this.circle(c.x, .2, c.z, .5, '#ffffff', .04, 12);
    if (this.links >= this.goal && !this.told) { this.told = true; this.say('Now shake it!'); }
    this.progress = Math.min(1, this.links / this.goal) * .9;
    if (this.links >= this.goal && this.shook && !this.fin) { this.fin = true; this.after(this.quick ? .1 : 2.5, () => this.win(`A web of ${this.links} springs, shaken and still standing.`, this.links >= 14 ? 3 : this.links >= 10 ? 2 : 1)); }
  }
  hud() { return [['Masses', this.W.m.length], ['Springs', `${this.links}/${this.goal}`]]; }
  bot() { if (Math.round(this.t * 60) % 15) return inp(); if (this.links >= this.goal) return inp({ pc: true }); const a = this.links * 2.4; return clickAt(Math.cos(a) * 6, Math.sin(a) * 5); }
}

// ------------------------------------------------------------------ Squirt
export class Squirt extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.squirt; this.goal = this.n(K.goal, 1); this.song = 'squirt';
    this.world = { env: 'day', shadow: 20, ground: { h: hills(9, 70), kind: 'grass', size: 500 } }; scatterBack(this, ['oak', 'bush', 'flowers', 'oak2'], 90, 60);
    this.box(-13, 4, -1, 3, 8, 4, 'castle'); this.prop('faucet', -11.6, 0, { y: 2.5, s: 2.5, ry: Math.PI / 2 });
    for (let i = 0; i < 12; i++) this.prop('fence', -12 + i * 3, -6);
    this.W = new Truss(9.8, 1.5); let prev = this.W.mass(-10.6, 5, { fixed: true });
    for (let i = 1; i <= 16; i++) { const m = this.W.mass(-10.6 + i * .4, 5 - i * .1, { w: .3 }); this.W.link(prev, m, { L: .55, k: 300, c: 4 }); prev = m; }
    this.tip = prev; this.tip.fixed = true; this.tip.x = -6; this.tip.y = 4; this.ang = .6;
    this.noz = this.add({ m: 'nozzle', s: 4, ry: Math.PI / 2 }); this.drops = []; this.tg = []; this.got = 0; this.acc = 0;
    for (let i = 0; i < 3; i++) this.spawn();
    this.cam = sideCam(28, 16, [1, 7, 0]); this.pickPlane = { axis: 'z', at: 0 }; this.ctl = { stick: true, a: 'Spray', pointer: true };
    this.hint = 'Move the nozzle and hold to spray. Soak the targets.';
  }
  spawn() { const x = this.quick ? 2 : this.r.range(2, 13), y = this.quick ? 4 : this.r.range(2, 12); this.tg.push(this.add({ m: 'balloon', x, y, z: 0, s: .8, wet: 0, tint: this.r.pick(['#ff5040', '#ffc030', '#c060ff', '#60d070']), ph0: this.r() * 6, by: y })); }
  step(dt, I) {
    const t = this.tip; let spray = I.a;
    if (I.has && (I.down || (!I.touch && I.moved))) { // pointer aims; holding sprays
      const ax = clamp(-9 + (I.gx + 9) * .25, -9, -3), ay = clamp(I.gy * .5 + 1, 1.5, 8); t.x = damp(t.x, ax, 6, dt); t.y = damp(t.y, ay, 6, dt);
      const d = I.gx - t.x, h = I.gy - t.y, v = 17, q = v ** 4 - 9.8 * (9.8 * d * d + 2 * h * v * v); this.ang = damp(this.ang, q > 0 && d > .5 ? Math.atan((v * v - Math.sqrt(q)) / (9.8 * d)) : .8, 10, dt); this.aimP = true;
      if (I.down) spray = true;
    }
    if (I.x || I.y) { this.aimP = false; t.x = clamp(t.x + I.x * 6 * dt, -9, -3); t.y = clamp(t.y + I.y * 6 * dt, 1.5, 8); }
    if (!this.aimP) this.ang = .15 + (t.y - 1.5) / 6.5 * .9;
    this.W.step(dt, 6, () => { for (const m of this.W.m) if (m.y < .1) { m.y = .1; m.vy = Math.max(0, m.vy); m.vx *= .9; } });
    for (const s of this.W.s) this.line([s.a.x, s.a.y, 0], [s.b.x, s.b.y, 0], '#2a8a3a', .09, true);
    Object.assign(this.noz, { x: t.x, y: t.y, rx: -this.ang });
    if (spray) { this.acc += dt * 70; while (this.acc > 1) { this.acc--; const v = 17 + this.r.sym(.6), a = this.ang + this.r.sym(.03); this.drops.push({ x: t.x + Math.cos(a), y: t.y + Math.sin(a), vx: Math.cos(a) * v, vy: Math.sin(a) * v }); } if (this.t - (this.snd || 0) > .25) { this.snd = this.t; this.sfx('spray', .4); } }
    for (const d of this.drops) {
      d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.y < 0) { d.dead = true; continue; }
      this.line([d.x, d.y, 0], [d.x - d.vx * .03, d.y - d.vy * .03, 0], '#70b8ff', .06);
      for (const g of this.tg) if (!g.dead && Math.hypot(g.x - d.x, g.y - d.y) < 1.3) { d.dead = true; g.wet += 1 / (this.quick ? 10 : 45); g.flash = .5; if (g.wet >= 1) { g.dead = true; this.got++; this.award(100, g); this.sfx('pop'); this.fx('splash', g.x, g.y, 0, { s: 1 }); this.fx('burst', g.x, g.y, 0, { c: g.tint }); if (this.got + 2 < this.goal) this.spawn(); } break; }
    }
    this.drops = this.drops.filter(d => !d.dead).slice(-250); this.tg = this.tg.filter(g => !g.dead);
    for (const g of this.tg) { g.y = g.by + Math.sin(this.t * 1.5 + g.ph0) * .8; g.x += Math.cos(this.t * .7 + g.ph0) * dt * 1.5; g.s = .8 + g.wet * .4; }
    this.progress = this.got / this.goal;
    if (this.got >= this.goal) { this.score += Math.round(Math.max(0, this.K.sec - this.t) * 20); this.win('Every target is soaked.', this.par(this.t, 30)); }
    else if (this.t > this.K.sec) this.lose(`The water ran out with ${this.got} of ${this.goal} soaked.`);
  }
  hud() { return [['Soaked', `${this.got}/${this.goal}`], ['Time', fmtTime(Math.max(0, this.K.sec - this.t))]]; }
  bot() { const g = this.tg[0]; return g ? inp({ has: true, moved: true, down: true, gx: g.x, gy: g.y }) : inp(); }
}

// ------------------------------------------------------------------ RainDrops
export class RainDrops extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.raindrops; this.goal = this.n(K.goal, 3);
    this.world = { env: 'overcast', shadow: 20, weather: 'rain', ground: { h: hills(4, 30), kind: 'grass', size: 400 } }; scatterBack(this, ['pine', 'oak'], 60, 60);
    // RainDrops.HC's frame, 1 px = 5 cm, y up
    const P = (x, y) => [x * .06, 14 - y * .06]; this.P = P;
    this.segs = [[-20, -50, 0, -150], [20, -50, 0, -150], [-100, -100, -8, -8], [100, -100, 8, -8], [-200, 0, -8, 96], [200, 0, 8, 96], [0, 50, -20, 75], [0, 50, 20, 75], [250, 105, -150, 185]].map(s => [...P(s[0], s[1]), ...P(s[2], s[3])]);
    this.gates = [[...P(-8, -8), ...P(8, -8)], [...P(-8, 96), ...P(8, 96)]];
    this.box(0, 12, -1.5, 44, 26, .5, 'ashlar', { o: { color: 0x8a8478 } });
    const [bx, by] = P(-165, 200); this.bucket = { x: bx, y: by }; this.prop('barrel', bx, 0, { y: 0, s: 2.4 });
    this.drops = []; this.got = 0; this.lost = 0; this.mud = 0; this.acc = 0; this.open = [false, false];
    this.cam = sideCam(40, 26, [0, 12.5, 0]); this.ctl = { stick: false, a: 'Upper gate', b: 'Lower gate' };
    this.hint = 'Hold the gates open to let clean rain through to the barrel. Shut them when muddy runoff comes.';
    this.wave = 0;
  }
  step(dt, I) {
    this.open = [I.a || I.k1 || I.down, I.b || I.k2 || I.rdown];
    if (this.assist && !this.open[0] && !this.open[1]) this.open = [this.mudT <= 0, true];
    this.wave += dt; const cyc = this.wave % 14; this.mudT = !this.quick && cyc > 11 ? 14 - cyc : 0;
    if (this.mudT && !this.warned) { this.warned = true; this.say('Muddy runoff! Shut a gate.', 1.5); this.sfx('alarm', .5); } if (!this.mudT) this.warned = false;
    this.acc += dt * (this.quick ? 60 : 22);
    while (this.acc > 1) { this.acc--; this.drops.push({ x: this.quick ? this.r.range(-6, -2) : this.r.sym(18), y: this.quick ? 7 : 25, vx: 0, vy: -8, mud: this.mudT > 0, age: 0 }); }
    const segs = [...this.segs, ...this.gates.filter((g, i) => !this.open[i])];
    for (const d of this.drops) {
      d.age += dt; d.vy -= 14 * dt; d.vx *= 1 - .2 * dt; let nx = d.x + d.vx * dt, ny = d.y + d.vy * dt;
      for (const [x0, y0, x1, y1] of segs) {
        const ex = x1 - x0, ey = y1 - y0, L = Math.hypot(ex, ey), ux = ex / L, uy = ey / L, t = (nx - x0) * ux + (ny - y0) * uy; if (t < -.1 || t > L + .1) continue;
        let mx = -uy, my = ux; if (my < 0) { mx = -mx; my = -my; }
        const s0 = (d.x - x0) * mx + (d.y - y0) * my, s1 = (nx - x0) * mx + (ny - y0) * my;
        if (s0 > -.15 && s1 < .12) { nx += mx * (.12 - s1); ny += my * (.12 - s1); const vn = d.vx * mx + d.vy * my; if (vn < 0) { d.vx -= vn * mx * 1.0; d.vy -= vn * my; } if (Math.abs(uy) >= .01) { const sg = uy < 0 ? 1 : -1, vt = (d.vx * ux + d.vy * uy) * sg; if (vt < 5) { d.vx += ux * sg * (5 - vt) * .2; d.vy += uy * sg * (5 - vt) * .2; } } if (Math.abs(uy) < .01 && L > 2) d.vx += d.x > (x0 + x1) / 2 ? .3 : -.3; }
      }
      d.x = nx; d.y = ny;
      if (d.x < this.bucket.x + 1 && d.x > this.bucket.x - 6 && d.y < 3.2) { d.dead = true; if (d.mud) { this.mud++; if (this.mud % 2) this.got = Math.max(0, this.got - 1); } else { this.got++; if (this.got % 6 === 0) { this.award(20); this.sfx('drip', .5); } } }
      else if (d.y < 0 || d.age > 14) d.dead = true;
    }
    this.drops = this.drops.filter(d => !d.dead); if (this.drops.length > 500) this.drops.splice(0, this.drops.length - 500);
    for (const [x0, y0, x1, y1] of this.segs) this.line([x0, y0, 0], [x1, y1, 0], '#b04a3a', .18, true);
    this.gates.forEach(([x0, y0, x1, y1], i) => { this.line([x0, y0, 0], [x1, y1, 0], this.open[i] ? '#40ff80' : '#ffd040', this.open[i] ? .05 : .2, !this.open[i]); this.tag(`${i ? 'Lower' : 'Upper'} gate ${this.open[i] ? 'open' : 'shut'}`, x1 + 2.5, y0 - .6, 0, this.open[i] ? 'done' : 'deed', this.open[i] ? '○' : '■'); });
    for (const d of this.drops) this.line([d.x, d.y, 0], [d.x - d.vx * .03, d.y - d.vy * .03 + .12, 0], d.mud ? '#a0602a' : '#60a8ff', .09);
    this.progress = this.got / this.goal;
    if (this.got >= this.goal) { this.score += 500 + Math.round(Math.max(0, this.K.sec - this.t) * 10); this.win('The rain barrel is full.', this.mud < 25 ? 3 : this.mud < 80 ? 2 : 1); }
    else if (this.t > this.K.sec) this.lose(`The storm passed with the barrel ${Math.round(this.progress * 100)}% full.`);
  }
  hud() { return [bar('Barrel', this.got / this.goal, '#60a8ff'), ['Time', fmtTime(Math.max(0, this.K.sec - this.t))], ['Sky', this.mudT ? 'Muddy' : 'Clean']]; }
  bot() { const cyc = this.wave % 14; return inp({ a: cyc < 11 || this.quick, b: this.quick || (cyc > 3 && cyc < 12.5) || this.wave < 12 }); }
}

// ------------------------------------------------------------------ Span
export const MATS = {
  concrete: { name: 'Concrete', k: 2400, comp: 900, ten: 70, cost: 30, c: '#b8b4ac', w: .28 },
  steel: { name: 'Steel', k: 1600, comp: 260, ten: 260, cost: 70, c: '#56606c', w: .16 },
  wire: { name: 'Wire', k: 900, comp: 0, ten: 220, cost: 15, c: '#c03a2a', w: .06, wire: true },
};
export class Span extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.span; this.song = 'span'; this.hold = this.quick ? 1 : K.holdSec;
    const h = (x, z) => { const a = Math.abs(x); return a > 19 ? 9.8 : a > 15 ? -3 + (a - 15) * 3.2 : -3; };
    this.world = { env: 'day', shadow: 40, ground: { h: (x, z) => h(x, z) + (z < -30 ? smooth((-z - 30) / 80) * fbm(x * .01, z * .01) * 60 * smooth((Math.abs(x) - 15) / 40) : 0), kind: 'grass', size: 500, detail: 1.5 }, water: { y: 0, size: 600, flow: [0, 1.5] } };
    for (const s of [-1, 1]) this.box(s * 30, 4, 0, 24, 12, 10, 'ashlar');
    this.box(0, 1.5, 0, 3, 7, 6, 'ashlar');
    for (let i = 0; i < 60; i++) { const x = this.r.sign() * this.r.range(24, 90); this.prop(this.r.pick(['pine', 'oak', 'bush']), x, this.r.range(-60, -8), { ry: i, lod: 1 }); }
    this.design = { nodes: [], links: [] }; this.tool = 'steel'; this.sel = null; this.tries = 0; this.undoS = [];
    this.base = [[-18, 10, 1], [-22, 10, 1], [-18, 6, 1], [18, 10, 1], [22, 10, 1], [18, 6, 1], [0, 5, 1]];
    for (let i = 1; i <= 8; i++) this.base.push([-18 + i * 4, 10, 0, i / 8]);
    this.cam = sideCam(54, 30, [0, 9, 0], { tilt: .1 }); this.pickPlane = { axis: 'z', at: 0 }; this.cur = { x: -18, y: 10 };
    this.ctl = { stick: true, a: 'Select', b: 'Test', pointer: true, drag: true };
    this.hint = 'Pick a material, then drag or click between joints to build. Hold the red loads up for ' + K.holdSec + ' seconds. Cheaper is better.';
    this.build(); this.tools();
  }
  tools() {
    const it = Object.entries(MATS).map(([id, m]) => ({ id, label: m.name, sub: `$${m.cost}/m`, on: this.tool === id, color: m.c }));
    this.setUI({ kind: 'tools', items: this.run ? [{ id: 'run', label: '■ Stop', on: true }] : [...it, { id: 'del', label: 'Delete', on: this.tool === 'del' }, { id: 'undo', label: 'Undo' }, { id: 'plan', label: 'Blueprint' }, { id: 'clear', label: 'Clear' }, { id: 'run', label: '▶ Test', main: true }] });
  }
  get nodes() { return [...this.base, ...this.design.nodes]; }
  cost() { const N = this.nodes; return Math.round(this.design.links.reduce((s, [a, b, m]) => s + Math.hypot(N[a][0] - N[b][0], N[a][1] - N[b][1]) * MATS[m].cost, 0)); }
  build() {
    for (const e of this.ents) e.dead = true;
    const W = this.W = new Truss(9.8, 1.2); W.onBreak = s => { this.broke++; if (this.t - (this.bt || 0) > .1) { this.bt = this.t; this.sfx('snap'); this.fx('spark', (s.a.x + s.b.x) / 2, (s.a.y + s.b.y) / 2, 0, { n: 10 }); } };
    this.nodes.forEach(([x, y, f, load], i) => { const m = W.mass(x, y, { fixed: !!f, load, i, w: 1, y0: y }); m.e = this.add({ m: 'orb', x, y, z: 0, s: load ? .9 : .7, tint: f ? '#303030' : load ? '#e02020' : '#e0c040' }); });
    for (const [a, b, k] of this.design.links) { const M = MATS[k]; W.link(W.m[a], W.m[b], { k: M.k, c: 30, ten: M.ten, comp: M.comp, wire: M.wire, mat: M }); }
    this.broke = 0; this.sel = null;
  }
  save() { this.undoS.push(JSON.stringify(this.design)); if (this.undoS.length > 50) this.undoS.shift(); }
  plan() {
    // a plain truss: steel deck and diagonals on concrete piers
    this.save(); const D = this.design = { nodes: [], links: [] }, B = this.base.length, deck = [0, 7, 8, 9, 10, 11, 12, 13, 14, 3];
    for (let i = 0; i < 9; i++) D.links.push([deck[i], deck[i + 1], 'steel']);
    const low = []; for (let i = 0; i < 9; i++) { low.push(B + i); D.nodes.push([-16 + i * 4, 7, 0]); }
    for (let i = 0; i < 9; i++) { D.links.push([deck[i], low[i], 'steel'], [low[i], deck[i + 1], 'steel']); if (i) D.links.push([low[i - 1], low[i], 'steel']); }
    D.links.push([2, low[0], 'concrete'], [5, low[8], 'concrete'], [6, low[3], 'concrete'], [6, low[4], 'concrete'], [6, low[5], 'concrete']);
    this.usedPlan = true; this.build();
  }
  nodeAt(x, y, make) {
    const m = this.W.near(x, y, 1.3); if (m) return m.i;
    if (!make || this.design.nodes.length > 40) return -1;
    x = Math.round(x); y = Math.round(clamp(y, 1, 22)); if (Math.abs(x) > 17.5 && y < 10) return -1;
    this.design.nodes.push([clamp(x, -24, 24), y, 0]); return this.nodes.length - 1;
  }
  connect(a, b) {
    if (a < 0 || b < 0 || a === b) return false; const N = this.nodes;
    if (this.design.links.some(l => (l[0] === a && l[1] === b) || (l[0] === b && l[1] === a))) return false;
    if (Math.hypot(N[a][0] - N[b][0], N[a][1] - N[b][1]) > 12.5) { this.say('Too long for one member (12 m max)', 1.5); this.sfx('no'); return false; }
    if (N[a][2] && N[b][2]) return false;
    this.design.links.push([a, b, this.tool]); this.sfx('build'); return true;
  }
  toggle() {
    if (this.run) { this.run = false; this.build(); }
    else { if (!this.design.links.length) { this.say('Build something first, or try the Blueprint.'); this.sfx('no'); return; } if (this.cost() > this.K.budget * 1.5) { this.say('Far over budget.'); this.sfx('no'); return; } this.build(); this.run = true; this.rt = 0; this.tries++; this.sfx('go'); }
    this.tools();
  }
  step(dt, I) {
    const c = cursorXY(this, I, dt, [-25, 25, 0, 23], 14);
    const cmd = I.cmd || ({ 1: 'concrete', 2: 'steel', 3: 'wire', 4: 'del', x: 'del', u: 'undo', z: 'undo' })[I.key] || (I.pb ? 'run' : '');
    if (cmd === 'run') this.toggle();
    else if (!this.run && cmd) {
      if (MATS[cmd] || cmd === 'del') { this.tool = cmd; this.sel = null; }
      if (cmd === 'undo' && this.undoS.length) { this.design = JSON.parse(this.undoS.pop()); this.build(); }
      if (cmd === 'clear') { this.save(); this.design = { nodes: [], links: [] }; this.usedPlan = false; this.build(); }
      if (cmd === 'plan') { this.plan(); this.say('Blueprint placed. Test it, or trim it to save money.'); }
      this.sfx('click'); this.tools();
    }
    if (!this.run) {
      const press = I.click || I.pa;
      if (this.tool === 'del' && press) {
        const N = this.nodes; let bi = -1, bd = 1;
        this.design.links.forEach(([a, b], i) => { const [x0, y0] = N[a], [x1, y1] = N[b], L = (x1 - x0) ** 2 + (y1 - y0) ** 2, t = clamp(((c.x - x0) * (x1 - x0) + (c.y - y0) * (y1 - y0)) / L, 0, 1), d = Math.hypot(c.x - x0 - (x1 - x0) * t, c.y - y0 - (y1 - y0) * t); if (d < bd) { bd = d; bi = i; } });
        if (bi >= 0) { this.save(); this.design.links.splice(bi, 1); this.build(); this.sfx('tick'); }
      } else if (this.tool !== 'del') {
        if (press) {
          if (this.sel === null) { const m = this.W.near(c.x, c.y, 1.5); if (m) { this.sel = m.i; this.dragging = !!I.click; this.sfx('click'); } else this.sfx('no', .5); }
          else { this.save(); const n0 = this.design.nodes.length, b = this.nodeAt(c.x, c.y, true); if (this.connect(this.sel, b)) { const keep = b; this.build(); this.sel = I.pa ? keep : null; } else { this.design.nodes.length = n0; this.undoS.pop(); this.sel = null; } this.dragging = false; }
        } else if (this.dragging && !I.down) {
          this.dragging = false; const a = this.W.m[this.sel];
          if (a && Math.hypot(a.x - c.x, a.y - c.y) > 1.5) { this.save(); const n0 = this.design.nodes.length, b = this.nodeAt(c.x, c.y, true); if (this.connect(this.sel, b)) this.build(); else { this.design.nodes.length = n0; this.undoS.pop(); this.sel = null; } }
        }
        if (I.rclick) this.sel = null;
      }
      if (this.sel !== null && this.W.m[this.sel]) { const a = this.W.m[this.sel]; this.line([a.x, a.y, .3], [c.x, c.y, .3], '#ffe060', .08); this.circle(a.x, a.y, .5, .8, '#ffe060', .08, 16, 'z'); }
      if (c.kb) this.circle(c.x, c.y, .5, .5, '#ffffff', .06, 12, 'z');
    } else {
      this.rt += dt;
      for (const m of this.W.m) if (m.load) { const d = Math.abs(Math.sin(m.load * Math.PI + this.rt * .8)); m.w = 1 + Math.min(1, this.rt / 1.5) * (2 + 4 * d * d); m.e.s = .7 + d * .7; }
      this.W.step(dt, 16, () => { for (const m of this.W.m) if (!m.fixed && m.y < 0) { m.vy *= .9; m.vx *= .9; } });
      const sag = Math.max(...this.W.m.filter(m => m.load).map(m => m.y0 - m.y));
      this.progress = Math.min(.99, this.rt / this.hold);
      if (sag > 4) { this.run = false; this.failed = true; this.sfx('lose'); this.say('The bridge fell. Add triangles or stronger members.', 3); this.after(1.2, () => { if (!this.run) this.build(); }); this.tools(); this.progress = 0; }
      else if (this.rt >= this.hold) { const cost = this.cost(); this.score = Math.max(100, Math.round((this.K.budget * 1.5 - cost) / 5)); this.run = false; this.win(`Your $${cost.toLocaleString('en')} bridge held.`, this.usedPlan ? 1 : cost < 8000 ? 3 : cost < this.K.budget ? 2 : 1); }
    }
    for (const m of this.W.m) { m.e.x = m.x; m.e.y = m.y; }
    for (const s of this.W.s) {
      if (s.broken) continue; const st = this.run ? clamp(s.f > 0 ? s.f / s.ten : -s.f / (s.comp || 1), 0, 1) : 0;
      for (const z of [-1.5, 1.5]) this.line([s.a.x, s.a.y, z], [s.b.x, s.b.y, z], s.mat.c, s.mat.w, true);
      if (st > .5) this.line([s.a.x, s.a.y, 1.8], [s.b.x, s.b.y, 1.8], st > .8 ? '#ff3020' : '#ffa020', .1);
    }
  }
  hud() { return [['Cost', '$' + this.cost().toLocaleString('en')], ['Budget', '$' + this.K.budget.toLocaleString('en')], this.run ? bar('Holding', this.rt / this.hold, '#60e080') : ['Tests', this.tries]]; }
  bot() { if (this.run) return inp(); if (Math.round(this.t * 60) % 20) return inp(); return inp({ cmd: this.design.links.length ? 'run' : 'plan' }); }
}

// ------------------------------------------------------------------ Strut
export class Strut extends Sim {
  constructor(o) {
    super(o); this.goal = this.n(G.strut.gates, 1);
    this.world = { env: 'space', shadow: 40, set: 'planet' };
    this.design = { nodes: [[0, -3], [-2.5, 2], [2.5, 2], [0, 2]], links: [[0, 1], [0, 2], [1, 3], [3, 2], [0, 3]], thr: [[1, 1], [2, 1], [3, 1], [1, 2], [2, 3]] };
    // a detachable booster stage on connector 4
    this.design.nodes.push([-1.5, 6], [1.5, 6]); this.design.links.push([4, 5], [1, 4, 4], [2, 5, 4], [3, 4, 4], [3, 5, 4]); this.design.thr.push([4, 1], [5, 1]);
    this.gates = [{ x: 0, z: -45 }, { x: 45, z: -80 }, { x: 90, z: -40 }].slice(0, this.goal); if (this.quick) this.gates = [{ x: 0, z: -15 }];
    this.tool = 'fly'; this.sel = null; this.build(); this.tools();
    this.ctl = { stick: true, a: 'Thrust', b: 'Stage', c: 'Dampen', pointer: true };
    this.hint = 'Build a ship from masses, struts and thrusters, then fly it through the gates. Stage drops the booster.';
    this.edit(false);
  }
  tools() { this.setUI({ kind: 'tools', items: this.play ? [{ id: 'edit', label: '✎ Edit ship' }, { id: 'stage', label: 'Drop stage' }, { id: 'reset', label: 'Reset' }] : [['mass', 'Mass'], ['strut', 'Strut'], ['thr', 'Thruster'], ['del', 'Delete']].map(([id, label]) => ({ id, label, on: this.tool === id })).concat([{ id: 'fly', label: '▶ Fly', main: true }]) }); }
  edit(on) { this.play = !on; this.build(); this.cam = on ? { ...topCam(22, 18, 1.4, [0, 0, 1]), cut: 1 } : { mode: 'frame', w: 70, d: 50, tilt: 1.2, at: [0, 0, 0], fov: 45, k: 4, cut: 2 }; this.ctl.stick = this.ctl.both = !on; this.tools(); }
  build() {
    for (const e of this.ents) e.dead = true; const D = this.design, W = this.W = new Truss(0, .25);
    D.nodes.forEach(([x, y], i) => { const m = W.mass(x, y, { i }); m.e = this.add({ m: 'orb', x, z: y, s: 1, tint: '#c0c8d0' }); });
    for (const [a, b, k] of D.links) W.link(W.m[a], W.m[b], { k: 600, c: 12, key: k });
    // thrusters push along the ship's nose, or sideways for steering
    this.thr = D.thr.map(([i, k]) => { const ref = D.links.find(l => !l[2] && (l[0] === i || l[1] === i)) || D.links.find(l => l[0] === i || l[1] === i); const j = ref ? (ref[0] === i ? ref[1] : ref[0]) : i; const a = D.nodes[i], b = D.nodes[j], base = Math.atan2(b[1] - a[1], b[0] - a[0]); const dir = k === 1 ? -Math.PI / 2 : k === 2 ? 0 : Math.PI; return { m: W.m[i], r: W.m[j], off: dir - base, k, e: this.add({ m: 'thruster', s: 1 }) }; });
    this.core = W.m[0]; this.nose = W.m[3] || W.m[1]; this.gi = 0; this.sel = null; this.ft = 0;
    for (const g of this.gates) this.add({ m: 'ring', x: g.x, z: g.z, s: 8, sy: 4, tint: '#60ffb0' });
  }
  step(dt, I) {
    const W = this.W, D = this.design, cmd = I.cmd;
    if (cmd === 'edit') return this.edit(true); if (cmd === 'fly') { this.sfx('go'); return this.edit(false); } if (cmd === 'reset') return this.build();
    if (['mass', 'strut', 'thr', 'del'].includes(cmd)) { this.tool = cmd; this.sel = null; this.tools(); }
    if (!this.play) {
      if (I.pa) return this.edit(false);
      if (I.click && I.has) {
        const m = W.near(I.gx, I.gz, 1.2), x = Math.round(I.gx * 2) / 2, y = Math.round(I.gz * 2) / 2;
        if (this.tool === 'mass' && !m && D.nodes.length < 24) { const n = W.near(x, y, 99); D.nodes.push([x, y]); const i = D.nodes.length - 1; D.links.push([n.i, i]); const n2 = W.m.filter(q => q !== n).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]; if (n2) D.links.push([n2.i, i]); this.build(); this.sfx('build'); }
        else if (this.tool === 'strut' && m) { if (this.sel && this.sel !== m && !W.linked(this.sel, m)) { D.links.push([this.sel.i, m.i]); this.build(); this.sfx('build'); } else this.sel = m; }
        else if (this.tool === 'thr' && m) { const t = D.thr.findIndex(t => t[0] === m.i && t[1] === 1); if (t >= 0) D.thr.splice(t, 1); else D.thr.push([m.i, 1]); this.build(); this.sfx('build'); }
        else if (this.tool === 'del' && m && m.i > 5) { const i = m.i, f = k => (k > i ? k - 1 : k); D.nodes.splice(i, 1); D.links = D.links.filter(l => l[0] !== i && l[1] !== i).map(l => [f(l[0]), f(l[1]), l[2]]); D.thr = D.thr.filter(t => t[0] !== i).map(t => [f(t[0]), t[1]]); this.build(); this.sfx('tick'); }
        else this.sfx('no', .5);
      }
      if (this.sel) this.circle(this.sel.x, 0, this.sel.y, 1, '#ffe060', .08, 16);
    } else {
      this.ft += dt; W.drag = I.c ? 3 : .25;
      const on = { 1: I.a || I.y > .3 || I.k1, 2: I.x > .3, 3: I.x < -.3 };
      if (I.pb || cmd === 'stage' || I.key === '4') { let any = false; for (const s of W.s) if (s.key === 4 && !s.broken) { s.broken = any = true; } if (any) { this.sfx('clunk'); this.say('Stage away', 1); for (const i of [4, 5]) W.m[i].loose = true; } }
      // steering thrusters act as a torque pair about the centre
      const live = W.m.filter(m => !m.loose), cx = live.reduce((s, m) => s + m.x, 0) / live.length, cy = live.reduce((s, m) => s + m.y, 0) / live.length;
      for (const m of W.m) { m.ex = m.ey = 0; if (!m.loose) { const tq = (on[2] ? 1 : 0) - (on[3] ? 1 : 0); m.ex = -(m.y - cy) * tq * 1.5; m.ey = (m.x - cx) * tq * 1.5; } }
      for (const t of this.thr) { const a = Math.atan2(t.r.y - t.m.y, t.r.x - t.m.x) + t.off; t.on = !!on[t.k] && !(t.m.loose); if (t.on && t.k === 1) { t.m.ex += Math.cos(a) * 14; t.m.ey += Math.sin(a) * 14; } }
      W.step(dt, 8); this.tone = on[1] ? 70 : 0;
      this.cam.at = [cx, 0, cy]; const g = this.gates[this.gi];
      if (g) {
        this.circle(g.x, 0, g.z, 8 + Math.sin(this.t * 4), '#60ffb0', .3); const d = Math.hypot(g.x - cx, g.z - cy);
        this.line([cx + (g.x - cx) / d * 6, 0, cy + (g.z - cy) / d * 6], [cx + (g.x - cx) / d * 10, 0, cy + (g.z - cy) / d * 10], '#60ffb0', .3);
        if (d < 9) { this.gi++; this.award(300); this.sfx('chime'); this.fx('burst', g.x, 0, g.z, { c: '#60ffb0', n: 40, s: 4 }); this.progress = this.gi / this.goal; if (this.gi >= this.goal) { this.tone = 0; this.score += Math.max(0, Math.round(1000 - this.ft * 15)); this.win(`Flew your ship through every gate in ${fmtTime(this.ft)}.`, this.par(this.ft, 45)); } }
      }
      this.ctr = { x: cx, y: cy, vx: this.core.vx, vy: this.core.vy };
    }
    for (const m of W.m) { m.e.x = m.x; m.e.z = m.y; }
    for (const s of W.s) if (!s.broken) this.line([s.a.x, 0, s.a.y], [s.b.x, 0, s.b.y], s.key ? '#e0a030' : '#8890a0', s.key ? .12 : .2, true);
    for (const t of this.thr) { const a = Math.atan2(t.r.y - t.m.y, t.r.x - t.m.x) + t.off; Object.assign(t.e, { x: t.m.x - Math.cos(a) * .6, z: t.m.y - Math.sin(a) * .6, y: -.4 }); if (t.on && this.play) this.line([t.m.x, 0, t.m.y], [t.m.x - Math.cos(a) * 3.5 + (this.t * 37 % 1), 0, t.m.y - Math.sin(a) * 4], '#ff9030', .35); }
  }
  pose() { return this.ctr ? { x: this.ctr.x, y: 0, z: this.ctr.y, ry: 0 } : { x: 0, y: 0, z: 0, ry: 0 }; }
  hud() { return this.play ? [['Gates', `${this.gi}/${this.goal}`], ['Time', fmtTime(this.ft)]] : [['Masses', this.design.nodes.length], ['Struts', this.design.links.length], ['Thrusters', this.design.thr.length]]; }
  bot() {
    if (!this.play) return inp({ cmd: 'fly' }); const g = this.gates[this.gi], c = this.ctr; if (!g || !c) return inp();
    const hd = Math.atan2(this.core.y - this.nose.y, this.core.x - this.nose.x), want = Math.atan2((g.z - c.y) * .5 - c.vy, (g.x - c.x) * .5 - c.vx), e = wrap(want - hd);
    const w = this.lastH === undefined ? 0 : wrap(hd - this.lastH) * 60; this.lastH = hd;
    return inp({ x: clamp(e * 3 - w * 1.5, -1, 1), a: Math.abs(e) < .4 });
  }
}
