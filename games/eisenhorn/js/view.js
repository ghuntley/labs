// Draws a simulation: world, cast, effects and camera.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/renderer.js';
import { nextScene } from './gfx/assets.js';
import { loadLib, loadLook, Actor } from './gfx/actor.js';
import { Beast, loadBeasts, craft, BEASTS } from './gfx/beast.js';
import { FX, col } from './gfx/fx.js';
import { buildWorld, loadWorld, sets, shrouded } from './gfx/world.js';
import { buildCourse } from './gfx/course.js';
import { applyLook } from './gfx/mood.js';
import { lookFor, fallenLook, foeLook, bossLook, extra, peerLook, CAST } from './cast.js';
import { T } from '../core/tuning.js';
import { MOVES, FOES } from '../core/data.js';
import { castOf, blocked } from '../core/layout.js';
import { speakers, mark } from '../core/staging.js';
import { clamp, damp, wrap, lerp } from '../core/util.js';

const C = { will: col(0x6ab8ff), gold: col(0xffc860), warp: col(0xc060ff), daemon: col(0xffc060), foe: col(0xff4020), hot: col(0xffa040), white: [1, 1, 1], green: col(0x60ffa0), dust: [0.25, 0.23, 0.2], blood: [0.12, 0.03, 0.02] };
const V = () => new THREE.Vector3();
const tv = V(), tw = V(), hd3 = V();
const PSI = new Set(['psyker', 'daemon', 'quixos', 'glaw', 'relic', 'horror', 'star', 'spider', 'xeno', 'spawn']);

// A figure: person, creature or both.
class Figure {
  constructor(look, body, q) {
    this.look = look;
    if (look.beast) this.a = new Beast(look);
    else if (look.prop) this.a = new Beast({ ...look, scale: 1.2 }, sets()[look.prop]);
    else {
      this.a = new Actor(look, body, q);
      if (look.attach) { this.b = new Beast({ beast: look.attach }); this.a.root.add(this.b.root); this.a.inner.position.y = look.lift || 0; }
    }
    this.root = this.a.root; this.h = this.a.height ? this.a.height + (this.a.hover || 0) : 1.85 * (look.scale || 1) + (look.float || 0);
    this.base = look.ghost ? 0.55 : 1; this.alpha = 1; this.aura = look.aura || null; this.a.aura = this.aura;
    if (this.base < 1) this.a.setAlpha(this.base);
    this.seen = 0;
  }
  setAlpha(v) { v = clamp(v, 0, 1); if (Math.abs(v - this.alpha) > 0.01 || (v === 1 && this.alpha !== 1)) { this.alpha = v; this.a.setAlpha(v * this.base); this.b?.setAlpha(v); } }
  flash(c, k) { this.a.flash(c, k); this.b?.flash(c, k); }
  setAura(a) { this.a.aura = a || this.aura; if (!this.a.aura && this.a.flashT <= 0) this.a.hit.value.w = 0; }
  update(dt, s) { this.a.update(dt, s); if (this.b) this.b.update(dt, { ...s, x: 0, y: 0, z: 0, yaw: 0, snap: true }); }
  tip(slot, out) { return this.a.tip(slot, out); }
  head(out = V()) { return this.a.joint('head', out); }
  dispose() { this.b?.dispose(); this.a.dispose(); }
}

export class View {
  constructor(canvas, level, preserve) {
    this.R = new Renderer(canvas, level, preserve);
    this.fx = new FX(this.R.scene, this.R.q.fx);
    this.opts = { shake: 1, flash: 1, motion: 1 };
    this.figs = new Map(); this.bodies = {}; this.cast = []; this.peers = new Map(); this.extras = [];
    this.cam = { yaw: 0, dist: T.camDistM, x: 0, z: 0, pos: V(), look: V(), fov: T.camFovDeg, mode: 'follow', t: 0 };
    this.trauma = 0; this.dmg = 0; this.flashK = 0; this.psi = 0; this.warpK = 0; this.fade = 0; this.zoom = 0; this.t = 0; this.speaker = null; this.arcs = [];
    this.willC = C.will; this.corruption = 0; this.inset = null; this.shift = { x: 0, y: 0 };
  }
  async load() { await Promise.all([this.R.ready, loadLib(), loadBeasts()]); }
  // Still too slow on the low tier: give up the costliest effects and keep the rest.
  ease() { this.R.setQuality(this.R.level, true); applyLook(this.R); }
  setQuality(l) {
    this.R.setQuality(l); applyLook(this.R);
    this.R.scene.remove(this.fx.group); const { emitters, weather } = this.fx;
    this.fx = new FX(this.R.scene, this.R.q.fx); this.fx.emitters = emitters; this.fx.weather = weather;
  }

  async need(looks) { await Promise.all(looks.filter(l => l.body).map(async l => { this.bodies[l.body] = await loadLook(l); })); }
  fig(look) { const f = new Figure(look, this.bodies[look.body], this.R.q); this.R.scene.add(f.root); return f; }

  clear() {
    for (const f of this.figs.values()) f.dispose(); this.figs.clear();
    this.dismiss(); for (const c of this.cast) c.f.dispose(); this.cast = [];
    for (const c of this.extras) c.f.dispose(); this.extras = [];
    for (const p of this.peers.values()) p.f.dispose(); this.peers.clear();
    this.hero?.dispose(); this.hero = null; this.quarry?.dispose(); this.quarry = null;
    if (this.craft) { this.craft.removeFromParent(); this.craft = null; }
    for (const m of this.ships?.values() || []) m.removeFromParent(); this.ships = new Map();
    this.world?.dispose(); this.world = null; this.fx.clear(); this.arcs = []; this.sim = null; this.R.flashes = [];
    this.trauma = this.dmg = this.flashK = this.psi = this.warpK = this.zoom = 0; this.speaker = null; this.cine = null;
  }

  // ctx: { id, era, gifts, rad, limp }
  async enter(sim, ctx = {}) {
    const b = sim.beat, token = this.token = {};
    ctx = { ...ctx, env: b.env };
    nextScene();
    await loadWorld(b.env === 'void' && sim.ride ? 'waste' : b.env);
    const heroLook = lookFor(b.hero, { ...ctx, hero: true });
    const looks = [heroLook];
    const kinds = new Set((b.foes || []).flat().map(f => f[0]));
    if (sim.external) for (const k of ctx.kinds || []) kinds.add(k);
    if (ctx.gifts?.daemon || b.boss) kinds.add('spawn');
    const foeLooks = {}; for (const k of kinds) if (FOES[k]) { foeLooks[k] = [0, 1, 2].map(v => foeLook(k, ctx, v)); looks.push(...foeLooks[k]); }
    const bossL = b.boss && b.boss.name ? bossLook(b.boss.name, b.boss.arch, ctx) : null; if (bossL) looks.push(bossL);
    for (const [n, a] of ctx.bosses || []) looks.push(bossLook(n, a, ctx));
    const names = new Set([...castOf(b), ...(sim.allies || []).map(a => a.name)]);
    if (ctx.gifts?.daemon) names.add('Cherubael');
    const scene = `${ctx.id}.${ctx.beat}`;
    if (!sim.ride && ctx.beat != null) for (const ph of ['pre', 'mid', 'post']) for (const g of speakers(b, scene, ph)) if (!g.boss) names.add(g.name);
    const named = {}; for (const n of names) { named[n] = lookFor(n, ctx); looks.push(named[n]); }
    const people = {};
    if (sim.kind === 'search') for (const c of sim.clues) if (c.p === 'person') {
      const hit = Object.keys(CAST).find(n => new RegExp(`\\b${n}\\b`).test(c.t));
      people[c.i] = hit ? lookFor(hit, ctx) : extra(c.t, b.env); people[c.i].who = hit; looks.push(people[c.i]);
    }
    const fallen = [];
    if (sim.kind === 'search') for (const c of sim.clues) if (c.p === 'body' && !shrouded(c)) {
      const n = /four|fallen|bodies/i.test(c.t) ? 3 : 1;
      for (let k = 0; k < n; k++) {
        const l = fallenLook(c, ctx, k);
        const a = c.i * 2.1 + k * 2.1, d = n > 1 ? 1.4 : 0; fallen.push({ l, x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d, yaw: a + 1.3 + k * 0.4, slow: k === 1 }); looks.push(l);
      }
    }
    const ql = sim.kind === 'run' ? (sim.guide ? lookFor(sim.guide, ctx) : /Eyclone/.test(b.goal) ? bossLook('Murdin Eyclone', 'psyker') : null) : null; if (ql) looks.push(ql);
    const crowd = [];
    if (!sim.ride && ((b.set || []).includes('crowd') || (b.set || []).includes('fair') || /Triumph/.test(b.goal))) for (let i = 0; i < Math.min(this.R.q.actors, 14); i++) { crowd.push(extra('c' + i, b.env)); looks.push(crowd[i]); }
    const peerLooks = [0, 1, 2, 3, 4, 5].map(i => peerLook(i, 50)); if (ctx.live) looks.push(...peerLooks);
    if (token !== this.token) return false;
    await this.need(looks);
    if (token !== this.token) return false;
    this.clear();
    const world = sim.ride ? await buildCourse(this.R, b, sim, ctx) : await buildWorld(this.R, b, sim.L, ctx);
    if (token !== this.token) { world.dispose(); return false; }
    this.world = world; this.sim = sim; this.ctx = ctx; this.foeLooks = foeLooks; this.bossL = bossL; this.named = named; this.peerLooks = peerLooks; this.scene = scene;
    world.onBoom = () => this.onBoom?.();
    this.fx.emitters = world.emit; this.fx.weather = world.weather ? { ...world.weather } : null;
    this.willC = ctx.rad > T.radicalAbove ? col(0xb080ff) : ctx.rad < T.puritanBelow ? col(0x8ac8ff) : C.will;
    this.R.post.grade.uPsiCol.value.setRGB(...this.willC);
    this.corruption = clamp(((ctx.rad || 0) - 60) / 40, 0, 1) * 0.5;
    this.cam.t = 0; this.cam.yaw = 0; this.cam.snap = true; this.cam.mode = sim.kind === 'stage' ? 'stage' : 'follow'; this.cam.shot = 0;
    this.R.shadowR = sim.ride ? 40 : 20;

    if (sim.ride) {
      const v = world.veh; this.craft = new THREE.Group();
      const m = v === 'pod' ? craft('drone', { tint: 0xc09030, glow: 0x60c0ff }) : craft(v, { tint: 0x6a1a1a, det: v === 'essene' ? 0.1 : 0.5 });
      m.rotation.y = Math.PI; const s = { cutter: 0.45, speeder: 0.8, essene: 0.12, pod: sim.air ? 4 : 2.2 }[v]; m.scale.setScalar(s);
      if (v === 'pod') m.position.y = sim.air ? 0 : 1.5;
      this.craft.add(m); this.craft.userData = { v, s, marks: BEASTS[v]?.marks || {} }; this.R.scene.add(this.craft);
    } else {
      this.hero = this.fig(heroLook);
      if (ql) this.quarry = this.fig(ql);
      const used = new Set(Object.values(people).map(p => p.who));
      for (const c of sim.clues || []) if (people[c.i]) this.extras.push({ f: this.fig(people[c.i]), x: c.x, z: c.z, yaw: Math.atan2(sim.p.x - c.x, sim.p.z - c.z), clue: c });
      for (const f of fallen) { const g = this.fig(f.l); g.update(0, { x: f.x, z: f.z, yaw: f.yaw, st: 'dead', stT: 5, slow: f.slow }); this.extras.push({ f: g, x: f.x, z: f.z, still: true }); }
      // allies who are also witnesses stay put as witnesses
      if (sim.allies) sim.allies = sim.allies.filter(a => !used.has(a.name));
      if (sim.kind === 'stage') for (const c of sim.L.cast) this.cast.push({ name: c.name, f: this.fig(named[c.name]), x: c.x, z: c.z, yaw: Math.atan2(sim.p.x - c.x, sim.p.z - c.z) });
      crowd.forEach((l, i) => { const s = i % 2 ? 1 : -1, L = sim.L; const x = s * (L.hw + 0.8 + (i % 3) * 0.7), z = L.z1 - 4 - (i / crowd.length) * (L.z1 - L.z0); this.extras.push({ f: this.fig(l), x, z, yaw: -s * 1.57 + (i % 5) * 0.2 - 0.4, chat: i % 2 }); });
    }
    this.R.focus.set(sim.p.x, 0, sim.p.z);
    for (let i = 0; i < 30; i++) { world.update(0.1, this.R.focus); this.fx.update(0.1, this.R.focus); }
    return true;
  }

