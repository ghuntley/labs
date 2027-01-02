// Work against the clock. The timing is judged here and reported as a grade.
import * as THREE from 'three';
import * as Bt from '../../core/play/beat.js';
import { Timing } from '../../core/feel.js';
import { T } from '../../core/tuning.js';
import { View, V3 } from './view.js';
import { bench, cosmos, ping, put, rod } from './backdrops.js';
import { timingBar, bindPress, HOW } from './controls.js';
import { build, marker } from '../gfx/props.js';
import { hailMary, blipA, halo, cabin, sized, enclosure } from '../gfx/scenery.js';
import { hullDeck } from '../gfx/sets/space.js';
import { model } from '../gfx/models.js';
import { COL } from '../gfx/fx.js';
import { h, btn } from '../ui.js';
import { damp, clamp } from '../util.js';

export class BeatView extends View {
  async init() {
    this.rig = (RIGS[this.d.theme] || RIGS.latch)(this); this.kick = 0; this.streak = 0;
    await this.stage((k, o) => Object.assign(o, this.rig.stage(k)));
    if (this.dead) return;
    this.amb = this.rig.amb || 'air';
    this.cam = { x: 0, y: 1, z: 0, w: 3, h: 2.2, pitch: 0.15, yaw: 0, ...(this.rig.cam || {}) };
    await this.rig.build?.();
    if (this.dead) return;
    this.arm(T.beatLeadS);
    this.pips = h('div.beats'); this.prompt = h('div.prompt');
    this.ui = timingBar(this.t, this.how(), this.rig.verb);
    bindPress(this.ui.btn, () => this.press(), () => this.release());
    this.easy = h('div.row.easy', btn('Short', () => this.judge({ g: 2, long: 0 }), { id: 'short', snd: 'none' }), btn('Long', () => this.judge({ g: 2, long: 1 }), { id: 'long', snd: 'none' }));
    this.g.el.ctl.replaceChildren(h('div.beat', this.prompt, this.pips, this.ui.el, this.easy));
  }
  get r() { return Bt.round(this.s, this.d); }
  get kind() { return this.r.pat ? 'pat' : this.r.kind || 'tap'; }
  /** Relaxed play drops the clock. */
  get calm() { return this.g.level === 0 && !this.g.net?.live; }
  how() { return this.calm ? (this.kind === 'pat' ? 'Choose short or long' : 'Press when ready') : (this.rig.how?.[this.kind] || HOW[this.kind]); }
  arm(lead = T.beatRestS) {
    const r = this.r, keep = this.t && this.t.kind === 'tap' && this.kind === 'tap' && this.t.speed === (r.speed || 1) ? this.t : null;
    this.t = new Timing(this.kind, { speed: r.speed || 1, k: this.g.lenient(r.zone || 1), lead: this.kind === 'stop' ? Math.max(lead, 0.7) : lead, at: 0.62 + ((this.s.hits * 7) % 5) * 0.04 });
    if (keep) { this.t.t = keep.t; this.t.rest = 0; this.cool = 0.25; }
    this.ui?.set(this.t, this.how());
  }
  get ready() { return this.g.myTurn && !this.g.auto && !this.g.net?.pending && !this.sent; }
  press() {
    if (!this.ready) return true;
    if (this.calm) { if (this.kind !== 'pat') this.judge({ g: 2, long: 0 }); return true; }
    if (this.cool > 0) return true;
    const r = this.t.press();
    if (this.t.held === 0) this.sfx(this.kind === 'pat' ? 'pulse' : 'use', 0.5);
    if (r) this.judge(r);
    return true;
  }
  release() { if (!this.ready || this.calm) return true; const r = this.t.release(); if (r) this.judge(r); return true; }
  cancel() { this.t?.cancel(); }
  down() { this.press(); return true; }
  lift(x, y, lost) { if (lost) this.cancel(); else this.release(); }
  act(a) {
    if (a === 'confirm' || a === 'use') { if (this.calm && this.kind === 'pat') this.judge({ g: 2, long: a === 'use' ? 1 : 0 }); else this.press(); return true; }
    if (this.kind === 'pat' && (a === 'n1' || a === 'n2')) { this.judge({ g: 2, long: a === 'n2' ? 1 : 0 }); return true; }
    return false;
  }
  judge(r) {
    if (!this.ready) return;
    this.sent = true;
    if (!this.g.send([Bt.OP.HIT, r.g, r.long || 0], true) && !this.g.net?.pending) { this.sent = false; this.arm(); }
    else if (this.g.net?.live) this.later(2, () => { if (this.sent) { this.sent = false; this.arm(); } });
  }
  hint() { this.g.note(this.how() + '.'); return this.point2(this.calm && this.kind === 'pat' ? (Bt.expect(this.s, this.d) ? '#long' : '#short') : '#press'); }
  aiAfter() { return 0.9; }
  event(ev) {
    for (const e of ev) {
      if (e.e === 'good') {
        this.streak++; this.kick = 1; this.long = e.long;
        this.sfx(this.rig.snd ? (typeof this.rig.snd === 'function' ? this.rig.snd(e) : this.rig.snd) : 'beat', 0.8, 1 + Math.min(8, this.streak) * 0.03);
        if (e.grade === 2 && !this.calm && this.kind !== 'pat') this.sfx('perfect', 0.35, 1 + Math.min(8, this.streak) * 0.04);
        this.rig.hit?.(e);
        this.flashBar('good');
      }
      if (e.e === 'bad') { this.streak = 0; this.rig.miss?.(); this.flashBar('bad'); }
    }
    if (ev.some(e => e.e === 'good' || e.e === 'bad')) { this.sent = false; this.tipSel = null; if (!this.s.over) this.arm(ev.some(e => e.e === 'round') ? 1.0 : T.beatRestS); }
  }
  flashBar(k) { const b = this.ui.bar; b.dataset.hit = k; clearTimeout(this.ft); this.ft = setTimeout(() => { delete b.dataset.hit; }, 250); }
  get frac() { const [a, b] = Bt.progress(this.s, this.d); return b ? a / b : 0; }
  sync() { if (this.sent && !this.g.net?.pending && this.g.net?.live) { this.sent = false; if (!this.s.over) this.arm(); } }
  frame(dt, time) {
    this.cool = (this.cool || 0) - dt; this.kick = Math.max(0, this.kick - dt * 2.5);
    if (this.ready && !this.calm) { const r = this.t.tick(dt); if (r) this.judge(r); }
    else if (this.t.kind === 'tap') this.t.t += dt;
    this.ui.show();
    this.rig.update?.(this.t, dt, time);
  }
  draw() {
    const r = this.r, s = this.s, n = r.pat ? r.pat.length : r.n || 3, mine = this.g.myTurn;
    this.prompt.textContent = s.over ? 'Done.' : !mine ? `${this.g.names()[1 - this.me] || 'Your partner'}'s turn…` : r.say || '';
    this.prompt.hidden = !this.prompt.textContent;
    const done = s.over === 1 ? n : s.b;
    this.pips.replaceChildren(...Array.from({ length: n }, (_, i) => h('i', { cls: (r.pat ? (r.pat[i] === 'l' ? 'l' : 's') : '') + (i < done ? ' done' : i === done ? ' now' : '') })));
    const pat = this.calm && this.kind === 'pat';
    this.ui.bar.hidden = this.calm; this.ui.btn.hidden = pat; this.easy.hidden = !pat;
    this.ui.btn.disabled = !mine; this.ui.el.classList.toggle('off', !mine);
  }
  cleanup() { clearTimeout(this.ft); }
}

