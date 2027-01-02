// Piloting in discrete burns over a chart.
import * as THREE from 'three';
import * as F from '../../core/play/fly.js';
import { WORDS } from '../../core/eridian.js';
import { View, V3, ROLE_COL } from './view.js';
import { cosmos, ping, put, rod, chart } from './backdrops.js';
import { marker, build } from '../gfx/props.js';
import { hailMary, blipA, beetle, planet, plume, stream, halo } from '../gfx/scenery.js';
import { COL } from '../gfx/fx.js';
import { h, btn, icon, chordGlyph } from '../ui.js';
import { damp, ease, rng } from '../util.js';
import { T } from '../../core/tuning.js';

const K = 0.2; // 20 x 12 metres

export class FlyView extends View {
  async init() {
    const d = this.d, id = this.g.P.id; this.E = F.engines(d); this.spin = d.mode === 'spin';
    this.flip = this.tall && !this.spin; this.sel = -1; this.burn = 0;
    this.relay = !!d.relay && this.g.team; this.caller = this.relay && this.me === this.s.lead;
    const sky = { orbit: 'orbit', atmo: 'atmo', spin: 'adrian', space: id === 'steer' ? 'blip' : id === 'approach' || id === 'sweep' ? 'dark' : 'space', leap: 'dark' }[d.theme] || 'space';
    await this.stage((k, o) => {
      Object.assign(o, cosmos(k, sky, { far: 1, r: 14 }));
      if (sky === 'dark') o.over.sunI = 2.2;
      if (d.theme === 'leap') {
        const a = this.at(-24, 30), b = this.at(112, 30), rot = g => (this.flip ? g.rotateZ(Math.PI / 2) : g);
        k.add('#a8a8a4:hull', rot(new THREE.CylinderGeometry(5, 5, 60, 40)), { x: a.x, y: a.y, z: -2, ao: false });
        for (let t = -24; t <= 24; t += 4) k.add('#70767c:hull', rot(new THREE.TorusGeometry(5.03, 0.1, 6, 40).rotateX(Math.PI / 2)), this.flip ? { x: a.x + t, y: a.y, z: -2 } : { x: a.x, y: a.y + t, z: -2 });
        k.add('#6a5c50:xeno', rot(new THREE.CylinderGeometry(9, 9, 60, 6)), { x: b.x + (this.flip ? 0 : 6), y: b.y + (this.flip ? 6 : 0), z: -6, ao: false });
        const r = rng(3); for (let i = 0; i < 40; i++) { const t = r.r(-20, 20), q = r.r(1.5, 8); k.box(r.pick(['#7a6650:xeno', '#5e5650:xeno', '#8a7a66:xeno']), this.flip ? t : b.x + q, this.flip ? b.y + q : t, 1.8, r.r(0.5, 2), r.r(0.5, 2), r.r(0.5, 2), { ao: false, rz: r() }); }
      }
      if (d.theme === 'atmo') put(k, stream([[-60, -16, -40], [-15, -13, -40], [15, -14, -40], [60, -16, -40]], 2.5, 4, '#ff3020', { a: 0.3 }), 0, 0, 0);
    });
    if (this.dead) return;
    this.amb = d.theme === 'atmo' ? 'engine' : 'hum';
    // the craft
    this.craft = this.add(new THREE.Group()); this.body = new THREE.Group(); this.craft.add(this.body);
    if (d.theme === 'leap') {
      this.astro = await this.actor('grace', 'eva', 0, -1.3, 0, 1.3, { pose: 'float', air: true, blob: false, scale: 1.4 });
      if (this.dead) return;
      this.body.add(this.astro.root);
      this.tether = this.add(rod('!#e0a020:0.8', 0.04)); this.tetherFrom = this.at(0, 30).setZ(0.5);
    } else {
      const beetles = id === 'despin' || id === 'steer';
      this.ship = hailMary(beetles ? { gone: [1, 2] } : {}); this.ship.scale.setScalar(this.spin ? 0.16 : 0.075); this.ship.position.z = 3 * this.ship.scale.x;
      for (const p of this.ship.userData.plumes) p.scale.set(1.2, 1.2, 0.6);
      this.inner = new THREE.Group(); this.inner.add(this.ship); this.body.add(this.inner);
      if (beetles) this.bugs = [0, 1, 2].map(i => { const b = beetle(0), a = i * 2.09; b.position.set(Math.cos(a) * 9, Math.sin(a) * 9, -10); b.scale.setScalar(3); this.ship.add(b); return b; });
      this.jet = plume(0.25, 2.2, '#ff7040', 0); this.craft.add(this.jet);
    }
    if (this.spin) {
      this.cam = { x: 0, y: 0, z: 0, w: 11, h: 9, pitch: 0.15, yaw: 0.5 };
      this.axes = [0, 1].map(i => { const m = this.add(marker(5, ROLE_COL[i], { up: true, kind: 1, a: 0.8, w: 0.02 })); if (i) m.rotation.y = Math.PI / 2; return m; });
      this.roll = 0; this.pitch = 0;
      return;
    }
    this.cam = { x: 0, y: 0, z: 0, w: this.flip ? 12.5 : 20.5, h: this.flip ? 20.5 : 12.5, pitch: 0, yaw: 0 };
    // chart
    this.add(chart(this.flip ? 12 : 20, this.flip ? 20 : 12, 2, '#3a6aa8', 0.28), 0, 0, -0.5);
    this.wps = (d.mode === 'hold' ? [d.zone] : d.to).map((t, i, a) => {
      const p = this.at(t[0], t[1]), g = this.add(new THREE.Group(), p.x, p.y, 0);
      g.add(marker(t[2] * K / 0.85, '#60c0ff', { up: true, kind: 0, a: 1.2, w: 0.04 }), marker(t[2] * K * 1.3, '#60c0ff', { up: true, kind: 1, a: 0.7, w: 0.03 }));
      if (i === a.length - 1 && d.theme === 'orbit') { const pl = planet(1.6, 'adrian', V3(-1, 0.2, 0.6)); pl.position.set(1.6, 1.2, -4); g.add(pl); }
      if (i === a.length - 1 && id === 'approach') { const b = blipA(); b.scale.setScalar(0.07); b.position.set(this.flip ? 0 : 3, this.flip ? 3 : 1.5, -8); b.rotation.y = 0.9; g.add(b); g.add(halo(4, '#8090c0', 0.3, { core: 0 })); }
      return g;
    });
    const r = rng(4);
    for (const [x, y, rr] of d.rocks || []) { const p = this.at(x, y); const m = this.add(build(b => { b.rock('#7a6a60:rock', 0, 0, 0, rr * K * 0.9, r.i(9), 1); b.box('#8c9298:panel', 0, 0, 0, rr * K * 1.6, 0.15, 0.6, { r: [0.4, 0.3, 0.5] }); }), p.x, p.y, 0); this.add(marker(rr * K * 1.2, '#ff5040', { up: true, kind: 0, a: 0.6, w: 0.03 }), p.x, p.y, 0); this.tick(dt => { m.rotation.y += dt * 0.3; }); }
    // previews
    this.ghosts = this.E.map((_, i) => { const g = this.add(new THREE.Group()); const m = marker(0.45, '#ffffff', { up: true, kind: 0, a: 0.8, w: 0.12 }); g.add(m); const l = this.add(rod('!#6080a0:0.8', 0.025)); this.pickable(i, g, 0.7, { off: () => !this.can(i) }); return { g, m, l }; });
    this.ahead = [0, 1, 2].map(() => this.add(marker(0.25, '#ffd060', { up: true, kind: 3, a: 1.5 })));
    this.trail = [];
    this.pos = this.at(this.s.x, this.s.y); this.craft.position.copy(this.pos);
    this.face = this.s.vx || this.s.vy ? this.angle(this.s.vx, this.s.vy) : this.angle(1, 0);
    if (d.theme === 'atmo') { this.chain = this.add(rod('#c8b080:metal', 0.03)); this.bob = this.add(halo(0.8, '#ffd080', 1.5)); }
    this.marks(0.6, true);
  }
  at(x, y) { const u = (x - 50) * K, v = (30 - y) * K; return this.flip ? V3(-v, u, 0) : V3(u, v, 0); }
  vec(vx, vy) { return this.flip ? [vy, vx] : [vx, -vy]; }
  angle(vx, vy) { const [x, y] = this.vec(vx, vy); return Math.atan2(y, x); }
  can(i) { if (this.me < 0 || !this.g.myTurn) return false; return this.caller || F.owns(this.s, this.d, this.me, i); }
  /** The word for an engine as it reads on this screen, which may be turned. */
  word(i) {
    const e = this.E[i], w = e.w || 'push';
    if (!this.flip || !['left', 'right', 'up', 'down'].includes(w)) return w;
    const [x, y] = this.vec(...e.v); return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'up' : 'down';
  }
  say(e) { return this.flip && this.E[e.i] && e.w.length === 1 ? WORDS[this.word(e.i)].gloss : null; }
  get mute() { return this.hideCalls && (this.g.level > 1 || !!this.g.net?.live); }
  get hideCalls() { return this.relay && !this.caller && (this.g.net?.live || this.g.level > 0); }

