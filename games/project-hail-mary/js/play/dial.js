// Balancing an instrument: dials on one side, gauges on the other, and the apparatus between.
import * as THREE from 'three';
import * as D from '../../core/play/dial.js';
import { View, V3 } from './view.js';
import { bench, cosmos, field, ping, put, rod } from './backdrops.js';
import { build, marker, mat, glow } from '../gfx/props.js';
import { bindPress } from './controls.js';
import { sun, hailMary, beetle, halo, stream } from '../gfx/scenery.js';
import { model } from '../gfx/models.js';
import { COL } from '../gfx/fx.js';
import { h, btn, icon } from '../ui.js';
import { damp, rng, clamp } from '../util.js';
import { T } from '../../core/tuning.js';

const STEEL = '#a8aeb4:metal', DARK = '#2a2e34:satin';
const fmt = (v, u = '') => { const n = Math.abs(v) >= 100 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(1); return n.replace('-', '−') + (u ? (/^[%°]/.test(u) ? u : ' ' + u) : ''); };

export class DialView extends View {
  async init() {
    const d = this.d; this.sel = Math.max(0, d.dials.findIndex((_, i) => this.owns(i))); this.aiGap = 0.3;
    this.n = d.dials.map((_, i) => this.norm(i));
    // the span each gauge can cover
    this.span = d.gauges.map(G => {
      let lo = G.base || 0, hi = lo;
      G.mix.forEach((w, i) => { const a = w * (d.dials[i].min ?? 0), b = w * (d.dials[i].max ?? 10); lo += Math.min(a, b); hi += Math.max(a, b); });
      return [lo, hi > lo ? hi : lo + 1];
    });
    const make = RIGS[d.theme === 'balance' && this.g.P.id === 'balance' ? 'farm' : d.theme] || RIGS.gauge;
    this.rig = make(this);
    await this.stage((k, o) => Object.assign(o, this.rig.stage(k)));
    if (this.dead) return;
    this.amb = this.rig.amb || 'hum';
    this.cam = { x: 0, y: 0, z: 0, w: 6, h: 4, pitch: 0, yaw: 0, ...(this.rig.cam || {}) };
    this.rig.build?.();
  }
  owns(i) { return D.dialRole(this.s, this.d, i) === this.me; }
  norm(i, v = this.s.v[i]) { const X = this.d.dials[i], lo = X.min ?? 0, hi = X.max ?? 10; return i >= this.d.dials.length ? 0.5 : (v - lo) / Math.max(1, hi - lo); }
  /** How far gauge g is from its goal, in -1..1. */
  err(g) { if (g >= this.d.gauges.length) return 0; const [lo, hi] = this.span[g]; return clamp(D.off(this.s, this.d, g) / ((hi - lo) * 0.5), -1, 1); }
  get goal() { return this.d.goals[this.s.g]; }

  turn(i, b) { if (this.owns(i)) this.send([D.OP.TURN, i, b]); }
  call(i, b) { this.send([D.OP.CALL, i, b]); }
  act(a) {
    const n = this.d.dials.length;
    if (a === 'up' || a === 'down' || a === 'next') { this.sel = (this.sel + (a === 'up' ? n - 1 : 1)) % n; this.sfx('select', 0.4); this.draw(); return true; }
    if (a === 'left' || a === 'right') { const b = a === 'right' ? 1 : 0; if (this.owns(this.sel)) this.turn(this.sel, b); else if (this.d.blind) this.call(this.sel, b); return true; }
    if (a === 'use' || a === 'confirm') { if (this.d.lock) this.send([D.OP.LOCK, 0, 0]); else if (!this.owns(this.sel) && this.d.blind) this.call(this.sel, 2); return true; }
    if (a[0] === 'n' && a.length === 2 && +a[1] <= n) { this.sel = +a[1] - 1; this.draw(); return true; }
    return false;
  }
  hint([op, i, b]) {
    if (op === D.OP.LOCK) return this.point2('#lock');
    const up = b === 1 || b === 3; this.sel = i; this.draw();
    this.g.note(`${op === D.OP.CALL ? 'Call' : 'Turn'} ${this.d.dials[i].name} ${up ? 'up' : 'down'}.`);
    return this.point2(`[data-d="${i}"] [data-b="${up ? 1 : 0}"]`);
  }
  aiAfter() { return 0.45; }
  event(ev) {
    for (const e of ev) {
      if (e.e === 'turn') { this.sfx('dial', 0.6, 0.8 + this.norm(e.i) * 0.5); this.tipSel = null; }
      if (e.e === 'good') { ping(this, V3(this.cam.x, this.cam.y, this.cam.z), '#60e0a0', this.cam.h * 0.4, true, 0.8); this.st.fx.burst(this.cam.x, this.cam.y, this.cam.z + 0.5, COL.life, 20, this.cam.h * 0.8, this.cam.h * 0.03, 0.8); this.g.hold(0.5); this.rig.good?.(); }
    }
  }
  frame(dt, t) {
    this.n = this.n.map((v, i) => damp(v, this.norm(i), 10, dt));
    this.e = this.d.gauges.map((_, g) => damp(this.e?.[g] ?? this.err(g), this.err(g), 8, dt));
    this.rig.update?.(this.n, this.e, dt, t);
    // hold to repeat
    if (this.rep && (this.rep.t -= dt) <= 0) { this.rep.t = T.dialRepeatS; this.rep.n++; if (!this.g.net?.pending) this.turn(this.rep.i, this.rep.b); }
  }
  cancel() { this.rep = null; }

