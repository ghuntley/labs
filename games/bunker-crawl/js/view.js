// Draws a running game: world, actors, effects and camera.
import { Renderer } from './render.js';
import { buildWorld } from './world.js';
import { Fx, EL, SH } from './fx.js';
import { Mesh, MAT, lin } from './mesh.js';
import { m4 } from './gl.js';
import { Pose } from './rig.js';
import { animate, newAnim, play } from './anim.js';
import { heroModel, kit } from './models.js';
import { foeModel } from './foes.js';
import { PROPS } from './props.js';
import { T } from './tuning.js';
import { clamp, damp, lerp, rng, TAU, wrap } from './util.js';
import { RARITY, item, gemInfo } from './loot.js';
import { SHRINES, FOE } from './bestiary.js';
import { CLASSES } from './classes.js';
import { STATUS } from './stats.js';
import { solidAt } from './level.js';

const D2R = Math.PI / 180;
const RCOL = RARITY.map(r => lin(r.color));
const SCOL = Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, lin(v.color)]));
const RED = [1, 0.12, 0.05];
const HERO_SCALE = 1.12;

const ACT_FOR = { arc: 'slash', bolt: 'throw', lob: 'throw', nova: 'shout', zone: 'cast', rain: 'raise', chain: 'cast', dash: 'dash', leap: 'leap', whirl: 'whirl', cone: 'chan', beam: 'chan', summon: 'raise', buff: 'shout', orbit: 'cast', trap: 'throw' };

export function gearLook(hero) {
  const w = hero.gear.weapon && item(hero.gear.weapon), o = hero.gear.offhand && item(hero.gear.offhand);
  // Starter weapons keep the class silhouette.
  return { weapon: w && w.seed > 200 ? w.look : undefined, rarity: w ? w.r : 0, offhand: o ? o.look : undefined };
}

export class View {
  constructor(canvas, level, images, opts = {}) {
    this.canvas = canvas; this.level = level;
    this.r = new Renderer(canvas, level, images, opts);
    this.fx = new Fx(this.r);
    this.models = new Map(); this.props = new Map();
    this.comfort = { shake: 1, flash: 1, motion: 1 };
    this.time = 0; this.trauma = 0; this.camS = { x: 0, z: 0, lx: 0, lz: 0, zoom: 1, init: false };
    this.M = m4.id(); this.yaw = T.cam.yawDeg * D2R; this.zoomK = 1;
    this.actors = new Map(); this.corpses = []; this.flyers = [];
    this.resize();
  }
  resize() { this.r.resize(); this.w = this.r.cw; this.h = this.r.ch; }
  dispose() { this.r.dispose(); }

  // ---------- assets ----------
  model(key, make) {
    let m = this.models.get(key);
    if (!m) {
      if (this.models.size > 70) for (const [k, v] of this.models) { if (k.startsWith('hero') && this.time - v.used > 5) { v.gpu.free(); this.models.delete(k); } }
      m = make(); m.gpu = this.r.mesh(m.mesh); m.mesh = null; m.key = key; this.models.set(key, m);
    }
    m.used = this.time; return m;
  }
  heroModel(cls, look, gear = {}) { const q = this.level === 'low' ? 0.5 : 1; return this.model(`hero${cls}${JSON.stringify(look)}${gear.weapon},${gear.rarity},${gear.offhand}`, () => heroModel(cls, look, gear, q)); }
  foe(k) { return this.model(k, () => foeModel(k)); }
  prop(key, make) { let p = this.props.get(key); if (!p) { const m = new Mesh(1024); make(m, rng(7)); p = this.r.mesh(m); this.props.set(key, p); } return p; }
  actor(id, model) {
    let a = this.actors.get(id);
    if (!a || a.model !== model) { const old = a; a = { id, model, P: new Pose(model.sk), A: old && old.model.sk.kind === model.sk.kind ? old.A : newAnim(this.fx.rand() * 10), x: 0, z: 0, face: 0, seen: 0 }; this.actors.set(id, a); }
    a.seen = this.frame; return a;
  }

  // ---------- level ----------
  setGame(g) {
    this.g = g; this.fx.reset(); this.actors.clear(); this.corpses = []; this.flyers = []; this.trauma = 0; this.camS.init = false; this.stage = null;
    const w = this.world = buildWorld(g.lv, this.level);
    this.r.setLevel(w.chunks, w.maps); w.chunks = null;
    this.applyTheme(w.theme);
    this.mistC = lin(w.theme.lamps[1]).map(v => v * 0.07);
    this.fog = new Float32Array(g.lv.N * g.lv.N); this.fog8 = new Uint8Array(g.lv.N * g.lv.N); this.fogT = 0;
    this.r.post.desat = 0; this.r.post.hurt = 0; this.r.post.fade = 1;
    // Prebuild the cast so the first sighting doesn't hitch.
    for (const id of new Set(g.lv.foes.map(f => f.id))) { this.foe(FOE[id].look); if (FOE[id].adds) this.foe(FOE[FOE[id].adds].look); }
    this.syncFog(1, true);
  }
  applyTheme(th) {
    const e = this.r.env, k = [0.42, 0.82, 0.39], l = Math.hypot(...k);
    Object.assign(e, { bloom: 0.55, vig: 0.55, rim: 1, lightK: 1, bg: [0, 0, 0], staticShadow: true }, th.env, { keyDir: k.map(v => v / l), floor: [th.alt, th.wet, 1, th.grime], fogP: [26, 0.035, 0.75, 0.0] });
  }
  syncFog(dt, now) {
    const g = this.g; if (!g) return;
    this.fogT -= dt; if (this.fogT > 0 && !now) return; this.fogT = 0.1;
    const N = g.lv.N; let ch = now;
    for (let i = 0; i < N * N; i++) {
      let t = g.explored[i] || this.revealAll ? 1 : 0;
      if (!t) { const x = i % N; if ((x > 0 && g.explored[i - 1]) || (x < N - 1 && g.explored[i + 1]) || g.explored[i - N] || g.explored[i + N]) t = 0.8; }
      const v = this.fog[i]; if (v !== t) { this.fog[i] = now ? t : Math.min(1, v + 0.2); if (Math.abs(this.fog[i] - t) < 0.01 || this.fog[i] > t) this.fog[i] = t; this.fog8[i] = 40 + this.fog[i] * 215; ch = true; }
      else if (now) this.fog8[i] = 40 + t * 215;
    }
    if (ch) this.r.updateFog(this.fog8);
  }