// ------------------------------------------------------------------ rigs
const STEEL = '#a8aeb4:metal', DARK = '#2a2e34:satin';
const room = (o = {}) => k => {
  const red = o.mood === 'alert', C = cabin(k, 3.6, 3.4, { span: 2.6, ...(red ? { light: '#ff4030', floor: 'deck', wall: '#a8acb2:plastic' } : {}) });
  if (o.wreck) { C.put('console', -1.1, 0.45); C.put('console', 1.2, 0.45); for (const a of [-0.5, 0.2, 0.8]) C.screen('alert', a, 1.9, 1.2); k.lamp(-1, 2.4, -1, '#ff4030', 8, 8, true); }
  else { C.put('sem', -1.2, 0.45); C.put('printer', 1.1, 0.4); C.put('locker', 0.45, 0.3); C.screen(o.mood === 'dim' ? 'status' : 'cells', -0.4, 1.7, 1.1, { k: o.mood === 'dim' ? 0.6 : 1.2 }); }
  o.more?.(k);
  k.lamp(0, 2.8, 0, red ? '#ff8060' : o.mood === 'dim' ? '#ffc890' : '#e8f0ff', 7, 8);
  return { mood: o.mood || 'lab', over: red ? { sunC: '#ffb0a0', sunI: 1.8, envI: 0.5 } : o.mood === 'dim' ? { sunI: 1.6, envI: 0.5 } : {}, r: 4, theme: o.wreck ? 'wreck' : 'ship', clear: 1.8, fog: [10, 30], weather: 'motes', keyI: 5 };
};
const deck = (sky = 'blip', o = {}) => k => { const c = cosmos(k, sky, { far: 1, r: 6, ...o }); hullDeck(k, 30, 3.4, { clear: true }); return { ...c, r: 6, key: false }; };
const grace = (v, x, look = 'eva', yaw = 1.2, o = {}) => v.actor('grace', look, x, 0, 0, yaw, o);
const swing = t => (t.kind === 'tap' ? (t.pos - 0.5) * 2 : 0);
const fill = t => (t.kind === 'hold' ? t.pos : t.kind === 'stop' ? Math.min(1.2, t.pos) : 0.5 - Math.abs(swing(t)) * 0.5);

