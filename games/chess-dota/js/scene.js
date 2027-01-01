// Draws a match view: pieces, projectiles, telegraphs, effects and the camera.
import * as THREE from 'three';
import { Gfx, Batch, U } from './gfx.js';
import { buildWorld, groundAt } from './world.js';
import { model, HEIGHT } from './models.js';
import { Fx, D, SP, rgb } from './fx.js';
import { F, clamp, damp, lerp, easeBack, wrap } from './tuning.js';
import { HEROES, UNITS, U as UT, RUNES, ITEMS } from '../core/data.js';
import { MAP, W, H, CZ, rng } from '../core/map.js';
import { K, S, Z } from '../core/sim.js';
import { R } from '../core/rules.js';
import { ORTHO, DIAG, ALL8 } from '../core/chess.js';

export const PALETTES = {
  standard: { ally: '#4db8ff', foe: '#ff4d5e', self: '#7dffa0', neutral: '#f0c060' },
  contrast: { ally: '#ffd23f', foe: '#c77dff', self: '#ffffff', neutral: '#9ad0c0' },
};
const TEAM_GLOW = [rgb('#58c4ff'), rgb('#ff4a64'), rgb('#ffb84a')];
const HERO_COL = HEROES.map(h => rgb(h.color));
const WHITE = [1, 1, 1], GOLD = rgb('#ffc94a'), DUST = [0.45, 0.4, 0.34], SMOKE = [0.12, 0.11, 0.12], HEAL = rgb('#6dffa0'), BLACK = [0, 0, 0];
const BODY = [[0.85, 0.78, 0.62], [0.12, 0.1, 0.16], [0.4, 0.38, 0.34]];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YZX'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
const shapeDirs = s => (s === Z.cross ? ORTHO : s === Z.x ? DIAG : ALL8);

export class Scene {
  constructor(canvas, quality, preserve = false) {
    this.gfx = new Gfx(canvas, quality, preserve);
    this.world = buildWorld(this.gfx);
    this.rand = rng(99);
    this.fx = new Fx(this.gfx, () => this.rand());
    this.batches = new Map();
    this.ents = new Map(); this.corpses = []; this.shots = new Map(); this.props = []; this.texts = [];
    this.cam = { x: W / 2, z: H / 2, dist: F.camDist, tdist: F.camDist, yaw: 0, pitch: F.camPitchDeg * Math.PI / 180, free: null, lx: 0, lz: 0 };
    this.trauma = 0; this.shakeK = 0.7; this.flashK = 0.8; this.time = 0; this.me = -1; this.team = 0;
    this.view = null; this.since = 0; this.gap = 0.05; this.stop = 0;
    this.onSound = null;
    this.setPalette('standard');
    // fog of war
    this.fogW = W; this.fogH = H; this.fog = new Uint8Array(W * H * 4).fill(255); this.vis = new Float32Array(W * H).fill(1); this.visT = new Float32Array(W * H);
    this.fogTex = new THREE.DataTexture(this.fog, W, H, THREE.RGBAFormat); this.fogTex.magFilter = this.fogTex.minFilter = THREE.LinearFilter; this.fogTex.needsUpdate = true;
    U.uFog.value = this.fogTex; this.fogOn = false; this.fogT = 0;
    this.ui = {};
  }
  setPalette(n) { const p = this.pal = PALETTES[n] || PALETTES.standard; this.pc = { ally: rgb(p.ally), foe: rgb(p.foe), self: rgb(p.self), neutral: rgb(p.neutral) }; }
  side(team) { return team === 2 ? 'neutral' : team === this.team ? 'ally' : 'foe'; }
  resize(w, h) { this.gfx.resize(w, h); }

  reset(view, me = -1) {
    this.view = view; this.me = me; this.team = me >= 0 ? view.heroes[me].team : 0;
    this.ents.clear(); this.corpses = []; this.shots.clear(); this.texts = []; this.props = [];
    this.fx.clear(); this.trauma = 0; this.stop = 0; this.since = 0; this.ui = {};
    this.cam.yaw = this.team === 1 ? Math.PI : 0; this.cam.free = null; this.cam.lx = this.cam.lz = 0;
    this.primed = false; this.sync(view);
    this.primed = true;
    this.vis.fill(1); this.fogT = 0;
  }
  batch(key, team) {
    const id = key + team; let b = this.batches.get(id);
    if (!b) { b = new Batch(this.gfx, model(key, team > 1 ? 0 : team, this.gfx.q.detail), key === 'footman' ? 24 : 4); this.batches.set(id, b); }
    return b;
  }

  // ------------------------------------------------------------ syncing
  ent(o) {
    let e = this.ents.get(o.id);
    const key = o.k === K.hero ? HEROES[o.type].key : UNITS[o.type].key;
    if (e && e.key !== key) { this.ents.delete(o.id); e = null; }
    if (!e) {
      const scale = o.k === K.hero ? F.heroScale : o.k === K.king ? F.kingScale : o.k === K.tower ? F.towerScale * (o.tier ? 1.1 : 1) : o.type === UT.boss ? F.bossScale : F.creepScale * (o.elite ? 1.25 : 1);
      e = { id: o.id, o, key, k: o.k, team: o.team, x: o.x, z: o.z, y: 0, face: o.face ?? (o.team ? Math.PI / 2 : -Math.PI / 2), scale, h: HEIGHT[key] * scale,
        ph: this.rand() * 6, mv: 0, at: 0, atk: -1, cast: 0, flash: 0, sq: 0, sqv: 0, lean: 0, kx: 0, kz: 0, lx: 0, lz: 0, seed: this.rand(),
        swings: o.swings, castN: o.castN, born: this.primed && o.k < K.tower ? 0 : 1, hp: o.hp / o.max, lag: o.hp / o.max, lagT: 0, dead: o.dead, air: 0, seen: true, hold: 0, alpha: 1 };
      if (o.k === K.tower) e.face = 0;
      this.ents.set(o.id, e);
    }
    e.o = o;
    return e;
  }
  sync(view) {
    this.view = view;
    if (view.gap > 0) { this.gap = clamp(view.gap, 0.03, 0.3); this.since = 0; }
    const stamp = this.stamp = (this.stamp || 0) + 1;
    const each = o => {
      const e = this.ent(o); e.stamp = stamp;
      if (view.gap > 0 || e.fx === undefined) {
        if (e.fx === undefined || Math.hypot(o.x - e.x, o.z - e.z) > 5 || (e.dead && !o.dead)) { e.x = e.fx = o.x; e.z = e.fz = o.z; }
        else { e.fx = e.x; e.fz = e.z; }
      }
      if (o.swings !== e.swings) { e.swings = o.swings; if (this.primed) this.onSwing(e); }
      if (o.k === K.hero && o.castN !== e.castN) { e.castN = o.castN; if (this.primed) e.cast = 1; }
      if (o.dead && !e.dead && this.primed) this.onDeath(e);
      if (!o.dead && e.dead) { e.born = 0; e.lag = e.hp = 1; }
      e.dead = o.dead;
      const f = clamp(o.hp / o.max, 0, 1);
      if (f < e.hp - 0.001) { e.lagT = F.barLagDelaySec; if (o.k !== K.hero && this.primed) { e.flash = Math.max(e.flash, o.k >= K.tower ? 0.15 : 0.6); } }
      if (f > e.lag) e.lag = f;
      e.hp = f;
    };
    view.towers.forEach(each); view.kings.forEach(each); view.heroes.forEach(each); view.creeps.forEach(each);
    for (const [id, e] of this.ents) if (e.stamp !== stamp) { this.ents.delete(id); if (this.primed && e.seen) this.onDeath(e); }
    for (const s of view.shots.values()) {
      let p = this.shots.get(s.id);
      if (!p) {
        const src = s.kind >= 10 && s.kind < 30 ? s.kind - 10 : -1;
        const y = src === UT.tower ? 4.1 * F.towerScale : src === UT.king ? 3.2 : src === UT.siege ? 1.1 : s.kind < 5 ? 1.3 : 0.8;
        p = { ...s, y, y0: y, t: 0, sx: s.x, sz: s.z, d0: 1 };
        const t = s.tgt && this.ents.get(s.tgt); if (t) p.d0 = Math.max(0.5, Math.hypot(t.x - s.x, t.z - s.z));
        this.shots.set(s.id, p);
        if (src === UT.tower || src === UT.king) this.sound('towershot', s.x, s.z, 0.5);
      } else if (!s.tgt) { p.x = lerp(p.x, s.x, 0.5); p.z = lerp(p.z, s.z, 0.5); p.left = s.left; }
      p.live = stamp;
    }
    for (const [id, p] of this.shots) if (p.live !== stamp) { p.gone = true; if (!p.tgt) this.endShot(p); }
  }
  endShot(p) {
    this.shots.delete(p.id);
    if (!this.visible(p.x, p.z)) return;
    const c = this.shotCol(p);
    if (p.kind === 10 + UT.tower || p.kind === 10 + UT.king) { this.fx.burst(p.x, p.y, p.z, c, 10, 4); this.fx.flash(p.x, p.y, p.z, c, 1.2); this.fx.ring(p.x, p.z, 0.2, 1.1, c, 0.3); }
    else if (p.kind === 10 + UT.siege) { this.fx.burst(p.x, 0.4, p.z, c, 10, 4); this.fx.smoke(p.x, 0.3, p.z, DUST, 3, 0.8); this.sound('thud', p.x, p.z, 0.4); }
    else if (p.kind >= 30 || p.kind < 5) this.fx.burst(p.x, p.y, p.z, c, p.kind >= 30 ? 10 : 4, 3.5, { life: 0.3 });
  }
  shotCol(p) { return p.kind === 30 ? HERO_COL[0] : p.kind === 31 ? HERO_COL[1] : p.kind === 32 ? HERO_COL[3] : p.kind < 5 ? HERO_COL[p.kind] : TEAM_GLOW[p.team] || GOLD; }