  draw() {
    const s = this.s, d = this.d, G = this.goal, other = this.g.names()[1 - this.me] || 'your partner';
    if (!this.ui) this.makeUI();
    const say = s.over ? 'Balanced.' : G.say || (d.blind && this.g.team ? `${other} reads the hidden gauges. Call directions for ${other}'s dials.` : 'Bring every needle into its band.');
    if (this.ui.say.textContent !== say) this.ui.say.textContent = say;
    d.gauges.forEach((X, g) => {
      const u = this.ui.g[g], [lo, hi] = this.span[g], pc = v => clamp((v - lo) / (hi - lo) * 100, 0, 100), see = this.me < 0 || D.sees(s, d, this.me, g);
      const want = G.want[g], v = D.value(d, s.v, g), ok = D.inBand(s, d, g), free = want === null || want === undefined;
      u.el.className = 'gauge' + (!see ? ' blind' : free ? ' free' : ok ? ' ok' : '');
      u.val.textContent = see ? fmt(v, X.unit) : '?';
      u.want.textContent = !see ? `${other} reads this` : free ? 'any' : `→ ${fmt(want, X.unit)}`;
      u.needle.style.left = pc(v) + '%';
      if (!free) { const tol = Math.max(D.tol(s, d, g), (hi - lo) * 0.015); u.band.style.left = pc(want - tol) + '%'; u.band.style.width = Math.max(2.5, pc(want + tol) - pc(want - tol)) + '%'; }
    });
    d.dials.forEach((X, i) => {
      const u = this.ui.d[i], lo = X.min ?? 0, hi = X.max ?? 10, c = s.call[i];
      u.el.classList.toggle('cur', this.sel === i && this.app.input?.device !== 'mouse' && this.app.input?.device !== 'touch');
      u.fill.style.width = this.norm(i) * 100 + '%';
      if (u.range && document.activeElement !== u.range) u.range.value = s.v[i] - lo;
      if (u.range) u.range.setAttribute('aria-valuetext', String(s.v[i]));
      if (u.minus && !X.wrap) { u.minus.disabled = s.v[i] <= lo || !!s.over; u.plus.disabled = s.v[i] >= hi || !!s.over; }
      u.call.className = 'called' + (c === 1 ? ' up' : c === -1 ? ' down' : c === 2 ? ' hold' : '');
      u.call.textContent = c === 1 ? '▲ up' : c === -1 ? '▼ down' : c === 2 ? '■ hold' : '';
    });
    if (this.tipSel) this.markTip();
  }
  makeUI() {
    const d = this.d, s = this.s, ui = this.ui = { g: [], d: [] };
    ui.say = h('div.prompt');
    const gauges = h('div.gauges', d.gauges.map(X => { const u = { val: h('b'), want: h('em'), needle: h('i.needle'), band: h('i.band') }; u.el = h('div.gauge', h('div.gl', h('span', X.name), u.val, u.want), h('div.track', u.band, u.needle)); ui.g.push(u); return u.el; }));
    const dials = h('div.dials', d.dials.map((X, i) => {
      const lo = X.min ?? 0, hi = X.max ?? 10, own = this.owns(i), role = D.dialRole(s, d, i), u = { fill: h('i'), call: h('span.called') };
      const head = h('div.dl', this.g.team ? icon(role ? 'rocky' : 'person') : null, h('span', X.name), u.call);
      const stepB = (b, ic, label) => { const e = h('button.ib', { type: 'button', 'aria-label': `${X.name} ${label}`, data: { b } }, icon(ic)); bindPress(e, () => { this.sel = i; this.turn(i, b); this.rep = { i, b, t: T.dialHoldS, n: 0 }; }, () => { this.rep = null; }); return e; };
      if (own) {
        u.minus = stepB(0, 'minus', 'down'); u.plus = stepB(1, 'plus', 'up');
        u.range = h('input', { type: 'range', min: 0, max: hi - lo, step: 1, value: s.v[i] - lo, 'aria-label': X.name, oninput: e => { this.sel = i; const v = +e.target.value; if (v !== this.s.v[i] - lo) { if (this.g.net?.pending) this.want = [i, v]; else this.send([D.OP.SET, i, v], true); } }, onchange: e => e.target.blur(), onpointerup: e => e.target.blur() });
        u.el = h('div.dial', { cls: this.g.team ? 'r' + role : '', data: { d: i } }, head, h('div.dc', u.minus, h('div.slide', { 'data-game-controls': '' }, u.fill, u.range), u.plus));
      } else {
        const cb = (b, ic, label) => btn(label, () => this.call(i, b), { icon: ic, data: { b }, snd: 'none', aria: `Call ${X.name} ${label}` });
        u.el = h('div.dial.theirs', { cls: 'r' + role, data: { d: i } }, head, d.blind && this.me >= 0 ? h('div.dc.calls', cb(0, 'down', 'Down'), cb(2, 'stop', 'Hold'), cb(1, 'up', 'Up')) : h('div.dc', h('div.slide', u.fill)));
      }
      ui.d.push(u); return u.el;
    }));
    this.g.el.ctl.replaceChildren(h('div.dials-ui', ui.say, h('div.cols', gauges, dials), d.lock ? btn('Confirm', () => this.send([D.OP.LOCK, 0, 0]), { id: 'lock', cls: 'primary' }) : null));
  }
  sync() { if (this.want && !this.g.net?.pending) { const [i, v] = this.want; this.want = null; if (!this.s.over) this.send([D.OP.SET, i, v], true); } }
}