function chain(v, n = 24) {
  const g = v.add(new THREE.Group()), links = [];
  for (let i = 0; i < n; i++) { const l = model('link'); l.scale.setScalar(1.3); l.rotation.y = i % 2 ? Math.PI / 2 : 0; g.add(l); links.push(l); }
  g.userData.run = (off, len = 0.2) => links.forEach((l, i) => { l.position.y = -(((i * len - off) % (n * len)) + n * len) % (n * len); });
  return g;
}

const RIGS = {
  drop: v => ({ stage: room(), cam: { x: 0.5, y: 0.8, w: 2.2, h: 1.6, pitch: 0.12 }, verb: 'Stop', snd: 'drop', how: { stop: 'Stop the watch the instant the tube lands' },
    async build() {
      v.add(model('labtable'), -1.3, 0, -0.6);
      this.tube = v.add(build(b => { b.cyl('glass', 0, 0, 0, 0.045, 0.36); b.cyl('!#4090e0:0.9', 0, -0.08, 0, 0.036, 0.18); b.cyl('#d04030:satin', 0, 0.19, 0, 0.05, 0.05); }));
      v.add(marker(0.25, '#60c0ff', { kind: 0, a: 1 }), 0.35, 0.02, 0);
      v.add(build(b => { b.box(DARK, 0.75, 0.01, -0.1, 0.2, 0.02, 0.14); b.box('#e0c020:satin', 0.75, 0.46, -0.1, 0.05, 0.92, 0.01); for (let i = 0; i < 10; i++) b.box(DARK, 0.74, i * 0.1, -0.094, 0.03, 0.008, 0.004); }));
      this.a = await grace(v, 1.25, v.lookOf('grace', 'toga'), -1.2, { pose: 'kneel' });
    },
    hit() { ping(v, V3(0.35, 0.03, 0), '#60e0a0', 0.5); this.land = 0.5; },
    miss() { this.land = 0.5; },
    update(t, dt) { this.land = Math.max(0, (this.land || 0) - dt); const u = this.land > 0 ? 1 : t.rest > 0 ? 0 : Math.min(1, t.pos); this.tube.position.set(0.35, 0.18 + (1 - u * u) * 0.95, 0); this.tube.rotation.z = this.land > 0 ? (0.5 - this.land) * 3 : u * 0.2; } }),

  pendulum: v => ({ stage: room(), cam: { x: -0.2, y: 1.25, w: 3.0, h: 2.3, pitch: 0.08 }, verb: 'Count', how: { tap: 'Tap each time the weight passes the middle' },
    async build() {
      this.p = v.add(build(b => { b.cyl('#e8e8e8:cloth', 0, -0.8, 0, 0.008, 2.4, 0.008, 4); b.box('#e0b020:satin', 0, -2.05, 0, 0.16, 0.16, 0.1); b.cyl(DARK, 0, -2.05, 0.052, 0.04, 0.01, 0.04, 16, { r: [Math.PI / 2] }); }), 0, 3.0, 0);
      v.add(build(b => b.box('!#60c0ff:1.5', 0, 0.01, 0, 0.04, 0.01, 0.8)));
      v.add(marker(0.3, '#60c0ff', { kind: 0, a: 0.8 }), 0, 0.02, 0);
      await grace(v, -1.3, v.lookOf('grace', 'toga'), 1.1);
    },
    hit() { ping(v, V3(0, 0.03, 0), '#60e0a0', 0.6); },
    update(t) { this.p.rotation.z = swing(t) * 0.4; } }),

  latch: v => ({ stage: k => bench(k, 'bench', 2, { clutter: false }), cam: { y: 0.4, w: 2, h: 1.3, pitch: 0.5 }, verb: 'Release', snd: 'clip',
    build() {
      this.g = v.add(new THREE.Group());
      this.g.add(build(b => { b.cyl('#c8a040:metal', 0, 0.2, 0, 0.4, 0.4, 0.4, 32); b.cyl(STEEL, 0, 0.42, 0, 0.42, 0.05, 0.42, 32); }));
      this.lid = build(b => { b.ball('glass', 0, 0, 0, 0.3); b.cyl(STEEL, 0, 0.02, 0, 0.36, 0.06, 0.3, 32); }); this.lid.position.y = 0.45; this.g.add(this.lid);
      const n = Math.max(4, v.s.total); this.L = Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, p = new THREE.Group(); p.position.set(Math.sin(a) * 0.42, 0.3, Math.cos(a) * 0.42); p.rotation.y = a; const l = build(b => { b.box(STEEL, 0, 0.1, 0.02, 0.08, 0.24, 0.04); b.box('#d04030:satin', 0, 0.2, 0.05, 0.06, 0.06, 0.03); }); p.add(l); this.g.add(p); return l; });
      this.ring = v.add(marker(0.7, '#ffc060', { kind: 1, a: 0.7, w: 0.03 }), 0, 0.45, 0);
    },
    hit() { v.st.fx.sparks(0, 0.5, 0.45, COL.gold, 10, 1.5, 0.3, 0.012); },
    update(t, dt) { this.g.rotation.y = damp(this.g.rotation.y, -v.s.hits / this.L.length * Math.PI * 2, 6, dt); this.L.forEach((l, i) => { l.rotation.x = damp(l.rotation.x, i < v.s.hits ? 1.3 : 0, 12, dt); }); this.ring.scale.setScalar(0.5 + Math.abs(swing(t)) * 0.5); if (v.s.over) this.lid.position.y = damp(this.lid.position.y, 0.8, 3, dt); } }),

  pulse: v => ({ stage: space2(), cam: { w: 56, h: 30, pitch: 0.1 }, verb: 'Pulse', amb: 'hum', snd: e => (e.long ? 'pulseL' : 'pulse'),
    build() {
      this.a = v.add(hailMary(), -12, -6, 0); this.a.rotation.y = 1.3; this.a.scale.setScalar(0.55);
      this.b = v.add(blipA(), 24, 8, -40); this.b.rotation.set(0, 1.9, 0.3); this.b.scale.setScalar(0.3);
      this.echo = []; this.on = 0; this.reply = 0;
    },
    hit(e) { this.on = e.long ? 0.6 : 0.2; this.echo.push({ at: v.time + 0.9, len: this.on }); },
    update(t, dt, time) {
      this.on -= dt; this.reply -= dt;
      if (this.echo[0] && time >= this.echo[0].at) { this.reply = this.echo.shift().len; v.sfx(this.reply > 0.3 ? 'pulseL' : 'pulse', 0.5, 0.7); }
      this.a.userData.thrust(this.on > 0 || t.held >= 0 ? 1.6 : 0); this.b.userData.thrust(this.reply > 0 ? 1.6 : 0);
    } }),

  catch: v => ({ stage: deck('blip'), cam: { x: 0.4, y: 1.3, w: 4.4, h: 2.5, pitch: 0.08 }, verb: 'Catch', snd: 'pickup', how: { stop: 'Close your hand as the cylinder arrives' },
    async build() { this.a = await grace(v, -1.2, 'eva', 1.3); this.c = v.add(model('canister')); this.c.scale.setScalar(1.6); this.c.add(halo(0.5, '#ffd0a0', 0.8)); this.m = v.add(marker(0.3, '#60c0ff', { up: true, kind: 1, a: 1.2 }), -0.5, 1.35, 0.1); },
    hit() { this.got = true; this.a?.act('reach', 2); ping(v, this.m.position, '#60e0a0', 0.6, true); },
    update(t, dt, time) { if (!this.got && t.rest <= 0 && t.pos > 0.5 && !this.reached) { this.reached = 1; this.a?.act('reach', 1.5); } if (t.rest > 0) this.reached = 0; const u = this.got ? 1 : t.rest > 0 ? 0 : t.pos; this.c.position.set(3.5 - u * 4, 1.35 + (1 - Math.min(1, u)) * 0.6, 0.1); if (!this.got) this.c.rotation.set(time, time * 0.7, 0); } }),

  chisel: v => ({ stage: k => { k.box('#c8c8c4:hull', 0, -5, -0.3, 14, 10, 0.5); for (let x = -6; x <= 6; x += 2) k.box('#8c9298:hull', x, -5, -0.03, 0.08, 10, 0.06); return { ...cosmos(k, 'dark', { r: 3 }), mood: 'space', over: { sun: [-40, 30], sunI: 3 } }; }, cam: { y: 0, w: 2.6, h: 1.8, pitch: 0.1, yaw: 0.3 }, verb: 'Strike', snd: 'clunk',
    build() {
      this.disc = v.add(build(b => b.cyl('#c0c4c8:satin', 0, 0, 0, 0.4, 0.04, 0.4, 40, { r: [Math.PI / 2] })), 0, 0, -0.02); v.add(build(b => b.cyl('#101010:matte', 0, 0, 0, 0.4, 0.01, 0.4, 40, { r: [Math.PI / 2] })), 0, 0, -0.044);
      this.cuts = Array.from({ length: v.s.total }, (_, i) => { const m = v.add(build(b => b.ring('#101010:matte', 0, 0, 0, 0.42, 0.015, {}, Math.PI * 2 / v.s.total)), 0, 0, 0.01); m.rotation.z = i / v.s.total * Math.PI * 2; m.visible = false; return m; });
      this.tool = v.add(build(b => { b.cyl(STEEL, 0, 0.15, 0, 0.02, 0.3, 0.025, 8); b.cyl('#d06020:rubber', 0, 0.4, 0, 0.04, 0.2); }));
      this.ring = v.add(marker(0.6, '#ffc060', { up: true, kind: 1, a: 0.6, w: 0.03 }), 0, 0, 0.02);
    },
    hit() { const p = this.tool.position; v.st.fx.sparks(p.x, p.y, 0.05, COL.gold, 16, 2.5, 0.4, 0.015); v.st.shake(0.15); },
    update(t, dt) { const a = (v.s.hits + 0.5) / v.s.total * Math.PI * 2; this.cuts.forEach((c, i) => { c.visible = i < v.s.hits; }); this.tool.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.02 + (1 - v.kick) * 0.12); this.tool.rotation.set(1.1, 0, -0.5); this.ring.scale.setScalar(0.5 + Math.abs(swing(t)) * 0.5); if (v.s.over) { this.disc.position.z += dt * 0.6; this.disc.rotation.x += dt; } } }),

  throw: v => ({ stage: k => { const o = deck('blip')(k); k.add('#6a5c50:xeno', new THREE.CylinderGeometry(4, 5, 2, 6), { x: 9, y: 1.5, z: -12, ao: false }); k.add('#5e5650:xeno', new THREE.CylinderGeometry(5, 2, 10, 6), { x: 9, y: -4.5, z: -12, ao: false }); for (let i = 0; i < 12; i++) { const a = i * 0.52; k.box(i % 2 ? '#8a7a66:xeno' : '#7a6650:xeno', 9 + Math.cos(a) * 4.3, 0.6 + (i % 3) * 0.4, -12 + Math.sin(a) * 4.3, 1.2, 0.5 + (i % 4) * 0.2, 0.8, { ry: -a, ao: false }); } return o; }, cam: { x: 0.5, y: 1.3, w: 6, h: 3.2, pitch: 0.08 }, verb: 'Go', snd: () => (v.s.r === 0 ? 'throw' : 'select'), how: { hold: 'Hold to wind up, let go in the band', tap: 'Wave back on the beat' },
    async build() {
      this.a = await grace(v, -1.8, 'eva', 1.3);
      this.d = v.add(build(b => b.cyl('#c0c6cc:metal', 0, 0, 0, 0.15, 0.02, 0.15, 24)));
      this.bot = v.add(model('hullbot'), 9, 2.5, -12); this.bot.scale.setScalar(1.5); this.bot.rotation.y = -0.8;
      this.fly = v.s.r > 0 ? 1 : 0;
    },
    hit() { if (v.s.hits === 1) { this.thrown = true; this.a?.act('point', 1); } else { this.a?.act('wave', 1); this.wave = 1; } },
    update(t, dt, time) {
      if (this.thrown) this.fly = Math.min(1, this.fly + dt * 0.6);
      const from = V3(-1.4 - (this.thrown ? 0 : fill(t) * 0.5), 1.4, 0.2); this.d.position.lerpVectors(from, V3(8.5, 3.5, -11), this.fly); this.d.rotation.x = time * 8;
      this.wave = Math.max(0, (this.wave || 0) - dt); this.bot.rotation.z = Math.sin(time * 10) * 0.2 * this.wave; this.bot.position.y = 2.5 + Math.abs(Math.sin(time * 8)) * 0.4 * this.wave;
    } }),

  spool: v => ({ stage: k => { const o = cosmos(k, 'atmo', { far: 0.6, r: 8 }); k.cyl('#b8b8b4:hull', 0, 6.2, -1, 3.6, 50, { rz: Math.PI / 2, seg: 40, ao: false }); for (let x = -20; x <= 20; x += 3) k.torus('#70767c:hull', x, 6.2, -1, 3.62, 0.08, { upright: true, ry: Math.PI / 2, seg: 40 }); k.box('#50565e:hull', 0, 1.9, 0, 8.4, 0.3, 1.0, { ao: false }); for (const x of [-3.6, 0, 3.6]) k.box('#70767c:hull', x, 2.1, -0.3, 0.3, 1.2, 0.4, { ao: false }); return o; }, cam: { w: 10, h: 6, y: 0.2 }, verb: 'Release', snd: 'clunk', amb: 'engine',
    build() {
      this.S = Array.from({ length: v.s.total }, (_, i) => { const x = (i - (v.s.total - 1) / 2) * 1.2; const g = v.add(build(b => { for (const s of [-1, 1]) b.cyl('#8a7458:stone', s * 0.3, 0, 0, 0.45, 0.06, 0.45, 20, { r: [0, 0, Math.PI / 2] }); b.cyl('#b8a080:metal', 0, 0, 0, 0.32, 0.56, 0.32, 16, { r: [0, 0, Math.PI / 2] }); }), x, 1.1, 0); const l = v.add(rod('#c8b080:metal', 0.04)); return { g, l, x, y: i < v.s.hits ? -12 : 1.3, vy: 0 }; });
      this.ring = v.add(marker(0.7, '#ffc060', { up: true, kind: 1, a: 0.8, w: 0.04 }));
    },
    update(t, dt) { this.S.forEach((s, i) => { if (i < v.s.hits) { s.vy += dt * 9; s.y = Math.max(-14, s.y + -s.vy * dt); s.g.rotation.x += dt * 10; } s.g.position.y = s.y; s.l.userData.set(V3(s.x, 1.95, 0), V3(s.x, s.y, 0)); }); const n = this.S[v.s.hits]; this.ring.visible = !!n; if (n) { this.ring.position.set(n.x, 1.3, 0.5); this.ring.scale.setScalar(0.7 + Math.abs(swing(t)) * 0.4); } } }),

  winch: v => ({ stage: k => { const o = deck('atmo', { over: { sunC: '#ffc0a0' } })(k); k.beam('#70767c:hull', [1.3, 0, -0.5], [2.3, 2.3, -1.2], 0.06); k.beam('#70767c:hull', [0.2, 0, -0.8], [2.3, 2.3, -1.2], 0.05); k.cyl('#c8a040:gold', 2.3, 2.3, -1.2, 0.2, 0.12, { rx: Math.PI / 2 }); return o; }, cam: { x: 0.7, y: 1.1, w: 4.6, h: 2.9, pitch: 0.15 }, verb: 'Haul', snd: 'clip', amb: 'engine',
    async build() {
      this.w = v.add(model('winch'), 0.6, 0, 0); this.w.scale.setScalar(1.6);
      this.c = chain(v, 40); this.c.position.set(2.5, 2.3, -1.2); this.off = 0;
      v.add(rod('#b8a080:metal', 0.03)).userData.set(V3(0.6, 1.05, 0), V3(2.2, 2.48, -1.2));
      this.samp = v.add(sized('sampler', 0.6), 2.5, -3, -1.2);
      this.a = v.g.net || v.me === 0 ? await grace(v, -1.0, 'eva', 1.3, { pose: 'kneel' }) : null;
      if (v.g.team) this.r = await v.actor('rocky', 'ball', -1.7, 0, -1.3, 1.0, { scale: 0.75 });
      this.ring = v.add(marker(0.9, '#ffc060', { up: true, kind: 1, a: 0.6, w: 0.03 }), 0.6, 0.8, 0.6);
    },
    hit(e) { (e.role === 1 && this.r ? this.r : this.a)?.act('work', 0.8); this.pull = 1; },
    update(t, dt) { this.pull = Math.max(0, (this.pull || 0) - dt * 2); const sp = this.pull * 3 + (t.held >= 0 ? 1 + t.pos * 2 : 0); this.off += sp * dt; this.c.userData.run(this.off); const p = this.w.userData.parts[1]; if (p) p.rotation.x += sp * dt * 2; this.samp.position.y = damp(this.samp.position.y, -2.5 + v.frac * 3.8, 3, dt); this.ring.scale.setScalar(0.7 + fill(t) * 0.6); } }),

  lift: v => ({ stage: room({ mood: 'alert', wreck: 1 }), cam: { x: 0.1, y: 0.55, z: -0.2, w: 2.9, h: 1.7, pitch: 0.32 }, verb: 'Heave', snd: 'groan', amb: 'fire',
    async build() {
      await v.actor('grace', 'grace', 0.3, 0.12, 0, Math.PI / 2, { pose: 'lie' });
      // the torn-loose seat lies across his chest until Rocky heaves it clear
      this.seat = v.add(new THREE.Group(), 0.3, 0.55, 0.1); const m = model('seat'); m.position.y = -0.7; this.seat.add(m); this.seat.rotation.set(1.45, 0.5, 0, 'YXZ');
      this.r = await v.actor('rocky', 'rocky', -0.75, 0, -0.55, 0.9);
      v.st.fx.stream(8, () => v.st.fx.smoke(-0.75, 0.6, -0.55, 1, { col: [0.1, 0.1, 0.1], size: 0.4, sp: 0.3, up: 1, a: 0.6 }));
      this.y = v.frac;
    },
    hit() { this.r?.act('reach', 1); v.st.shake(0.2); },
    update(t, dt) { this.y = damp(this.y, v.frac, 4, dt); const e = this.y + (t.held >= 0 ? t.pos * 0.15 : 0); this.seat.position.set(0.2 + e * 0.75, 0.6 + Math.sin(Math.min(1, e) * Math.PI) * 0.4 - e * 0.25, 0.05 - e * 0.75); this.seat.rotation.y = 0.5 + e * 1.0; } }),

  drill: v => ({ stage: k => { k.box('#4a4038:xeno', 0, -8, -2.5, 20, 16, 0.4, { ao: false }); put(k, halo(6, '#ff8030', 0.5, { core: 0 }), -1.2, 0.6, -2.1); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6, b = a + Math.PI / 3; k.beam('#8a7458:xeno', [Math.cos(a) * 0.85, Math.sin(a) * 0.85, 0], [Math.cos(b) * 0.85, Math.sin(b) * 0.85, 0], 0.07, { seg: 6 }); k.beam('#6a5c4e:xeno', [Math.cos(a) * 0.85, Math.sin(a) * 0.85, 0], [Math.cos(a) * 8, Math.sin(a) * 8, -1], 0.08, { seg: 6 }); } return { mood: 'tunnel', r: 3, fog: [20, 60], keyI: 8, keyAt: [1, 1, 3], over: { sun: [30, 30] } }; }, cam: { y: 0, w: 2.8, h: 1.8, pitch: 0.15, yaw: 0.6 }, verb: 'Drill', snd: 'zap', amb: 'hum',
    build() {
      v.add(build(b => { b.cyl('glass', 0, 0, 0, 0.85, 0.2, 0.85, 6, { r: [Math.PI / 2] }); }));
      this.bit = v.add(build(b => { b.cyl('#d8c8a0:metal', 0, 0, 0.3, 0.005, 0.6, 0.06, 8, { r: [Math.PI / 2] }); for (let i = 0; i < 5; i++) b.ring(STEEL, 0, 0, 0.2 + i * 0.08, 0.03 + i * 0.008, 0.012, { r: [0.4, 0, i] }); }));
      this.body = v.add(build(b => { b.cyl('#c08a20:satin', 0, 0, 0.85, 0.14, 0.5, 0.14, 16, { r: [Math.PI / 2] }); b.box(DARK, 0, -0.25, 0.95, 0.1, 0.35, 0.14); }));
      this.hot = v.add(halo(0.6, '#ff6020', 0), 0, 0, 0.12); this.z = 0;
    },
    hit() { v.st.fx.sparks(0, 0, 0.15, COL.gold, 14, 2, 0.4, 0.012); },
    update(t, dt) { this.z = damp(this.z, v.frac, 5, dt); const on = t.held >= 0 ? 1 : v.kick; this.bit.rotation.z += dt * 30 * on; const z = 0.12 - this.z * 0.2 + (on ? 0 : 0.05); this.bit.position.z = this.body.position.z = z; this.hot.material.uniforms.uA.value = on * (0.5 + t.pos * 1.5); } }),

  puff: v => ({ stage: room({ mood: 'dim', more: k => { k.box('#6a5c4e:xeno', 0, -0.1, 0, 2.2, 0.12, 2.2); enclosure(k, 0, 0, -0.3, 2.2, 1.8, 1.6, { a: 0.04 }); } }), cam: { y: 0.4, w: 2.8, h: 1.8, pitch: 0.5 }, verb: 'Puff', snd: 'hiss', amb: 'hum',
    async build() {
      this.r = await v.actor('rocky', 'burnt', 0, 0, 0, 0.4, { pose: 'down' });
      v.add(model('drillbox'), -1.5, 0, 0.2).rotation.y = Math.PI / 2;
      this.hose = v.add(rod('#30343a:rubber', 0.03)); this.ring = v.add(marker(0.2, '#80c0ff', { kind: 1, a: 1.0, w: 0.08 }));
    },
    at(i) { const a = i / 5 * Math.PI * 2; return V3(Math.cos(a) * 0.15, 0.42, Math.sin(a) * 0.15); },
    hit() { const p = this.at(v.s.hits - 1); v.st.fx.smoke(p.x, p.y, p.z, 10, { col: [0.05, 0.05, 0.05], size: 0.35, sp: 0.6, up: 1.4, a: 0.9, life: 1.5 }); },
    update(t) { const p = this.at(v.s.hits); this.ring.position.copy(p).setY(0.5); this.ring.scale.setScalar(0.12 + Math.abs(swing(t)) * 0.15); this.hose.userData.set(V3(-0.95, 0.25, 0.2), p.clone().setY(0.5)); } }),

  lasso: v => ({ stage: k => { const o = cosmos(k, 'dark', { r: 6, lit: 2.4 }); k.box('#6a5c50:xeno', 6, -6, -2, 12, 6, 10, { ao: false }); for (let i = 0; i < 14; i++) k.box(i % 2 ? '#7a6650:xeno' : '#5e5650:xeno', 1 + (i * 2.3) % 9, 0, -5 + (i * 1.7) % 4, 0.8 + (i % 3) * 0.4, 0.1 + (i % 4) * 0.12, 0.8, { ry: i }); k.beam('#8a7458:xeno', [1.5, 0, 0], [1.6, 3, 0], 0.08, { r1: 0.04, seg: 6 }); k.beam('#8a7458:xeno', [1.1, 2.4, 0], [2.1, 2.4, 0], 0.04, { seg: 5 }); return { ...o, key: '#b0c4ff', keyI: 14, keyAt: [0, 3, 4] }; }, cam: { x: 0, y: 1.6, w: 5.5, h: 3.4, pitch: 0.1 }, verb: 'Throw', snd: 'clip', how: { stop: 'Throw as the loop lines up with the antenna' },
    async build() {
      this.a = await grace(v, -2, 'eva', 1.3, { pose: 'float', air: true }); this.a?.place(-2, 0.4, 0);
      this.loop = v.add(build(b => b.ring('!#e0a020:0.9', 0, 0, 0, 0.35, 0.025, { r: [1.2, 0, 0] }))); this.line = v.add(rod('#e0a020:cloth', 0.015));
      this.m = v.add(marker(0.5, '#60c0ff', { up: true, kind: 1, a: 1.2 }), 1.6, 2.6, 0);
    },
    hit() { this.a?.act('point', 0.8); this.caught = 0.6; ping(v, this.m.position, '#60e0a0', 0.8, true); },
    update(t, dt, time) { this.caught = v.s.over ? 1 : Math.max(0, (this.caught || 0) - dt); const from = V3(-1.5, 1.7, 0.2), u = this.caught > 0 ? 1 : t.rest > 0 ? 0 : t.pos; this.loop.position.lerpVectors(from, this.m.position, u); this.loop.position.y += Math.sin(clamp(u, 0, 1) * Math.PI) * 0.6; this.loop.rotation.y = time * 5; this.line.userData.set(from, this.loop.position); } }),
};
function space2() { return k => cosmos(k, 'space', { far: 1.5, r: 40 }); }