  choose(i) {
    if (!this.can(i)) { if (this.me >= 0 && !this.s.over) { this.sfx('deny', 0.4); this.g.note(this.relay ? `Wait for ${this.g.names()[1 - this.me]}.` : `${this.g.names()[1 - this.me]} controls that one.`); } return; }
    this.send([this.caller ? F.OP.CALL : F.OP.BURN, i, 0]);
  }
  /** The engine that best matches a screen direction. */
  toward(a) {
    const [sx, sy] = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] }[a];
    let best = -1, bs = 0.3;
    this.E.forEach((e, i) => { const [x, y] = this.spin ? [e.v[0], -e.v[1]] : this.vec(...e.v), l = Math.hypot(x, y); if (!l) return; const s = (x * sx + y * sy) / l + (this.can(i) ? 0.01 : 0); if (s > bs) { bs = s; best = i; } });
    return best;
  }
  act(a) {
    if (['up', 'down', 'left', 'right'].includes(a)) { const i = this.toward(a); if (i >= 0) this.choose(i); return true; }
    if (a[0] === 'n' && a.length === 2) { const i = +a[1] - 1; if (i < this.E.length) this.choose(i); return true; }
    if (a === 'confirm' || a === 'use') { const i = this.E.findIndex(e => !e.v[0] && !e.v[1]); if (i >= 0) this.choose(i); return true; }
    return false;
  }
  swipe(a) { this.act(a); }
  point(i) { this.sel = i; this.preview(); for (const e of this.g.el.ctl.querySelectorAll('[data-e]')) e.classList.toggle('cur', +e.dataset.e === i); }
  hint([, i]) { this.hintAt(i); this.point(i); return this.point2(`[data-e="${i}"]`); }
  aiAfter([op]) { return op === F.OP.CALL ? 0.6 : this.spin ? 0.7 : T.burnS + (this.g.team && !this.relay ? 1.6 : 0.5); }

  event(ev) {
    this.tipSel = null; this.hintT = 0;
    for (const e of ev) {
      if (e.e === 'burn') {
        const E = this.E[e.i]; this.lastBurn = this.time; this.g.hold(this.spin ? 0.25 : T.burnS * 0.7);
        if (E.v[0] || E.v[1]) { this.burn = 1; this.sfx(this.astro ? 'float' : 'thrust', 0.6); this.bdir = this.vec(...E.v); if (!this.spin) this.face = this.angle(...E.v); this.st.shake(0.06); }
        else this.sfx('float', 0.5);
        if (!this.spin) { this.from = this.craft.position.clone(); this.legT = 0; }
      }
      if (e.e === 'reset') { this.st.fx.burst(this.craft.position.x, this.craft.position.y, 0, COL.red, 20, 4, 0.3, 0.6); this.legT = 1; this.from = null; }
      if (e.e === 'good' && !this.spin) { const t = this.d.mode === 'hold' ? this.d.zone : this.d.to[e.i]; if (t) ping(this, this.at(t[0], t[1]), '#60e0a0', t[2] * K * 1.3, true); if (this.d.mode === 'hold') this.sfx('tick', 0.8, 1 + this.s.held * 0.05); }
      if (e.e === 'good' && this.spin) ping(this, V3(), '#60e0a0', 6, true, 1);
    }
  }
  sync() {
    const s = this.s, d = this.d; if (this.spin) return;
    this.pos = this.at(s.x, s.y); if (!this.from || this.g.quick) this.craft.position.copy(this.pos);
    this.wps.forEach((g, i) => {
      const now = d.mode === 'hold' || i === s.wp, done = d.mode !== 'hold' && i < s.wp, inb = d.mode === 'hold' && F.inside(s, d.zone);
      g.visible = !done;
      for (const m of g.children) if (m.userData.U?.uC) { m.userData.U.uC.value.set(inb ? '#50e0a0' : now ? '#60c0ff' : '#506080'); m.userData.U.uA.value = now ? 1.3 : 0.4; }
    });
    while (this.trail.length < s.trail.length) this.trail.push(this.add(marker(0.18, '#ff9060', { up: true, kind: 3, a: 1 })));
    this.trail.forEach((m, i) => { m.visible = i < s.trail.length; if (m.visible) m.position.copy(this.at(...s.trail[i])); });
    this.preview();
  }
  preview() {
    if (this.spin || !this.ghosts) return;
    const s = this.s, d = this.d, blindPilot = this.hideCalls;
    this.ghosts.forEach((G, i) => {
      const on = this.can(i) && !blindPilot; G.g.visible = on; G.l.visible = false; if (!on) return;
      const n = F.preview(s, d, i), p = this.at(n.x, n.y), out = n.x < 0 || n.x > 100 || n.y < 0 || n.y > 60 || (d.rocks || []).some(r => F.inside(n, r));
      G.g.position.copy(p); const hot = this.sel === i;
      G.m.userData.U.uC.value.set(out ? '#ff4030' : hot ? '#ffd060' : F.inside(n, F.target(s, d)) ? '#50e0a0' : '#a0c0e0'); G.m.userData.U.uA.value = hot ? 2 : 0.7; G.m.scale.setScalar(hot ? 0.65 : 0.4);
      if (hot) G.l.userData.set(this.pos, p);
    });
    const i = this.sel >= 0 && this.can(this.sel) ? this.sel : this.E.findIndex(e => !e.v[0] && !e.v[1]);
    let n = i >= 0 && !s.over ? F.preview(s, d, i) : null; const coast = this.E.findIndex(e => !e.v[0] && !e.v[1]);
    this.ahead.forEach((m, j) => { if (n && coast >= 0 && !blindPilot) { n = F.preview(n, d, coast); m.visible = true; m.position.copy(this.at(n.x, n.y)); m.userData.U.uA.value = 1.2 - j * 0.3; } else m.visible = false; });
  }
  thrust(v) { if (this.bugs) for (const b of this.bugs) b.userData.thrust(v * 1.5); else this.ship?.userData.thrust(v); }
  frame(dt, t) {
    const s = this.s, d = this.d; this.burn = Math.max(0, this.burn - dt * 1.3);
    if (this.spin) {
      const k = this.st.opts.motion > 0.3 ? 1 : 0.3;
      this.rv = damp(this.rv ?? s.vx, s.vx, 4, dt); this.pv = damp(this.pv ?? s.vy, s.vy, 4, dt);
      this.roll += this.rv * 0.5 * dt * k; this.pitch += this.pv * 0.4 * dt * k;
      if (!s.vx) this.roll = damp(this.roll, Math.round(this.roll / (Math.PI * 2)) * Math.PI * 2, 2, dt);
      if (!s.vy) this.pitch = damp(this.pitch, Math.round(this.pitch / (Math.PI * 2)) * Math.PI * 2, 2, dt);
      this.body.rotation.set(this.pitch, 0, 0); this.inner.rotation.z = this.roll;
      this.axes[0].userData.U.uA.value = 0.2 + Math.abs(this.rv) * 0.2; this.axes[1].userData.U.uA.value = 0.2 + Math.abs(this.pv) * 0.2;
      this.thrust(this.burn); return;
    }
    if (this.from) { this.legT = Math.min(1, this.legT + dt / T.burnS); this.craft.position.lerpVectors(this.from, this.pos, ease(this.legT)); if (this.legT >= 1) this.from = null; }
    const hover = d.theme === 'atmo';
    const want = hover ? Math.PI / 2 - 0.45 : this.face;
    this.ang ??= want; let da = (want - this.ang) % (Math.PI * 2); if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2; this.ang += da * Math.min(1, dt * 6);
    if (this.ship) {
      // nose (+z) along the heading, rolled a little toward the camera
      this.body.rotation.set(0, 0, this.ang); this.inner.rotation.set(0, Math.PI / 2, 0); this.ship.rotation.z = 0.5;
      this.thrust(hover ? 0.7 + this.burn * 0.5 : this.burn);
      if (this.bdir && (hover || this.bugs)) { this.jet.rotation.set(0, 0, 0); this.jet.lookAt(this.craft.position.clone().add(V3(this.bdir[0], this.bdir[1], 0.01))); this.jet.userData.set(this.burn); }
    } else if (this.astro) { this.body.rotation.z = damp(this.body.rotation.z, (this.ang - (this.flip ? Math.PI / 2 : 0)) * 0.3 - 0.5, 3, dt); this.tether.userData.set(this.tetherFrom, this.craft.position); }
    if (this.chain) { const a = this.craft.position, b = a.clone().add(V3(0.3 + Math.sin(t) * 0.2, d.mode === 'hold' ? -2 - s.held * 0.5 : -0.5, 0)); this.chain.userData.set(a, b); this.bob.position.copy(b); this.chain.visible = this.bob.visible = d.mode === 'hold'; }
  }

  draw() {
    const s = this.s, d = this.d, other = this.g.names()[1 - this.me] || 'your partner';
    if (s.over) { this.ctl(h('div.prompt.solo', s.over === 1 ? 'On station.' : 'Flight ended.')); return; }
    const sp = Math.round(Math.hypot(s.vx, s.vy) * 10) / 10, info = [];
    let text;
    if (this.me < 0) text = 'Watching.';
    else if (this.relay) text = this.caller ? (s.call < 0 ? `Call the next burn for ${other}.` : `${other} is firing…`) : s.call < 0 ? `Wait for ${other} to call a burn.` : `${other} called a burn. Fire the matching engine.`;
    else if (this.spin) text = 'Fire against the spin until both axes rest.';
    else if (d.mode === 'hold') text = F.inside(s, d.zone) ? `Holding steady: ${s.held}/${s.need}.` : 'Get back inside the ring.';
    else text = d.slow !== undefined && s.wp === d.to.length - 1 ? `Arrive slower than ${d.slow}.` : 'Choose a burn. Each ring shows where it takes you.';
    if (this.spin) info.push(h('span.chip.r0', icon('cycle'), `Roll ${s.vx > 0 ? '+' : ''}${s.vx}`), h('span.chip.r1', icon('cycle'), `Pitch ${s.vy > 0 ? '+' : ''}${s.vy}`));
    else { info.push(h('span.chip', { cls: d.slow !== undefined && sp > d.slow ? 'warn' : '' }, icon('gauge'), `Speed ${sp}`)); if (d.pull) info.push(h('span.chip', icon('wdown'), 'Gravity')); if (s.gust) info.push(h('span.chip.warn', icon('air'), 'Gust')); if (d.fuel) info.push(h('span.chip', icon('drop'), `${d.fuel - s.leg} burns left`)); }
    const call = this.relay && !this.caller && s.call >= 0 ? h('div.call', chordGlyph(WORDS[this.E[s.call].w || 'push'].chords), this.hideCalls && (this.g.level > 1 || this.g.net?.live) ? null : h('b', WORDS[this.word(s.call)].gloss), btn(null, () => this.app.sound.sing([this.E[this.s.call]?.w || 'push'], { gap: T.chordShortS }), { icon: 'sound', cls: 'ib', aria: 'Hear the call again' })) : null;
    const label = e => { if (!this.flip || !['Left', 'Right', 'Up', 'Down'].includes(e.name)) return e.name; const [x, y] = this.vec(...e.v); return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'Right' : 'Left') : y > 0 ? 'Up' : 'Down'; };
    const glyph = e => { if (!e.v[0] && !e.v[1]) return icon('time'); const [x, y] = this.spin ? [e.v[0], -e.v[1]] : this.vec(...e.v); const ic = icon('wright'); ic.style.transform = `rotate(${-Math.atan2(y, x)}rad)`; return ic; };
    this.ctl(h('div.fly', h('div.prompt', text), h('div.chips', info, call),
      h('div.engines', this.E.map((e, i) => {
        const own = this.caller || F.owns(s, d, this.me, i), pilot = this.relay && !this.caller;
        const b = btn([glyph(e), h('span', label(e)), pilot ? chordGlyph(WORDS[e.w || 'push'].chords) : null], () => this.choose(i), { cls: `eng${own ? '' : ' theirs'}${this.g.team && !this.relay ? ' r' + (e.role ?? s.lead) : ''}${this.sel === i ? ' cur' : ''}`, disabled: !this.can(i), data: { e: i }, snd: 'none', title: `${label(e)} (${i + 1})` });
        b.addEventListener('pointerenter', () => this.point(i)); b.addEventListener('focus', () => this.point(i));
        return b;
      }))));
    if (this.tipSel) this.markTip();
  }
}