// ------------------------------------------------------------------ apparatus
const space = (kind, o) => k => cosmos(k, kind, { far: 0.5, r: 6, ...o });
const table = (theme, w = 3) => k => bench(k, theme, w, { clutter: false });
const BENCHCAM = { y: 0.75, w: 3.2, h: 1.8, pitch: 0.18 };

const RIGS = {
  sun: v => ({ cam: { w: 7, h: 5 }, stage: space('dark', { over: { bloom: 0.4 } }),
    build() { this.s = v.add(sun(2.2, '#ff9a40', { k: 1.2, halo: 3.5, glow: 0.6, rays: 0 })); this.spots = v.add(new THREE.Group()); for (let i = 0; i < 6; i++) { const a = i * 1.1, y = (i % 3 - 1) * 0.7, rr = Math.sqrt(2.21 ** 2 - y * y), g = build(b => { b.cyl('#5a1c06:matte', 0, 0, 0, 0.3, 0.01, 0.3, 16, { r: [Math.PI / 2] }); b.cyl('#0c0402:matte', 0, 0, 0.01, 0.18, 0.01, 0.18, 16, { r: [Math.PI / 2] }); }); g.position.set(Math.sin(a) * rr, y, Math.cos(a) * rr); g.lookAt(g.position.clone().multiplyScalar(2)); g.scale.setScalar(0.6 + (i % 3) * 0.3); this.spots.add(g); } this.a = 0; },
    update(n, e, dt) { this.a += dt * 2.5 / (1 + n[0] * 12); this.spots.rotation.y = this.s.userData.spin.rotation.y = this.a; } }),

  ir: v => ({ cam: { w: 8, h: 5.5 }, stage: k => { put(k, field(40, 30, { a: '#2a0a08', b: '#0a0303', c: '#c03020', grid: 1, scan: 0.18, vig: 0.8, grain: 0.08, view: [9, 6] }), 0, 0, -2); return { mood: 'dark', r: 6, fog: [50, 100], key: false, airK: 0 }; },
    build() {
      const G = v.goal.want, at = (i, x) => v.norm(i, x), P = (x, y) => V3((x - 0.5) * 6, (y - 0.5) * 4, 0); this.P = P;
      this.star = v.add(new THREE.Group()); this.star.position.copy(P(at(0, G[0]), at(1, G[1])));
      this.glare = halo(9, '#ff5030', 2, { rays: 1.2, core: 1.5 }); this.star.add(this.glare, build(b => b.ball('!#ffd0b0:4', 0, 0, 0, 0.25)));
      this.arc = v.add(stream([[0, 0, -0.5], [0.5, 1.5, -0.5], [2, 2.5, -0.5], [5, 2, -0.5]].map(p => [p[0] + this.star.position.x, p[1] + this.star.position.y, p[2]]), 0.1, 0.5, '#ff3020', { a: 0 }));
      this.occ = v.add(build(b => { b.cyl('#050505:matte', 0, 0, 0.5, 0.55, 0.05, 0.55, 32, { r: [Math.PI / 2] }); b.box('#202020:metal', 0, -3, 0.5, 0.08, 5.5, 0.04); b.ring('!#ff8060:1.2', 0, 0, 0.55, 0.58, 0.015); }));
    },
    update(n) { this.occ.position.copy(this.P(n[0], n[1])); const dd = this.occ.position.distanceTo(this.star.position), k = clamp(dd / 1.5, 0, 1); this.glare.material.uniforms.uA.value = 0.15 + k * 2; this.glare.material.uniforms.uS.value = 2 + k * 8; this.arc.material.uniforms.uA.value = (1 - k) * 1.2; } }),

  spin: v => ({ cam: { w: 10, h: 9.5 }, stage: space('space'),
    build() { this.g = v.add(new THREE.Group()); this.ship = hailMary(); this.ship.scale.setScalar(0.1); this.g.add(this.ship); this.g.rotation.order = 'ZXY'; this.ship.rotation.x = -Math.PI / 2; this.a = 0.6; this.ring = v.add(marker(5, '#60a0ff', { up: true, kind: 1, a: 0.5, w: 0.015 })); },
    update(n, e, dt) { const gap = 8 + n[0] * 50; this.ship.userData.split(gap, 1); this.ship.position.y = -(gap / 2) * 0.1; this.a += dt * (0.2 + n[1] * 1.6); this.g.rotation.z = this.a; this.ring.scale.setScalar((gap / 2 + 22) * 0.1 / 0.85); } }),

  orrery: v => ({ cam: { w: 5.4, h: 4.6 }, stage: space('dark', { over: { stars: 0.4, sunI: 3, envI: 0.6 } }),
    build() {
      const r = rng(31), pts = Array.from({ length: 31 }, () => V3(r.r(-1, 1), r.r(-1, 1), r.r(-1, 1)).normalize().multiplyScalar(r.r(0.7, 2.1)));
      this.ref = v.add(build(b => { for (const p of pts) b.ring('!#60c0ff:1.2', p.x, p.y, p.z, 0.12, 0.01); }));
      this.m = v.add(build(b => { b.ball('!#ffe0a0:3', 0, 0, 0, 0.14); for (const p of pts) { b.ball('!#ffd8a0:1.6', p.x, p.y, p.z, 0.06); b.tube('#c0b090:metal', [[0, 0, 0], [p.x, p.y, p.z]], 0.008); } }));
      this.m.add(halo(0.8, '#ffc080', 1.2));
    },
    update(n, e) { this.m.rotation.set(e[1] * 1.2, e[0] * 2.6, 0); } }),

  gauge: v => ({ cam: BENCHCAM, stage: table('works'), amb: 'air',
    build() {
      v.add(build(b => { b.cyl(STEEL, 0, 0.25, -0.15, 0.08, 6, 0.08, 12, { r: [0, 0, Math.PI / 2] }); for (let x = -2.4; x <= 2.5; x += 1.2) b.cyl('#70767c:metal', x, 0.25, -0.15, 0.12, 0.06, 0.12, 12, { r: [0, 0, Math.PI / 2] }); }));
      this.needles = v.d.gauges.map((_, i, a) => {
        const x = (i - (a.length - 1) / 2) * 1.3;
        v.add(build(b => { b.box('#50565e:panel', 0, 0.25, 0, 0.9, 0.5, 0.5); b.cyl(STEEL, 0, 0.95, 0, 0.5, 0.12, 0.5, 32, { r: [Math.PI / 2] }); b.cyl('#e8e4d8:matte', 0, 0.95, 0.065, 0.44, 0.01, 0.44, 32, { r: [Math.PI / 2] }); for (let j = 0; j <= 10; j++) { const t = -2.3 + j * 0.46; b.box(DARK, Math.sin(t) * 0.37, 0.95 + Math.cos(t) * 0.37, 0.075, 0.015, 0.07, 0.005, { r: [0, 0, -t] }); } b.cyl(STEEL, 0, 0.5, 0, 0.06, 0.2); }), x, 0, 0);
        const band = v.add(build(b => b.box('!#30d080:1.5', 0, 0.3, 0, 0.1, 0.12, 0.005)), x, 0.95, 0.078);
        const nd = v.add(build(b => { b.box('#d03020:satin', 0, 0.16, 0, 0.03, 0.38, 0.01); b.ball(DARK, 0, 0, 0, 0.04); }), x, 0.95, 0.09);
        const wheel = v.add(model('valve'), x, 0.25, 0.36); wheel.scale.setScalar(1.5);
        return { nd, band, wheel, a: 2.3 };
      });
    },
    update(n, e, dt) {
      this.needles.forEach((N, g) => {
        const [lo, hi] = v.span[g], A = x => 2.3 - clamp((x - lo) / (hi - lo), 0, 1) * 4.6, want = v.goal.want[g];
        N.a = damp(N.a, A(D.value(v.d, v.s.v, g)), 8, dt); N.nd.rotation.z = N.a; N.band.visible = want !== null && want !== undefined; if (N.band.visible) N.band.rotation.z = A(want);
        N.wheel.rotation.z = (n[g] ?? n[0]) * 8;
      });
    },
    good() { v.sfx('hiss', 0.6); v.st.fx.smoke(0, 0.4, 0.3, 10, { col: [0.8, 0.85, 0.9], size: 0.4, sp: 1 }); } }),

  balance: v => ({ cam: { y: 0.8, w: 2.8, h: 1.7, pitch: 0.4 }, stage: table('bench'), amb: 'air',
    build() {
      this.g = v.add(new THREE.Group(), 0, 0.9, 0); this.arm = new THREE.Group(); this.g.add(this.arm);
      this.arm.add(build(b => b.box('#d0d0d0:cloth', 0, 0, 0, 2.4, 0.015, 0.015)));
      this.ball = build(b => b.ball('#8a8078:metal', 0, 0, 0, 0.16)); this.water = build(b => { b.ball('#4a90d0:gloss', 0, 0, 0, 0.2, { s: [1, 0.8, 0.8] }); b.cyl('#e0e0e0:satin', 0, 0.17, 0, 0.04, 0.06); });
      this.arm.add(this.ball, this.water); v.add(build(b => { b.cyl(DARK, 0, 0.05, 0, 0.3, 0.1); b.cyl(STEEL, 0, 0.5, 0, 0.02, 0.8); }));
      this.a = 0;
    },
    update(n, e, dt, t) { this.a += dt * 2.2; this.g.rotation.y = this.a; const off = 0.6 + n[1] * 0.6; this.ball.position.x = -1.2 + (n[1]) * 0.5; this.water.position.x = off; this.water.scale.setScalar(0.6 + n[0] * 0.8); this.g.rotation.z = e[0] * 0.35 + Math.sin(t * 9) * Math.abs(e[0]) * 0.05; } }),

  farm: v => ({ cam: { y: 0.85, w: 3.2, h: 2, pitch: 0.25 }, stage: table('bench'), amb: 'air',
    build() {
      v.add(build(b => { b.cyl(DARK, 0, 0.04, 0, 0.3, 0.08); b.cyl(STEEL, 0, 0.35, 0, 0.03, 0.6, 0.01); }));
      this.g = v.add(new THREE.Group(), 0, 0.95, 0); const b = beetle(); b.rotation.y = Math.PI / 2; b.scale.setScalar(1.2); this.g.add(b);
      const f = model('minifarm'); f.scale.setScalar(2.2); f.rotation.y = Math.PI / 2; f.position.set(0.35, -0.5, 0); this.g.add(f);
      this.w = build(x => x.box('#b08a50:metal', 0, 0, 0, 0.25, 0.2, 0.25)); this.g.add(this.w);
    },
    update(n, e) { this.w.position.set(-0.2 - n[1] * 0.7, 0.42, 0); this.w.scale.setScalar(0.5 + n[0]); this.g.rotation.z = -e[0] * 0.4; } }),

  atmo: v => ({ cam: { w: 12, h: 7 }, stage: k => { const o = cosmos(k, 'atmo', { far: 0.5, r: 8 }); put(k, stream([[-30, -1.8, -3], [0, -1.6, -3], [30, -1.8, -3]], 0.9, 0.9, '#ff3020', { a: 0.3 }), 0, 0, 0); put(k, halo(2, '#ff6040', 1.5), 0.8, -1.7, -1); return o; },
    build() {
      this.A = V3(-5, 2.8, 0); this.B = V3(5, 2.8, 0); this.T = V3(0.8, -1.7, 0);
      for (const p of [this.A, this.B]) { const s = v.add(hailMary(), p.x, p.y, 0); s.scale.setScalar(0.045); s.rotation.y = Math.PI / 2; }
      this.la = v.add(rod('!#60c0ff:1.5', 0.03)); this.lb = v.add(rod('!#ffc060:1.5', 0.03)); this.x = v.add(marker(0.5, '#ffffff', { up: true, kind: 2, a: 1.2 }));
    },
    update(n, e) { const X = this.T.clone().add(V3(e[0] * 4, e[1] * 2.5, 0)); this.x.position.copy(X); this.la.userData.set(this.A, this.A.clone().lerp(X, 1.3)); this.lb.userData.set(this.B, this.B.clone().lerp(X, 1.3)); } }),

  tilt: v => ({ cam: { w: 12, h: 9, y: -0.5 }, stage: space('atmo'), amb: 'engine',
    build() { this.g = v.add(new THREE.Group(), 0, 1.5, 0); this.ship = hailMary(); this.ship.scale.setScalar(0.09); this.ship.rotation.x = -Math.PI / 2; this.g.add(this.ship); this.line = v.add(rod('#d8c090:metal', 0.04)); this.hot = v.add(halo(3, '#ff4020', 0)); },
    update(n, e, dt, t) { this.g.rotation.z = -n[0] * 1.5; this.g.position.y = 1.2 + e[0] * 1.5 + Math.sin(t * 2) * 0.05; this.ship.userData.thrust(0.2 + n[1]); const top = V3(Math.sin(this.g.rotation.z) * -1.2, this.g.position.y + 1, 0); this.line.userData.set(top, V3(top.x, -8, 0)); this.hot.position.set(top.x, -2.5, 0); this.hot.material.uniforms.uA.value = clamp(-e[1] * 3, 0, 1.5); } }),

  mix: v => ({ cam: { y: 0.95, w: 3.4, h: 1.95, pitch: 0.15 }, stage: table('bench'), amb: 'air',
    build() {
      const cols = ['#60a0ff', '#ffb040', '#c080ff', '#60e0a0'], N = v.d.dials.length;
      v.add(build(b => { b.box('#50565e:panel', 0, 0.1, 0, 1.3, 0.2, 0.9); b.cyl('glass', 0, 0.85, 0, 0.5, 1.3, 0.5, 32); b.cyl(STEEL, 0, 1.55, 0, 0.55, 0.12, 0.55, 32); b.cyl(STEEL, 0, 0.25, 0, 0.55, 0.1, 0.55, 32); for (let i = 0; i < 4; i++) b.cyl(STEEL, Math.cos(i * 1.57 + 0.78) * 0.52, 0.9, Math.sin(i * 1.57 + 0.78) * 0.52, 0.02, 1.3); }));
      this.gas = mat('#6080a0', 'gloss', { own: true, emit: 0.6, alpha: 0.45 });
      v.add(build(b => { const m = b.cyl(this.gas, 0, 0.9, 0, 0.46, 1.2, 0.46, 24); m.userData.ownMat = true; }));
      this.cols = cols.map(c => new THREE.Color(c));
      this.cold = v.d.dials.findIndex(x => /chill/i.test(x.name));
      this.fills = v.d.dials.map((x, i) => {
        const side = i % 2 ? 1 : -1, px = side * (1.05 + (i >> 1) * 0.5);
        const m = glow(i === this.cold ? '#a0e0ff' : cols[i % 4], 1.6);
        v.add(build(b => { b.cyl(DARK, 0, 0.05, 0, 0.16, 0.1); b.cyl('glass', 0, 0.7, 0, 0.12, 1.2); b.cyl(STEEL, 0, 1.33, 0, 0.14, 0.08); b.tube('#70767c:metal', [[0, 1.37, 0], [0, 1.8, 0], [-px * 0.5, 1.85, 0], [-px, 1.6, 0]], 0.025); }), px, 0, 0);
        const f = v.add(build(b => { const c = b.cyl(m, 0, 0.5, 0, 0.08, 1, 0.08, 12); c.userData.ownMat = true; }), px, 0.12, 0); return f;
      });
      v.st.fx.stream(10, () => { const c = this.gas.color; v.st.fx.add.add((Math.random() - 0.5) * 0.7, 0.4, (Math.random() - 0.5) * 0.7, 0, 0.5, 0, 1.8, 0.05, 0.03, c.r * 2, c.g * 2, c.b * 2, 0.8, 0); });
    },
    update(n) {
      const c = new THREE.Color(0.1, 0.12, 0.15); let tot = 0;
      n.forEach((x, i) => { this.fills[i].scale.y = Math.max(0.02, x * 1.15); if (i !== this.cold) { c.r += this.cols[i % 4].r * x * 0.6; c.g += this.cols[i % 4].g * x * 0.6; c.b += this.cols[i % 4].b * x * 0.6; tot += x; } });
      if (this.cold >= 0) c.lerp(new THREE.Color('#c0e8ff'), n[this.cold] * 0.5);
      this.gas.color.copy(c); this.gas.emissive.copy(c); this.gas.opacity = 0.2 + Math.min(0.4, tot * 0.3);
    } }),

  mount: v => ({ cam: { w: 10, h: 5.5, y: -0.2 }, stage: k => { const o = cosmos(k, 'adrian', { far: 0.5, r: 8 }); k.cyl('#b8b8b4:hull', 0, -9, -3, 6, 60, { rz: Math.PI / 2, seg: 48, ao: false }); for (let x = -24; x <= 24; x += 3) k.torus('#8c9298:hull', x, -9, -3, 6.02, 0.08, { upright: true, ry: Math.PI / 2, seg: 48 }); return o; },
    build() {
      this.b = v.d.dials.map((_, i, a) => { const x = (i - (a.length - 1) / 2) * 3.6; v.add(build(b => { b.cyl('#50565e:panel', 0, -2.3, -1, 0.6, 0.5); b.cyl(STEEL, 0, -1.1, -1, 0.1, 2.2); b.ball(DARK, 0, 0, -0.9, 0.25); }), x, 0, 0); const g = v.add(new THREE.Group(), x, 0, 0), m = beetle(0.8); m.scale.setScalar(1.5); m.rotation.y = Math.PI / 2; m.children[m.children.length - 1].scale.z = 0.5; g.add(m); return g; });
    },
    update(n, e, dt, t) { this.b.forEach((g, i) => { g.rotation.z = Math.PI / 2 - n[i] * Math.PI / 2 * (i % 2 ? -1 : 1) * 0.8; g.children[0].userData.thrust(0.5 + Math.sin(t * 20 + i) * 0.05); }); } }),
};