  onSwing(e) {
    e.atk = 0;
    const t = this.ents.get(e.o.target);
    if (t) { const d = Math.hypot(t.x - e.x, t.z - e.z) || 1; e.dx = (t.x - e.x) / d; e.dz = (t.z - e.z) / d; if (e.k !== K.tower) e.face = Math.atan2(e.dz, e.dx); }
    if (e.k === K.hero) {
      const melee = HEROES[e.o.type].melee;
      if (melee) { e.lunge = 1; this.sound(e.key === 'rook' ? 'smash' : 'slash', e.x, e.z, e.o.slot === this.me ? 0.8 : 0.45); if (t && this.visible(e.x, e.z)) this.slash(e, t); }
      else { e.lunge = -0.6; this.sound('bolt', e.x, e.z, e.o.slot === this.me ? 0.6 : 0.3); }
    } else if (e.k === K.neutral && e.o.type === UT.boss) { this.sound('smash', e.x, e.z, 1); this.quake(e.x, e.z, 0.2); }
    else if (e.k < K.tower && !UNITS[e.o.type].shot) { e.lunge = 0.7; if (this.rand() < 0.25) this.sound('clack', e.x, e.z, 0.25); }
  }
  slash(e, t) {
    const c = HERO_COL[e.o.type], a = Math.atan2(t.z - e.z, t.x - e.x), r = Math.min(1.6, Math.hypot(t.x - e.x, t.z - e.z));
    const n = this.fx.n(7);
    for (let i = 0; i < n; i++) { const u = i / (n - 1 || 1) - 0.5, an = a + u * 1.8; this.fx.p(e.x + Math.cos(an) * r, 0.9 + u * 0.5, e.z + Math.sin(an) * r, -Math.sin(an) * 3, 0, Math.cos(an) * 3, 0.16, 0.22 * (1 - Math.abs(u)), 0.05, c, { delay: (u + 0.5) * 0.06 + 0.08, k: 2.2 }); }
  }
  onDeath(e) {
    const c = { ...e, t: 0, dir: this.rand() < 0.5 ? 1 : -1, fallA: e.face + Math.PI + (this.rand() - 0.5) };
    if (e.k === K.tower) {
      this.fx.burst(e.x, 2, e.z, TEAM_GLOW[e.team], 50, 9, { life: 1, size: 0.2 });
      this.fx.burst(e.x, 1.5, e.z, BODY[e.team], 30, 7, { cell: SP.shard, size: 0.3, end: 0.2, life: 1.4, alpha: true, grav: 14 });
      this.fx.smoke(e.x, 0.5, e.z, DUST, 16, 2.2, { speed: 4, life: 2 });
      this.fx.pillar(e.x, e.z, 1.4, 14, TEAM_GLOW[e.team], 1.2); this.fx.ring(e.x, e.z, 0.5, 7, TEAM_GLOW[e.team], 0.8, { wall: 1.5 });
      this.fx.light(e.x, 3, e.z, TEAM_GLOW[e.team], 12, 1.2, 4); this.fx.flash(e.x, 3, e.z, TEAM_GLOW[e.team], 5, 0.5);
      this.quake(e.x, e.z, F.traumaTower, 30);
      c.life = 1.4;
    } else if (e.k === K.king) {
      c.life = 99; c.king = true;
      const col = TEAM_GLOW[e.team];
      this.fx.burst(e.x, 2.5, e.z, GOLD, 90, 12, { life: 1.6, size: 0.25 });
      this.fx.burst(e.x, 2, e.z, col, 60, 9, { life: 1.4, size: 0.2, cell: SP.star });
      this.fx.pillar(e.x, e.z, 2.2, 30, GOLD, 3, { k: 2 });
      for (let i = 0; i < 4; i++) this.fx.ring(e.x, e.z, 0.5, 10 + i * 4, i % 2 ? col : GOLD, 1.2, { delay: i * 0.25, wall: 2 });
      this.fx.light(e.x, 4, e.z, GOLD, 20, 3, 5); this.fx.flash(e.x, 3, e.z, GOLD, 8, 0.8);
      this.trauma = F.traumaMate;
    } else {
      c.life = e.k === K.hero ? 2.6 : F.corpseSec;
      if (!this.visible(e.x, e.z)) return;
      const big = e.k === K.hero || e.o.type === UT.boss;
      if (F.on.debris) this.fx.burst(e.x, e.h * 0.5, e.z, BODY[e.team] || BODY[2], big ? 22 : 6, big ? 6 : 3.5, { cell: SP.shard, size: big ? 0.2 : 0.12, end: 0.08, life: big ? 1.1 : 0.7, alpha: true, grav: 14 });
      this.fx.burst(e.x, e.h * 0.5, e.z, TEAM_GLOW[e.team], big ? 30 : 5, big ? 6 : 3, { life: big ? 0.8 : 0.4 });
      if (big) {
        this.fx.pillar(e.x, e.z, 0.9, 8, TEAM_GLOW[e.team], 0.9); this.fx.ring(e.x, e.z, 0.3, 3.5, TEAM_GLOW[e.team], 0.6, { wall: 0.8 });
        this.fx.flash(e.x, 1, e.z, TEAM_GLOW[e.team], 3, 0.35); this.fx.light(e.x, 2, e.z, TEAM_GLOW[e.team], 8, 0.7, 3);
        this.quake(e.x, e.z, F.traumaKill);
      } else this.sound('crumble', e.x, e.z, 0.3);
    }
    if (this.corpses.length < 60 || c.k >= K.tower) this.corpses.push(c);
  }

  // ------------------------------------------------------------ helpers
  sound(n, x, z, v = 1, o) { if (this.onSound) this.onSound(n, x, z, v, o); }
  quake(x, z, a, range = 16) {
    if (!F.on.shake) return;
    const d = Math.hypot(x - this.cam.x, z - this.cam.z), k = clamp(1 - d / range, 0, 1);
    this.trauma = Math.min(1, this.trauma + a * k);
  }
  hitStop(ms) { if (F.on.hitStop) this.stop = Math.max(this.stop, ms / 1000); }
  text(x, y, z, s, col = '#fff', size = 1, kind = '') {
    if (!F.on.numbers && kind === 'dmg') return;
    if (this.texts.length > 50) this.texts.shift();
    this.texts.push({ x: x + (this.rand() - 0.5) * 0.6, y, z, s: String(s), col, size, t: 0, kind, life: kind === 'call' ? 1.5 : kind === 'time' ? 1.3 : F.numberSec });
  }
  visible(x, z) {
    if (!this.fogOn) return true;
    const i = clamp(x | 0, 0, W - 1), j = clamp(z | 0, 0, H - 1);
    return this.visT[j * W + i] > 0;
  }
  isSeen(e) { return e.team === this.team || e.k >= K.tower || (!(e.o.st & S.hidden) && this.visible(e.x, e.z)); }

  updateFog(dt) {
    U.uFogOn.value = this.fogOn ? 0.75 : 0;
    if (!this.fogOn || !this.view) return;
    this.fogT -= dt;
    if (this.fogT <= 0) {
      this.fogT = 0.2; const T = this.visT; T.fill(0);
      const stampC = (x, z, r) => {
        const r2 = r * r;
        for (let j = Math.max(0, (z - r) | 0); j <= Math.min(H - 1, (z + r) | 0); j++) for (let i = Math.max(0, (x - r) | 0); i <= Math.min(W - 1, (x + r) | 0); i++) {
          const dx = i + 0.5 - x, dz = j + 0.5 - z; if (dx * dx + dz * dz < r2) T[j * W + i] = 1;
        }
      };
      const v = this.view;
      for (const h of v.heroes) if (h.team === this.team && !h.dead) stampC(h.x, h.z, 10);
      for (const c of v.creeps.values()) if (c.team === this.team) stampC(c.x, c.z, 6);
      for (const t of v.towers) if (t.team === this.team && !t.dead) stampC(t.x, t.z, 8);
      const k = MAP.courts[this.team]; stampC(k.x, k.z, 13);
    }
    const a = damp(6, dt);
    for (let i = 0; i < W * H; i++) { this.vis[i] += (this.visT[i] - this.vis[i]) * a; this.fog[i * 4] = this.vis[i] * 255; }
    this.fogTex.needsUpdate = true;
  }