  // ---------- events ----------
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  event(e, g) {
    const fx = this.fx, F = T.feel, c = EL[e.el] || EL.phys, me = this.actors.get('me');
    switch (e.type) {
      case 'cast': {
        if (!me) break;
        const hold = me.model.hold, cls = CLASSES[g.hero.cls].id;
        let act = ACT_FOR[e.kind] || 'cast';
        if (e.kind === 'arc') act = e.basic ? (cls === 'consultant' ? ['slash', 'slash2', 'stab'] : ['slash', 'slash2', 'smash'])[e.combo] : e.id === 'k6' ? 'smash' : 'slash';
        if (e.basic && e.kind !== 'arc') act = hold === 'gun' ? 'shoot' : cls === 'busker' ? 'strum' : hold === 'staff' ? 'cast' : hold === 'melee' ? 'slash' : 'throw';
        if (e.id === 'c5') act = 'shoot'; if (e.id === 'w4' || e.id === 'b3') act = e.id === 'b3' ? 'strum' : 'shout';
        if (e.kind === 'dash' && e.id === 'w4') act = 'cast';
        me.A.loop = false; me.A.slow = false;
        if (act === 'dash' || act === 'leap' || act === 'whirl' || act === 'chan') { const A = g.p.act; play(me.A, act, A ? A.dur : 0.4); }
        else play(me.A, act, Math.max(0.28, e.dur * (e.basic ? 1.05 : 1.5)), e.basic ? 0.12 : 0.1);
        if (!e.basic) { fx.ring(e.x, e.z, 1.6, c, 0.3, { i: 1.5 }); }
        if (act === 'shoot') { const x = e.x + Math.sin(e.dir) * 0.9, z = e.z + Math.cos(e.dir) * 0.9; fx.glow(x, 1.4, z, [1, 0.7, 0.3], 0.5, 0.06, 4); fx.light(x, 1.5, z, [1, 0.7, 0.4], 5, 5, 0.08); }
        break;
      }
      case 'swing': {
        const col = e.el === 'phys' ? (e.heavy ? [1, 0.62, 0.28] : [0.95, 0.82, 0.66]) : c;
        this.flip = !this.flip;
        if (e.arc >= 360 && e.ally) fx.slash(e.x, 1, e.z, e.dir, e.r, TAU, col, { life: 0.3, i: 1.2 });
        else if (e.arc >= 360) { fx.slash(e.x, 1, e.z, e.dir, e.r, TAU, col, { life: 0.3 }); fx.ring(e.x, e.z, e.r, col, 0.3); }
        else fx.slash(e.x, e.ally ? 1 : 1.05, e.z, e.dir, e.r * 1.05, e.arc * D2R * 1.25, col, { flip: this.flip, i: e.ally ? 1 : e.heavy ? 3 : 1.8, life: e.heavy ? 0.28 : 0.2 });
        if (e.id === 'k6') { const x = e.x + Math.sin(e.dir) * 2.5, z = e.z + Math.cos(e.dir) * 2.5; fx.burst(x, 0, z, e.el, 2.2); this.shake(F.traumaHeavy); }
        else if (e.hit && !e.ally) this.shake(e.heavy ? F.traumaHit * 1.6 : F.traumaHit * 0.5);
        break;
      }
      case 'hit': {
        const a = this.actors.get(e.uid);
        if (a && !e.dot) { a.A.flinch = Math.min(1, a.A.flinch + (e.heavy ? 1 : e.boss ? 0.15 : 0.5)); a.flashT = T.feel.flashSec; }
        if (e.dot) break;
        if (!e.mine && this.fx.rand() < 0.5) break;
        if ((this.hitBudget = (this.hitBudget || 0) + 1) > 14 && !e.heavy) break;
        const dir = e.fx !== undefined ? Math.atan2(e.x - e.fx, e.z - e.fz) : null;
        fx.hit(e.x, e.z, e.el, dir, e.heavy, e.crit);
        if (e.blocked) fx.sparks(e.x, 1.3, e.z, [0.8, 0.9, 1], 10, 8, dir === null ? null : dir + Math.PI);
        break;
      }
      case 'kill': this.onKill(e, g); break;
      case 'dodge': if (me) { me.A.loop = false; play(me.A, 'roll', T.dodge.durSec + 0.08); } fx.smoke(e.x, 0.1, e.z, 5, { s: 0.5, v: 1.5, up: 0.4, c: [0.3, 0.28, 0.25], a: 0.3, life: 0.7 }); break;
      case 'perfect': fx.ring(e.x, e.z, 3, [0.5, 0.8, 1], 0.5, { i: 4 }); fx.motes(e.x, 0.2, e.z, [0.5, 0.8, 1], 20, 0.8, { up: 3 }); this.pulse([0.3, 0.5, 1], 0.5); break;
      case 'dash':
        for (let i = 0; i < 8; i++) { fx.after(i * e.dur / 8, () => { const x = g.p.x, z = g.p.z; fx.smoke(x, 0.1, z, 1, { s: 0.6, c: [0.3, 0.28, 0.25], a: 0.3, life: 0.6 }); if (e.el !== 'phys' || e.id === 'x1') fx.glow(x, 1, z, e.id === 'x1' ? [0.2, 1, 0.85] : c, 0.8, 0.25, 0.8); }); }
        if (e.id === 'x1') fx.beam(e.x, 1.1, e.z, e.x + Math.sin(e.dir) * e.len, 1.1, e.z + Math.cos(e.dir) * e.len, [0.3, 1, 0.85], 0.35, 0.3);
        break;
      case 'leap': fx.smoke(g.p.x, 0.1, g.p.z, 6, { s: 0.6, v: 2, c: [0.3, 0.28, 0.25], a: 0.35 }); break;
      case 'slam': fx.burst(e.x, 0, e.z, e.el, e.r); fx.ring(e.x, e.z, e.r * 1.4, [1, 0.8, 0.6], 0.45, { i: 1.5 }); this.shake(F.traumaBoom); break;
      case 'nova':
        if (e.ally) { fx.ring(e.x, e.z, e.r, c, 0.4, { i: 1.5 }); break; }
        fx.burst(e.x, 0, e.z, e.el, e.r * 0.8, { noDecal: e.el !== 'frost' }); fx.ring(e.x, e.z, e.r, c, 0.4, { sh: SH.ring, k: 0.06, i: 2.6 }); this.shake(F.traumaHeavy); break;
      case 'boom':
        if (e.small) { fx.fire(e.x, 0.2, e.z, 5, { r: 0.5, v: 2, s: 0.55, c }); fx.sparks(e.x, 0.3, e.z, c, 6, 5); fx.light(e.x, 1, e.z, c, 6, 5, 0.2); fx.debris(e.x, 0.3, e.z, [0.5, 0.7, 0.5], 4, 3, { s: 0.04 }); break; }
        fx.burst(e.x, 0, e.z, e.el, e.r); if (!e.ally) this.shake(e.big ? F.traumaBoom : F.traumaHeavy * 0.7);
        if (e.big) fx.debris(e.x, 0.6, e.z, [0.3, 0.1, 0.05], 14, 7, { s: 0.1 });
        break;
      case 'strike': this.onStrike(e); break;
      case 'rain': fx.add({ x: e.x, y: 0.07, z: e.z, s0: e.r, life: e.dur + 0.3, c, i: 0.5, sh: SH.sigil, mode: 2, layer: 0, hold: 1, a: 0.35 }); break;
      case 'zap': fx.bolt(e.x, 1.3, e.z, e.x2, 1.1, e.z2, c, 0.25, 0.1); fx.bolt(e.x, 1.3, e.z, e.x2, 1.1, e.z2, [0.8, 0.9, 1], 0.15, 0.05); fx.glow(e.x2, 1.1, e.z2, c, 1.2, 0.2, 3); fx.light(e.x2, 1.5, e.z2, c, 10, 7, 0.2); break;
      case 'fizz': fx.sparks(e.x, 1.1, e.z, c, 4, 4); break;
      case 'summon': fx.ring(e.x, e.z, 1.5, e.kind === 'pigeon' ? [0.8, 0.85, 1] : c, 0.4, { i: 2 }); if (e.kind === 'pigeon' || e.kind === 'raccoon') fx.debris(e.x, 1.2, e.z, [0.6, 0.6, 0.65], 6, 2, { g: 2, drag: 2, s: 0.05, flutter: 1 }); else fx.smoke(e.x, 0.2, e.z, 5, { s: 0.6, c: [0.4, 0.35, 0.3], a: 0.4 }); break;
      case 'unsummon': fx.smoke(e.x, 0.6, e.z, 3, { s: 0.5, c: [0.4, 0.4, 0.42], a: 0.35, life: 0.6 }); break;
      case 'pulse': fx.ring(e.x, e.z, e.r, e.heal ? [0.3, 1, 0.5] : c, 0.5, { i: 1.2 }); break;
      case 'flame': for (let i = 0; i < 3; i++) { const d = e.dir + fx.R(-0.3, 0.3); fx.fire(e.x + Math.sin(d) * 0.6, 0.9, e.z + Math.cos(d) * 0.6, 1, { vx: Math.sin(d) * 11, vz: Math.cos(d) * 11, up: 0.3, s: 0.35, grow: 2.6, life: 0.5, r: 0.1 }); } break;
      case 'buff': fx.ring(e.x, e.z, e.r, c, 0.5); fx.motes(e.x, 0, e.z, c, 24, 0.9, { up: 3.5, h: 1 }); this.pillar(e.x, e.z, c, 0.9, 0.6); fx.light(e.x, 2, e.z, c, 10, 7, 0.5); break;
      case 'flask': case 'heal': case 'revive': case 'allyup': fx.motes(e.x, 0, e.z, [0.3, 1, 0.45], 22, 0.7, { up: 2.5, h: 1.2 }); fx.ring(e.x, e.z, 1.8, [0.3, 1, 0.45], 0.5, { i: 2 }); break;
      case 'hurt':
        if (e.dot) { this.r.post.hurt = Math.max(this.r.post.hurt, 0.25); break; }
        this.shake(F.traumaHurt * (e.heavy ? 1.4 : 0.8)); this.r.post.hurt = Math.min(1, 0.45 + e.n / g.p.s.maxHp * 3);
        if (me) { me.A.flinch = 0.8; me.flashT = 0.1; }
        fx.sparks(e.x, 1.2, e.z, RED, 10, 6); break;
      case 'absorb': fx.glow(e.x, 1, e.z, [0.5, 0.7, 1], 1.4, 0.2, 1.5); break;
      case 'down': if (me) { me.A.die = 0; me.A.dieDir = 1; me.A.act = null; } this.shake(0.6); break;
      case 'levelup': fx.ring(e.x, e.z, 5, [1, 0.75, 0.3], 0.9, { i: 4 }); fx.ring(e.x, e.z, 3, [1, 0.9, 0.6], 0.6, { i: 4, sh: SH.ring, k: 0.06 }); fx.motes(e.x, 0, e.z, [1, 0.8, 0.35], 60, 1.2, { up: 5, life: 1.4, h: 1 }); this.pillar(e.x, e.z, [1, 0.75, 0.3], 1.4, 1.4); fx.light(e.x, 3, e.z, [1, 0.75, 0.35], 16, 12, 1.2); break;
      case 'rampage': fx.burst(e.x, 0, e.z, 'fire', 3.5); fx.ring(e.x, e.z, 6, EL.fire, 0.5, { i: 3 }); this.shake(0.7); this.pulse([1, 0.4, 0.1], 0.8); break;
      case 'windup': { const a = this.actors.get(e.uid), f = g.foes.find(f => f.uid === e.uid); if (a && f) this.foeWindup(a, f); break; }
      case 'blast': this.onBlast(e); break;
      case 'foeshoot': fx.glow(e.x, 1.3, e.z, e.el === 'phys' ? [1, 0.5, 0.2] : c, e.big ? 2.4 : 0.7, 0.12, e.big ? 1.5 : 3); if (e.big) { fx.light(e.x, 2, e.z, c, 10, 12, 0.4); this.shake(0.25); } break;
      case 'foeheal': fx.bolt(e.x, 1.5, e.z, e.x2, 1.2, e.z2, [0.3, 1, 0.5], 0.4, 0.06); fx.motes(e.x2, 0.3, e.z2, [0.3, 1, 0.5], 10, 0.5); break;
      case 'blink': for (const [x, z] of [[e.x, e.z], [e.x2, e.z2]]) { fx.motes(x, 0, z, c, 16, 0.6, { up: 3, h: 1.5 }); fx.glow(x, 1, z, c, 1.5, 0.3); fx.ring(x, z, 1.8, c, 0.35); } break;
      case 'spawn': fx.ring(e.x, e.z, 1.6, RED, 0.5); fx.smoke(e.x, 0.3, e.z, 4, { s: 0.7, c: [0.2, 0.05, 0.05], a: 0.5 }); break;
      case 'phase': fx.ring(e.x, e.z, 9, RED, 0.8, { i: 4 }); this.shake(0.6); this.pulse([1, 0.1, 0.05], 0.6); break;
      case 'boss': this.shake(0.4); break;
      case 'bossdead':
        for (let i = 0; i < 9; i++) fx.after(i * 0.13, () => { fx.burst(e.x + fx.R(-2.2, 2.2), fx.R(0, 2), e.z + fx.R(-2.2, 2.2), i % 3 === 1 ? 'phys' : 'fire', 1.8 + i * 0.2); this.shake(0.4); });
        fx.after(1.2, () => { fx.ring(e.x, e.z, 14, [1, 0.8, 0.4], 1, { i: 5 }); fx.debris(e.x, 2, e.z, [1, 0.75, 0.25], 80, 9, { i: 3, cover: 0.3, up: 1.6, s: 0.08 }); this.pillar(e.x, e.z, [1, 0.8, 0.4], 3, 2); });
        break;
      case 'chest': { const col = [[1, 0.8, 0.5], [0.4, 0.7, 1], [1, 0.7, 0.25]][e.tier]; fx.motes(e.x, 0.5, e.z, col, 20 + e.tier * 15, 0.6, { up: 3 }); fx.light(e.x, 1.5, e.z, col, 10, 6, 0.6); fx.sparks(e.x, 0.7, e.z, col, 12, 4, null, { up: 1.5 }); break; }
      case 'shrine': { const col = lin(e.color); fx.ring(e.x, e.z, 6, col, 0.7, { i: 3 }); fx.motes(g.p.x, 0, g.p.z, col, 30, 1, { up: 3 }); this.pillar(e.x, e.z, col, 1.2, 1); fx.light(e.x, 2.5, e.z, col, 20, 10, 0.8); break; }
      case 'rally': fx.ring(e.x, e.z, e.r, [1, 0.8, 0.3], 0.8, { i: 3 }); fx.motes(e.x, 0, e.z, [1, 0.8, 0.3], 40, 2, { up: 3 }); this.pillar(e.x, e.z, [1, 0.8, 0.3], 1.2, 1); break;
      case 'cleared': fx.ring(e.x, e.z, 6, [0.3, 1, 0.55], 1, { i: 3 }); break;
      case 'drop': if (e.r >= 3) { fx.light(e.x, 1.5, e.z, RCOL[e.r], 6 + e.r * 2, 7, 0.8); fx.sparks(e.x, 0.5, e.z, RCOL[e.r], 10 + e.r * 5, 5, null, { up: 1.6, life: 1.5 }); if (e.r >= 4) fx.ring(e.x, e.z, 3.5, RCOL[e.r], 0.7, { i: 4 }); } break;
      case 'pickup': if (e.k === 'item' && e.code[2] >= 2) fx.motes(e.x, 0.5, e.z, RCOL[e.code[2]], 8, 0.4); else if (e.k === 'orb') fx.motes(e.x, 0.5, e.z, [1, 0.2, 0.2], 8, 0.4); break;
    }
    if (e.type === 'revive' && me) { me.A.die = -1; this.camS.init = this.camS.init && Math.hypot(this.camS.x - e.x, this.camS.z - e.z) < 8; }
  }
  pillar(x, z, c, s, life) { this.flyers.push({ k: 'pillar', x, z, c, s, t: 0, life }); }
  pulse(c, a) { this.r.post.pulseC = c; this.pulseA = a; }