  foeFig(f) {
    let g = this.figs.get(f);
    if (!g) {
      let look;
      if (f.boss) look = this.bossL && f.name === this.sim.beat.boss?.name ? this.bossL : bossLook(f.name, f.arch, this.ctx);
      else { const l = this.foeLooks[f.kind] ||= [foeLook(f.kind, this.ctx)]; look = l[f.id % l.length]; }
      if (look.body && !this.bodies[look.body]) { this.need([look]); return null; }
      g = this.fig(look); g.born = this.t; this.figs.set(f, g);
    }
    return g;
  }
  allyFig(a) {
    let g = this.figs.get(a);
    if (!g) { const look = this.named[a.name] ||= lookFor(a.name, this.ctx); if (look.body && !this.bodies[look.body]) { this.need([look]); return null; } g = this.fig(look); this.figs.set(a, g); }
    return g;
  }

  shake(k) { this.trauma = Math.min(1, this.trauma + k); }
  flashScreen(c, k) { this.flashK = Math.max(this.flashK, k * this.opts.flash); this.R.post.grade.uFlashCol.value.setRGB(c[0], c[1], c[2]); }
  light(x, y, z, c, p, r, life) { this.R.flash(x, y, z, c, p * (0.3 + 0.7 * this.opts.flash), r, life); }
  foeC(f) { if (!f || !(PSI.has(f.arch) || PSI.has(f.kind))) return C.foe; const g = this.figs.get(f); return g?.look.glow ? (g.c ||= col(g.look.glow)) : C.warp; }
  mid(f) { const g = this.figs.get(f); return g ? Math.min(g.h * 0.6, 12) : 1.2; }