  // ------------------------------------------------------------ events
  event(ev) {
    let [type, a, b, c, d, e5, f6] = ev; const fx = this.fx, E = id => this.ents.get(id);
    const mine = e => e && e.k === K.hero && e.o.slot === this.me;
    switch (type) {
      case 'hit': {
        [b, c] = [c, b]; // wire order is target, amount, source
        const t = E(a), s = E(b); if (!t || !t.seen) return;
        const crit = d & 1, spell = d & 2;
        t.flash = t.k >= K.tower ? 0.2 : Math.min(1.2, crit ? 1.1 : 0.7);
        if (s && F.on.recoil && t.k < K.tower) { const l = Math.hypot(t.x - s.x, t.z - s.z) || 1, k = F.knockDist * (crit ? 2 : 1); t.kx = (t.x - s.x) / l * k; t.kz = (t.z - s.z) / l * k; }
        if (F.on.squash) t.sqv -= crit ? 5 : 2.5;
        const involved = mine(s) || mine(t);
        if (b > 0 && (involved || (this.me < 0 && t.k === K.hero && this.ui.numbers))) {
          const col = mine(t) ? '#ff6b6b' : crit ? '#ffd24a' : spell ? '#9fd8ff' : '#ffffff';
          // merge rapid ticks on the same target
          const last = t.lastText;
          if (last && last.t < 0.25 && !crit && last.kind === 'dmg' && c < 80) { last.v += c; last.s = String(last.v); }
          else { this.text(t.x + 0.5, t.h * 0.75, t.z, crit ? c + '!' : c, d & 4 && !crit && !mine(t) ? '#ffb36b' : col, (crit ? 1.45 : 1) * clamp(0.8 + c / 300, 0.85, 1.5), 'dmg'); t.lastText = this.texts[this.texts.length - 1]; if (t.lastText) t.lastText.v = c; }
        }
        if (involved) {
          const col = s && s.k === K.hero ? HERO_COL[s.o.type] : WHITE;
          fx.burst(t.x, t.h * 0.55, t.z, col, crit ? 12 : 5, crit ? 6 : 4, { life: 0.3, dir: s ? Math.atan2(t.z - s.z, t.x - s.x) : undefined });
          if (crit) { fx.p(t.x, t.h * 0.6, t.z, 0, 0, 0, 0.18, 0.9, 1.3, GOLD, { cell: SP.star }); this.hitStop(F.hitStopMs); this.quake(t.x, t.z, F.traumaHit * 1.5); }
          if (mine(t) && c > t.o.max * 0.08) this.quake(t.x, t.z, F.traumaHit * 2);
          this.sound(mine(t) ? 'hurt' : crit ? 'crit' : 'hit', t.x, t.z, mine(t) ? 0.5 : 0.55);
        } else if (t.k === K.hero && crit) fx.burst(t.x, t.h * 0.55, t.z, GOLD, 6, 4, { life: 0.3 });
        return;
      }
      case 'heal': { const t = E(a); if (!t || !t.seen) return; fx.rise(t.x, 0.2, t.z, 0.6, HEAL, 8); if (mine(t) || b > 150) this.text(t.x, t.h, t.z, '+' + b, '#7dffa0', 0.95, 'heal'); return; }
      case 'gold': { if (a !== this.me) return; this.text(c, 1.4, d, '+' + b, '#ffd34d', b > 100 ? 1.4 : 1.05, 'gold'); fx.burst(c, 0.8, d, GOLD, b > 100 ? 16 : 6, 3, { cell: SP.spark, up: 1.5, size: 0.1, life: 0.6 }); return; }
      case 'gambit': {
        const e = E(a); if (!e) return; const col = HERO_COL[e.o.type];
        e.dashCol = col; e.sqv += 6;
        if (!e.seen && !this.visible(d, e5)) return;
        this.sound(f6 ? 'leap' : 'slide', b, c, mine(e) ? 1 : 0.6);
        fx.tile(Math.floor(b), Math.floor(c), col, 0.6); fx.tile(Math.floor(d), Math.floor(e5), col, 0.7, { delay: 0.1 });
        if (f6) {
          // trace the L on the floor
          const i0 = Math.floor(b), j0 = Math.floor(c), i1 = Math.floor(d), j1 = Math.floor(e5), long = Math.abs(i1 - i0) > Math.abs(j1 - j0);
          const ci = long ? i1 : i0, cj = long ? j0 : j1; let n = 0, i = i0, j = j0;
          while ((i !== ci || j !== cj) && n < 8) { i += Math.sign(ci - i); j += Math.sign(cj - j); fx.tile(i, j, col, 0.5, { delay: 0.04 * ++n, fill: 0.5 }); }
          while ((i !== i1 || j !== j1) && n < 12) { i += Math.sign(i1 - i); j += Math.sign(j1 - j); fx.tile(i, j, col, 0.5, { delay: 0.04 * ++n, fill: 0.5 }); }
          fx.smoke(b, 0.1, c, DUST, 4, 0.6);
        } else {
          const n = Math.round(Math.max(Math.abs(d - b), Math.abs(e5 - c)));
          for (let s = 1; s < n; s++) fx.tile(Math.floor(lerp(b, d, s / n)), Math.floor(lerp(c, e5, s / n)), col, 0.55, { delay: s * 0.05, fill: 0.6 });
          fx.strip(b, c, d, e5, 0.7, col, 0.5);
        }
        return;
      }
      case 'land': {
        const e = E(a); if (!e) return; e.sqv -= F.landSquash;
        if (!this.visible(b, c)) return;
        const col = HERO_COL[e.o.type];
        fx.ring(b, c, 0.3, 1.8, col, 0.4, { wall: 0.5 }); fx.burst(b, 0.3, c, col, 12, 5, { up: 0.5 }); fx.smoke(b, 0.1, c, DUST, 5, 0.7, { speed: 2.5 });
        this.sound('land', b, c, mine(e) ? 0.9 : 0.5); if (mine(e)) this.quake(b, c, 0.15);
        return;
      }
      case 'capture': {
        const e = E(a), t = E(b); if (!e || !t || !t.seen) return;
        if (c) { this.text(t.x, t.h + 0.9, t.z, 'CAPTURE!', HEROES[e.o.type].color, 1.25, 'call'); fx.flash(t.x, 1, t.z, HERO_COL[e.o.type], 2.2); fx.light(t.x, 1.5, t.z, HERO_COL[e.o.type], 6, 0.4); if (mine(e) || mine(t)) { this.hitStop(F.heavyStopMs); this.quake(t.x, t.z, F.traumaHeavy); } this.sound('capture', t.x, t.z, 1); }
        return;
      }
      case 'forked': { const e = E(a); if (e && e.seen) { this.text(e.x, e.h + 1.5, e.z, 'FORK!', '#ffb347', 1.6, 'call'); this.sound('fork', e.x, e.z); } return; }
      case 'cast': return this.castFx(E(a), b, c, d);
      case 'blast': return this.blastFx(a, b, c, d, e5, f6);
      case 'burst': { if (!this.visible(b, c)) return; const col = HERO_COL[a] || GOLD; fx.burst(b, 1, c, col, 12, 5); fx.ring(b, c, 0.2, d, col, 0.35); fx.flash(b, 1, c, col, 1.4); return; }
      case 'bless': { const s = E(a), t = E(b); if (!s || !t || !t.seen) return; const col = s.key === 'rook' ? GOLD : HEAL; if (s !== t) fx.beam(s.x, 1.3, s.z, t.x, 1.1, t.z, 0.18, col, 0.5); fx.pillar(t.x, t.z, 0.7, 3.5, col, 0.7); fx.rise(t.x, 0, t.z, 0.7, col, 14); return; }
      case 'ride': {
        const e = E(a); if (!e) return; const col = HERO_COL[0];
        if (e.rideFrom) fx.beam(e.rideFrom[0], 1.2, e.rideFrom[1], b, 1.2, c, 0.3, col, 0.35);
        e.rideFrom = d ? null : [b, c];
        if (!this.visible(b, c)) return;
        fx.burst(b, 1, c, col, d ? 40 : 14, d ? 9 : 6); fx.flash(b, 1, c, col, d ? 4 : 2); fx.ring(b, c, 0.3, d ? 3.5 : 1.6, col, 0.4, { wall: d ? 1.5 : 0.4 });
        fx.tile(Math.floor(b), Math.floor(c), col, 0.6);
        this.props.push({ key: 'knight', team: e.team, x: b, z: c, t: 0, life: 0.3, kind: 'ghost', face: this.rand() * 6 });
        this.sound(d ? 'boom' : 'slash', b, c, 1); this.quake(b, c, d ? F.traumaUlt : 0.12);
        if (d) { fx.light(b, 2, c, col, 9, 0.6, 3); fx.mark(D.crack, b, c, 2.5, col, 1.5, { dark: false, a: 0.8 }); }
        return;
      }
      case 'summon': if (this.visible(b, c)) { fx.pillar(b, c, 0.5, 2.5, HERO_COL[4], 0.5); fx.rise(b, 0, c, 0.5, HERO_COL[4], 8); } return;
      case 'poof': if (this.visible(b, c)) fx.smoke(b, 0.4, c, [0.7, 0.8, 0.7], 4, 0.6); return;
      case 'level': { const e = E(a); if (!e || !e.seen) return; fx.pillar(e.x, e.z, 0.8, 5, GOLD, 1); fx.ring(e.x, e.z, 0.3, 2.2, GOLD, 0.7, { wall: 0.6 }); fx.rise(e.x, 0, e.z, 0.8, GOLD, 24, { up: 4, cell: SP.star, size: 0.16 }); if (mine(e)) { this.text(e.x, e.h + 0.8, e.z, `LEVEL ${b}`, '#ffd34d', 1.5, 'call'); fx.light(e.x, 2, e.z, GOLD, 7, 0.8); } return; }
      case 'respawn': case 'arrive': { const e = E(a); if (!e) return; const o = e.o; fx.pillar(o.x, o.z, 0.9, 7, TEAM_GLOW[e.team], 0.9); fx.ring(o.x, o.z, 0.3, 2.5, TEAM_GLOW[e.team], 0.6); e.x = e.fx = o.x; e.z = e.fz = o.z; this.sound('arrive', o.x, o.z, 0.7); return; }
      case 'recall': { const e = E(a); if (e && e.seen) this.sound('recall', e.x, e.z, 0.6); return; }
      case 'item': { const e = E(a); if (!e || !e.seen) return; const id = ITEMS[b]?.id, col = id === 'aegisplate' ? GOLD : id === 'cloak' ? rgb('#a080ff') : HEAL; fx.ring(e.x, e.z, 0.3, id === 'chalice' ? 6 : 1.8, col, 0.6, { wall: 0.6 }); fx.rise(e.x, 0, e.z, 0.7, col, 14); this.sound('item', e.x, e.z, 0.7); return; }
      case 'rune': { const e = E(a); if (!e) return; const col = rgb(RUNES[b].color); fx.pillar(e.x, e.z, 1, 6, col, 0.8); fx.burst(e.x, 1, e.z, col, 24, 6); if (e.seen) this.text(e.x, e.h + 0.8, e.z, RUNES[b].name, RUNES[b].color, 1.2, 'call'); this.sound('rune', e.x, e.z); return; }
      case 'aegis': { const e = E(a); if (!e) return; fx.pillar(e.x, e.z, 1.4, 12, GOLD, 1.4); fx.burst(e.x, 1, e.z, GOLD, 50, 8); fx.ring(e.x, e.z, 0.5, 5, GOLD, 0.8, { wall: 1 }); this.text(e.x, e.h + 1, e.z, 'IMMORTAL!', '#ffd34d', 1.6, 'call'); return; }
      case 'check': { const k = this.ents.get(this.view.kings[a].id); if (k) { fx.ring(k.x, k.z, 0.5, 4, this.pc.foe, 0.7, { wall: 1.2 }); this.text(k.x, k.h + 0.6, k.z, 'CHECK!', '#ff5a5a', 2, 'call'); } return; }
      case 'kstep': { const k = E(a); if (k) { fx.tile(Math.floor(b), Math.floor(c), GOLD, 0.6); this.sound('land', b, c, 0.8); } return; }
      case 'exposed': { const k = this.view.kings[a]; fx.burst(k.x, 2, k.z, TEAM_GLOW[a], 50, 8, { cell: SP.shard, size: 0.25 }); fx.ring(k.x, k.z, 1, 6, TEAM_GLOW[a], 1, { wall: 2 }); return; }
      case 'roar': { const e = E(a); if (e) { e.cast = 1; this.sound('roar', e.x, e.z); } return; }
      case 'ping': { const h = this.view.heroes[a]; if (h && h.team === this.team) { const col = [this.pc.foe, GOLD, this.pc.ally, HEAL][b]; for (let i = 0; i < 3; i++) fx.ring(c, d, 2.5, 0.4, col, 0.7, { delay: i * 0.25 }); fx.pillar(c, d, 0.4, 6, col, 1.2); } return; }
    }
  }