  onStrike(e) {
    const fx = this.fx, c = EL[e.el];
    if (e.fx === 'birds') { this.flyers.push({ k: 'dive', x: e.x, z: e.z, t: 0, life: 0.5, a: fx.R(0, TAU), A: newAnim(fx.R(0, 9)), P: new Pose(this.foe('pigeon').sk) }); fx.debris(e.x, 0.5, e.z, [0.7, 0.7, 0.75], 8, 3, { g: 3, drag: 2.5, s: 0.05, flutter: 1 }); fx.ring(e.x, e.z, e.r, [0.8, 0.85, 1], 0.3, { i: 0.8 }); fx.smoke(e.x, 0.2, e.z, 2, { s: 0.6, c: [0.35, 0.33, 0.3], a: 0.35 }); }
    else if (e.fx === 'cases') { this.flyers.push({ k: 'case', x: e.x, z: e.z, t: 0, life: 0.7, a: fx.R(0, TAU) }); fx.debris(e.x, 0.4, e.z, [0.9, 0.9, 0.85], 8, 4, { g: 5, drag: 2, s: 0.09, flutter: 1 }); fx.burst(e.x, 0, e.z, 'phys', e.r * 0.8, { noDecal: true }); }
    else { fx.beam(e.x + 1, 9, e.z - 1, e.x, 0, e.z, c, e.big ? 1.6 : 0.4, 0.18); if (e.big) fx.burst(e.x, 0, e.z, e.el, e.r); else { if (e.el === 'fire') { fx.fire(e.x, 0.2, e.z, 7, { r: 0.7, v: 3, s: 0.9, grow: 0.8 }); fx.smoke(e.x, 0.6, e.z, 1, { s: 1, c: [0.06, 0.05, 0.05] }); } else fx.bolt(e.x, 6, e.z, e.x, 0, e.z, c, 0.2, 0.12); fx.sparks(e.x, 0.3, e.z, c, 8, 7); fx.ring(e.x, e.z, e.r, c, 0.3); fx.light(e.x, 1.5, e.z, c, 12, 7, 0.25); if (fx.rand() < 0.4) fx.decal(e.x, e.z, 1.3, [0.01, 0.01, 0.01], 0.6); } }
    if (!e.ally) this.shake(e.big ? 0.6 : 0.08);
  }
  onBlast(e) {
    const fx = this.fx, c = e.el === 'phys' ? [1, 0.45, 0.25] : EL[e.el];
    if (e.fx === 'swipe') { fx.slash(e.x, 1, e.z, e.dir, e.r, e.arc, [1, 0.3, 0.2], { i: 1.6, life: 0.18 }); return; }
    if (e.shape === 'line') { const x2 = e.x + Math.sin(e.dir) * e.len, z2 = e.z + Math.cos(e.dir) * e.len; fx.beam(e.x, 1.2, e.z, x2, 1.2, z2, c, e.w * 1.3, 0.45); for (let i = 2; i < e.len; i += 3) { const x = e.x + Math.sin(e.dir) * i, z = e.z + Math.cos(e.dir) * i; if (solidAt(this.g.lv, x, z)) break; fx.sparks(x, 0.3, z, c, 5, 5); if (i % 2) fx.light(x, 1.5, z, c, 10, 7, 0.4); } this.shake(0.35); return; }
    if (e.shape === 'cone') { fx.slash(e.x, 1, e.z, e.dir, e.r, e.arc, c, { i: 3, life: 0.3 }); for (let i = -2; i <= 2; i++) { const a = e.dir + i * e.arc / 5; fx.smoke(e.x + Math.sin(a) * e.r * 0.6, 0.2, e.z + Math.cos(a) * e.r * 0.6, 2, { s: 1, c: [0.3, 0.27, 0.23], v: 2 }); } this.shake(0.35); return; }
    if (e.shape === 'ring') { fx.ring(e.x, e.z, e.r, c, 0.5, { r0: e.r0, i: 4 }); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = (e.r + e.r0) / 2; fx.smoke(e.x + Math.cos(a) * r, 0.2, e.z + Math.sin(a) * r, 1, { s: 1.2, c: [0.3, 0.27, 0.23] }); } this.shake(0.4); return; }
    if (e.fx === 'zap') { fx.bolt(e.x, 8, e.z, e.x, 0, e.z, c, 0.3, 0.16); fx.burst(e.x, 0, e.z, 'shock', e.r * 0.8); }
    else fx.burst(e.x, 0, e.z, e.fx === 'goo' ? 'toxic' : e.el, Math.min(e.r, 4.5) * (e.fx === 'slam' ? 0.8 : 0.9), { noDecal: e.r > 4 });
    const d = Math.hypot(e.x - this.g.p.x, e.z - this.g.p.z); if (d < 12) this.shake(0.3 * (1 - d / 14));
  }
  onKill(e, g) {
    const fx = this.fx, a = this.actors.get(e.uid), d = FOE[e.id];
    const sp = Math.hypot(e.kx, e.kz), dir = sp > 0.5 ? Math.atan2(e.kx, e.kz) : Math.atan2(e.x - g.p.x, e.z - g.p.z);
    if (e.mech || d.mech) { fx.sparks(e.x, 1, e.z, [1, 0.7, 0.3], 22, 9); fx.debris(e.x, 0.8, e.z, [0.3, 0.3, 0.32], 10, 5, { s: 0.08 }); fx.smoke(e.x, 0.8, e.z, 4, { s: 0.8, c: [0.08, 0.08, 0.08], a: 0.5, life: 1.6 }); fx.light(e.x, 1.5, e.z, [1, 0.6, 0.3], 10, 6, 0.3); if (d.look === 'golem') fx.debris(e.x, 1.5, e.z, [1, 0.75, 0.25], 30, 6, { i: 2, cover: 0.5, s: 0.1 }); }
    else if (e.gib || e.id === 'bloat') fx.burst(e.x, 0, e.z, 'toxic', 2.5);
    else {
      // Stylised: a puff, scattered banknotes and a scorch rather than gore.
      fx.debris(e.x, 1.2, e.z, [0.45, 0.6, 0.4], e.elite ? 26 : 7, 3.5, { g: 3.5, drag: 2.2, s: 0.07, flutter: 1, up: 0.8 });
      fx.smoke(e.x, 0.6, e.z, 3, { s: 0.7, c: [0.25, 0.22, 0.2], a: 0.35, life: 0.8 });
      if (e.el !== 'phys') { const c = EL[e.el]; fx.motes(e.x, 0.3, e.z, c, 12, 0.5, { up: 3 }); if (e.el === 'frost') fx.debris(e.x, 1, e.z, [0.6, 0.85, 1], 14, 5, { i: 2, cover: 0.4 }); if (e.el === 'fire') fx.fire(e.x, 0.5, e.z, 6, { s: 0.6, r: 0.4 }); }
      if (d.look === 'fiend') fx.motes(e.x, 0.5, e.z, EL.toxic, 14, 0.5, { up: 2 });
    }
    fx.ring(e.x, e.z, e.elite ? 3.5 : 1.3, e.elite ? [1, 0.7, 0.3] : e.el !== 'phys' && EL[e.el] ? EL[e.el] : [1, 0.7, 0.45], 0.28, { i: e.elite ? 3 : 0.5 });
    if (e.elite) { this.shake(0.4); fx.light(e.x, 2, e.z, [1, 0.7, 0.3], 20, 9, 0.6); }
    if (a) {
      this.actors.delete(e.uid);
      if (e.gib) return;
      a.A.die = 0; a.A.act = null; a.A.loop = false; a.flashT = 0.08;
      const back = Math.cos(wrap(dir - a.face)) < 0; a.A.dieDir = back ? 1 : -1; a.A.dieSide = fx.R(-1, 1);
      a.face = back ? dir + Math.PI : dir; a.vx = Math.sin(dir) * Math.min(7, 2 + sp * 0.5) * (e.boss ? 0.2 : 1); a.vz = Math.cos(dir) * Math.min(7, 2 + sp * 0.5) * (e.boss ? 0.2 : 1);
      a.burn = e.el; this.corpses.push(a);
      if (this.corpses.length > T.feel.maxCorpses) this.corpses.shift();
    }
  }
  foeWindup(a, f) {
    const m = a.model; let act = m.act || 'punch';
    if (f.boss) act = { slam: 'smash', sweep: 'slash', charge: 'dash', rain: 'raise', pools: 'throw', ring: 'shout', beam: 'cast', blink: 'cast', adds: 'raise', mines: 'raise' }[f.mvName] || 'smash';
    else if (f.tele?.shape === 'line' && !f.tele.aim) act = 'claw';
    if (act === 'dash') act = 'claw';
    const w = f.wt || 0.6, dur = w / 0.72;
    a.A.slow = true; a.A.loop = false; play(a.A, m.anim ? 'hit' : act, m.anim ? w + 0.25 : dur, 0.72);
  }

  // ---------- frame ----------
  drawActor(a, x, y, z, face, s, dt, st, o) {
    const m = a.model; a.x = x; a.z = z; a.face = face; a.s = s;
    if (m.anim) m.anim(a.P, a.A, dt, st); else animate(a.P, a.A, dt, st);
    m4.trs(this.M, x, y, z, face, 0, 0, s);
    a.P.solve(this.M);
    const b = this.r.bones(m.sk.n); if (b < 0) return;
    a.P.write(this.r.boneData, b); m.used = this.time;
    this.r.drawSkinned(m.gpu, b, o);
  }
  blob(x, z, r, a = 0.55) { this.r.quad(0, x, 0.03, z, r, 0, 0, 0, this.r.q.shadow ? a * 0.7 : a, 0, 0, 0, 0, SH.blob, 2, 0, 0, 1); }
  ground(x, z, r, c, k, a, sh, o = {}) { this.r.quad(o.layer || 0, x, o.y ?? 0.05, z, r, c[0] * k, c[1] * k, c[2] * k, a, 0, 0, 0, o.rot || 0, sh, 2, o.seed || 0, o.k || 0, o.cover || 0); }
  sprite(x, y, z, s, c, k, a = 1, sh = SH.glow, o = {}) { this.r.quad(1, x, y, z, s, c[0] * k, c[1] * k, c[2] * k, a, 0, o.h || 0, 0, o.rot || 0, sh, o.mode || 0, o.seed || 0, o.k || 0, o.cover || 0); }
  staticAt(mesh, x, y, z, ry = 0, s = 1, o, rx = 0, rz = 0) { this.r.drawStatic(mesh, m4.trs(new Float32Array(16), x, y, z, ry, rx, rz, s), o); }

  camera(g, dt, o) {
    const C = T.cam, S = this.camS, p = g.p;
    let tx = p.x, tz = p.z, zoom = this.zoomK;
    const lead = C.leadM * this.comfort.motion;
    S.lx += (p.vx / T.move.runMps * lead - S.lx) * damp(C.leadPerSec, dt); S.lz += (p.vz / T.move.runMps * lead - S.lz) * damp(C.leadPerSec, dt);
    tx += S.lx; tz += S.lz;
    if (g.boss && g.boss.awake && !g.boss.dead) { const w = C.threatWeight; tx = lerp(tx, g.boss.x, w); tz = lerp(tz, g.boss.z, w); zoom *= C.bossZoom; }
    if (!S.init) { S.x = tx; S.z = tz; S.zoom = zoom; S.init = true; }
    const k = damp(C.followPerSec, dt); S.x += (tx - S.x) * k; S.z += (tz - S.z) * k; S.zoom += (zoom - S.zoom) * damp(2, dt);
    this.trauma = Math.max(0, this.trauma - T.feel.traumaDecayPerSec * dt);
    const sh = this.trauma ** 2 * T.feel.shakeMaxM * this.comfort.shake, t = this.time * 38;
    const ox = (Math.sin(t) + Math.sin(t * 1.7 + 1)) * 0.5 * sh, oz = (Math.sin(t * 1.3 + 2) + Math.sin(t * 2.1)) * 0.5 * sh;
    const asp = this.w / this.h, cam = this.r.cam;
    // Keep a similar amount of floor in view in either orientation.
    const dist = (asp < 1 ? clamp(15 / asp, C.portraitDistM, 31) : C.distM) * S.zoom;
    const pitch = C.pitchDeg * D2R, yaw = this.yaw;
    cam.fov = C.fovDeg * D2R; cam.near = 4; cam.far = dist + 45; cam.shift = null; cam.up = null; cam.shadowR = asp < 1 ? 17 : 16;
    if (asp >= 1 && asp < 1.5) cam.fov *= 1.1;
    cam.at = [S.x + ox, 0.8, S.z + oz];
    cam.eye = [cam.at[0] + Math.sin(yaw) * Math.cos(pitch) * dist, cam.at[1] + Math.sin(pitch) * dist, cam.at[2] + Math.cos(yaw) * Math.cos(pitch) * dist];
    this.r.env.fogP[0] = dist + 4;
    if (o.camera) o.camera(cam, this, dt);
  }

  draw(g, dt, o = {}) {
    const r = this.r, fx = this.fx, p = g.p;
    this.time += dt; this.frame = (this.frame || 0) + 1; this.hitBudget = 0;
    fx.flash = this.comfort.flash;
    r.begin(this.time);
    this.camera(g, dt, o); r.setCamera();
    this.syncFog(dt);
    const cx = r.cam.at[0], cz = r.cam.at[2], range = o.range || 26;
    const near = (x, z, pad = 0) => Math.abs(x - cx) < range + pad && Math.abs(z - cz) < range + pad && (Math.abs((x - cx) - (z - cz)) < 34 || o.camera);
    r.cut = o.camera ? [0, 0, 0, 0] : [p.x, 1, p.z, 3.2];

    // hero light
    const hl = this.heroLight ?? 1;
    r.light(p.x + 1.2, 3.6, p.z + 1.6, 11, 4.2 * hl, 3.7 * hl, 3.2 * hl, 10, 1);
    if (p.rampageT > 0) r.light(p.x, 2.4, p.z, 9, 9, 3.2, 1, 5);

    this.drawWorldFx(g, dt, near, cx, cz);
    this.drawProps(g, near);

    // ---- hero
    if (o.aim) this.drawAim(g, o.aim);
    if (!o.hideHero && !g.waiting) {
      const hm = this.heroModel(g.hero.cls, g.hero.look, gearLook(g.hero)), a = this.actor('me', hm), A = p.act;
      if (p.dead && a.A.die < 0) { a.A.die = 0; a.A.dieDir = 1; }
      if (!p.dead && a.A.die >= 0) a.A.die = -1;
      if ((a.A.act === 'whirl' || a.A.act === 'chan') && (!A || (A.kind !== 'whirl' && A.kind !== 'chan'))) a.A.act = null;
      let face = p.face; const whirl = A?.kind === 'whirl';
      if (whirl) { a.spin = (a.spin || 0) + dt * 22; face = a.spin; }
      const aux = hm.aux && A && ((A.kind === 'dash' && A.skill.id === 'k1') || whirl);
      a.flashT = (a.flashT || 0) - dt;
      const fl = a.flashT > 0 ? [1, 0.15, 0.1, 0.5 * this.comfort.flash] : p.rampageT > 0 ? [1, 0.4, 0.1, 0.12 + 0.06 * Math.sin(this.time * 12)] : null;
      this.drawActor(a, p.x, p.y, p.z, face, HERO_SCALE, dt, { speed: A?.kind === 'dodge' ? 0 : p.moving, hold: hm.hold, shield: hm.shield, aux, chanAct: g.hero.cls === 3 ? 'strum' : hm.hold === 'gun' ? 'shoot' : 'cast' }, { flash: fl });
      this.blob(p.x, p.z, 0.75);
      if (!o.clean) this.ground(p.x, p.z, 0.85, [1, 0.85, 0.55], 1.2, 0.5, SH.ring, { k: 0.07 });
      if (p.barrier > 0) { this.sprite(p.x, 1.1, p.z, 1.2, [0.4, 0.65, 1], 0.5, 0.22, SH.ring, { k: 0.3 }); this.ground(p.x, p.z, 1.1, [0.4, 0.65, 1], 1.6, 0.7, SH.ring, { k: 0.06 }); }
      if (whirl) { const c = A.skill.el === 'phys' ? [1, 0.68, 0.36] : EL[A.skill.el]; for (let i = 0; i < 3; i++) this.ground(p.x, p.z, A.skill.radius * (1 - i * 0.14), c, 1.3 - i * 0.25, 0.85, SH.slash, { y: 0.7 + i * 0.3, rot: this.time * 14 + i * 2.1, seed: -1.7, k: 0.62, layer: 1 }); this.ground(p.x, p.z, A.skill.radius, c, 0.5, 0.5, SH.ring, { k: 0.03 }); if (fx.rand() < 0.5) fx.sparks(p.x + Math.cos(a.spin) * 2, 0.8, p.z + Math.sin(a.spin) * 2, c, 1, 6); }
      if (A?.kind === 'chan') this.drawChannel(A, p, dt);
      if (p.rampageT > 0 && fx.rand() < dt * 40) fx.fire(p.x, 0.2 + fx.R(0, 1.4), p.z, 1, { r: 0.45, s: 0.4, up: 2.5 });
      for (const b of p.buffs) if (b.id.length <= 3 && fx.rand() < dt * 8) fx.motes(p.x, 0.2, p.z, lin(CLASSES[g.hero.cls].color), 1, 0.5, { up: 2 });
    }

    // ---- allies
    for (const al of g.allies) {
      if (!near(al.x, al.z) || al.hidden) continue;
      const hm = this.heroModel(al.cls, al.look, al.gear || {}), a = this.actor('a' + al.uid, hm);
      if (al.dead && a.A.die < 0) { a.A.die = 0; a.A.dieDir = 1; } else if (!al.dead) a.A.die = -1;
      if (al.swingT > 0.25 && (!a.A.act || a.A.at > 0.2)) play(a.A, al.actName || (hm.hold === 'gun' ? 'shoot' : hm.hold === 'staff' ? 'cast' : al.ranged ? 'throw' : 'slash'), 0.4, 0.15);
      if (al.anim && al.anim !== a.lastAnim) { play(a.A, al.anim.split(':')[0], 0.4, 0.15); } a.lastAnim = al.anim;
      this.drawActor(a, al.x, 0, al.z, al.face, HERO_SCALE, dt, { speed: al.mv, hold: hm.hold, shield: hm.shield });
      this.blob(al.x, al.z, 0.7);
      if (!o.clean) this.ground(al.x, al.z, 0.85, al.dead ? [1, 0.3, 0.2] : [0.3, 0.8, 1], 1.3, 0.6, al.dead ? SH.sigil : SH.ring, { k: 0.08 });
      if (al.dead && !o.clean) this.ground(al.x, al.z, T.death.reviveM, [0.3, 1, 0.5], 1.5, 0.8, SH.tCircle, { k: al.revive || 0 });
    }
    if (p.dead && g.allies.length && !o.clean) this.ground(p.x, p.z, T.death.reviveM, [0.3, 1, 0.5], 1.5, 0.8, SH.tCircle, { k: p.revive });

    // ---- foes
    let nF = 0;
    for (const f of g.foes) {
      if (f.hp <= 0 || !near(f.x, f.z, f.boss ? 10 : 0)) continue;
      if (!f.awake && !this.revealAll && !g.explored[Math.floor(f.z / 2) * g.lv.N + Math.floor(f.x / 2)]) continue;
      if (++nF > 45) break;
      const m = this.foe(f.d.look), a = this.actor(f.uid, m);
      const frozen = !!f.st.freeze, stun = !!f.st.stun;
      const s = (f.elite ? 1.3 : 1) * (f.d.look === 'vac' || f.d.look === 'valet' ? 1.15 : 1.08) * (f.add && f.r < f.d.r ? 0.8 : 1);
      a.flashT = (a.flashT || 0) - dt;
      let flash = null, tint = null;
      const wind = f.state === 'windup' ? 1 - f.t / f.wt : 0;
      if (a.flashT > 0) flash = [1, 0.85, 0.7, (f.boss ? 0.22 : 0.4) * this.comfort.flash];
      else if (frozen) { tint = [0.6, 0.9, 1.6, 1]; flash = [0.4, 0.7, 1, 0.35]; }
      else if (wind > 0) flash = [1, 0.15, 0.05, wind * wind * 0.35 * (0.4 + 0.6 * this.comfort.flash)];
      else if (f.st.chill) tint = [0.7, 0.85, 1.3, 1]; else if (f.st.poison) tint = [0.8, 1.2, 0.7, 1];
      if (f.state === 'rush' && !m.anim && a.A.act !== 'dash') { play(a.A, 'dash', 0.7); }
      if (m.anim && f.state === 'windup') a.A.at = Math.min(a.A.at, 0);
      this.drawActor(a, f.x, 0, f.z, f.face, s, frozen ? 0 : dt, { speed: f.mv / 4.5, hold: f.awake || ['gun', 'heavy', 'staff', 'melee'].includes(m.hold) ? m.hold : null, style: m.style, stun, calm: !f.awake, wind, alert: f.awake ? 1 : 0 }, { flash, tint });
      a.h = m.height * s;
      this.blob(f.x, f.z, f.r * 1.7);
      if (f.elite) { this.ground(f.x, f.z, f.r * 2.1, [1, 0.6, 0.15], 2, 0.8, SH.sigil); if (fx.rand() < dt * 10) fx.motes(f.x, 0.2, f.z, [1, 0.6, 0.2], 1, f.r, { up: 2.5 }); }
      if (f.boss) { r.light(f.x + 1, 4.5, f.z + 2, 11, 9, 5 + (f.phase - 1), 4, 3); if (f.phase > 1 && fx.rand() < dt * 20) fx.motes(f.x, 0.5, f.z, EL[f.d.el] || RED, 1, 1.3, { up: 4, h: 2.5, s: 0.14 }); }
      for (const k in f.st) {
        if (fx.rand() > dt * 14) continue;
        const y = fx.R(0.3, a.h * 0.8);
        if (k === 'burn') fx.fire(f.x, y, f.z, 1, { r: f.r * 0.7, s: 0.35, up: 2 });
        else if (k === 'poison') fx.motes(f.x, y, f.z, EL.toxic, 1, f.r, { s: 0.1 });
        else if (k === 'jolt') fx.bolt(f.x, y, f.z, f.x + fx.R(-0.6, 0.6), y + fx.R(-0.5, 0.5), f.z + fx.R(-0.6, 0.6), EL.shock, 0.1, 0.04);
        else if (k === 'bleed') fx.debris(f.x, y, f.z, [0.5, 0.03, 0.02], 1, 1.5, { s: 0.035, up: 0.3 });
        else if (k === 'chill' || k === 'freeze') fx.motes(f.x, y, f.z, EL.frost, 1, f.r, { up: -0.5 });
      }
      if (stun) for (let i = 0; i < 3; i++) { const an = this.time * 6 + i * 2.1; this.sprite(f.x + Math.cos(an) * 0.35, a.h + 0.25, f.z + Math.sin(an) * 0.35, 0.13, SCOL.stun, 2.4, 1, SH.star); }
      if (f.st.mark) this.ground(f.x, f.z, f.r + 0.5, SCOL.mark, 2, 0.8, SH.sigil);
      if (f.st.root) this.ground(f.x, f.z, f.r + 0.4, [0.8, 0.8, 0.8], 1, 0.8, SH.ring, { k: 0.2 });
      if ((f.st.fear || f.st.daze) && fx.rand() < dt * 5) fx.motes(f.x, a.h, f.z, SCOL.daze, 1, 0.2, { s: 0.12 });
    }
    // corpses
    for (const a of this.corpses) {
      if (a.A.die < 0.6) { const nx = a.x + a.vx * dt, nz = a.z + a.vz * dt; if (!solidAt(g.lv, nx, nz)) { a.x = nx; a.z = nz; } a.vx *= Math.exp(-6 * dt); a.vz *= Math.exp(-6 * dt); }
      else if (!near(a.x, a.z)) { a.A.die += dt; continue; }
      const sink = Math.max(0, a.A.die - (a.s > 1.2 && a.model.height > 2.5 ? 20 : 12)) * 0.4;
      a.flashT -= dt;
      const dark = clamp(1 - a.A.die * 0.5, 0.55, 1);
      this.drawActor(a, a.x, -sink, a.z, a.face, a.s, dt, { speed: 0 }, { tint: a.burn === 'fire' ? [dark * 0.6, dark * 0.5, dark * 0.45, 0.2] : [dark, dark, dark, 0.15], flash: a.flashT > 0 ? [1, 0.85, 0.7, 0.4 * this.comfort.flash] : null, noShadow: a.A.die > 1 });
    }
    if (this.corpses.length && this.corpses[0].A.die > 24) this.corpses.shift();

    // ---- minions
    for (const mn of g.minions) {
      if (!near(mn.x, mn.z)) continue;
      const key = mn.kind === 'turret' && mn.mode ? 'turret-' + mn.mode : mn.kind === 'pigeon' && mn.el === 'toxic' ? 'dove' : mn.kind;
      const m = this.foe(key), a = this.actor('m' + mn.uid, m);
      if (mn.atk > 0.2 && !a.A.act) play(a.A, 'hit', 0.3);
      const s = (mn.big ? 2.1 : 1) * (mn.kind === 'rat' || mn.kind === 'cat' ? 1.35 : mn.pet ? 1.15 : 1.1);
      let face = mn.face; if (mn.static) { a.A.aim = mn.face; face = 0; }
      this.drawActor(a, mn.x, 0, mn.z, face, s, dt, { speed: mn.mv }, { flash: mn.flash > 0 ? [1, 0.3, 0.2, 0.4 * this.comfort.flash] : null });
      this.blob(mn.x, mn.z, mn.fly ? 0.35 : mn.r * 1.5 + 0.15, mn.fly ? 0.3 : 0.5);
      if (mn.static && !o.clean) this.ground(mn.x, mn.z, mn.r + 0.5, [0.4, 0.8, 1], 1.2, 0.5, SH.ring, { k: 0.08 });
    }
    for (const [id, a] of this.actors) if (a.seen !== this.frame && this.frame - a.seen > 120) this.actors.delete(id);

    this.drawCombat(g, dt, near);
    this.drawDrops(g, near);
    for (const f of this.flyers) {
      f.t += dt; const u = f.t / f.life;
      if (f.k === 'pillar') { const a = Math.sin(Math.min(1, u) * Math.PI); this.sprite(f.x, 0, f.z, f.s, f.c, 1.8, a, SH.shaft, { mode: 3, h: 9, seed: 0.3 }); this.sprite(f.x, 0, f.z, f.s * 0.4, [1, 1, 1], 1.1, a, SH.shaft, { mode: 3, h: 7, seed: 0.7 }); }
      else if (f.k === 'dive') { const m = this.foe('pigeon'), d = (u - 0.25) * 14; m.anim(f.P, f.A, dt, { speed: 1 }); m4.trs(this.M, f.x + Math.sin(f.a) * d, Math.abs(u - 0.25) * 12 - 1.2, f.z + Math.cos(f.a) * d, f.a, 0, 0, 1.3); f.P.solve(this.M); const b = r.bones(m.sk.n); if (b >= 0) { f.P.write(r.boneData, b); r.drawSkinned(m.gpu, b, { noShadow: true }); } }
      else if (f.k === 'case') this.staticAt(this.prop('case', mm => { kit.M.leather(mm, '#3a2418', 0.4); mm.rbox(0, 0, 0, 0.7, 0.5, 0.2, 0.03); kit.M.metal(mm, kit.GOLD); mm.box(0, 0.25, 0, 0.2, 0.06, 0.05); mm.box(0, -0.02, 0, 0.72, 0.04, 0.22); }), f.x, Math.max(0.15, 0.15 + Math.sin(Math.min(1, u * 2.2) * Math.PI) * 0.8 * (u < 0.45 ? 1 : 0)) + (u > 0.8 ? -(u - 0.8) * 3 : 0), f.z, f.a + u * 3, 1.2, null, u < 0.45 ? u * 9 : Math.PI / 2);
    }
    this.flyers = this.flyers.filter(f => f.t < f.life);
    fx.update(dt); fx.draw(cx, cz, range);

    // post state
    const P = r.post, low = p.dead ? 0 : clamp(1 - p.hp / p.s.maxHp / 0.35);
    P.hurt = Math.max(low * (0.45 + 0.15 * Math.sin(this.time * 5)) * 0.9, P.hurt - dt * 2.2) ;
    P.desat += ((p.dead ? 0.75 : low * 0.3) - P.desat) * damp(5, dt);
    this.pulseA = Math.max(0, (this.pulseA || 0) - dt * 1.8); P.pulse = (this.pulseA + (p.rampageT > 0 ? 0.25 : 0)) * this.comfort.flash;
    const hs = P.hurt; P.hurt = hs * (0.35 + 0.65 * this.comfort.flash);
    if (!o.noRender) r.render();
    P.hurt = hs;
  }

  drawAim(g, a) {
    const p = g.p, sk = p.s.skills[a.slot]; if (!sk) return;
    const c = [0.5, 0.85, 1], dir = Math.atan2(a.x, a.z), range = sk.range || 8;
    if (['nova', 'whirl', 'buff', 'orbit'].includes(sk.kind) && sk.at !== 'target' || sk.at === 'self') return this.ground(p.x, p.z, sk.radius || 3, c, 1.5, 0.8, SH.tCircle, { k: 1 });
    if (['bolt', 'dash', 'beam', 'cone', 'arc', 'chain'].includes(sk.kind)) {
      if (sk.kind === 'cone' || sk.kind === 'arc') return this.ground(p.x, p.z, range, c, 1.5, 0.8, SH.tCone, { k: 1, seed: Math.min(3.1, (sk.arc || 60) * D2R / 2), rot: -dir });
      const hx = a.x * range / 2, hz = a.z * range / 2;
      return this.r.quad(0, p.x + hx, 0.07, p.z + hz, Math.max(0.5, sk.kind === 'bolt' ? 0.6 : sk.radius), 0.7, 1.2, 1.5, 0.8, hx, 0, hz, 0, SH.tLine, 4, 0, 1);
    }
    const d = Math.max(2, range * a.m);
    this.ground(p.x, p.z, range, c, 0.8, 0.4, SH.ring, { k: 0.02 });
    this.ground(p.x + a.x * d, p.z + a.z * d, sk.radius || 2, c, 1.5, 0.9, SH.tCircle, { k: 1 });
  }
  drawChannel(A, p, dt) {
    const sk = A.skill, c = EL[sk.el], fx = this.fx;
    for (let i = 0; i < sk.n; i++) {
      const dir = A.dir + (sk.n > 1 ? ((i / (sk.n - 1)) - 0.5) * 2 * sk.spread * D2R : 0), dx = Math.sin(dir), dz = Math.cos(dir);
      if (sk.kind === 'cone') {
        const n = fx.n(dt * 110);
        for (let j = 0; j < n; j++) {
          const d = dir + fx.R(-0.5, 0.5) * sk.arc * D2R, v = sk.range * 2.6;
          if (sk.el === 'fire') fx.add({ x: p.x + dx * 0.7, y: 1.25, z: p.z + dz * 0.7, vx: Math.sin(d) * v, vy: fx.R(-0.5, 1), vz: Math.cos(d) * v, life: 0.5, s0: 0.3, s1: 1.2, c, i: 1.1, sh: SH.flame, drag: 2.2, cover: 0.5 });
          else fx.add({ x: p.x + dx * 0.7, y: 1.25, z: p.z + dz * 0.7, vx: Math.sin(d) * v, vy: fx.R(-0.8, 0.6), vz: Math.cos(d) * v, life: 0.55, s0: 0.25, s1: 1.3, c: c.map(q => q * 0.8), i: 1.3, a: 0.6, sh: SH.smoke, drag: 2.2, cover: 0.35 });
        }
        if (sk.el === 'fire') this.sprite(p.x + dx * 0.8, 1.25, p.z + dz * 0.8, 0.45, c, 1.6, 0.8);
        this.r.light(p.x + dx * 3, 1.8, p.z + dz * 3, 9, c[0] * 8, c[1] * 8, c[2] * 8, 2);
      } else {
        let L = sk.range; for (let s = 1; s < sk.range; s += 0.5) if (solidAt(this.g.lv, p.x + dx * s, p.z + dz * s)) { L = s; break; }
        const w = sk.radius * (sk.n > 1 ? 0.55 : 0.75) * (0.9 + 0.15 * Math.sin(this.time * 50)), bk = sk.n > 1 ? 0.6 : 1;
        fx.seg([p.x + dx * 0.6, 1.2, p.z + dz * 0.6], [p.x + dx * L, 1.2, p.z + dz * L], w, c, 1.7 * bk, SH.beam, i * 0.3);
        fx.seg([p.x + dx * 0.6, 1.2, p.z + dz * 0.6], [p.x + dx * L, 1.2, p.z + dz * L], w * 0.3, [1, 0.9, 1], 0.8 * bk, SH.beam, 0.5);
        for (let s = (this.time * 14) % 2; s < L; s += 2) this.sprite(p.x + dx * s, 1.2, p.z + dz * s, w * (0.8 + s * 0.05), c, 1.4 * bk, 0.6, SH.ring, { k: 0.1 });
        this.sprite(p.x + dx * L, 1.2, p.z + dz * L, 1.4, c, 1.5 * bk); if (!i) this.sprite(p.x + dx * 0.7, 1.2, p.z + dz * 0.7, 0.8, c, 1.5);
        if (fx.rand() < 0.6) fx.sparks(p.x + dx * L, 1.2, p.z + dz * L, c, 1, 7);
        if (!i) this.r.light(p.x + dx * L * 0.5, 1.8, p.z + dz * L * 0.5, 10, c[0] * 7, c[1] * 7, c[2] * 7, 2);
      }
    }
  }

  drawCombat(g, dt, near) {
    const fx = this.fx, r = this.r;
    for (const t of g.teles) {
      if (!near(t.x, t.z, 10)) continue;
      const u = clamp(t.t / t.dur), c = t.heavy || !t.aim ? [1, 0.1, 0.04] : [1, 0.3, 0.15], k = 1.5, pul = 0.75 + 0.25 * Math.sin(this.time * 25) * (u > 0.7 ? 1 : 0);
      if (t.shape === 'circle') { this.ground(t.x, t.z, t.r, [0.25, 0, 0], 1, 0.35, SH.disc, { cover: 1, y: 0.04 }); this.ground(t.x, t.z, t.r, c, k, pul, SH.tCircle, { k: u, y: 0.06 }); }
      else if (t.shape === 'ring') this.ground(t.x, t.z, t.r, c, k, pul, SH.tRing, { k: u, seed: t.r0 / t.r, y: 0.06 });
      else if (t.shape === 'cone') this.ground(t.x, t.z, t.r, c, t.heavy ? k : 1.5, t.heavy ? pul : 0.7, SH.tCone, { k: u, seed: t.arc / 2, rot: -t.dir, y: 0.06 });
      else if (t.shape === 'line') {
        const hx = Math.sin(t.dir) * t.len / 2, hz = Math.cos(t.dir) * t.len / 2;
        if (t.aim) r.quad(0, t.x + hx, 0.07, t.z + hz, 0.1 + u * 0.12, 2.5, 0.4, 0.2, 0.25 + u * 0.6, hx, 0, hz, 0, SH.streak, 4, 0, 0);
        else r.quad(0, t.x + hx, 0.06, t.z + hz, t.w, c[0] * k, c[1] * k, c[2] * k, pul, hx, 0, hz, 0, SH.tLine, 4, 0, u);
      }
    }
    for (const z of g.zones) {
      if (z.ghostRun) { this.drawChannel(z.ghostRun, g.p, 0); continue; }
      if (!near(z.x, z.z)) continue;
      const a = Math.min(1, z.t * 2.5, (z.dur - z.t) * 8 + 0.1), c = z.foe ? (z.el === 'fire' ? [1, 0.25, 0.05] : EL[z.el]) : z.fx === 'guano' ? [0.9, 0.9, 0.8] : z.fx === 'tape' && z.el === 'phys' ? [0.7, 0.72, 0.75] : EL[z.el];
      const rate = dt * z.r * z.r * 2.2;
      const emit = n => fx.rand() < rate * n;
      if (z.el === 'fire') { this.ground(z.x, z.z, z.r * 1.05, c, 0.7, a * 0.7, SH.zone); for (let i = 0; i < 1 + rate * 0.5; i++) if (emit(0.6)) fx.fire(z.x, 0.15, z.z, 1, { r: z.r * 0.85, s: 0.55, up: 2.2, life: 0.6 }); if (z.r > 2) r.light(z.x, 1.2, z.z, z.r + 5, 9 * a, 3.5 * a, 0.8 * a, 0.2); }
      else if (z.fx === 'guano') { this.ground(z.x, z.z, z.r, [0.75, 0.75, 0.7], 0.5, a * 0.55, SH.zone, { cover: 0.8 }); if (emit(0.5)) fx.add({ x: z.x + fx.R(-1, 1) * z.r * 0.7, y: 6, z: z.z + fx.R(-1, 1) * z.r * 0.7, vy: -22, life: 0.27, s0: 0.06, c: [1, 1, 1], i: 1.5, sh: SH.streak, mode: 1, stretch: 0.03 }); }
      else if (z.fx === 'tape') { this.ground(z.x, z.z, z.r, c, 0.5, a * 0.5, SH.disc, { cover: 0.6 }); for (let i = 0; i < 6; i++) { const an = i * 1.05 + z.uid, l = z.r * 0.95; r.quad(0, z.x + Math.cos(an * 2.3) * z.r * 0.25, 0.06, z.z + Math.sin(an * 1.7) * z.r * 0.25, 0.09, c[0] * 0.9, c[1] * 0.9, c[2] * 0.9, a * 0.8, Math.cos(an) * l * 0.8, 0, Math.sin(an) * l * 0.8, 0, SH.chip, 4, 0, 0, 0.7); } if (z.el === 'shock' && emit(0.3)) fx.bolt(z.x, 0.1, z.z, z.x + fx.R(-z.r, z.r) * 0.7, 0.3, z.z + fx.R(-z.r, z.r) * 0.7, c, 0.12, 0.05); }
      else {
        const smoky = z.fx === 'smoke';
        this.ground(z.x, z.z, z.r * 1.05, smoky ? [0.3, 0.3, 0.35] : c, smoky ? 0.5 : 1.1, a * 0.75, SH.zone, { cover: 0.35 });
        if (emit(smoky ? 0.9 : 0.35)) { const an = fx.R(0, TAU), d = Math.sqrt(fx.rand()) * z.r * 0.85; if (z.el === 'shock') fx.bolt(z.x, 0.2, z.z, z.x + Math.cos(an) * d, 0.4, z.z + Math.sin(an) * d, c, 0.12, 0.05); else fx.smoke(z.x + Math.cos(an) * d, smoky ? 0.8 : 0.2, z.z + Math.sin(an) * d, 1, { s: smoky ? 1.5 : 0.9, c: smoky ? [0.3, 0.3, 0.34] : c.map(v => v * 0.45), a: smoky ? 0.5 : 0.35, cover: smoky ? 0.9 : 0.5, up: 0.5, v: 0.4, life: 1.4 }); }
        if (emit(0.4)) fx.motes(z.x, 0.1, z.z, c, 1, z.r * 0.8, { up: 1.2 });
      }
      if (z.foe) this.ground(z.x, z.z, z.r, RED, 2, a * 0.8, SH.ring, { k: 0.05, y: 0.07 });
    }
    for (const t of g.traps) {
      const u = Math.min(1, t.t / 0.4), x = lerp(t.sx, t.x, u), z = lerp(t.sz, t.z, u), y = Math.sin(u * Math.PI) * 1.5, c = EL[t.sk.el];
      this.staticAt(this.prop('mine', m => { kit.M.metal(m, '#a0a4a8'); m.cyl(0, 0, 0, 0.2, 0.26, 10); kit.M.paint(m, '#c03020'); m.cyl(0, 0.06, 0, 0.205, 0.13, 10, 0.205, false); }), x, y, z, t.uid, 1.2, { noShadow: true });
      if (Math.sin(this.time * 10 + t.uid) > 0) this.sprite(x, y + 0.45, z, 0.3, c, 5);
    }
    for (const ob of g.orbs) {
      const c = ob.el === 'phys' ? [0.85, 0.9, 1] : EL[ob.el];
      for (let i = 0; i < ob.pts.length; i += 2) {
        const x = ob.pts[i], z = ob.pts[i + 1];
        if (ob.fx === 'loop') { this.sprite(x, 1.1, z, 0.55, c, 1.1); this.sprite(x, 1.1, z, 0.42, c, 1.8, 1, SH.ring, { k: 0.12 }); this.sprite(x, 1.1, z, 0.16, [1, 1, 1], 1.6); }
        else if (ob.fx === 'birds') { const m = this.foe('pigeon'), a = this.actor('ob' + i, m); this.drawActor(a, x, -0.3, z, Math.atan2(-(z - g.p.z), x - g.p.x), 1, dt, { speed: 1 }); }
        else { this.staticAt(this.prop('saw', m => { kit.M.metal(m, '#c8ccd0', 0.25); m.lathe(0, 0, 0, [[0, -0.02], [0.42, 0], [0, 0.02]], 24, { fn: a => 1 + 0.12 * (Math.round(a / TAU * 24) % 2) }); kit.M.paint(m, '#c02020'); m.cyl(0, -0.03, 0, 0.12, 0.06, 8, 0.12, 2); }), x, 1, z, this.time * 30, 1.1, { noShadow: true }); this.sprite(x, 1, z, 0.7, c, 1.2, 0.6); }
        const an = Math.atan2(z - g.p.z, x - g.p.x), rr = Math.hypot(x - g.p.x, z - g.p.z);
        for (let k = 1; k < 5; k++) { const b = an - k * 0.13; this.sprite(g.p.x + Math.cos(b) * rr, 1.05, g.p.z + Math.sin(b) * rr, 0.4 - k * 0.07, c, 1.1, 0.5 - k * 0.1); }
      }
    }
    let nl = 0;
    for (const s of g.shots) {
      if (!near(s.x, s.z)) continue;
      const c = s.foe ? (s.el === 'phys' ? [1, 0.35, 0.12] : EL[s.el]) : EL[s.el] || EL.phys;
      if (s.lob) {
        const y = s.y ?? 1;
        if (s.foe || s.fx === 'fire' || s.fx === 'flare' || s.el === 'fire') { this.sprite(s.x, y, s.z, s.foe ? 0.7 : 0.5, c, 4); this.sprite(s.x, y, s.z, 0.2, [1, 0.9, 0.7], 5); if (fx.rand() < 0.8) fx.fire(s.x, y, s.z, 1, { s: 0.3, r: 0.05, up: 0.5, life: 0.3, c }); if (nl++ < 3) r.light(s.x, y + 0.5, s.z, 6, c[0] * 6, c[1] * 6, c[2] * 6); }
        else this.sprite(s.x, y, s.z, 0.5, c, 4);
        if (!s.foe && s.fx !== 'flare') this.staticAt(this.prop('bottle', m => { m.mat(MAT.flat, '#3a6a2a', { r: 0.1, m: 0.3 }); m.lathe(0, -0.15, 0, [[0, 0], [0.07, 0], [0.07, 0.18], [0.025, 0.25], [0.025, 0.32]], 8); }), s.x, y, s.z, s.uid, 1.5, { noShadow: true }, s.t * 18);
        continue;
      }
      const sp = s.sp || 20, dx = s.vx / sp, dz = s.vz / sp, y = 1.25;
      const tail = (len, w, k = 3, col = c) => r.quad(1, s.x - dx * len * 0.5, y, s.z - dz * len * 0.5, w, col[0] * k, col[1] * k, col[2] * k, 1, dx * len * 0.6, 0, dz * len * 0.6, 0, SH.streak, 1, 0, 0);
      if (s.foe) {
        const big = s.fx === 'orb' ? 1.5 : 1;
        if (big > 1) { this.sprite(s.x, y, s.z, 0.5, [0.12, 0.02, 0], 1, 0.7, SH.blob, { cover: 1 }); this.sprite(s.x, y, s.z, 0.8, c, 1.7); this.sprite(s.x, y, s.z, 0.36, c, 2.4, 1, SH.glow, { cover: 0.5 }); this.sprite(s.x, y, s.z, 0.2, [1, 0.95, 0.9], 3); }
        else { this.sprite(s.x, y, s.z, 0.55 * (s.r / 0.3) ** 0.5, c, 3.2); this.sprite(s.x, y, s.z, 0.2, [1, 0.95, 0.9], 4.5); }
        this.sprite(s.x, y, s.z, 0.42 * big, [0.3, 0, 0], 1, 0.5, SH.ring, { k: 0.2 });
        tail(s.fx === 'bullet' || s.fx === 'laser' ? 1.6 : 1.0, 0.16 * big, big > 1 ? 2 : 3);
        if (s.fx === 'clamp') this.sprite(s.x, y, s.z, 0.3, [1, 0.8, 0.1], 3, 1, SH.chip, { rot: this.time * 15 });
        continue;
      }
      switch (s.fx) {
        case 'geese': {
          const m = this.foe('goose'), f = Math.atan2(dx, dz);
          for (let i = -2; i <= 2; i++) { const a = this.actor(`g${s.uid}:${i}`, m), b = Math.abs(i) * 0.9, o2 = i * s.r * 0.45; this.drawActor(a, s.x - dx * b + dz * o2, 0, s.z - dz * b - dx * o2, f, 1, dt, { speed: 1 }); }
          if (fx.rand() < 0.5) fx.debris(s.x, 1, s.z, [0.8, 0.78, 0.7], 1, 2, { g: 2, drag: 2, s: 0.06, flutter: 1 });
          break;
        }
        case 'wave': this.ground(s.x - dx * 1.5, s.z - dz * 1.5, 2.4, c, 2.2, 1, SH.slash, { rot: -Math.atan2(dx, dz), seed: 0.9, k: 0.62, y: 0.3, layer: 1 }); fx.debris(s.x, 0.1, s.z, [0.3, 0.27, 0.24], 2, 3, { s: 0.09 }); fx.smoke(s.x, 0.2, s.z, 1, { s: 0.7, c: [0.3, 0.27, 0.24], a: 0.35, life: 0.6 }); break;
        case 'disc': this.staticAt(this.prop('disc', m => { kit.M.metal(m, '#d0d4d8', 0.2); m.lathe(0, 0, 0, [[0, -0.03], [0.3, 0], [0.25, 0.05], [0, 0.08]], 14); }), s.x, y, s.z, this.time * 25, s.r / 0.6 * 1.2, { noShadow: true }); tail(1.5, 0.25, 1.5); this.sprite(s.x, y, s.z, 0.6 * s.r / 0.6, c, 1.5); break;
        case 'note': case 'solo': this.ground(s.x - dx * 0.6, s.z - dz * 0.6, 1.1, c, 3.5, 1, SH.slash, { rot: -Math.atan2(dx, dz), seed: 1.1, k: 0.62, y, layer: 1 }); this.ground(s.x - dx * 1.1, s.z - dz * 1.1, 0.9, c, 2, 0.6, SH.slash, { rot: -Math.atan2(dx, dz), seed: 1.0, k: 0.62, y, layer: 1 }); this.sprite(s.x, y, s.z, 0.6, c, 1.5); break;
        case 'paper': r.quad(1, s.x, y, s.z, 0.2, 1.6, 1.6, 1.5, 1, 0, 0, 0, this.time * 20 + s.uid, SH.chip, 2, 0, 0, 0.6); tail(1.2, 0.1, 1.5, s.el === 'phys' ? [0.5, 1, 0.9] : c); break;
        case 'coin': this.sprite(s.x, y, s.z, 0.25, [1, 0.75, 0.2], 5, 1, SH.star, { rot: this.time * 10 }); tail(0.8, 0.08, 2, [1, 0.7, 0.2]); break;
        default: { const hot = s.el === 'phys' ? [1, 0.8, 0.5] : c; tail(s.fx === 'nail' || s.fx === 'fan' ? 1.3 : 1.0, 0.09, 4, hot); this.sprite(s.x, y, s.z, 0.28, hot, 3); }
      }
    }
  }

  drawProps(g, near) {
    const st = g.lv.stratum, t = this.time;
    for (const c of g.chests) if (near(c.x, c.z)) {
      this.staticAt(this.prop(`chest${c.tier}${c.open}`, (m, R) => PROPS.chest(m, R, c.tier, c.open)), c.x, 0, c.z, c.rot);
      if (!c.open) { const col = [[1, 0.8, 0.5], [0.4, 0.7, 1], [1, 0.7, 0.25]][c.tier]; this.ground(c.x, c.z, 1.3 + c.tier * 0.3, col, 0.8, 0.35 + 0.15 * Math.sin(t * 3 + c.i), SH.glow); if (this.fx.rand() < 0.03) this.fx.add({ x: c.x + this.fx.R(-0.5, 0.5), y: this.fx.R(0.4, 1.2), z: c.z + this.fx.R(-0.5, 0.5), s0: 0.25, s1: 0, life: 0.5, c: col, i: 4, sh: SH.star }); }
    }
    for (const b of g.barrels) if (b.hp > 0 && near(b.x, b.z)) this.staticAt(this.prop('bar' + st, (m, R) => PROPS.xbarrel(m, R, st)), b.x, 0, b.z, b.i);
    for (const s of g.shrines) if (near(s.x, s.z)) {
      const S = SHRINES[s.kind], col = lin(S.color);
      this.staticAt(this.prop(`shr${s.kind}${s.used}`, (m, R) => PROPS.shrine(m, R, s.kind, S.color, s.used)), s.x, 0, s.z, this.yaw);
      if (!s.used) { this.r.light(s.x + 0.8, 2.2, s.z + 0.8, 7, col[0] * 6, col[1] * 6, col[2] * 6, 0.3); this.ground(s.x, s.z, 1.8, col, 1.5, 0.6, SH.sigil); }
    }
    for (const n of g.notes) if (near(n.x, n.z)) { this.staticAt(this.prop('note', m => PROPS.note(m)), n.x, 0, n.z, this.yaw, 1.2, n.read ? { tint: [0.6, 0.6, 0.6, 0] } : undefined); if (!n.read) this.sprite(n.x, 1.9 + Math.sin(t * 3) * 0.1, n.z, 0.35, [1, 0.9, 0.6], 3, 1, SH.star, { rot: t }); }
    const e = g.lv.exit;
    if (near(e.x, e.z, 4)) {
      this.staticAt(this.prop('lift' + g.open, (m, R) => PROPS.lift(m, R, g.open)), e.x, 0, e.z, 0);
      const col = g.open ? [0.25, 1, 0.55] : [1, 0.15, 0.1];
      this.r.light(e.x, 2.5, e.z, 9, col[0] * 8, col[1] * 8, col[2] * 8, 0.5);
      if (g.open) { this.sprite(e.x, 0, e.z, 1.7, col, 1.6, 0.8, SH.shaft, { mode: 3, h: 7 }); this.ground(e.x, e.z, 2.2, col, 2, 0.8, SH.sigil, { y: 0.2 }); if (this.fx.rand() < 0.3) this.fx.motes(e.x, 0.2, e.z, col, 1, 1.5, { up: 3 }); }
    }
  }

  drawDrops(g, near) {
    let n = 0;
    for (const d of g.drops) {
      if (!near(d.x, d.z) || ++n > 90) continue;
      const u = Math.min(1, d.t / 0.45), y = (d.fly ? 0.4 + d.ft * 0.8 : 0.15 + Math.sin(u * Math.PI) * 1.4), bob = Math.sin(this.time * 3 + d.uid) * 0.06;
      if (d.k === 'scrip') { this.staticAt(this.prop('coin', m => { m.mat(MAT.metal, '#f0c050', { m: 1, r: 0.3, e: 0.25 }); for (let i = 0; i < 4; i++) m.cyl((i % 2) * 0.12 - 0.06, i * 0.035, (i >> 1) * 0.1 - 0.05, 0.11, 0.035, 8); }), d.x, y - 0.12, d.z, d.uid, 1.3, { noShadow: true, noRefl: true }); if ((this.time * 2 + d.uid * 0.37) % 1 < 0.1) this.sprite(d.x, y + 0.1, d.z, 0.25, [1, 0.8, 0.4], 3, 1, SH.star); }
      else if (d.k === 'item') {
        const rr = d.code[2], c = RCOL[rr], it = item(d.code);
        const kind = it.slot === 'weapon' ? 'w' : ['trinket', 'charm'].includes(it.slot) ? 't' : 'a';
        this.staticAt(this.prop('drop' + kind, m => { if (kind === 'w') { m.push().at(0, 0.08, 0, 0, 0, Math.PI / 2); m.at(0, -0.4, 0); kit.WEAPONS[3](m); m.pop(); } else if (kind === 't') { kit.M.metal(m, kit.GOLD, 0.25); m.torus(0, 0.1, 0, 0.14, 0.04, 12, 6); } else { kit.M.leather(m, '#6a5040'); m.rbox(0, 0.15, 0, 0.5, 0.28, 0.4, 0.08); kit.M.metal(m, '#aaaaaa'); m.box(0, 0.15, 0, 0.52, 0.05, 0.42); } }), d.x, y - 0.1 + (rr >= 3 ? 0.25 + bob : 0), d.z, rr >= 3 ? this.time * 1.5 : d.uid, 1.2, { noShadow: true, flash: rr ? [c[0], c[1], c[2], 0.25] : null });
        this.ground(d.x, d.z, 0.7 + rr * 0.15, c, 1.5, 0.5, SH.glow);
        if (rr >= 1 && !d.fly) { const h = [0, 1.6, 2.6, 4.5, 8, 7][rr]; this.sprite(d.x, 0, d.z, 0.16 + rr * 0.07, c, 2 + rr * 0.5, 0.9, SH.shaft, { mode: 3, h, seed: d.uid * 0.1 }); if (rr >= 3) { this.sprite(d.x, 0, d.z, 0.1, [1, 1, 1], 2.5, 0.8, SH.shaft, { mode: 3, h: h * 0.8 }); this.ground(d.x, d.z, 0.9, c, 2, 0.8, SH.ring, { k: 0.1 }); if (rr >= 4) this.r.light(d.x, 1.2, d.z, 6, c[0] * 6, c[1] * 6, c[2] * 6, 0.4); if (this.fx.rand() < 0.15) this.fx.motes(d.x, 0, d.z, c, 1, 0.4, { up: 2.5 }); } }
      } else if (d.k === 'orb') { this.sprite(d.x, y + 0.35 + bob, d.z, 0.5, [1, 0.1, 0.1], 3); this.sprite(d.x, y + 0.35 + bob, d.z, 0.18, [1, 0.7, 0.6], 4); }
      else if (d.k === 'gem') { const c = lin(gemInfo(d.id).color); this.sprite(d.x, y + 0.25 + bob, d.z, 0.22, c, 4, 1, SH.chip, { rot: this.time * 3 }); this.sprite(d.x, y + 0.25 + bob, d.z, 0.6, c, 1.5); }
      else if (d.k === 'cache') { this.sprite(d.x, 0, d.z, 0.5, [1, 0.8, 0.3], 3, 1, SH.shaft, { mode: 3, h: 6 }); this.ground(d.x, d.z, 1.5, [1, 0.8, 0.3], 2, 1, SH.sigil); }
      else { const c = d.k === 'gilt' ? [1, 0.6, 0.15] : [0.6, 0.65, 0.7]; this.sprite(d.x, y + 0.15, d.z, d.k === 'gilt' ? 0.2 : 0.13, c, d.k === 'gilt' ? 4 : 1.2, 1, SH.chip, { rot: 0.785, cover: 0.5 }); if (d.k === 'gilt') this.sprite(d.x, y + 0.15, d.z, 0.6, c, 1.5); }
    }
  }

  drawWorldFx(g, dt, near, cx, cz) {
    const fx = this.fx, w = this.world, t = this.time, r = this.r;
    for (const f of w.fixtures) {
      if (!near(f.x, f.z)) continue;
      let k = 1;
      if (f.flick && this.comfort.flash > 0.3) { const q = Math.sin(t * 13 + f.x) * Math.sin(t * 7.3 + f.z) + Math.sin(t * 31 + f.x * 3) * 0.5; k = q > 0.7 ? 0.15 : 1; if (k < 1 && fx.rand() < 0.05) fx.sparks(f.x, f.y, f.z, [1, 0.7, 0.4], 5, 3); }
      this.sprite(f.x + f.nx * 0.2, f.y, f.z + f.nz * 0.2, 1.5, f.c, 0.5, k);
      if (f.flick) r.light(f.x + f.nx, f.y, f.z + f.nz, 9, f.c[0] * 8 * k, f.c[1] * 8 * k, f.c[2] * 8 * k, 0.1);
    }
    for (const e of w.emitters) {
      if (!near(e.x, e.z)) continue;
      if (e.k === 'fire') {
        const fl = 0.8 + 0.2 * Math.sin(t * 11 + e.x) * Math.sin(t * 7.1 + e.z);
        for (let i = 0; i < 3; i++) this.sprite(e.x + (i - 1) * 0.12, e.y + 0.35 + (i === 1 ? 0.15 : 0), e.z + (i % 2) * 0.1, 0.42 + (i === 1 ? 0.15 : 0), EL.fire, 2.2, 1, SH.flame, { seed: i * 0.37 + e.x, cover: 0.2 });
        this.sprite(e.x, e.y + 0.4, e.z, 1.8, EL.fire, 0.5, fl);
        r.light(e.x, e.y + 1, e.z, 10, 12 * fl, 5 * fl, 1.4 * fl, 0.6);
        if (fx.rand() < dt * 8) fx.add({ x: e.x, y: e.y + 0.4, z: e.z, vx: fx.R(-0.5, 0.5), vy: fx.R(1.5, 3), vz: fx.R(-0.5, 0.5), life: fx.R(1, 2.2), s0: 0.04, s1: 0.01, c: [1, 0.5, 0.15], i: 8, flutter: 1 });
        if (fx.rand() < dt * 3) fx.smoke(e.x, e.y + 1, e.z, 1, { s: 0.7, up: 1.4, v: 0.3, life: 2.5, c: [0.05, 0.05, 0.05], a: 0.35, drag: 0.3 });
      } else if (e.k === 'steam' || e.k === 'mist') { if (fx.rand() < dt * 2.5) fx.smoke(e.x, e.y, e.z, 1, { r: 1, s: 1.1, up: e.k === 'mist' ? 0.1 : 0.7, v: 0.5, life: 3, c: [0.35, 0.45, 0.48], a: 0.13, drag: 0.2 }); }
      else if (e.k === 'shaft' && this.level !== 'low') {
        r.quad(1, e.x - 1.2, 4.5, e.z - 0.8, 2.6, e.c[0] * 0.16, e.c[1] * 0.16, e.c[2] * 0.16, 1, -1.4, 5, -1, 0, SH.shaft, 1, e.x * 0.1, 1);
        r.quad(1, e.x - 0.2, 4.5, e.z - 1.4, 1.2, e.c[0] * 0.12, e.c[1] * 0.12, e.c[2] * 0.12, 1, -1.4, 5, -1, 0, SH.shaft, 1, e.z * 0.1, 1);
      }
    }
    // drifting dust and low haze
    if (fx.rand() < dt * 14 * fx.k) { const x = cx + fx.R(-14, 14), z = cz + fx.R(-14, 14); if (!solidAt(g.lv, x, z)) fx.add({ x, y: fx.R(0.3, 4), z, vx: fx.R(-0.2, 0.3), vy: fx.R(-0.05, 0.15), vz: fx.R(-0.2, 0.2), life: 5, s0: 0.035, s1: 0.035, c: [1, 0.9, 0.75], i: 1.5, a: 0.7, fin: 0.3 }); }
    if (this.level !== 'low') for (const room of g.lv.rooms) { const x = room.cx * 2, z = room.cz * 2; if ((room.i + g.seed) % 2 || !near(x, z, 6)) continue; const c = this.mistC; r.quad(1, x, 0.7, z, Math.min(room.w, room.h) * 1.05, c[0], c[1], c[2], 0.5, 0, 0, 0, room.i, SH.mist, 2, 0, 0); }
  }
}