  // ------------------------------------------------------------ events
  handle(e) {
    const s = this.sim, fx = this.fx, p = s.p, fl = this.opts.flash;
    switch (e.type) {
      case 'swing': this.arcs.push({ x: p.x, z: p.z, yaw: p.yaw, t: -0.04, dir: e.act === 1 ? -1 : 1, r: T.combo[e.act].reachM * 0.85, arc: T.combo[e.act].arcDeg * Math.PI / 180, c: this.willC, tilt: e.act === 2 ? 0.5 : 0.15 }); break;
      case 'hit': {
        const g = this.figs.get(e.f), y = this.mid(e.f), big = e.n > 25;
        g?.flash(e.how === 'forbid' ? 0xc060ff : e.how === 'will' ? 0x60a0ff : 0xffe0c0, (e.f.boss ? 0.4 : e.how === 'forbid' || e.how === 'will' ? 0.55 : 0.9) * Math.max(0.25, fl));
        const a = Math.atan2(e.x - p.x, e.z - p.z), hx = e.x - Math.sin(a) * e.f.r * 0.7, hz = e.z - Math.cos(a) * e.f.r * 0.7;
        if (e.how === 'melee') { fx.sparks(hx, y, hz, C.hot, big ? 16 : 9, 7, [Math.sin(a), Math.cos(a)]); fx.glowAt(hx, y, hz, C.hot, big ? 1.3 : 0.8, 0.1); this.shake(big ? 0.3 : 0.14); if (big) this.zoom = 0.5; }
        else if (e.how === 'shot') fx.sparks(hx, y, hz, C.hot, 6, 5);
        else if (e.how === 'will') fx.burst(e.x, y, e.z, this.willC, 10, 3);
        else if (e.how === 'ally' || e.how === 'net') fx.sparks(e.x, y, e.z, C.hot, 4, 4);
        break;
      }
      case 'guard': { const y = this.mid(e.f); fx.sparks(e.f.x, y, e.f.z, C.white, 14, 8); fx.glowAt(e.f.x, y, e.f.z, C.white, 1, 0.1); const g = this.figs.get(e.f); if (g) g.blockT = 0.3; break; }
      case 'shieldBreak': fx.burst(e.f.x, 1.2, e.f.z, C.warp, 24, 5); fx.ring(e.f.x, e.f.z, 3, C.warp); break;
      case 'kill': {
        const f = e.f, y = this.mid(f), spirit = ['ghost', 'spawn', 'daemon', 'drone'].includes(f.kind) || ['relic', 'star', 'horror', 'daemon', 'quixos'].includes(f.arch);
        if (spirit) { fx.burst(f.x, y, f.z, f.kind === 'drone' ? C.hot : this.foeC(f), f.boss ? 60 : 20, f.boss ? 8 : 4, f.boss ? 0.5 : 0.25, 0.9); if (f.kind === 'drone') fx.explode(f.x, y, f.z, 1.5); }
        else { fx.dust(f.x, f.z, 6, C.dust); fx.sparks(f.x, y, f.z, C.hot, 10, 6); }
        if (e.how !== 'ally') this.shake(f.boss ? 0.9 : 0.22);
        if (f.boss) { fx.ring(f.x, f.z, 12, C.gold, 0.9); this.flashScreen(C.gold, 0.35); this.light(f.x, 3, f.z, 0xffc080, 90, 30, 0.8); if (f.arch === 'titan') for (let i = 0; i < 10; i++) this.arcs.push({ fuse: true, f, o: [(i % 2 ? 1 : -1) * (3 + Math.random() * 7), 4 + Math.random() * 14, 6], t: -i * 0.22 }); }
        break;
      }
      case 'shoot': {
        const g = this.hero; const a = g ? g.tip(g.a.held.gun ? 'gun' : 'main', tv) : tv.set(e.x, 1.4, e.z);
        if (Math.hypot(a.x - e.x, a.z - e.z) > 1.5) a.set(e.x, 1.4, e.z);
        fx.beam([a.x, a.y, a.z], [e.tx, 1.2, e.tz], C.hot, 0.035, 0.09); fx.glowAt(a.x, a.y, a.z, C.hot, 0.6, 0.06, 4);
        this.light(a.x, a.y, a.z, 0xffa050, 25, 10, 0.08); if (!e.hit) fx.sparks(e.tx, 1.2, e.tz, C.hot, 5, 4);
        this.shake(0.06); break;
      }
      case 'allyShot': {
        const g = this.figs.get(e.a), y = this.mid(e.f);
        if (e.daemon) { fx.bolt([e.a.x, 1.8, e.a.z], [e.f.x, y, e.f.z], C.daemon, 0.06, 0.25); fx.burst(e.f.x, y, e.f.z, C.daemon, 8, 3); }
        else { const a = g ? g.tip(g.a.held.gun ? 'gun' : 'main', tv) : tv.set(e.a.x, 1.4, e.a.z); fx.beam([a.x, Math.max(0.8, a.y), a.z], [e.f.x, y, e.f.z], g?.look.weapon === 'staff' ? C.will : [1, 0.3, 0.2], 0.03, 0.1); }
        break;
      }
      case 'dodge': if (!s.ride) fx.dust(e.x, e.z, 5, C.dust); break;
      case 'perfect': fx.ring(p.x, p.z, 3, this.willC, 0.5); this.psi = Math.max(this.psi, 0.35); break;
      case 'will': {
        for (let i = 0; i < 2; i++) this.arcs.push({ wave: true, x: e.x, z: e.z, yaw: e.yaw, t: -i * 0.1, r: T.willRangeM, c: this.willC, k: i ? 0.55 : 1 });
        for (let i = 0; i < fx.n(22); i++) { const a = e.yaw + (Math.random() - 0.5) * 1.7, sp = 10 + Math.random() * 14, c = this.willC; fx.p({ x: e.x + Math.sin(a), y: 0.4 + Math.random() * 1.4, z: e.z + Math.cos(a), vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, life: 0.45, size: 0.03, c: [c[0] * 3, c[1] * 3, c[2] * 3], shape: 2, stretch: 0.04, drag: 2 }); }
        for (const f of e.hits) fx.bolt([e.x, 1.6, e.z], [f.x, this.mid(f) + 0.4, f.z], this.willC, 0.04, 0.3);
        let from = e.hits[0]; for (const f of e.chain || []) { fx.bolt([from.x, 1.3, from.z], [f.x, 1.3, f.z], this.willC, 0.05, 0.35); from = f; }
        this.light(e.x, 2, e.z, 0x70b0ff, 60, 16, 0.4); this.shake(0.25); this.warpK = 0.6; break;
      }
      case 'sight': fx.ring(p.x, p.z, 14, this.willC, 0.9); this.light(p.x, 2, p.z, 0x70b0ff, 30, 14, 0.5); break;
      case 'reveal': fx.burst(e.c.x, 1.2, e.c.z, this.willC, 20, 2.5, 0.2, 1); break;
      case 'clue': fx.burst(e.c.x, 1.2, e.c.z, C.gold, 16, 2, 0.15, 0.8); fx.ring(e.c.x, e.c.z, 2, C.gold, 0.6); break;
      case 'forbidWind': fx.ring(e.x, e.z, 4, C.warp, 0.3); for (let i = 0; i < 30; i++) { const a = Math.random() * 6.28; fx.p({ x: e.x + Math.sin(a) * 4, y: Math.random() * 3, z: e.z + Math.cos(a) * 4, vx: -Math.sin(a) * 14, vz: -Math.cos(a) * 14, life: 0.28, size: 0.05, c: [3, 1, 4], shape: 2, stretch: 0.04 }); } break;
      case 'forbid': {
        const c = this.ctx.gifts?.daemon ? C.daemon : C.warp, arc = this.ctx.gifts?.daemon ? [0.8, 0.42, 0.1] : [0.45, 0.12, 0.8];
        fx.ring(e.x, e.z, e.r, c, 0.6); fx.ring(e.x, e.z, e.r * 0.7, C.warp, 0.8, 0.6); fx.glowAt(e.x, 1.5, e.z, c, 2.2, 0.25, 0.8);
        fx.burst(e.x, 1.2, e.z, c, 36, 12, 0.3, 0.8); fx.ring(e.x, e.z, e.r * 0.85, c, 0.7, 1.1);
        for (let i = 0; i < 2; i++) fx.bolt([e.x + i * 8 - 4, 24, e.z - 3], [e.x, 2.4, e.z], arc, 0.06, 0.28 + i * 0.08);
        for (const f of s.foes) if (f.st !== 'dead' && Math.hypot(f.x - e.x, f.z - e.z) < (e.story ? 60 : e.r + 1)) {
          const big = f.arch === 'titan';
          for (let i = 0; i < (big ? 3 : 1); i++) fx.bolt([e.x, 1.8, e.z], [f.x + (i ? i * 6 - 9 : 0), this.mid(f) + i * 2, f.z + (big ? 4 : 0)], arc, big ? 0.12 : 0.05, 0.4 + i * 0.1);
        }
        this.arcs.push({ rune: true, x: e.x, z: e.z, t: 0, r: Math.min(e.r, 8), c });
        fx.mark(e.x, e.z, 3, [0.02, 0, 0.03], 0.7);
        this.light(e.x, 3, e.z, this.ctx.gifts?.daemon ? 0xffc060 : 0xc060ff, 70, 30, 0.7); this.shake(0.7); this.flashScreen(c, 0.2); this.warpK = 1.5; this.zoom = 1;
        break;
      }
      case 'backlash': fx.burst(e.x, 1.2, e.z, C.warp, 40, 6, 0.3, 1); this.dmg = 1; this.warpK = 2; this.shake(0.6); break;
      case 'summon': case 'unsummon': fx.burst(e.a.x, 1.5, e.a.z, C.daemon, 24, 4, 0.25, 0.8); fx.ring(e.a.x, e.a.z, 3, C.daemon, 0.5); fx.bolt([e.a.x + 1, 12, e.a.z - 1], [e.a.x, 2.4, e.a.z], [0.8, 0.42, 0.1], 0.05, 0.25); break;
      case 'spawned': case 'boss': case 'blink': {
        const f = e.f; if (f.st === 'dead') break;
        if (PSI.has(f.kind) || f.kind === 'ghost' || e.type === 'blink') { fx.burst(f.x, 1.2, f.z, this.foeC(f), 18, 3, 0.25, 0.7); fx.ring(f.x, f.z, 2.5, this.foeC(f)); }
        else fx.dust(f.x, f.z, 4, C.dust);
        if (e.type === 'boss') { this.shake(0.4); fx.ring(f.x, f.z, 6, C.foe, 0.8); }
        break;
      }
      case 'phase': fx.ring(e.f.x, e.f.z, 8, this.foeC(e.f), 0.8); fx.burst(e.f.x, 1.5, e.f.z, this.foeC(e.f), 40, 7); this.shake(0.5); break;
      case 'exposed': fx.ring(e.f.x, e.f.z, 6, C.warp, 1); this.warpK = 1; break;
      case 'foeSwing': this.arcs.push({ x: e.f.x, z: e.f.z, yaw: e.f.yaw, t: 0, dir: 1, r: (e.f.d.reach || 2.6) + e.f.r * 0.5, arc: 2.2, c: C.foe, tilt: 0.2, dim: 0.5 }); break;
      case 'foeShot': if (!s.ride) { const g = this.figs.get(e.f); if (g) { const a = g.tip('main', tv); fx.glowAt(a.x, clamp(a.y, 0.8, 20), a.z, e.kind === 'orb' ? this.foeC(e.f) : C.foe, 0.6, 0.08); } } break;
      case 'slam': fx.ring(e.x, e.z, e.r, C.hot, 0.4); fx.dust(e.x, e.z, 14, C.dust); fx.sparks(e.x, 0.3, e.z, C.hot, 14, 7); fx.mark(e.x, e.z, e.r * 0.5); this.shake(0.4); break;
      case 'nova': { const c = this.foeC(e.f); fx.ring(e.x, e.z, e.r, c, 0.5); fx.ring(e.x, e.z, e.r * 0.8, c, 0.6, 1); fx.burst(e.x, 1, e.z, c, 40, e.r * 2.5, 0.3, 0.5); this.light(e.x, 2, e.z, 0xc060ff, 100, 20, 0.4); this.shake(0.4); break; }
      case 'beam': {
        const c = e.w > 1 ? this.foeC(e.f) : C.foe, g = this.figs.get(e.f), a = g && e.f.arch === 'titan' ? g.tip('main', tv) : tv.set(e.x, 1.4, e.z);
        fx.beam([a.x, a.y, a.z], [e.tx, 1.1, e.tz], c, e.w > 1 ? Math.max(0.2, e.w * 0.3) : 0.06, e.w > 1 ? 0.5 : 0.25);
        if (e.w > 1) { this.shake(0.4); for (let i = 1; i < 8; i++) fx.sparks(lerp(e.x, e.tx, i / 8), 0.3, lerp(e.z, e.tz, i / 8), c, 4, 6); }
        break;
      }
      case 'blast':
        if (e.kind === 'shell') { fx.explode(e.x, 0, e.z, e.r * 0.8); this.light(e.x, 2, e.z, 0xff8030, 80, 16, 0.3); }
        else if (e.kind === 'debris') { fx.dust(e.x, e.z, 12, C.dust); fx.smoke(e.x, 0.5, e.z, 4, 1.6, [0.2, 0.18, 0.16], 1.5, 1.5); fx.sparks(e.x, 0.3, e.z, C.hot, 8, 5); fx.mark(e.x, e.z, e.r * 0.7); }
        else { fx.ring(e.x, e.z, e.r, C.warp, 0.4); fx.beam([e.x, 14, e.z], [e.x, 0, e.z], C.warp, 0.25, 0.3); fx.burst(e.x, 0.5, e.z, C.warp, 16, 5); this.light(e.x, 2, e.z, 0xc060ff, 50, 12, 0.3); }
        if (Math.hypot(e.x - p.x, e.z - p.z) < 10) this.shake(0.25);
        break;
      case 'spark': fx.sparks(e.x, 1.2, e.z, C.foe, 5, 4); break;
      case 'deflect': fx.sparks(e.x, 1.2, e.z, this.willC, 14, 7); fx.glowAt(e.x, 1.2, e.z, this.willC, 1.2, 0.15); break;
      case 'hurt': this.dmg = Math.min(1, 0.4 + e.n / 25); this.shake(0.25 + e.n / 40); this.hero?.flash(0xff3020, 0.8 * Math.max(0.3, fl)); if (!s.ride) fx.sparks(p.x, 1.2, p.z, C.foe, 8, 5); break;
      case 'died': this.shake(0.6); if (s.ride) fx.explode(p.x, p.y + 1, p.z - 2, 5); break;
      case 'respawn': fx.beam([p.x, 0, p.z], [p.x, 20, p.z], C.gold, 0.5, 0.6); break;
      case 'sanction': fx.ring(p.x, p.z, 10, C.gold, 1); fx.burst(p.x, 1.5, p.z, C.gold, 40, 6, 0.3, 1); break;
      // rides
      case 'rideShot': for (const k of [-1.5, 1.5]) fx.beam([e.x + k, e.y, e.z - 4], [e.tx, e.ty, e.tz - 6], C.hot, 0.12, 0.07); break;
      case 'rideHit': fx.sparks(e.f.x, e.f.y, e.f.z, C.hot, 5, 15); fx.glowAt(e.f.x, e.f.y, e.f.z + 2, C.hot, 3, 0.08); break;
      case 'rideKill': this.boom(e.f.x, e.f.y, e.f.z, 6); this.shake(0.3); break;
      case 'crash': fx.sparks(p.x, p.y + 1, p.z - 2, C.hot, 30, 14); fx.smoke(p.x, p.y + 1, p.z, 5, 2); this.shake(0.7); break;
      case 'gate': for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, sy = s.air ? Math.sin(a) : Math.abs(Math.sin(a)); fx.p({ x: e.g.x + Math.cos(a) * e.g.r, y: e.g.y + sy * e.g.r, z: e.g.z - 10, vx: Math.cos(a) * 8, vy: sy * 8, vz: -p.speed, life: 0.4, size: 0.3, c: [3, 2, 0.8] }); } break;
    }
  }
  boom(x, y, z, r) {
    const fx = this.fx, vz = -this.sim.p.speed * 0.8;
    fx.p({ x, y, z, vz, life: 0.2, size: r * 1.8, c: [2.4, 1.1, 0.4] });
    fx.fireball(x, y, z, r * 1.7, 12, vz, 0);
    for (let i = 0; i < fx.n(20); i++) fx.p({ x, y, z, vx: (Math.random() - 0.5) * 50, vy: (Math.random() - 0.5) * 50, vz: vz + (Math.random() - 0.5) * 50, life: 0.6, size: 0.12, c: [4, 2, 0.6], shape: 2, stretch: 0.03 });
  }

  // ------------------------------------------------------------ frame
  render(dt) {
    const s = this.sim, R = this.R; if (!s) return;
    this.t += dt;
    const sdt = s.stop > 0 ? 0 : s.slow > 0 ? dt * T.slowMoScale : dt;
    if (s.ride) this.drawRide(dt); else this.drawFoot(sdt, dt);
    this.camera(dt);
    R.focus.set(s.p.x, 0, s.p.z - (s.ride ? 10 : 3));
    this.world.update(dt, R.focus, this.fx);
    this.fx.eye = R.cam.position; this.fx.update(s.ride ? dt : sdt, R.focus);
    const g = R.post.grade;
    this.dmg = Math.max(0, this.dmg - dt * 2.2); this.flashK = Math.max(0, this.flashK - dt * 2.5); this.warpK = Math.max(0, this.warpK - dt * 2); this.zoom = damp(this.zoom, 0, 6, dt);
    const low = !s.done && p01(s.p) < 0.3 && s.combat ? 0.25 + Math.sin(this.t * 5) * 0.1 : 0;
    g.uFx.value.set(s.ride ? (s.p.boosting ? 0.05 : 0.015) * this.opts.motion : 0, Math.max(this.dmg * (0.3 + 0.7 * this.opts.flash), low * this.opts.flash), this.flashK, this.fade);
    this.psi = damp(this.psi, s.p.sight > 0 ? 1 : this.riteK || 0, 6, dt);
    const L = R.look;
    g.uPsi.value.set(this.psi, (L.warp + this.warpK + (this.riteK || 0) * 0.5) * this.opts.motion, L.sepia, Math.max(this.corruption, (s.p.peril || 0) / 100 * 0.8));
    g.uFx2.value.y = this.warpK * 0.03 * this.opts.motion;
    R.render(dt);
  }

  shadow(x, z, r = 0.6) { if (!this.R.q.shadow || this.R.q.detail < 2) this.fx.decal(6, x, z, r, r, 0, C.white, 0.5); }

  drawFoot(dt, rdt) {
    const s = this.sim, p = s.p, fx = this.fx, cam = this.R.cam.position;
    // hero
    let st = p.st, stT = p.stT;
    if (st === 'forbid') { st = p.stT < 0.25 ? 'channel' : 'cast'; stT = Math.max(0, p.stT - 0.25); }
    if (this.heroPose && st === 'move') st = this.heroPose;
    const talker = this.speaker && this.cast.find(c => c.name === this.speaker);
    let yaw = p.yaw; if (s.kind === 'stage' && (talker || this.cast[0])) { const c = talker || this.cast[0]; yaw = Math.atan2(c.x - p.x, c.z - p.z); }
    const heroName = s.beat.hero || 'Eisenhorn', G = this.group, chatting = !!G && this.cam.mode === 'talk';
    if (chatting && this.partner) yaw = Math.atan2(this.partner.x - p.x, this.partner.z - p.z);
    const armed = s.combat && !s.done && !chatting;
    const cut = this.cam.cut; this.cam.cut = false;
    const voice = this.speaker || this.talkClue ? this.mouth?.() : undefined;
    this.hero.update(dt, { x: p.x, z: p.z, yaw, speed: p.speed, st, stT, act: p.act, lead: T.combo[p.act || 0].leadMs / 1000, combat: armed, sneak: s.kind === 'sneak' && !s.combat && !chatting && p.speed < 3.5, low: p.low, slow: true, talk: this.speaker === heroName, voice, turn: st === 'move' ? (chatting ? 6 : 16) : 40, snap: cut });
    this.shadow(p.x, p.z);
    if (st === 'dodge' && dt > 0) for (let i = 0; i < fx.n(2); i++) { const c = this.willC; fx.p({ x: p.x + (Math.random() - 0.5) * 0.6, y: 0.3 + Math.random() * 1.1, z: p.z + (Math.random() - 0.5) * 0.6, vx: p.vx * 0.5, vz: p.vz * 0.5, life: 0.16, size: 0.018, c: [c[0] * 1.6, c[1] * 1.6, c[2] * 1.6], a: 0.6, shape: 2, stretch: 0.09 }); }
    if (s.sanction > 0) { this.hero.setAura([1, 0.75, 0.3, 0.35]); if (Math.random() < 0.5) fx.p({ x: p.x + (Math.random() - 0.5), y: Math.random() * 2, z: p.z + (Math.random() - 0.5), vy: 1.5, life: 0.7, size: 0.06, c: [3, 2.2, 0.8] }); }
    else if (p.riposte > 0 && s.combat) this.hero.setAura([this.willC[0], this.willC[1], this.willC[2], 0.45]);
    else this.hero.setAura(p.peril > 50 ? [0.7, 0.2, 1, (p.peril - 50) / 100] : null);
    if (s.kind !== 'stage' && s.combat && !chatting) fx.decal(1, p.x, p.z, 0.6, 0.6, 0, this.willC, 0.35);

    // foes
    const live = new Set();
    for (const f of s.foes) {
      live.add(f);
      if (f.st === 'dead' && f.stT > 6 && !f.boss) continue;
      if (f.boss && f.st === 'dead' && chatting && G.some(c => c.foe && c.f.look === this.bossL)) continue;
      const g = this.foeFig(f); if (!g) continue;
      let fst = f.st, clip, t = f.stT; const mv = f.move;
      const gunner = g.a.held.main?.gun;
      if (fst === 'patrol') fst = 'move';
      if (fst === 'wind' || fst === 'act' || fst === 'rec') {
        if (['shoot', 'snipe', 'volley', 'fan'].includes(mv)) clip = gunner || g.a.held.gun ? 'aim' : 'castHold';
        else if (['cast', 'orbs', 'rain', 'nova', 'beam', 'summon', 'blink'].includes(mv)) clip = 'castHold';
        else if (mv === 'grenade') clip = 'throw';
        else if (mv === 'slam') clip = g.a.held.main && !gunner ? 'chop' : 'heavy';
        else if (mv === 'charge') clip = fst === 'act' ? null : g.a.held.main && !gunner ? 'thrust' : 'heavy';
        else if (gunner) clip = 'cross';
        else if (!g.a.held.main && !g.look.moves) clip = 'heavy';
        if (mv === 'combo' && fst === 'act') { t = f.stT % 0.38; clip = g.a.held.main && !gunner ? ['cut1', 'cut2', 'cut3'][(f.n || 0) % 3] : 'cross'; }
        if (mv === 'charge' && fst === 'act') fst = 'move';
        if (fst === 'rec') { if (f.stT < 0.3 && clip !== 'aim' && clip !== 'castHold' && f.move !== 'charge' && !f.boss) { fst = 'act'; t = 0.3 + f.stT; } else fst = 'move'; }
      }
      if (g.blockT > 0) { g.blockT -= dt; if (fst === 'move') { fst = 'block'; t = 0.3 - g.blockT; } }
      const spirit = ['ghost', 'spawn', 'daemon', 'drone'].includes(f.kind) || ['star', 'relic', 'daemon', 'quixos', 'horror'].includes(f.arch);
      let a = Math.min(1, (this.t - g.born) * 4 + 0.05);
      if (f.hidden) a = 0.1;
      if (f.st === 'dead') a = spirit ? 1 - f.stT * 2.5 : f.boss ? 1 : clamp(6 - f.stT, 0, 1);
      g.setAlpha(a);
      if (a <= 0) continue;
      g.update(dt, { x: f.x, z: f.z, yaw: f.yaw, speed: f.speed, st: fst, stT: t, wind: f.windT, clip, combat: !f.guard && s.combat, down: f.down, left: (f.stunT || 0) - f.stT, slow: f.boss, act: f.id });
      if (g.a.kind === 'titan') {
        const B = g.a;
        if (B.fired && f.st !== 'dead') { const m = B.tip(B.fired, tv); fx.glowAt(m.x, m.y, m.z, C.hot, 2.6, 0.14, 2); fx.fireball(m.x, m.y, m.z, 1.1, 4, 0, 0); fx.sparks(m.x, m.y, m.z, C.hot, 10, 12); this.light(m.x, m.y, m.z, 0xff8030, 90, 24, 0.15); }
        if (B.stomped || B.landed) {
          const n = fx.n(B.landed ? 26 : 8), R = B.landed ? 10 : 3, at = B.landed ? B.parts[1].localToWorld(tv.set(0, 6, 0)) : tv.set(f.x, 0, f.z), cx = at.x, cz = at.z;
          for (let i = 0; i < n; i++) { const an = Math.random() * 6.28, v = (B.landed ? 9 : 4) * (0.5 + Math.random()); fx.p({ x: cx + Math.sin(an) * R * 0.5, y: 0.6, z: cz + Math.cos(an) * R * 0.5, vx: Math.sin(an) * v, vy: 1 + Math.random() * 2, vz: Math.cos(an) * v, life: 1.2 + Math.random(), size: 1.2, grow: 2.2, c: [0.6, 0.62, 0.66], a: 0.4, add: false, shape: 1, drag: 2.5 }); }
          this.shake(B.landed ? 0.8 : 0.12); if (B.landed) { fx.ring(cx, cz, 16, C.hot, 0.7); fx.explode(cx, 0, cz, 5); this.onBoom?.(); }
        }
      }
      if (f.st === 'dead') continue;
      this.shadow(f.x, f.z, f.r + 0.3);
      // telegraphs
      if (f.st === 'wind') {
        const k = clamp(f.stT / f.windT, 0, 1), M = f.boss ? MOVES[mv] : null, c = this.foeC(f), hot = k > 0.75;
        g.setAura([c[0], c[1] * 0.6, c[2] * 0.6, 0.15 + k * 0.5]);
        const dx = Math.sin(f.yaw), dz = Math.cos(f.yaw), tc = [c[0] * 1.6, c[1] * 1.6, c[2] * 1.6];
        if (mv === 'slam' || mv === 'nova') { const r = M ? M.radius + (f.phase - 1) : f.d.reach + 0.6, o = M ? 0 : 1.2; fx.decal(0, f.x + dx * o, f.z + dz * o, r, r, 0, tc, 0.9, k); }
        else if (mv === 'charge') { const L = M ? M.len : 7.5; fx.line(f.x, f.z, f.x + dx * L, f.z + dz * L, f.r + 0.6, tc, 0.8, k); }
        else if (mv === 'beam' || mv === 'snipe') { const L = M?.len || 26; fx.line(f.x, f.z, f.x + dx * L, f.z + dz * L, mv === 'beam' ? M.width : 0.25, tc, hot ? 1.2 : 0.6, k); }
        else if (mv === 'strike' || mv === 'combo') { const r = (M ? M.reach : (f.d.reach || 2.2) + 0.8) + f.r * 0.5; fx.decal(3, f.x, f.z, r, r, f.yaw, tc, 0.5 + k * 0.6, 1.2); }
        else if (mv === 'shoot' || mv === 'volley' || mv === 'fan') { const L = Math.min(16, Math.hypot(p.x - f.x, p.z - f.z)); fx.line(f.x, f.z, f.x + dx * L, f.z + dz * L, 0.06, tc, 0.5, k); const tp = g.tip(g.a.held.gun ? 'gun' : 'main', tv); fx.sprite(tp.x, tp.y, tp.z, 0.2 + k * 0.4, c, 1, 0, 3); }
        if (clip === 'castHold') { const big = g.look.beast || g.look.prop, z = big ? clamp(g.h / 3, 1, 3) : 1, tp = big || g.a.held.main ? g.tip('main', tv) : tv.set(f.x + dx * 0.5, g.h * 0.7, f.z + dz * 0.5); fx.sprite(tp.x, tp.y, tp.z, (0.35 + k * 0.6) * z, c, 0.7, 0, 2); fx.sprite(tp.x, tp.y, tp.z, (0.12 + k * 0.15) * z, C.white, 0.8, 0, 2); }
      } else g.setAura(f.shield > 0 ? [0.6, 0.3, 1, 0.5] : f.st === 'stun' ? [this.willC[0], this.willC[1], this.willC[2], 0.3] : f.exposed ? [0.9, 0.3, 1, 0.5 + Math.sin(this.t * 8) * 0.3] : f.phase === 2 ? [1, 0.2, 0.1, 0.25] : null);
      if (f.st === 'stun') for (let i = 0; i < 3; i++) { const an = this.t * 5 + i * 2.1; fx.sprite(f.x + Math.sin(an) * 0.4, Math.min(g.h, 6) + 0.2, f.z + Math.cos(an) * 0.4, 0.12, this.willC, 1, 0, 3); }
      if (f.guard && !s.combat) { const al = s.alarm; fx.decal(3, f.x, f.z, T.sightRangeGuardM * 0.9, T.sightRangeGuardM * 0.9, f.yaw, [1.2, 1.0 - al * 0.9, 0.5 - al * 0.5], f.st === 'stun' ? 0 : 0.5 + (f.sees ? 0.5 : 0), T.sightConeDeg * Math.PI / 360); }
      if (f.boss && f.arch !== 'titan') fx.decal(1, f.x, f.z, f.r + 0.5, f.r + 0.5, 0, this.foeC(f), 0.5);
      if (f.arch === 'star') fx.sprite(f.x, 3.2, f.z, 6, C.daemon, 0.6, 0, 1.5);
    }
    for (const a of s.allies) {
      live.add(a); const g = this.allyFig(a); if (!g) continue;
      if (chatting && G.some(c => c.ally === a)) continue;
      let ast = a.st; if (ast === 'shoot' && (a.name === 'Cherubael' || g.look.weapon === 'staff')) ast = 'cast';
      else if (ast === 'shoot' && !g.a.held.gun && !g.a.held.main?.gun) ast = 'cast';
      g.update(dt, { x: a.x, z: a.z, yaw: a.yaw, speed: a.speed, st: ast, stT: a.stT, combat: s.combat && !a.passive && !s.done });
      // keep companions from blocking the lens
      g.setAlpha(clamp((Math.hypot(cam.x - a.x, cam.z - a.z) - 1.5) / 2.5, 0.15, 1));
      this.shadow(a.x, a.z);
      if (a.name === 'Cherubael' && Math.random() < 0.3) fx.p({ x: a.x, y: 1 + Math.random(), z: a.z, vy: 1, vx: (Math.random() - 0.5), life: 0.8, size: 0.08, c: [3, 2, 0.8] });
    }
    for (const [k, g] of this.figs) if (!live.has(k)) { g.dispose(); this.figs.delete(k); }

    const other = G && this.speaker ? G.find(c => c.name === this.speaker) : null;
    for (const c of chatting ? [...this.cast, ...G] : this.cast) {
      const talking = this.speaker === c.name, sp = talker || other, tgt = sp && sp !== c ? sp : p;
      const want = Math.atan2(p.x - c.x, p.z - c.z), look = wrap(Math.atan2(tgt.x - c.x, tgt.z - c.z) - want);
      c.f.update(dt, { x: c.x, z: c.z, yaw: want, talk: talking && !(this.probing && this.listening), voice, look, snap: c.snap, st: c.pose || (this.react && this.react.name === c.name && this.react.t > 0 ? 'hurt' : 'move'), stT: this.react ? 0.4 - this.react.t : 0, turn: 4 });
      c.snap = false;
      if (c.f.alpha > 0) this.shadow(c.x, c.z);
    }
    if (this.react) this.react.t -= rdt;
    for (const c of this.extras) {
      if (c.still || (c.away && chatting)) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z); c.f.root.visible = d < 60; if (d > 60) continue;
      if (c.clue && d < 6) c.yaw = Math.atan2(p.x - c.x, p.z - c.z);
      c.f.update(dt, { x: c.x, z: c.z, yaw: c.yaw, talk: c.clue ? this.talkClue === c.clue : !!c.chat, voice: c.clue ? voice : undefined, turn: 4 }); this.shadow(c.x, c.z);
    }
    for (const pr of this.peers.values()) {
      pr.t += dt; const d = Math.hypot(pr.tx - pr.x, pr.tz - pr.z);
      if (d > 15) { pr.x = pr.tx; pr.z = pr.tz; }
      const ox = pr.x, oz = pr.z; pr.x = damp(pr.x, pr.tx, 10, dt); pr.z = damp(pr.z, pr.tz, 10, dt);
      pr.sp = damp(pr.sp || 0, dt > 0 ? Math.hypot(pr.x - ox, pr.z - oz) / dt : 0, 8, dt);
      const st = pr.act === 'forbid' ? 'channel' : pr.act !== 'move' && pr.act !== 'dead' && pr.act !== 'channel' && pr.t > 0.5 ? 'move' : pr.act;
      pr.f.update(dt, { x: pr.x, z: pr.z, yaw: pr.yaw, speed: pr.sp, st, stT: pr.t, combat: s.combat, act: pr.n % 3 });
      fx.decal(1, pr.x, pr.z, 0.7, 0.7, 0, C.green, 0.6); this.shadow(pr.x, pr.z);
    }

    // projectiles and zones
    for (const b of s.bolts) {
      const c = b.own ? this.willC : b.kind === 'orb' ? this.foeC(b.src) : C.foe;
      if (b.kind === 'orb') { fx.sprite(b.x, 1.3, b.z, 0.9, c, 1, 0, 3); fx.sprite(b.x, 1.3, b.z, 0.35, C.white, 1, 0, 3); if (Math.random() < 0.6) fx.p({ x: b.x, y: 1.3, z: b.z, life: 0.3, size: 0.3, grow: -0.8, c: [c[0] * 2, c[1] * 2, c[2] * 2] }); }
      else { fx.streak(b.x, 1.3, b.z, b.vx, 0, b.vz, 0.07, 0.7, [c[0] * 5, c[1] * 5, c[2] * 5]); fx.sprite(b.x, 1.3, b.z, 0.35, c, 0.8, 0, 2); }
    }
    for (const z of s.zones) {
      const k = clamp(z.t / z.delay, 0, 1), c = z.kind === 'shell' || z.kind === 'debris' ? [1.8, 0.5, 0.15] : [1.5, 0.4, 1.8];
      fx.decal(0, z.x, z.z, z.r, z.r, 0, c, 0.9, k);
      if (k > 0.6 && z.kind !== 'blast') { const y = (1 - k) * 40; fx.streak(z.x, y + 1, z.z, 0, -1, 0, 0.25, 1.5, [c[0] * 3, c[1] * 3, c[2] * 3]); }
    }
    // swing arcs and waves
    this.arcs = this.arcs.filter(a => (a.t += dt) < (a.rune ? 1.2 : a.wave ? 0.4 : 0.22));
    for (const a of this.arcs) {
      if (a.t < 0) continue;
      if (a.fuse) {
        a.t = 9; const g = this.figs.get(a.f), at = g?.a.parts?.[1] ? g.a.parts[1].localToWorld(tv.set(...a.o)) : tv.set(a.f.x, 10, a.f.z);
        fx.glowAt(at.x, at.y, at.z, C.hot, 3, 0.15, 1.6); fx.fireball(at.x, at.y, at.z, 2.6, 7, 0, 0); fx.sparks(at.x, at.y, at.z, C.hot, 16, 14); fx.smoke(at.x, at.y + 1, at.z, 2, 2.5, undefined, 2.5, 2.5);
        this.light(at.x, at.y, at.z + 3, 0xff8030, 120, 30, 0.3); this.shake(0.12); this.onBoom?.(); continue;
      }
      if (a.rune) { fx.decal(5, a.x, a.z, a.r, a.r, 0, a.c, (1 - a.t / 1.2) * 0.9, 0, 0.06); continue; }
      if (a.wave) {
        const u = a.t / 0.4, r = 1 + (1 - (1 - u) * (1 - u)) * a.r, k = Math.min(1, (1 - u) * 1.6) * (a.k || 1), w = 1 + u * 2.2;
        fx.sweep(24, a.c, 1.5, 11 + a.t * 0.6, v => { const an = a.yaw + (v - 0.5) * 1.9, sx = Math.sin(an), sz = Math.cos(an), e = Math.sin(v * Math.PI); return [a.x + sx * Math.max(0.2, r - w), 0.7, a.z + sz * Math.max(0.2, r - w), a.x + sx * r, 1.2 + e * 0.3, a.z + sz * r, k * Math.min(1, e * 2)]; });
        fx.sweep(24, a.c, 1.2, 12 + a.t * 0.6, v => { const an = a.yaw + (v - 0.5) * 1.9, sx = Math.sin(an), sz = Math.cos(an), e = Math.sin(v * Math.PI); return [a.x + sx * (r - 0.5), 0.1, a.z + sz * (r - 0.5), a.x + sx * r, 1.2 + e * 0.3, a.z + sz * r, k * 0.7 * Math.min(1, e * 2)]; });
        fx.decal(3, a.x, a.z, r, r, a.yaw, a.c, (1 - u) * 0.22, 0.95); continue;
      }
      const u = a.t / 0.22, head = Math.min(1, u * 2.2), tail = Math.max(0, head - 0.75 + u * 0.3), k = (1 - u * u) * (a.dim || 1);
      fx.sweep(18, a.c, 2.2, a.yaw, v => {
        const q = tail + (head - tail) * v, an = a.yaw + (q - 0.5) * a.arc * a.dir, sx = Math.sin(an), sz = Math.cos(an), y = 1.2 + (q - 0.5) * a.tilt * 2;
        const w = a.r * (0.12 + 0.38 * Math.sin(Math.min(1, v * 1.1) * Math.PI * 0.85));
        return [a.x + sx * (a.r - w), y - 0.12, a.z + sz * (a.r - w), a.x + sx * a.r, y + 0.05, a.z + sz * a.r, k * Math.pow(v, 1.3)];
      });
    }
    // objectives
    for (const c of s.clues || []) {
      if (c.got || !c.seen || (chatting && this.solo)) continue;
      const h = this.world.clueH[c.i] || 1.3, cc = c.h || c.p === 'echo' ? this.willC : C.gold, d = Math.hypot(c.x - p.x, c.z - p.z);
      const vis = s.hint || p.sight > 0 || c.p === 'echo' ? 1 : clamp(1.3 - d / 9, 0.35, 1), pulse = 0.7 + Math.sin(this.t * 3 + c.i) * 0.3;
      fx.sprite(c.x, h + 0.2 + Math.sin(this.t * 2 + c.i) * 0.08, c.z, 0.35 * pulse + 0.15, cc, vis, 0, 3);
      fx.decal(c.p === 'echo' ? 5 : 1, c.x, c.z, 1.1, 1.1, 0, cc, vis * 0.7);
      if (Math.random() < dt * 6 * vis) fx.p({ x: c.x + (Math.random() - 0.5) * 0.8, y: h * 0.6, z: c.z + (Math.random() - 0.5) * 0.8, vy: 0.8, life: 1.2, size: 0.05, c: [cc[0] * 3, cc[1] * 3, cc[2] * 3] });
      if (c.p === 'echo') fx.sprite(c.x, 1.2, c.z, 1.1, cc, 0.35 * pulse, 1, 2);
    }
    if (s.L.exit && !s.done && !chatting) {
      const e = s.L.exit; fx.decal(5, e.x, e.z, 2.4, 2.4, 0, C.green, 1.2);
      fx.streak(e.x, 6, e.z, 0, 1, 0, 0.5, 6, [0.3, 1.2, 0.6], 0.5);
    }
    if (s.quarry && !s.done) {
      const q = s.quarry;
      if (this.quarry) this.quarry.update(dt, { x: q.x, z: q.z, yaw: Math.PI, speed: 6 });
      else if (s.mode !== 'flee') { fx.sprite(q.x, 1.6, q.z, 0.9, s.beat.mood === 'red' ? C.foe : C.gold, 1, 0, 3); if (Math.random() < 0.7) fx.p({ x: q.x, y: 1.6, z: q.z, vy: 0.3, life: 0.8, size: 0.25, grow: -0.3, c: [3, 1.6, 0.5] }); }
      else if (Math.random() < dt * 8) fx.p({ x: p.x + (Math.random() - 0.5) * s.L.hw * 2, y: 1 + Math.random() * 3, z: q.z + 4, vz: -4, life: 1.5, size: 3, grow: 2, c: [0.12, 0.08, 0.06], a: 0.6, add: false, shape: 1 });
    }
    if (this.riteK > 0) { fx.decal(5, p.x, p.z, 3.2, 3.2, 0, this.willC, 1.0 * this.riteK + 0.4, 0, 0.05); if (Math.random() < 0.5) { const an = Math.random() * 6.28; fx.p({ x: p.x + Math.sin(an) * 3, y: 0, z: p.z + Math.cos(an) * 3, vy: 2, life: 1.2, size: 0.07, c: [this.willC[0] * 3, this.willC[1] * 3, this.willC[2] * 3] }); } }
  }

  drawRide(dt) {
    const s = this.sim, p = s.p, fx = this.fx, c = this.craft, { v, s: sc, marks } = c.userData;
    c.visible = p.st !== 'dead';
    c.position.set(p.x, p.y + (s.air ? 0 : 0.3 + Math.sin(this.t * 3) * 0.08), p.z);
    c.rotation.set(s.air ? p.vy * 0.015 : 0, -p.vx * 0.012, p.bank * (s.air ? 0.7 : 0.2) - (p.roll > 0 && s.air ? p.rollDir * (1 - p.roll / 0.5) * Math.PI * 2 : 0));
    if (c.visible) {
      const eng = Object.values(marks); const k = p.boosting ? 1.8 : 1;
      for (const m of eng) { const x = p.x - m[0] * sc, y = c.position.y + m[1] * sc, z = p.z - m[2] * sc; fx.sprite(x, y, z, 0.8 * k, [1, 0.6, 0.3], 1, 0, 2.5); fx.streak(x, y, z + 1.2 * k, 0, 0, 1, 0.2, 1.4 * k, [2, 1, 0.4], 0.5); }
      if (!eng.length) for (const o of [-0.8, 0.8]) fx.sprite(p.x + o, c.position.y + 0.9, p.z + 2.3, 0.4 * k, [0.4, 0.7, 1], 1, 0, 2);
      if (!s.air && Math.random() < 0.6) fx.p({ x: p.x + (Math.random() - 0.5) * 2, y: 0.3, z: p.z + 2, vy: 1, life: 0.8, size: 0.6, grow: 2, c: s.beat.env === 'mountain' ? [0.8, 0.85, 0.9] : [0.35, 0.3, 0.25], a: 0.15, add: false, shape: 1 });
    }
    // speed motes
    if (Math.random() < 0.8) for (let i = 0; i < 2; i++) fx.p({ x: p.x + (Math.random() - 0.5) * 60, y: s.air ? p.y + (Math.random() - 0.5) * 40 : Math.random() * 8, z: p.z - 120, vz: 1, life: 2, size: 0.06, c: [0.8, 0.9, 1.1], a: 0.6, shape: 2, stretch: s.air ? 4 : 2 });
    for (const g of s.gates) {
      const d = p.z - g.z; if (g.got || d > 400 || d < -5) continue;
      const n = s.air ? 20 : 10;
      for (let i = 0; i < n; i++) {
        const a = s.air ? i / n * 6.283 + this.t : i / (n - 1) * Math.PI;
        fx.sprite(g.x + Math.cos(a) * g.r, g.y + Math.sin(a) * g.r, g.z, s.air ? 0.9 : 0.45, C.gold, 1, 0, 2.5);
      }
      if (!s.air) fx.decal(1, g.x, g.z, g.r, g.r, 0, C.gold, 1);
    }
    if (!s.air) for (const o of s.obs) { const d = p.z - o.z; if (!o.hit && d < 90 && d > 0) fx.decal(1, o.x, o.z, o.r + 0.8, o.r + 0.8, 0, [2, 0.3, 0.1], 0.9); }
    const live = new Set();
    for (const f of s.foes) {
      live.add(f); let m = this.ships.get(f);
      if (!m) { m = craft(v === 'pod' ? 'drone' : 'fighter', { tint: 0x5a2a6a, glow: 0xff3020 }); m.scale.setScalar(v === 'pod' ? 5 : 0.9); m.rotation.y = Math.PI; this.R.scene.add(m); this.ships.set(f, m); }
      m.position.set(f.x, f.y, f.z); m.rotation.z = -(f.bank || 0);
      fx.sprite(f.x, f.y, f.z + 5, 2, C.foe, 0.8, 0, 2);
      if (f.wind > 0) fx.sprite(f.x, f.y, f.z + 6, 3 + (0.8 - f.wind) * 8, C.foe, 1, 0, 4);
    }
    for (const [f, m] of this.ships) if (!live.has(f)) { m.removeFromParent(); m.material.dispose(); this.ships.delete(f); }
    for (const b of s.bolts) { fx.streak(b.x, b.y, b.z, b.vx, b.vy, 90, 0.3, 4, [5, 1, 0.5]); fx.sprite(b.x, b.y, b.z, 1.5, C.foe, 1, 0, 3); }
  }

  // ------------------------------------------------------------ peers
  setPeer(id, name, st) {
    if (!this.sim || this.sim.ride) return;
    let pr = this.peers.get(id);
    if (!pr) {
      const look = peerLook(id, st.rad); if (!this.bodies[look.body]) { this.need([look]); return; }
      pr = { f: this.fig(look), name, x: st.x, z: st.z, t: 0, n: 0 }; this.peers.set(id, pr);
    }
    if (st.act !== pr.act || (st.fresh && st.act !== 'move' && pr.t > 0.3)) { pr.t = 0; pr.n++; }
    Object.assign(pr, { tx: st.x, tz: st.z, yaw: st.yaw, act: st.act, hp: st.hp });
  }
  dropPeer(id) { const p = this.peers.get(id); if (p) { p.f.dispose(); this.peers.delete(id); } }
  peerFx(id, kind) {
    const p = this.peers.get(id); if (!p) return;
    if (kind === 0) this.fx.ring(p.x, p.z, 8, C.will, 0.5); else if (kind === 1) { this.fx.ring(p.x, p.z, 7, C.warp, 0.6); this.fx.burst(p.x, 1.2, p.z, C.warp, 30, 8); } else this.fx.beam([p.x, 0, p.z], [p.x, 25, p.z], C.green, 0.3, 1.2);
  }

  // ------------------------------------------------------------ conversation
  // Gather whoever speaks in this stretch of dialogue around the hero.
  converse(phase) {
    const s = this.sim; if (!s || s.ride) return;
    const p = s.p, list = speakers(s.beat, this.scene, phase);
    this.dismiss();
    if (s.kind === 'stage') {
      for (const g of list) if (g.guest && this.named[g.name] && !this.cast.some(c => c.name === g.name) && this.cast.length < 7) {
        const q = mark(s.L, p, this.cast.length, g.foe, this.cast);
        this.cast.push({ name: g.name, f: this.fig(this.named[g.name]), x: q.x, z: q.z, yaw: Math.atan2(p.x - q.x, p.z - q.z) });
      }
      return;
    }
    const group = this.group = [];
    const near = (o, d) => Math.hypot(o.x - p.x, o.z - p.z) < d;
    const add = (name, f, o, extra) => { const c = { name, f, x: o.x, z: o.z, ...extra }; group.push(c); return c; };
    let nf = 0, na = 0;
    for (const g of list.filter(g => g.foe)) {
      const look = g.boss ? this.bossL : this.named[g.name]; if (!look || look.beast || look.prop) continue;
      const f = this.fig(look), q = mark(s.L, p, nf++, true, group, Math.max(0, f.h - 2));
      add(g.name, f, q, { own: true, foe: true });
    }
    for (const a of s.allies) {
      if (a.summon) continue;
      const f = this.allyFig(a); if (!f) continue;
      if (!near(a, 6) || near(a, 1.6)) { const q = mark(s.L, p, na++, false, group); a.x = q.x; a.z = q.z; }
      a.speed = 0; a.st = 'move';
      add(a.name, f, a, { ally: a });
    }
    for (const g of list.filter(g => !g.foe)) {
      if (group.some(c => c.name === g.name)) continue;
      const w = this.extras.find(e => e.f.look.who === g.name && near(e, 8));
      if (w) { add(g.name, w.f, w, { extra: w }); continue; }
      if (this.named[g.name] && group.length < 5) add(g.name, this.fig(this.named[g.name]), mark(s.L, p, na++, false, group), { own: true });
    }
    if (p.st !== 'dead') { p.st = 'move'; p.stT = 0; p.vx = p.vz = 0; p.speed = 0; }
    if (group[0]) p.yaw = Math.atan2(group[0].x - p.x, group[0].z - p.z);
    this.partner = group[0] || null;
    for (const c of group) { c.snap = true; if (c.extra) c.extra.away = true; }
    this.cam.cut = true;
  }
  dismiss() {
    for (const c of this.group || []) { if (c.own) c.f.dispose(); if (c.extra) c.extra.away = false; }
    this.group = null; this.partner = null; this.solo = null;
  }
  // Is the line from the lens to a subject clear of cover and inside the room?
  clearShot(x, z, tx, tz) {
    const B = this.world.bounds;
    if (B && (Math.abs(x) > B.x || z < B.z0 || z > B.z1)) return false;
    return !blocked(this.sim.L, x, z, tx, tz, 0.3);
  }

  // ------------------------------------------------------------ camera
  say(name) {
    if (name === this.speaker) return;
    this.speaker = name; if (name) this.cam.shot++;
    const c = name && this.group?.find(c => c.name === name); if (c) this.partner = c;
  }

  camera(dt) {
    const s = this.sim, p = s.p, K = this.cam, cam = this.R.cam, asp = cam.aspect, portrait = asp < 1;
    K.t += dt;
    let fov = T.camFovDeg + (portrait ? 18 : 0), k = T.camFollowK, dof = 0, solo = null;
    const pos = tv, look = tw;
    if (this.cine) { const r = this.cine(K.t, this, pos, look) || {}; fov = r.fov || fov; k = r.k || 1000; dof = r.dof || 0; }
    else if (s.ride) {
      const big = this.craft.userData.v === 'essene' ? 1.6 : 1;
      if (s.air) { pos.set(p.x * 0.85, p.y * 0.85 + 3.2 * big, p.z + 15 * big + (portrait ? 6 : 0)); look.set(p.x, p.y + 1, p.z - 40); fov = (portrait ? 80 : 62) + (p.boosting ? 10 * this.opts.motion : 0); }
      else { pos.set(p.x * 0.8, 3.6, p.z + 9 + (portrait ? 4 : 0)); look.set(p.x * 0.9, 1.2, p.z - 20); fov = (portrait ? 78 : 60) + (p.boosting ? 10 * this.opts.motion : 0); }
      k = 1000;
    } else if (K.mode === 'stage' || K.mode === 'talk') {
      const hero = s.beat.hero || 'Eisenhorn', who = this.cast.find(c => c.name === this.speaker), main = this.cast[0];
      const drift = Math.sin(K.t * 0.15) * 0.5 * this.opts.motion;
      const G = K.mode === 'talk' && !this.riteK ? this.group : null, sp = G && this.speaker ? G.find(c => c.name === this.speaker) : null;
      let shot = false;
      if (G && this.speaker && K.shot % 4 !== 0 && (sp || this.speaker === hero)) {
        // close on whoever is speaking, from a clear angle
        const sub = sp || p, from = sp ? p : this.partner;
        const fig = sp ? sp.f : this.hero;
        if (K.hyShot !== K.shot || K.hyFig !== fig) { K.hyShot = K.shot; K.hyFig = fig; K.hy = clamp(fig.head(hd3).y, 0.9, 3.4); }
        const hy = K.hy, h = hy / 0.88, d = (portrait ? 2.2 : 2.0) + h * 0.4, side = K.shot % 2 ? 1 : -1;
        const face = from ? Math.atan2(from.x - sub.x, from.z - sub.z) : p.yaw;
        for (const o of [0.45, -0.45, 0.9, -0.9, 0.15]) {
          const a = face + o * side, x = sub.x + Math.sin(a) * d, z = sub.z + Math.cos(a) * d;
          if (!this.clearShot(x, z, sub.x, sub.z)) continue;
          pos.set(x + drift * 0.2, hy * 0.98, z); look.set(sub.x, hy * (portrait ? 0.86 : 0.9), sub.z);
          fov = portrait ? 44 : 38; dof = 1; solo = sub; shot = true; break;
        }
      }
      if (shot) { /* framed */ } else if (G && G.length) {
        // a two-shot from the side
        const o = this.partner || G[0], mx = (p.x + o.x) / 2, mz = (p.z + o.z) / 2, sep = Math.hypot(o.x - p.x, o.z - p.z);
        const base = Math.atan2(o.x - p.x, o.z - p.z) + Math.PI * 0.72, d = (portrait ? 8 : 5.2) + sep * 0.5;
        let a = base;
        for (const t of [0, 1.76, 0.6, -0.6, 2.4, 1.2, 0.9]) { a = base + t; if (this.clearShot(mx + Math.sin(a) * d, mz + Math.cos(a) * d, mx, mz)) break; }
        a += drift * 0.15;
        pos.set(mx + Math.sin(a) * d, 2.1, mz + Math.cos(a) * d); look.set(mx, 1.2, mz); fov = portrait ? 62 : 45; dof = 0.5;
      } else if (K.mode === 'talk' || !main) {
        let a = 0.6 + K.t * 0.04 * this.opts.motion; const d = (portrait ? 9 : 7) + (this.riteK ? 1 : 0);
        if (G) { for (let i = 0; i < 8 && !this.clearShot(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, p.x, p.z); i++) a += 0.8; }
        pos.set(p.x + Math.sin(a) * d, this.riteK ? 3.5 : 2.4, p.z + Math.cos(a) * d); look.set(p.x, 1.3, p.z - (main ? 1.2 : 0)); dof = 0.4;
        if (this.riteK) {
          const c = this.cast[0], a = 0.5 + Math.sin(K.t * 0.1) * 0.35 * this.opts.motion, d = portrait ? 9 : 8;
          const mx = c ? (p.x + c.x) / 2 : p.x, mz = c ? (p.z + c.z) / 2 : p.z;
          pos.set(mx + Math.sin(a) * d, 3.2, mz + Math.cos(a) * d); look.set(mx, 1.2, mz);
        }
      } else if (s.beat.type === 'probe' && this.probing) {
        const dx = main.x - p.x, dz = main.z - p.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, h = Math.min(main.f.h, 3);
        const d = portrait ? 2.6 : 2.9;
        pos.set(main.x - ux * d - uz * 1.1 + drift * 0.3, h * 0.85, main.z - uz * d + ux * 1.1);
        look.set(main.x, h * (portrait ? 0.78 : 0.8), main.z);
        fov = portrait ? 42 : 40; dof = 1; solo = main;
      } else if (who && K.shot % 3 !== 0) {
        // over the hero's shoulder onto the speaker
        const dx = who.x - p.x, dz = who.z - p.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, side = K.shot % 2 ? 1 : -1, h = Math.min(who.f.h, 3.2);
        const d = (portrait ? 2.2 : 2.0) + h * 0.4;
        pos.set(who.x - ux * d + uz * side * 1.0 + drift * 0.2, h * 0.85, who.z - uz * d - ux * side * 1.0);
        look.set(who.x, h * (portrait ? 0.78 : 0.8), who.z); fov = portrait ? 44 : 38; dof = 1; solo = who;
      } else if (this.speaker === hero && K.shot % 3 === 1) {
        const dx = main.x - p.x, dz = main.z - p.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
        pos.set(p.x + ux * 2.4 + uz * 1.3 + drift * 0.2, 1.65, p.z + uz * 2.4 - ux * 1.3); look.set(p.x, 1.45, p.z); fov = portrait ? 42 : 38; dof = 1; solo = p;
      } else {
        const a = 0.55 + drift * 0.3, d = portrait ? 7.5 : 6.5;
        pos.set(p.x + Math.sin(a) * d, 2.3, p.z + Math.cos(a) * d - 1); look.set(p.x, 1.25, p.z - 1.8); fov = portrait ? 62 : 45; dof = 0.5;
      }
      const B = G && this.world.bounds;
      if (B) { pos.x = clamp(pos.x, -B.x, B.x); pos.z = clamp(pos.z, B.z0, B.z1); pos.y = Math.min(pos.y, B.h); }
      k = 1000;
      const key = K.mode + K.shot + (this.probing ? 'p' : '') + (this.riteK ? 'r' : '');
      if (key !== K.key) { K.key = key; K.snap = true; }
    } else {
      // follow camera; yaw 0 looks toward -Z
      let tx = p.x + p.vx * 0.2 * (T.camLookAheadM / 1.2), tz = p.z + p.vz * 0.2;
      let dist = T.camDistM, pitch = T.camPitchDeg * Math.PI / 180;
      const titan = s.beat.boss?.arch === 'titan' && s.L.bossAt ? s.boss || s.L.bossAt : null;
      if (s.combat) {
        dist += T.camCombatZoomM; pitch += 0.1;
        let cx = 0, cz = 0, n = 0;
        for (const f of s.foes) if (f.st !== 'dead' && Math.hypot(f.x - p.x, f.z - p.z) < 14) { const w = f.boss ? 3 : 1; cx += f.x * w; cz += f.z * w; n += w; }
        if (n) { tx += clamp((cx / n - p.x) * 0.25, -3, 3); tz += clamp((cz / n - p.z) * 0.25, -3, 3); }
        if (this.world.site?.vista) pitch -= 0.2;
      }
      if (titan) {
        // stand well back and look up, so that hero and war engine share the frame
        const near = clamp(1 - (p.z - titan.z - 8) / 16, 0, 1);
        dist = (T.camTitanDistM + near * 6) * (portrait ? 0.75 : 1); pitch = 0.2; tx = p.x * 0.7; tz = p.z;
        fov = T.camTitanFovDeg + (portrait ? 14 : 0);
        // on narrow screens swing round behind the hero, so the engine stays in view
        const swing = clamp(Math.atan2(p.x - titan.x, Math.max(8, p.z - titan.z)), -0.9, 0.9) * clamp((1.5 - asp) / 0.7, 0, 1);
        K.yaw = K.snap ? swing : damp(K.yaw, swing, 2, dt);
      }
      if (s.kind === 'run') { dist -= 1; pitch = 0.32; tz -= 3; }
      if (s.kind === 'sneak') { dist += 4; pitch = 0.8; }
      if (s.kind === 'search') { dist -= 1.5; pitch = this.world.site?.vista ? 0.2 : 0.4; }
      if (portrait) dist *= 1.35;
      K.dist = K.snap ? dist : damp(K.dist, dist, 2.5, dt); K.pitch = K.snap ? pitch : damp(K.pitch, pitch, 2.5, dt);
      K.x = K.snap ? tx : damp(K.x, tx, T.camFollowK, dt); K.z = K.snap ? tz : damp(K.z, tz, T.camFollowK, dt);
      const d = K.dist - this.zoom * 0.6 * this.opts.motion, hd = Math.cos(K.pitch) * d;
      look.set(K.x, this.world.site?.vista ? (s.kind === 'search' ? 2.4 : 2) : 1.3, K.z);
      pos.set(K.x + Math.sin(K.yaw) * hd, 1.3 + Math.sin(K.pitch) * d, K.z + Math.cos(K.yaw) * hd);
      if (titan) {
        // aim midway between the hero's feet and the engine's crown
        const c = Math.cos(K.yaw), sn = Math.sin(K.yaw), half = fov * Math.PI / 360;
        const ahead = o => -(o.x - pos.x) * sn - (o.z - pos.z) * c, aside = o => (o.x - pos.x) * c - (o.z - pos.z) * sn;
        const crown = (this.figs.get(titan)?.h || 24) * 0.95, far = Math.max(6, ahead(titan)), by = Math.max(4, ahead(p));
        const lo = Math.atan2(-1 - pos.y, by), hi = Math.atan2(crown - pos.y, far);
        const mid = Math.min((lo + hi) / 2, lo + half - 0.1);
        // turn partway toward the engine when the hero strays to one side
        const wide = Math.atan(Math.tan(half) * asp), me = Math.atan2(aside(p), by);
        const a = K.yaw - clamp(Math.atan2(aside(titan), far) * 0.6, me - wide * 0.6, me + wide * 0.6), r = Math.max(4, hd);
        look.set(pos.x - Math.sin(a) * r, pos.y + Math.tan(mid) * r, pos.z - Math.cos(a) * r);
      }
      const B = this.world.bounds;
      if (B) { pos.x = clamp(pos.x, -B.x, B.x); pos.z = clamp(pos.z, B.z0, B.z1); pos.y = Math.min(pos.y, B.h); }
      k = 1000;
    }
    // Turn the lens so the subject sits in the part of the screen a docked box leaves free.
    const I = !this.cine && !s.ride && K.mode !== 'follow' ? this.inset : null, sx = I ? I.x : 0, sy = I ? I.y : 0;
    if (I && I.x) fov *= 1 + I.x * 0.15; else if (I && !solo) fov *= 1 + Math.max(0, I.y - 0.2) * 0.6;
    this.shift.x = K.snap ? sx : damp(this.shift.x, sx, 8, dt); this.shift.y = K.snap ? sy : damp(this.shift.y, sy, 8, dt);
    if (K.snap || k >= 1000) { K.pos.copy(pos); K.look.copy(look); K.fov = K.snap || !s.ride ? fov : damp(K.fov, fov, 4, dt); K.snap = false; }
    else { K.pos.lerp(pos, 1 - Math.exp(-k * dt)); K.look.lerp(look, 1 - Math.exp(-k * dt)); K.fov = damp(K.fov, fov, k, dt); }
    cam.position.copy(K.pos); cam.lookAt(K.look);
    if (this.shift.x > 0.002 || this.shift.y > 0.002) {
      const th = Math.tan(K.fov * Math.PI / 360);
      cam.rotateY(-Math.atan(this.shift.x * th * asp)); cam.rotateX(-Math.atan(this.shift.y * th));
    }
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerSec * dt);
    const sh = this.trauma * this.trauma * this.opts.shake * T.shakeMaxM * (s.ride ? 2 : 1);
    if (sh > 0.001) { const t = this.t * 40; cam.position.x += Math.sin(t) * sh; cam.position.y += Math.sin(t * 1.3 + 1) * sh; cam.rotateZ(Math.sin(t * 0.9) * sh * 0.05); }
    if (Math.abs(cam.fov - K.fov) > 0.01) { cam.fov = K.fov; cam.updateProjectionMatrix(); }
    const g = this.R.post.grade.uDof.value, fd = K.pos.distanceTo(K.look);
    // close shots throw the background out of focus; in play only the far distance softens
    if (dof) g.set(fd, dof * 0.9, 0.006, 0);
    else if (s.ride) g.set(fd, 1, T.dofFarRadius, s.air ? 160 : 70);
    else g.set(fd, 1, T.dofFarRadius, T.dofFarStartM * (this.world.site?.vista || s.beat.boss?.arch === 'titan' ? 3 : 1));
    // hide the hero when a close-up puts the lens inside them
    if (this.hero) this.hero.setAlpha(K.mode === 'follow' && !this.cine ? 1 : clamp((Math.hypot(cam.position.x - p.x, cam.position.z - p.z) - 0.6) / 0.8, 0, 1));
    // and anyone else standing between the lens and the subject of a close-up
    this.solo = solo;
    for (const c of this.group ? [...this.cast, ...this.group] : this.cast) {
      let a = 1;
      if (solo && c !== solo) {
        const dx = solo.x - cam.position.x, dz = solo.z - cam.position.z, l = Math.hypot(dx, dz) || 1;
        const t = ((c.x - cam.position.x) * dx + (c.z - cam.position.z) * dz) / l, o = Math.abs((c.x - cam.position.x) * dz - (c.z - cam.position.z) * dx) / l;
        if (this.probing || (t < l + 0.3 && o < 0.8 + Math.max(0, t) * 0.45)) a = 0;
      }
      c.f.setAlpha(a);
    }
  }

  // screen position of a world point
  project(x, y, z, out = {}) {
    const v = tv.set(x, y, z).project(this.R.cam);
    out.x = (v.x * 0.5 + 0.5) * this.R.cssW; out.y = (-v.y * 0.5 + 0.5) * this.R.cssH; out.on = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05; out.behind = v.z > 1;
    return out;
  }
  // ground point under a screen position
  ground(sx, sy) {
    const cam = this.R.cam, v = tv.set(sx / this.R.cssW * 2 - 1, -(sy / this.R.cssH) * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize();
    if (v.y > -0.02) return null; const t = (1 - cam.position.y) / v.y;
    return { x: cam.position.x + v.x * t, z: cam.position.z + v.z * t };
  }
  heightOf(f) { return this.figs.get(f)?.h || 1.9; }
}
const p01 = p => p.hp / p.max;