  castFx(e, code, x, z) {
    if (!e) return;
    const hi = code >> 2, i = code & 3, ab = HEROES[hi].abilities[i], col = HERO_COL[hi], fx = this.fx;
    e.cast = 1;
    const ult = i === 3, mine = e.o.slot === this.me;
    if (!e.seen && !this.visible(x, z)) return;
    this.sound(ab.id, e.x, e.z, mine ? 1 : 0.7, { ult });
    const ang = Math.atan2(z - e.z, x - e.x), dx = Math.cos(ang), dz = Math.sin(ang);
    if (ab.aim !== 'self') e.face = ang;
    fx.ring(e.x, e.z, 0.3, ult ? 2.6 : 1.3, col, ult ? 0.6 : 0.3);
    if (ult) { fx.pillar(e.x, e.z, 1, 6, col, 0.6); fx.light(e.x, 2, e.z, col, 8, 0.8, 2.5); if (mine || Math.hypot(e.x - this.cam.x, e.z - this.cam.z) < 10) this.text(e.x, e.h + 1, e.z, ab.name, HEROES[hi].color, 1.15, 'call'); }
    switch (ab.id) {
      case 'joust': {
        const ex = e.x + dx * ab.range, ez = e.z + dz * ab.range; e.lunge = 1.6; e.dx = dx; e.dz = dz; e.atk = 0.2;
        fx.beam(e.x, 1, e.z, ex, 1, ez, 0.35, col, 0.3); fx.beam(e.x, 1, e.z, ex, 1, ez, 0.12, WHITE, 0.2); fx.strip(e.x, e.z, ex, ez, 0.9, col, 0.35);
        fx.burst(ex, 1, ez, col, 14, 7, { dir: ang, spread: 1 }); break;
      }
      case 'fork': fx.burst(e.x, 1.2, e.z, col, 10, 4); break;
      case 'outpost': case 'decree': fx.rise(e.x, 0, e.z, 0.8, col, 20, { up: 3.5 }); fx.pillar(e.x, e.z, 0.8, 3, col, 0.5); for (const [a, b] of (ab.id === 'outpost' ? [[1, 2], [-1, 2], [1, -2], [-1, -2]] : ALL8)) fx.tile(Math.floor(e.x) + a, Math.floor(e.z) + b, col, 0.5, { fill: 0.4 }); break;
      case 'nightrider': e.rideFrom = [e.x, e.z]; fx.burst(e.x, 1, e.z, col, 30, 7); break;
      case 'skewer': case 'lance': fx.flash(e.x + dx * 0.6, 1.2, e.z + dz * 0.6, col, 1.5); e.lunge = -1; e.dx = dx; e.dz = dz; break;
      case 'quake': {
        const r = ab.radius * (e.o.talents & 1 ? 1.35 : 1); e.sqv -= 9;
        fx.ring(e.x, e.z, 0.4, r + 0.3, col, 0.45, { wall: 0.8 }); fx.mark(D.crack, e.x, e.z, r, col, 1.2, { dark: false, a: 0.9 }); fx.mark(D.scorch, e.x, e.z, r, BLACK, 3, { a: 0.35 });
        fx.smoke(e.x, 0.2, e.z, DUST, 10, 1, { speed: 5 }); fx.burst(e.x, 0.3, e.z, [0.5, 0.45, 0.4], 14, 6, { cell: SP.shard, alpha: true, size: 0.16, end: 0.1, life: 0.8, up: 1.2 });
        this.quake(e.x, e.z, 0.25); break;
      }
      case 'castle': fx.pillar(e.x, e.z, 0.9, 3, GOLD, 0.6); for (const [a, b] of ORTHO) fx.tile(Math.floor(e.x) + a, Math.floor(e.z) + b, GOLD, 0.6); break;
      case 'seventh': this.props.push({ key: 'rook', team: e.team, x, z, t: 0, life: ab.delay + 0.9, drop: ab.delay, kind: 'drop', s: 2.6 }); break;
      case 'greekgift': this.props.push({ key: 'bishop', team: e.team, x, z, t: 0, life: ab.delay + 0.5, drop: ab.delay, kind: 'drop', s: 1.8 }); break;
      case 'passant': fx.strip(e.x, e.z, e.x + dx * 3, e.z + dz * 3, 0.6, col, 0.35); e.dashCol = col; break;
      case 'sacrifice': fx.ring(e.x, e.z, 0.3, ab.radius + 0.3, rgb('#ff4060'), 0.4, { wall: 1 }); fx.burst(e.x, 0.8, e.z, rgb('#ff4060'), 24, 7); fx.flash(e.x, 1, e.z, col, 2.5); this.quake(e.x, e.z, 0.2); break;
      case 'promote':
        fx.pillar(e.x, e.z, 1.6, 14, GOLD, 1.4, { k: 2 }); fx.ring(e.x, e.z, 0.5, ab.radius + 1, GOLD, 0.7, { wall: 1.5 }); fx.ring(e.x, e.z, 0.5, 6, col, 0.9, { delay: 0.15 });
        fx.burst(e.x, 1.5, e.z, GOLD, 50, 8, { cell: SP.star, size: 0.25, life: 1 }); fx.light(e.x, 3, e.z, GOLD, 10, 1.2, 3.5); fx.mark(D.sigil, e.x, e.z, 3, GOLD, 1.5, { dark: false });
        this.quake(e.x, e.z, F.traumaUlt); e.sqv += 10; break;
      case 'star': case 'openfile': fx.rise(e.x, 0, e.z, 1, col, 16, { up: 4 }); break;
    }
  }

  blastFx(code, shape, x, z, r, team) {
    if (!this.visible(x, z) && Math.hypot(x - this.cam.x, z - this.cam.z) > 14) return;
    const fx = this.fx, hi = code >> 2, ab = code < 20 ? HEROES[hi].abilities[code & 3] : null, id = ab ? ab.id : code === 40 ? 'wrath' : 'slam';
    const col = ab ? HERO_COL[hi] : code === 40 ? TEAM_GLOW[team] : rgb('#ff9a3a');
    const y = Math.max(0, groundAt(x, z));
    this.sound('x_' + id, x, z, 1);
    if (id === 'dominion') { fx.ring(x, z, 0.3, r, col, 0.4); return; }
    if (shape === Z.circle) {
      const big = id !== 'pin';
      fx.ring(x, z, 0.4, r + 0.4, col, big ? 0.6 : 0.4, { wall: big ? 1.6 : 0.8, y: y + 0.1 });
      fx.mark(D.disc, x, z, r * 1.3, [col[0] * 0.25, col[1] * 0.25, col[2] * 0.25], 0.7, { a: 0.6, y: y + 0.06 });
      fx.burst(x, y + 0.5, z, col, big ? 45 : 18, big ? 9 : 5, { life: big ? 0.8 : 0.5, size: big ? 0.2 : 0.13 });
      fx.flash(x, y + 1, z, col, big ? r * 1.6 : 2, 0.35); fx.light(x, y + 2, z, col, r * 3, 0.6, big ? 4 : 2);
      if (id === 'pin') { for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; fx.beam(x + Math.cos(a) * r * 0.8, 4, z + Math.sin(a) * r * 0.8, x + Math.cos(a) * r * 0.6, 0, z + Math.sin(a) * r * 0.6, 0.1, col, 0.5); } fx.mark(D.sigil, x, z, r, col, 1.2, { dark: false, y: y + 0.08 }); }
      else {
        fx.mark(D.crack, x, z, r * 1.1, col, 2, { dark: false, a: 1, y: y + 0.08 }); if (F.on.scorch) fx.mark(D.scorch, x, z, r, BLACK, 5, { a: 0.45, y: y + 0.05 });
        fx.smoke(x, y + 0.3, z, DUST, 14, 1.6, { speed: 6, life: 1.4 });
        fx.burst(x, y + 0.5, z, [0.45, 0.4, 0.36], 20, 8, { cell: SP.shard, alpha: true, size: 0.25, end: 0.15, life: 1.1, up: 1.3, grav: 16 });
        if (id === 'seventh') fx.pillar(x, z, r * 0.6, 10, col, 0.7);
        this.quake(x, z, F.traumaUlt, 20); if (Math.hypot(x - this.cam.x, z - this.cam.z) < 8) this.hitStop(F.heavyStopMs);
      }
      return;
    }
    const w = ab ? ab.width : 1, ult = id !== 'openfile';
    for (const [a, b] of shapeDirs(shape)) {
      const l = Math.hypot(a, b), ex = x + a / l * r, ez = z + b / l * r;
      fx.strip(x, z, ex, ez, w * 1.2, col, ult ? 0.8 : 0.5, { y: y + 0.12, k: 1.8, under: true });
      fx.beam(x, y + 0.9, z, ex, y + 0.9, ez, w * 0.6, col, ult ? 0.6 : 0.35, { k: 2.2 });
      fx.beam(x, y + 0.9, z, ex, y + 0.9, ez, w * 0.18, WHITE, 0.25, { k: 1.6 });
      const n = Math.floor(r / l);
      for (let s = 1; s <= n; s++) {
        fx.tile(Math.floor(x) + a * s, Math.floor(z) + b * s, col, 0.7, { delay: s * 0.03, y: y + 0.1 });
        if (id === 'greekgift') fx.pillar(x + a * s, z + b * s, 0.6, 5 + this.rand() * 4, s % 2 ? col : GOLD, 0.7, { delay: s * 0.05 });
        if (s % 2 === 0 || !ult) fx.burst(x + a * s, y + 0.4, z + b * s, col, 3, 4, { up: 1.4 });
      }
      if (id === 'openfile' || id === 'slam') for (let s = 1; s <= n; s += 2) fx.smoke(x + a * s, 0.2, z + b * s, DUST, 1, 0.9);
    }
    fx.flash(x, y + 1.2, z, col, ult ? 5 : 2.5, 0.4); fx.light(x, y + 2.5, z, col, r * 1.6, 0.8, ult ? 4 : 2.5);
    fx.ring(x, z, 0.5, ult ? 4 : 2.5, col, 0.5, { wall: 1 });
    if (ult) fx.pillar(x, z, 1.3, 12, col, 0.8);
    this.quake(x, z, ult ? F.traumaUlt : F.traumaHeavy, 20);
  }

  // ------------------------------------------------------------ frame
  toScreen(x, y, z, out = {}) {
    _v.set(x, y, z).project(this.gfx.cam);
    out.x = (_v.x * 0.5 + 0.5) * this.gfx.w; out.y = (-_v.y * 0.5 + 0.5) * this.gfx.h; out.vis = _v.z < 1 && _v.z > -1;
    return out;
  }
  toGround(sx, sy, out = {}) {
    _v.set(sx / this.gfx.w * 2 - 1, -(sy / this.gfx.h) * 2 + 1, 0.5).unproject(this.gfx.cam);
    const c = this.gfx.cam.position; _v.sub(c).normalize();
    const t = -c.y / Math.min(-0.01, _v.y);
    out.x = c.x + _v.x * t; out.z = c.z + _v.z * t; return out;
  }
  // screen-space direction -> world direction
  dirToWorld(sx, sy) { const c = Math.cos(this.cam.yaw), s = Math.sin(this.cam.yaw); return [sx * c + sy * s, -sx * s + sy * c]; }

  updateCamera(dt) {
    const C = this.cam, cam = this.gfx.cam;
    this.trauma = Math.max(0, this.trauma - F.traumaDecayPerSec * dt);
    const sh = this.trauma * this.trauma * this.shakeK, t = this.time * 38;
    const ox = (Math.sin(t) + Math.sin(t * 1.7 + 1)) * 0.5 * sh * F.shakeMax, oy = (Math.sin(t * 1.3 + 2) + Math.sin(t * 2.1)) * 0.5 * sh * F.shakeMax;
    if (C.free) {
      const f = C.free; cam.position.set(f.pos[0] + ox, f.pos[1] + oy, f.pos[2]); cam.up.set(0, 1, 0); cam.lookAt(f.at[0], f.at[1], f.at[2]);
      if (cam.fov !== (f.fov || 40)) { cam.fov = f.fov || 40; cam.updateProjectionMatrix(); }
      C.x = f.at[0]; C.z = f.at[2];
      this.gfx.focus.set(f.at[0], 0, f.at[2]); this.gfx.extent = f.ext || 22;
      U.uHazeK.value = f.haze ?? 0.6;
    } else {
      C.dist += (C.tdist - C.dist) * damp(F.camZoomK, dt);
      const cp = Math.cos(C.pitch), sp = Math.sin(C.pitch);
      cam.position.set(C.x + Math.sin(C.yaw) * cp * C.dist + ox, sp * C.dist + oy, C.z + Math.cos(C.yaw) * cp * C.dist);
      cam.up.set(0, 1, 0); cam.lookAt(C.x + ox, oy, C.z);
      if (cam.fov !== F.camFovDeg) { cam.fov = F.camFovDeg; cam.updateProjectionMatrix(); }
      this.gfx.focus.set(C.x - Math.sin(C.yaw) * 3, 0, C.z - Math.cos(C.yaw) * 3); this.gfx.extent = C.dist * 0.95;
      U.uHazeK.value = 0;
    }
    if (sh > 0.001) cam.rotateZ(Math.sin(t * 0.9) * sh * F.shakeRollDeg * Math.PI / 180);
    cam.updateMatrixWorld();
  }

  frame(dt, draw = true) {
    this.time += dt; U.uTime.value = this.time;
    this.fx.flashK = F.on.flash ? this.flashK : 0;
    let adt = dt;
    if (this.stop > 0) { this.stop -= dt; adt = dt * 0.15; }
    this.since += dt;
    this.updateCamera(dt);
    if (this.view) {
      this.updateFog(dt);
      this.drawEnts(dt, adt);
      this.drawShots(dt);
      this.drawZones(dt);
      this.drawRunes();
      this.drawProps(adt);
    }
    if (F.on.ambient && this.gfx.q.fx > 0.5) this.ambient(dt);
    for (const b of this.batches.values()) b.flush();
    let w = 0; for (const t of this.texts) { t.t += dt; if (t.t < t.life) this.texts[w++] = t; } this.texts.length = w;
    this.fx.update(dt, this.gfx.focus);
    if (draw) this.gfx.render();
  }

  ambient(dt) {
    this.ambT = (this.ambT || 0) + dt * 14;
    while (this.ambT > 1) {
      this.ambT--;
      const x = this.cam.x + (this.rand() - 0.5) * 30, z = this.cam.z + (this.rand() - 0.5) * 24;
      if (x < 0 || z < 0 || x > W || z > H) continue;
      if (z > CZ + 3) this.fx.p(x, 0.5 + this.rand() * 2.5, z, 0.4, 0.1 + this.rand() * 0.2, 0.2, 4, 0.05, 0.07, [1, 0.85, 0.5], { k: 1.6, drag: 0, a: 0.8 });
      else if (z < CZ - 3) this.fx.p(x, 0.2, z, 0.3 * (this.rand() - 0.5), 0.6 + this.rand() * 0.8, 0.2, 3.5, 0.07, 0.02, [1, 0.3, 0.35], { k: 2.5, drag: 0, cell: SP.spark });
    }
  }

  place(x, y, z, face, lean, roll, sx, sy) {
    _e.set(roll, -face, -lean, 'YZX'); _q.setFromEuler(_e);
    return _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sx));
  }

  drawEnts(dt, adt) {
    const u = clamp(this.since / this.gap, 0, 1.25), fx = this.fx,
      asp = this.gfx.cam.aspect, camX = this.cam.free ? 60 : this.cam.dist * Math.max(0.45, 0.42 * asp + 0.1), camZ = this.cam.free ? 60 : this.cam.dist * 0.62;
    const shadows = !this.gfx.q.shadow;
    const meE = this.meEnt();
    if (meE && !meE.dead && !this.cam.free) U.uSee.value.set(meE.x, 1, meE.z, 1); else U.uSee.value.w = 0;
    for (const e of this.ents.values()) {
      const o = e.o;
      if (e.k === K.tower && o.dead) { if (Math.abs(e.x - this.cam.x) < camX && Math.abs(e.z - this.cam.z) < camZ && !this.corpses.some(c => c.id === e.id)) this.batch('rubble', e.team).push(this.place(e.x, 0, e.z, e.id, 0, 0, 1, 1)); continue; }
      if (o.dead) continue;
      const px = e.x, pz = e.z;
      if (o.local) { e.x = e.fx = o.lx; e.z = e.fz = o.lz; }
      else if (e.k !== K.tower) { const k = Math.min(u, 1); e.x = lerp(e.fx, o.x, k); e.z = lerp(e.fz, o.z, k); }
      e.seen = this.isSeen(e);
      if (!e.seen || (o.st & S.gone)) continue;
      if (Math.abs(e.x - this.cam.x) > camX || Math.abs(e.z - this.cam.z) > camZ) continue;
      const sp = dt > 0 ? Math.hypot(e.x - px, e.z - pz) / dt : 0;
      const moving = o.local ? o.lmoving : !!(o.st & S.moving);
      e.mv += ((moving || sp > 0.8 ? 1 : 0) - e.mv) * damp(10, dt);
      const dash = o.ldash || o.dash;
      let face = o.local && o.lface !== undefined ? o.lface : o.face;
      if (e.k === K.king) { const t = this.ents.get(o.target); face = t ? Math.atan2(t.z - e.z, t.x - e.x) : e.team ? Math.PI / 2 : -Math.PI / 2; }
      if (e.k !== K.tower && !(e.atk >= 0 && e.atk < 0.6 && !moving)) e.face += wrap(face - e.face) * damp(e.k === K.king ? 4 : F.turnK, dt);
      e.ph += adt * F.hopRate * 3.2 * (0.3 + e.mv);
      if (e.atk >= 0) { e.atk += adt / F.swingSec; if (e.atk >= 1) e.atk = -1; }
      e.cast = Math.max(0, e.cast - adt / F.castSec);
      e.flash = Math.max(0, e.flash - dt / F.hitFlashSec);
      e.born = Math.min(1, e.born + dt / F.spawnSec);
      if (e.lagT > 0) e.lagT -= dt; else e.lag = Math.max(e.hp, e.lag - F.barLagPerSec * dt * (F.on.barLag ? 1 : 100));
      // spring for squash and stretch
      e.sqv += (-e.sq * F.squashK * F.squashK - e.sqv * F.squashK * 0.9) * adt; e.sq = clamp(e.sq + e.sqv * adt, -0.35, 0.35);
      const kd = damp(14, dt); e.kx -= e.kx * kd; e.kz -= e.kz * kd;
      e.lunge = (e.lunge || 0) * (1 - damp(12, adt));
      const gy = e.k >= K.tower ? 0 : groundAt(e.x, e.z);
      let y = gy, lean = 0, roll = 0;
      const heavy = e.k >= K.tower || e.key === 'boss' || e.key === 'siege';
      if (!heavy) {
        const hop = Math.abs(Math.sin(e.ph)) * e.mv;
        y += hop * F.hopHeight * (e.k === K.hero ? 1 : 1.3);
        roll = Math.sin(e.ph) * 0.06 * e.mv;
        if (F.on.lean) lean = e.mv * F.leanDeg * Math.PI / 180 * 0.7;
        if (F.on.idle && e.mv < 0.1) roll += Math.sin(this.time * 1.7 + e.seed * 9) * 0.015;
      }
      if (e.key === 'wisp') y += 0.2;
      // dashes
      let air = 0;
      if (dash) {
        const k = clamp((dash.t + (o.ldash ? 0 : this.since)) / dash.dur, 0, 1);
        if (dash.leap) { air = Math.sin(k * Math.PI) * F.leapHeight * (0.7 + Math.hypot(dash.tx - dash.sx, dash.tz - dash.sz) * 0.12); lean = (k - 0.3) * 0.6; }
        else lean = 0.35;
        if (this.rand() < 0.9) fx.p(e.x, y + air + 0.4 + this.rand(), e.z, 0, 0.3, 0, 0.35, 0.35, 0.05, e.dashCol || HERO_COL[o.type] || GOLD, { k: 1.8, a: 0.7 });
        if (!dash.leap && (e.ghostT = (e.ghostT || 0) - dt) <= 0 && this.gfx.q.fx > 0.5) { e.ghostT = 0.05; this.props.push({ key: e.key, team: e.team, x: e.x, z: e.z, t: 0, life: 0.18, kind: 'ghost', face: e.face }); }
      }
      if (e.k === K.king && Math.hypot(o.x - e.fx, o.z - e.fz) > 0.05) air = 0.25;
      y += air; e.air = air; e.y = y;
      let s = e.scale * (e.born < 1 ? Math.max(0.01, easeBack(e.born)) : 1);
      if (o.st & S.promo) { e.grow = Math.min(1, (e.grow || 0) + dt * 3); } else if (e.grow) e.grow = Math.max(0, e.grow - dt * 3);
      if (e.grow) s *= 1 + e.grow * 0.45;
      e.top = y + HEIGHT[e.key] * s;
      const sq = F.on.squash ? e.sq : 0, breathe = F.on.idle && !heavy ? Math.sin(this.time * 2.4 + e.seed * 7) * 0.012 : 0;
      const lg = (e.lunge || 0) * F.lungeDist * (F.on.recoil ? 1 : 0);
      const x = e.x + e.kx + (e.dx || 0) * lg, z = e.z + e.kz + (e.dz || 0) * lg;
      if (o.st & S.stun && !heavy) roll += Math.sin(this.time * 20) * 0.08;
      let aura = 0;
      if (o.st & S.hidden) { aura = 0.9; s *= 0.9; }
      else if (o.st & (S.immune | S.promo | S.aegis)) aura = 1.5;
      else if (o.st & S.shield) aura = 0.45;
      else if (e.k === K.king && o.check) aura = 2.5 + Math.sin(this.time * 12) * 0.25;
      else if (this.ui.hover === e.id) aura = 0.5;
      if (e.k === K.tower) {
        // fade only a tower that stands between the camera and the player
        let want = 0;
        if (meE && !meE.dead && !this.cam.free) { const cp = this.gfx.cam.position, dx = cp.x - meE.x, dz = cp.z - meE.z, l = Math.hypot(dx, dz) || 1, al = ((e.x - meE.x) * dx + (e.z - meE.z) * dz) / l, off = Math.abs(((e.x - meE.x) * dz - (e.z - meE.z) * dx) / l); if (al > 0.6 && al < 3.6 && off < 1.1) want = 1; }
        e.see = (e.see || 0) + (want - (e.see || 0)) * damp(10, dt); if (e.see < 0.02) e.see = 0;
      }
      const fl = F.on.flash ? e.flash * this.flashK * 0.8 : 0;
      this.batch(e.key, e.team).push(this.place(x, y, z, e.face, lean + (e.lunge || 0) * 0.15, roll, s * (1 - sq * 0.5), s * (1 + sq + breathe)), e.ph, e.mv, Math.max(0, e.atk), fl, e.seed, aura, Math.sin(e.cast * Math.PI), e.key === 'boss' ? 2 : e.k === K.tower ? -(e.see || 0) : 0);

      // ground markers
      const side = this.side(e.team), col = this.pc[side], r = o.r;
      if (e.k !== K.tower) fx.dark.add(D.blob, e.x, gy + 0.04, e.z, r * 1.5 + 0.25, r * 1.5 + 0.25, 0, BLACK, shadows || air > 0 ? 0.55 : 0.4);
      if (e.k === K.hero) {
        const self = o.slot === this.me, c = self ? this.pc.self : col, rr = 0.72 * (1 + (e.grow || 0) * 0.4);
        fx.dark.add(D.ring, e.x, gy + 0.05, e.z, rr + 0.07, rr + 0.07, 0, BLACK, 0.5, 0.14);
        fx.dec.add(self || side === 'ally' ? D.ring : D.dash, e.x, gy + 0.06, e.z, rr, rr, 0, c, 0.95, self ? 0.09 : 0.08, 1.8);
        if (self) { const fa = e.face; fx.dec.add(D.arrow, e.x + Math.cos(fa) * 1.05, gy + 0.06, e.z + Math.sin(fa) * 1.05, 0.22, 0.25, fa, c, 0.8, 0, 1.6); }
        this.heroFx(e, o, gy, dt);
      } else if (e.k === K.tower) {
        if (o.target && this.ui.showRanges !== false) {
          const t = this.ents.get(o.target);
          if (t && t.k === K.hero) { const hot = t.o.slot === this.me; fx.beams.add(1, e.x, 4.1 * e.scale, e.z, t.x, 1, t.z, hot ? 0.07 : 0.04, this.pc[side], hot ? 0.9 : 0.4, 2); }
        }
        const me = this.meEnt();
        if (me && side === 'foe' && Math.hypot(me.x - e.x, me.z - e.z) < o.range + 4) fx.dec.add(D.dash, e.x, 0.07, e.z, o.range + 0.4, o.range + 0.4, 0, col, o.target === me.id ? 0.9 : 0.45, 0.008, 1.6);
        if (o.ward && me && Math.hypot(me.x - e.x, me.z - e.z) < 9) fx.dec.add(D.sigil, e.x, 0.07, e.z, 1.6, 1.6, 0, TEAM_GLOW[e.team], 0.5);
      } else if (e.k === K.king) this.kingFx(e, o, dt);
      else if (e.key === 'boss') fx.dec.add(D.sigil, e.x, gy + 0.08, e.z, 2.2, 2.2, 0, this.pc.neutral, 0.6, 0, 1.5);
      else if (e.k < K.tower) {
        fx.dec.add(D.ring, e.x, gy + 0.05, e.z, r + 0.12, r + 0.12, 0, col, 0.35, 0.1, 1.2);
        if (o.burn && this.rand() < dt * 10) fx.p(e.x, 0.6, e.z, 0, 1.5, 0, 0.4, 0.15, 0.02, HERO_COL[1]);
      }
      if (this.ui.target === e.id) fx.dec.add(D.target, e.x, gy + 0.08, e.z, r + 0.55, r + 0.55, 0, this.pc.foe, 1, 0, 2.2);
    }
    // the fallen topple like resigned kings
    let w = 0;
    for (const c of this.corpses) {
      c.t += adt; if (c.t > c.life) continue; this.corpses[w++] = c;
      const gy = c.k >= K.tower ? 0 : groundAt(c.x, c.z);
      if (c.k === K.tower) { const k = c.t / c.life; this.batch('tower', c.team).push(this.place(c.x + Math.sin(c.t * 60) * 0.06, -k * k * 4.5, c.z, 0, k * 0.3, 0, c.scale, c.scale), 0, 0, 0, (1 - k) * 0.5 * this.flashK); if (this.rand() < 0.5) fx.smoke(c.x, 0.5, c.z, DUST, 1, 1.5, { speed: 3 }); continue; }
      const dur = c.king ? 1.6 : F.toppleSec, k = clamp(c.t / dur, 0, 1);
      const bounce = k < 1 ? k * k : 1 - Math.abs(Math.sin((c.t - dur) * 12)) * 0.08 * Math.exp(-(c.t - dur) * 6);
      const sink = c.king ? 0 : clamp((c.t - c.life + 0.5) / 0.5, 0, 1);
      const s = c.scale * (1 - sink * 0.6);
      if (c.key === 'wisp' || c.key === 'siege') { this.batch(c.key, c.team).push(this.place(c.x, gy - k * 0.5, c.z, c.face, 0.3 * k, 0, s * (1 - k) + 0.01, s * (1 - k) + 0.01)); continue; }
      this.batch(c.key, c.team).push(this.place(c.x, gy + (c.king ? 0.42 : 0.25) * k * c.scale - sink * 0.4, c.z, c.fallA, bounce * 1.45, 0, s, s), 0, 0, 0, Math.max(0, 0.6 - c.t * 3) * this.flashK, c.seed, c.king ? 1.4 : 0);
    }
    this.corpses.length = w;
  }
  meEnt() { return this.me >= 0 && this.view ? this.ents.get(this.view.heroes[this.me].id) : null; }

  heroFx(e, o, gy, dt) {
    const fx = this.fx, st = o.st, R_ = this.rand, col = HERO_COL[o.type];
    const emit = rate => R_() < rate * dt * this.fx.k;
    if (st & S.stun) for (let i = 0; i < 3; i++) { const a = this.time * 6 + i * 2.09; fx.add.now(e.x + Math.cos(a) * 0.4, e.top + 0.15, e.z + Math.sin(a) * 0.4, 0.2, GOLD, 1, SP.star, a, 2.5); }
    if (st & S.root) { fx.dec.add(D.sigil, e.x, gy + 0.07, e.z, 0.9, 0.9, 0, HERO_COL[1], 0.9, 0, 2); for (let i = 0; i < 3; i++) { const a = i * 2.09 + this.time; fx.beams.add(1, e.x + Math.cos(a) * 0.8, gy, e.z + Math.sin(a) * 0.8, e.x, gy + 1.1, e.z, 0.06, HERO_COL[1], 0.9, 2.5); } }
    if (st & S.slow && emit(8)) fx.p(e.x, gy + 0.2, e.z, 0, 0.5, 0, 0.5, 0.2, 0.05, [0.4, 0.6, 1], { k: 1.5 });
    if (st & S.haste && e.mv > 0.5 && emit(20)) fx.p(e.x, gy + 0.3 + R_(), e.z, -Math.cos(e.face) * 3, 0, -Math.sin(e.face) * 3, 0.3, 0.12, 0.02, [1, 0.9, 0.7], { cell: SP.streak, k: 1.5 });
    if (st & S.shield) fx.beams.add(2, e.x, gy, e.z, e.x, gy + 1.6, e.z, 0.75, [0.5, 0.75, 1], 0.35, 1.2);
    if (st & S.recall) { const k = 1 - o.recall / R.recallChannelSec; fx.dec.add(D.sigil, e.x, gy + 0.07, e.z, 1.3, 1.3, 0, TEAM_GLOW[e.team], 0.9, 0, 2); fx.dec.add(D.tele, e.x, gy + 0.07, e.z, 1.3, 1.3, 0, TEAM_GLOW[e.team], 0.6, k, 1.5); fx.beams.add(0, e.x, gy, e.z, e.x, gy + 2 + k * 5, e.z, 0.7, TEAM_GLOW[e.team], 0.3 + k * 0.5, 1.5); if (emit(25)) fx.rise(e.x, gy, e.z, 1, TEAM_GLOW[e.team], 1, { up: 4 }); }
    if (st & S.fury && emit(18)) fx.p(e.x + (R_() - 0.5) * 0.8, gy + R_() * 1.5, e.z + (R_() - 0.5) * 0.8, 0, 1.5, 0, 0.5, 0.16, 0.02, rgb(RUNES[1].color));
    if (st & S.renew && emit(10)) fx.p(e.x + (R_() - 0.5) * 0.8, gy + 0.3, e.z + (R_() - 0.5) * 0.8, 0, 1.8, 0, 0.7, 0.12, 0.02, HEAL, { cell: SP.star });
    if (st & S.decree && emit(14)) fx.p(e.x + (R_() - 0.5) * 0.9, gy + 0.5 + R_(), e.z + (R_() - 0.5) * 0.9, 0, 1, 0, 0.4, 0.14, 0.02, col, { cell: SP.star });
    if (st & S.promo) { fx.dec.add(D.sigil, e.x, gy + 0.07, e.z, 1.5, 1.5, 0, GOLD, 0.8, 0, 1.8); fx.add.now(e.x, e.top + 0.35, e.z, 0.5, GOLD, 0.8, SP.star, this.time * 2, 2.5); for (let i = 0; i < 5; i++) { const a = this.time * 2 + i * 1.2566; fx.add.now(e.x + Math.cos(a) * 0.35, e.top + 0.3, e.z + Math.sin(a) * 0.35, 0.13, GOLD, 1, SP.shard, 0, 3); } if (emit(20)) fx.rise(e.x, gy, e.z, 0.9, GOLD, 1, { up: 3 }); }
    if (st & S.boss && emit(5)) fx.p(e.x, gy + 1, e.z, (R_() - 0.5), 1.2, (R_() - 0.5), 0.8, 0.1, 0.02, GOLD);
    if (e.mv > 0.6 && !e.air && emit(5)) fx.p(e.x, gy + 0.1, e.z, 0, 0.3, 0, 0.6, 0.15, 0.45, gy < -0.1 ? [0.7, 0.85, 1] : DUST, { alpha: true, cell: SP.smoke, a: 0.25 });
  }

  kingFx(e, o) {
    const fx = this.fx, c = MAP.courts[e.team], glow = TEAM_GLOW[e.team];
    if (!o.exposed) {
      fx.dec.add(D.sigil, c.x, 0.07, c.z, 2.6, 2.6, 0, glow, 0.4, 0, 1.1);
      fx.beams.add(2, e.x, 0, e.z, e.x, 4, e.z, 1.4, glow, 0.14, 1.1);
      return;
    }
    const danger = this.me >= 0 && e.team === this.team ? this.pc.foe : this.me >= 0 ? GOLD : this.pc.foe;
    const active = o.cover !== 0 || o.check;
    for (let b = 0; b < 25; b++) {
      const i = c.i + (b % 5) - 2, j = c.j + ((b / 5) | 0) - 2, alive = (o.alive >> b) & 1, cov = (o.cover >> b) & 1;
      const near = Math.abs(i - o.ci) <= 1 && Math.abs(j - o.cj) <= 1, here = i === o.ci && j === o.cj;
      if (!alive) { fx.dark.add(D.tile, i + 0.5, 0.05, j + 0.5, 0.5, 0.5, 0, [0.03, 0.01, 0.02], 0.6, 1.6); fx.dec.add(D.crack, i + 0.5, 0.06, j + 0.5, 0.55, 0.55, b, [1, 0.25, 0.1], 0.3, b * 0.37, 1.2); continue; }
      if (!active) continue;
      if (cov) fx.dec.add(D.tile, i + 0.5, 0.07, j + 0.5, 0.47, 0.47, 0, here ? [1, 0.15, 0.1] : danger, here ? 1 : near ? 0.75 : 0.35, here ? 1.2 : 0.7, 1.6);
      else if (near && !here && o.check) { fx.dec.add(D.tile, i + 0.5, 0.07, j + 0.5, 0.47, 0.47, 0, HEAL, 0.8, 0.5, 1.6); fx.dec.add(D.disc, i + 0.5, 0.08, j + 0.5, 0.22, 0.22, 0, HEAL, 1, 0, 2.5); }
    }
    for (const id of o.checkers) {
      const h = this.ents.get(id); if (!h) continue;
      const pulse = 0.75 + Math.sin(this.time * 10) * 0.25;
      fx.beams.add(1, h.x, 1.2, h.z, e.x, 2.2, e.z, 0.16, [1, 0.25, 0.15], pulse, 3);
      const dx = e.x - h.x, dz = e.z - h.z, l = Math.hypot(dx, dz);
      fx.dec.add(D.arrow, (h.x + e.x) / 2, 0.1, (h.z + e.z) / 2, l / 2, 0.4, Math.atan2(dz, dx), [1, 0.3, 0.15], 0.9, 0, 2);
    }
    if (o.net > 0) { fx.dec.add(D.tele, e.x, 0.1, e.z, 1.8, 1.8, 0, [1, 0.2, 0.1], 1, o.net, 2.2); fx.beams.add(0, e.x, 0, e.z, e.x, 4 + o.net * 10, e.z, 1.2, [1, 0.3, 0.15], 0.3 + o.net * 0.6, 1.8); }
  }

  drawShots(dt) {
    const fx = this.fx;
    for (const p of this.shots.values()) {
      p.t += dt; let vx = 0, vz = 0;
      if (p.tgt) {
        const t = this.ents.get(p.tgt);
        if (!t || p.t > 2) { this.shots.delete(p.id); continue; }
        const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz), s = p.sp * dt * (p.gone ? 1.6 : 1);
        if (d <= s + 0.2) { p.x = t.x; p.z = t.z; this.endShot(p); continue; }
        vx = dx / d; vz = dz / d; p.x += vx * s; p.z += vz * s;
        const k = clamp(1 - d / p.d0, 0, 1), ty = (t.top || 1) * 0.55;
        p.y = lerp(p.y0, ty, k) + (p.kind === 10 + UT.siege ? Math.sin(k * Math.PI) * 2 : 0);
      } else {
        vx = Math.cos(p.face); vz = Math.sin(p.face); const s = Math.min(p.left, p.sp * dt); p.x += vx * s; p.z += vz * s; p.left -= s; p.y = 1.1 + Math.max(0, groundAt(p.x, p.z));
        if (p.left <= 0 && p.t > 1) { this.endShot(p); continue; }
      }
      if (!this.visible(p.x, p.z)) continue;
      const c = this.shotCol(p), big = p.kind >= 30 ? 1.7 : p.kind === 10 + UT.tower || p.kind === 10 + UT.king ? 1.8 : p.kind < 5 ? 1.15 : p.kind === 10 + UT.siege ? 1.5 : 0.7;
      fx.add.now(p.x, p.y, p.z, 0.45 * big, c, 0.9, SP.glow, 0, 2.2);
      fx.add.now(p.x, p.y, p.z, 0.16 * big, WHITE, 1, p.kind === 30 || p.kind === 32 ? SP.star : SP.spark, p.t * 20, 3);
      fx.add.streak(p.x - vx * 0.4 * big, p.y, p.z - vz * 0.4 * big, 0.22 * big, c, 0.8, vx * 14, 0, vz * 14, 2);
      if (big > 1.2 && this.rand() < 0.8 * fx.k + 0.2) fx.p(p.x, p.y, p.z, (this.rand() - 0.5), (this.rand() - 0.5), (this.rand() - 0.5), 0.3, 0.18 * big, 0.02, c, { k: 2 });
      if (p.kind === 31) fx.dec.add(D.soft, p.x - vx, 0.1, p.z - vz, 1.4, 0.5, p.face, c, 0.6, 0, 1.5);
    }
  }

  drawZones(dt) {
    const fx = this.fx;
    for (const z of this.view.zones.values()) {
      z.t += dt;
      let x = z.x, zz = z.z; const f = z.follow && this.ents.get(z.follow); if (f && z.t < z.delay) { x = f.x; zz = f.z; }
      if (!this.visible(x, zz) && z.team !== this.team) continue;
      const y = Math.max(0, groundAt(x, zz)) + 0.09;
      const hostile = this.me >= 0 ? z.team !== this.team : false;
      const base = z.code < 20 ? HERO_COL[z.code >> 2] : z.code === 40 ? TEAM_GLOW[z.team] : rgb('#ff9a3a');
      const col = hostile ? this.pc.foe : base;
      if (z.t < z.delay) {
        const k = clamp(z.t / z.delay, 0.02, 1), a = hostile ? 1 : 0.7;
        if (z.shape === Z.circle) {
          if (hostile) fx.dark.add(D.disc, x, y - 0.01, zz, z.r * 1.05, z.r * 1.05, 0, [0.3, 0, 0], 0.35);
          fx.dec.add(D.tele, x, y, zz, z.r, z.r, 0, col, a, k, 1.8);
          if (z.code < 20 && (z.code & 3) === 3) fx.dec.add(D.sigil, x, y, zz, z.r, z.r, 0, base, 0.6, 0, 1.5);
        } else {
          const axes = z.shape === Z.cross ? [[1, 0], [0, 1]] : z.shape === Z.x ? [[1, 1], [1, -1]] : [[1, 0], [0, 1], [1, 1], [1, -1]];
          for (const [i, j] of axes) fx.dec.add(D.teleStrip, x, y, zz, z.r, z.w, Math.atan2(j, i), col, a, -k, 1.6);
        }
      } else if (z.dur > 0) {
        const left = z.delay + z.dur - z.t, a = clamp(left / 0.4, 0, 1);
        fx.dec.add(D.sigil, x, y, zz, z.r, z.r, 0, base, 0.85 * a, 0, 1.8);
        fx.dec.add(D.ring, x, y, zz, z.r, z.r, 0, col, 0.9 * a, 0.04, 2);
        fx.dark.add(D.disc, x, y - 0.01, zz, z.r * 1.1, z.r * 1.1, 0, [base[0] * 0.3, base[1] * 0.2, base[2] * 0.3], 0.5 * a); fx.dec.add(D.disc, x, y, zz, z.r, z.r, 0, base, 0.25 * a, 0, 1.1);
        fx.beams.add(2, x, y, zz, x, y + 1.2, zz, z.r * 1.5, base, 0.35 * a, 1.4);
        if (this.rand() < dt * 30 * fx.k) fx.rise(x, y, zz, z.r, base, 1, { up: 2.5, cell: SP.shard, size: 0.12 });
      }
    }
  }

  drawRunes() {
    const fx = this.fx;
    this.view.runes.forEach((k, i) => {
      if (k < 0) return; const r = MAP.runes[i], c = rgb(RUNES[k].color), y = 1 + Math.sin(this.time * 2.5) * 0.15;
      fx.add.now(r.x, y, r.z, 1.3, c, 0.7, SP.glow, 0, 2); fx.add.now(r.x, y, r.z, 0.55, c, 1, [SP.shard, SP.star, SP.ring, SP.square][k], k === 3 ? this.time : 0, 3.5); fx.add.now(r.x, y, r.z, 0.2, WHITE, 1, SP.spark, 0, 3);
      fx.dec.add(D.sigil, r.x, 0.0, r.z, 1.1, 1.1, 0, c, 0.8, 0, 1.8); fx.beams.add(0, r.x, -0.2, r.z, r.x, 3, r.z, 0.5, c, 0.35, 1.5);
    });
  }

  drawProps(dt) {
    let w = 0;
    for (const p of this.props) {
      p.t += dt; if (p.t >= p.life) continue; this.props[w++] = p;
      if (p.kind === 'ghost') { const k = 1 - p.t / p.life, s = F.heroScale * (0.9 + k * 0.1); this.batch(p.key, p.team).push(this.place(p.x, groundAt(p.x, p.z), p.z, p.face, 0.3, 0, s * k + 0.01, s), 0, 1, 0, 0.3 * this.flashK, 0.5, 0.95); }
      else if (p.kind === 'drop') {
        const gy = Math.max(0, groundAt(p.x, p.z));
        let y, s = p.s, sy = 1;
        if (p.t < p.drop) { const k = p.t / p.drop; y = (1 - k * k * k) * 14; s *= 0.6 + 0.4 * k; this.fx.dark.add(D.blob, p.x, gy + 0.06, p.z, 1 + k * 1.5, 1 + k * 1.5, 0, BLACK, 0.3 + k * 0.4); }
        else { const k = (p.t - p.drop) / (p.life - p.drop); y = -Math.max(0, k - 0.5) * 6; sy = 1 - Math.exp(-k * 12) * 0.25; }
        this.batch(p.key, p.team).push(this.place(p.x, gy + y, p.z, this.cam.yaw - Math.PI / 2 + p.t, 0, 0, s, s * sy), 0, 0, 0, p.t > p.drop ? Math.max(0, 1 - (p.t - p.drop) * 4) * this.flashK : 0.2, 0.3, 1.6, 1);
      }
    }
    this.props.length = w;
  }
}
export { D, rgb, HERO_COL, TEAM_GLOW };
