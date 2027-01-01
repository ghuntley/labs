// Presents a client view of the battle: props, entities, combat effects, camera.
import * as THREE from 'three';
import { Gfx, Batch, Terrain, U, THEMES } from './gfx.js';
import { model, MUZZLE, BLD_TOP } from './models.js';
import { Fx, DS } from './fx.js';
import { F, clamp, damp, lerp, easeOut, easeBack, wrap } from './tuning.js';
import { getMap, N, DEEP, LAND, ROCK, rng, noise, tideAt } from '../core/map.js';
import { R } from '../core/rules.js';
import { FOG } from '../core/sim.js';
import { F_MOVE, F_FIGHT, F_CARRY, F_SLOW, F_HASTE } from '../core/wire.js';
import { BUILDINGS, UNITS } from '../core/data.js';

const C = (h, i = 1) => new THREE.Color(h).multiplyScalar(i);
export const PALETTES = {
  standard: ['#2f8cff', '#ff4438'],
  contrast: ['#ffd21f', '#c04dff'],
};
const SHOT = [C('#ffc860', 2.2), C('#a8ff6a', 2), C('#8fd8ff', 2.4)];
const WHITE = C('#ffffff'), GOLD = C('#ffc94a', 1.8), DUST = C('#b8a888'), SMOKE = C('#3a3634'), SMOKE2 = C('#77706a'), FIRE = C('#ff8a30', 2.2), FOAM = C('#f4fbff'), WATER = C('#7fd8ff', 1.4), BLACK = C('#000000'), GREEN = C('#7dffa0', 1.4), AETHER = C('#6ff0ff', 1.8), NEUTRAL = C('#d8d0c0');
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YZX'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
const mat = (x, y, z, ry = 0, s = 1, sy = s, rz = 0, rx = 0) => _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YZX')), _s.set(s, sy, s));

// Buildings turn their doors toward the viewer.
export const bface = (me, type) => (me ? Math.PI : 0) - Math.PI / 2 + (type === 0 ? 0.3 : 0.6);

export class Scene {
  constructor(canvas, quality) {
    this.gfx = new Gfx(canvas, quality);
    this.fx = new Fx(this.gfx.scene, this.gfx.q.fx, F.maxParticles);
    this.batches = new Map(); this.statics = [];
    this.cam = { x: 48, z: 48, dist: F.camStartDist, tdist: F.camStartDist, yaw: 0, free: null };
    this.trauma = 0; this.shakeK = 1; this.flashK = 1; this.time = 0;
    this.rand = rng(99);
    this.setPalette('standard');
    this.fogF = new Float32Array(FOG * FOG * 2);
    this.reset();
    this.makeWave();
  }
  setPalette(name) {
    const p = PALETTES[name] || PALETTES.standard;
    this.teamCss = p; this.team = p.map(h => C(h)); this.teamLit = p.map(h => C(h, 1.8));
  }
  col(side) { return side < 0 ? NEUTRAL : this.team[side === this.me ? 0 : 1]; }
  lit(side) { return side < 0 ? WHITE : this.teamLit[side === this.me ? 0 : 1]; }
  reset() {
    this.ents = new Map(); this.corpses = []; this.shots = []; this.timers = []; this.marks = []; this.scorch = []; this.roads = new Map(); this.texts = []; this.bolts = []; this.pillars = [];
    this.fx?.clear(); this.trauma = 0; this.view = null; this.snapT = 0; this.snapGap = 0.1; this.waves = [];
    this.fogInit = false; this.fogView = null; this.glare = 0;
  }
  batch(key, shadow = true) {
    let b = this.batches.get(key);
    if (!b) { b = new Batch(this.gfx, model(key, this.gfx.q.detail), 8, shadow); this.batches.set(key, b); }
    return b;
  }
  setQuality(q) {
    if (q === this.gfx.qname) return;
    for (const b of this.batches.values()) b.dispose();
    this.batches.clear();
    this.gfx.setQuality(q); this.fx.scale = this.gfx.q.fx;
    if (this.map) { const i = this.map.index; this.map = null; this.load(i, this.me); }
  }

  // ---------- world ----------
  load(index, me = 0) {
    if (this.map && this.map.index === index && this.me === me) { this.clearDynamic(); return; }
    this.terrain?.dispose();
    for (const b of this.statics) b.dispose();
    this.statics = [];
    this.me = me; this.map = getMap(index);
    this.gfx.setTheme(this.map.theme, me === 1);
    this.terrain = new Terrain(this.gfx, this.map);
    this.cam.yaw = me === 1 ? Math.PI : 0;
    this.scatter();
    this.clearDynamic();
  }
  clearDynamic() {
    if (this.roads.size && this.terrain) { this.terrain.h.set(this.terrain.base); this.terrain.lift.fill(0); this.terrain.refresh(0, 0, this.terrain.S - 1, this.terrain.S - 1); }
    this.reset();
  }
  scatter() {
    const map = this.map, T = THEMES[map.theme], R_ = rng(map.index * 101 + 7), groups = new Map();
    const put = (key, x, y, z, s, ry = R_() * 6.28) => { const id = key.startsWith('stack') ? key + '|o' : `${key}|${(x / 32) | 0},${(z / 32) | 0}`; if (!groups.has(id)) groups.set(id, []); groups.get(id).push([x, y, z, s, ry]); };
    const clearOf = (x, z, pad = 0) => map.homes.every(h => Math.hypot(h.x - x, h.z - z) > 15 + pad) && map.lodes.every(l => Math.hypot(l.x - x, l.z - z) > 5 + pad && Math.hypot(l.px - x, l.pz - z) > 9) &&
      map.spires.every(s => Math.hypot(s.x - x, s.z - z) > 13) && map.caches.every(s => Math.hypot(s.x - x, s.z - z) > 3);
    const kind = (x, z) => (x < 0 || z < 0 || x >= N || z >= N) ? DEEP : map.kind[(z | 0) * N + (x | 0)];
    // rocks over blocked cells
    const done = new Uint8Array(N * N);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      if (map.kind[z * N + x] !== ROCK || done[z * N + x]) continue;
      for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) done[(z + j) * N + x + i] = 1;
      const px = x + 1, pz = z + 1;
      put('rock:' + map.theme, px, this.terrain.height(px, pz) - 0.6, pz, 0.95 + R_() * 0.25);
    }
    const dens = this.gfx.q.props;
    // trees hug coastlines and groves, mirrored for fairness of cover
    for (let i = 0; i < 900 * dens; i++) {
      const x = R_() * N, z = R_() * N / 2;
      if (kind(x, z) !== LAND) continue;
      let coast = 9;
      for (let a = 0; a < 8; a++) for (let d = 1; d < 6; d++) if (kind(x + Math.cos(a * 0.785) * d, z + Math.sin(a * 0.785) * d) !== LAND) { coast = Math.min(coast, d); break; }
      const grove = noise(x * 0.12, z * 0.12, 31 + map.index);
      for (const [px, pz, flip] of [[x, z, 0], [N - x, N - z, 1]]) {
        const y = this.terrain.height(px, pz) - 0.1;
        const r1 = (i * 0.618) % 1;
        if (clearOf(px, pz) && coast <= 3 && grove > 0.42 && r1 < 0.55) {
          // keep the lane between home and centre open
          const h = map.homes[flip], t = ((px - h.x) * (48 - h.x) + (pz - h.z) * (48 - h.z)) / ((48 - h.x) ** 2 + (48 - h.z) ** 2);
          const off = Math.hypot(px - (h.x + (48 - h.x) * t), pz - (h.z + (48 - h.z) * t));
          if (off > 6) { put(T.trees[i % T.trees.length], px, y, pz, 0.7 + r1 * 0.6, i + flip * 3.14); continue; }
        }
        if (r1 > 0.9 && clearOf(px, pz, -1)) put('bush:' + map.theme, px, y, pz, 0.6 + (i % 5) * 0.12, i);
        else if (r1 > 0.6 && this.gfx.q.props > 0.4) put('tuft:' + map.theme, px, y, pz, 0.8 + (i % 4) * 0.2, i);
      }
    }
    // distant sea stacks frame the board
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * 6.283 + R_() * 0.45, d = 105 + R_() * 70;
      put('stack:' + (map.theme + 3 * (i % 3)), 48 + Math.cos(a) * d, -2 - R_() * 3, 48 + Math.sin(a) * d, 0.9 + R_() * 1.3);
    }
    for (const [id, list] of groups) {
      const key = id.split('|')[0];
      const b = new Batch(this.gfx, model(key, key.startsWith('stack') || key.startsWith('tree') || key.startsWith('palm') ? 0.5 : this.gfx.q.detail), list.length, !key.startsWith('tuft') && !key.startsWith('stack'));
      for (const [x, y, z, s, ry] of list) b.push(mat(x, y, z, ry, s), WHITE, 0, 0, 0, 0, 0, R_());
      b.flush(); b.mesh.computeBoundingSphere(); b.mesh.boundingSphere.radius += 2; b.mesh.frustumCulled = !key.startsWith('stack'); this.statics.push(b);
    }
  }
  ground(x, z) { return this.terrain.height(x, z); }
  floor(x, z) { return Math.max(this.terrain.height(x, z), this.tide - 0.35); }
  surf(x, z) { return Math.max(this.terrain.height(x, z), this.tide) + 0.12; }

  // ---------- camera ----------
  get camera() { return this.gfx.cam; }
  updateCamera(dt) {
    const c = this.cam, cam = this.gfx.cam;
    this.trauma = Math.max(0, this.trauma - F.traumaDecayPerSec * dt);
    const sh = F.on.shake ? this.trauma * this.trauma * this.shakeK : 0, t = this.time * 40;
    const ox = sh * F.shakeMaxCells * (Math.sin(t) + Math.sin(t * 1.7) * 0.5), oz = sh * F.shakeMaxCells * (Math.sin(t * 1.3 + 2) + Math.sin(t * 2.3) * 0.5);
    if (c.free) {
      const f = c.free;
      cam.fov = f.fov || 40; cam.position.set(f.pos[0] + ox, f.pos[1] + oz * 0.5, f.pos[2] + oz); cam.up.set(0, 1, 0); cam.lookAt(f.at[0], f.at[1], f.at[2]);
      this.focus = _v.set(f.at[0], 0, f.at[2]); this.focusR = f.r || 48;
    } else {
      c.dist += (c.tdist - c.dist) * damp(F.camZoomK, dt);
      const k = clamp((c.dist - F.camMinDist) / (F.camMaxDist - F.camMinDist), 0, 1);
      const pitch = (lerp(F.camPitchNearDeg, F.camPitchFarDeg, k) * Math.PI) / 180;
      // portrait screens pull back so the field stays readable
      const asp = cam.aspect, d = c.dist * (asp < 1 ? lerp(1.45, 1, clamp((asp - 0.45) / 0.55, 0, 1)) : 1);
      cam.fov = F.camFovDeg;
      const hz = Math.cos(pitch) * d;
      cam.position.set(c.x + Math.sin(c.yaw) * hz + ox, Math.sin(pitch) * d + 1, c.z + Math.cos(c.yaw) * hz + oz);
      cam.up.set(0, 1, 0); cam.lookAt(c.x + ox, 1, c.z + oz);
      if (sh) cam.rotateZ(sh * F.shakeRollDeg * 0.01745 * Math.sin(t * 0.9));
      this.focus = _v.set(c.x - Math.sin(c.yaw) * d * 0.12, 0, c.z - Math.cos(c.yaw) * d * 0.12); this.focusR = d * (asp > 1.2 ? 0.85 : 0.7);
    }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  toScreen(x, y, z, out = {}) {
    _p.set(x, y, z).project(this.gfx.cam);
    out.x = (_p.x * 0.5 + 0.5) * this.gfx.w; out.y = (-_p.y * 0.5 + 0.5) * this.gfx.h; out.ok = _p.z < 1 && _p.z > -1;
    return out;
  }
  toGround(sx, sy, h = 1) {
    const cam = this.gfx.cam;
    _p.set((sx / this.gfx.w) * 2 - 1, -(sy / this.gfx.h) * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize();
    const t = _p.y < -1e-3 ? (h - cam.position.y) / _p.y : 500;
    let x = cam.position.x + _p.x * t, z = cam.position.z + _p.z * t;
    if (this.terrain) { const g = Math.max(this.ground(x, z), this.tide ?? 0); const t2 = (g - cam.position.y) / Math.min(-1e-3, _p.y); x = cam.position.x + _p.x * t2; z = cam.position.z + _p.z * t2; }
    return { x, z };
  }
  shake(a, x, z) {
    if (x !== undefined) { const f = this.cam.free ? { x: this.cam.free.at[0], z: this.cam.free.at[2] } : this.cam; const d = Math.hypot(f.x - x, f.z - z); a *= clamp(1.3 - d / 30, 0, 1); }
    this.trauma = Math.min(1, this.trauma + a);
  }

  // ---------- state ----------
  // Called after each snapshot has been applied to the view.
  sync(view, gap) {
    const same = gap < 0 && this.view === view;
    this.view = view;
    if (!same) { this.snapGap = clamp(gap, 0.03, 1); this.snapT = 0; }
    for (const u of view.units.values()) {
      let e = this.ents.get(u.id);
      if (!e) {
        e = { id: u.id, b: false, side: u.side, role: u.role, f: view.factions[u.side], x: u.x, z: u.z, face: u.face, ph: this.rand() * 6, walk: 0, atk: 1, flash: 0, kick: 0, kx: 0, kz: 0,
          born: this.time, pop: this.started ? 0 : 1, hp: u.hp, lag: u.hp, lagT: 0, seed: this.rand(), sel: 0, r: u.r };
        e.key = `u:${e.f}:${e.role}`;
        this.ents.set(u.id, e);
      }
      e.u = u; e.seen = view.tick;
      if (same && e.tx !== undefined) { this.track(e, u.hp); continue; }
      e.fx = e.x; e.fz = e.z; e.tx = u.x; e.tz = u.z;
      if (Math.hypot(e.tx - e.x, e.tz - e.z) > 6) { e.fx = e.x = e.tx; e.fz = e.z = e.tz; }
      this.track(e, u.hp);
    }
    for (const b of view.blds.values()) {
      let e = this.ents.get(b.id);
      // The finished simulation keeps the razed Citadel; let it fall here.
      if (b.type === 0 && view.winner >= 0 && view.reason === 'citadel' && b.side !== view.winner) {
        if (e) { this.corpse(e); this.ents.delete(b.id); }
        continue;
      }
      if (!e) {
        const f = view.factions[b.side];
        e = { id: b.id, b: true, side: b.side, type: b.type, f, x: b.x, z: b.z, key: `b:${f}:${b.type}`, face: bface(this.me, b.type), flash: 0, atk: 1, hp: b.hp, lag: b.hp, lagT: 0, seed: this.rand(), r: b.r, pop: 1, built: b.built, top: BLD_TOP[f][b.type] };
        e.y = this.ground(b.x, b.z);
        this.ents.set(b.id, e);
      }
      e.u = b; e.seen = view.tick;
      this.track(e, b.hp);
    }
    for (const [id, e] of this.ents) if (e.seen !== view.tick) {
      if (e.dying) this.corpse(e);
      this.ents.delete(id);
    }
    // causeways
    for (const r of view.roads) { let o = this.roads.get(r.id); if (!o) { o = { ...r, k: this.started ? 0 : 1 }; this.roads.set(r.id, o); o.dirty = true; } o.life = r.life; o.live = true; o.seen = view.tick; }
    for (const o of this.roads.values()) if (o.seen !== view.tick) o.live = false;
    this.started = true;
  }
  track(e, hp) {
    if (hp < e.hp - 0.004) { if (F.on.flash && this.time - (e.lastFlash || 0) > 0.12) { e.flash = 1; e.lastFlash = this.time; } e.lagT = F.barLagDelaySec; e.hurt = this.time; }
    e.hp = hp; if (hp > e.lag) e.lag = hp;
  }
  corpse(e) {
    if (!F.on.debris) return;
    e.dead = 0; this.corpses.push(e);
    if (this.corpses.length > 50) this.corpses.shift();
  }

  // ---------- events ----------
  muzzle(e) { return e.b ? e.y + e.top * 0.85 : (e.y || 0) + MUZZLE[e.f][e.role] * F.unitScale; }
  center(e) { return e.b ? e.y + Math.min(2, e.top * 0.4) : (e.y || 0) + (e.role === 5 ? 1.8 : 0.9) * (e.f === 2 && e.role === 5 ? 1.3 : 1); }
  later(t, fn) { this.timers.push({ t, fn }); }
  onEvent(ev) {
    const v = this.view; if (!v) return;
    const fx = this.fx, R_ = this.rand;
    switch (ev.e) {
      case 'atk': {
        const a = this.ents.get(ev.id), t = this.ents.get(ev.to);
        const f = v.factions[ev.side];
        const tx = t ? t.x : ev.x, tz = t ? t.z : ev.z, ty = t ? this.center(t) : this.floor(ev.x, ev.z) + 0.8;
        if (!a) { this.later(0.2, () => fx.burst(tx, ty, tz, SHOT[f], 4, 4)); return; }
        a.atk = 0; a.aim = Math.atan2(tz - a.z, tx - a.x); a.aimT = this.time;
        const def = a.b ? BUILDINGS[a.type] : UNITS[f][a.role];
        const col = SHOT[f];
        const d = Math.hypot(tx - a.x, tz - a.z) || 1, dx = (tx - a.x) / d, dz = (tz - a.z) / d;
        if (!def.shot) {
          a.kick = -F.lungeCells * (a.role === 5 ? 1.5 : 1); a.kx = dx; a.kz = dz;
          const hx = tx - dx * (t ? t.r : 0.4), hz = tz - dz * (t ? t.r : 0.4);
          this.later(0.08, () => {
            fx.burst(hx, ty, hz, f === 1 ? SHOT[1] : C('#fff0d0', 1.6), a.role === 5 ? 16 : 5, a.role === 5 ? 9 : 5, 0.25, 0.09);
            fx.flash(hx, ty, hz, col, a.role === 5 ? 2.2 : 0.7, 0.1, 0.8);
            if (t && !t.b && F.on.recoil) { t.kick = -F.knockCells; t.kx = dx; t.kz = dz; }
            if (a.role === 5) { this.ring(tx, tz, 3.2, col, 0.4); fx.puff(tx, this.floor(tx, tz), tz, DUST, 6, 4, 0.8, 1); this.shake(0.12, tx, tz); }
          });
          return;
        }
        if (!a.b && F.on.recoil) { a.kick = F.recoilCells * (a.role >= 4 ? 2 : 1); a.kx = dx; a.kz = dz; }
        const off = a.b ? 0 : (a.r + 0.5) * F.unitScale;
        const sx = a.x + dx * off, sz = a.z + dz * off, sy = this.muzzle(a);
        const dur = Math.max(0.1, d / def.shot);
        const big = a.role >= 4 || a.b;
        fx.flash(sx, sy, sz, col, big ? 1.6 : 0.8, 0.1);
        if (!a.b && ((f === 0 && a.role >= 3 && a.role !== 4) || (f === 2 && a.role === 5) || (f === 2 && a.role === 3))) {
          this.bolts.push({ ax: sx, ay: sy, az: sz, bx: tx, by: ty, bz: tz, t: 0, life: a.role === 5 ? 0.4 : 0.2, w: a.role === 5 ? 0.6 : 0.22, c: col, zig: f === 2 });
          this.impact(tx, ty, tz, f, a.role === 5 ? 2 : 0.6, t);
          return;
        }
        if (def.lob) fx.puff(sx, sy, sz, f === 1 ? C('#b8d890') : SMOKE2, 3, 1.5, 0.9, 0.7, 0.45);
        this.shots.push({ sx, sy, sz, tx, ty, tz, tgt: ev.to, t: 0, dur: def.lob ? Math.max(0.5, dur) : dur, lob: !!def.lob, f, c: col, size: big ? 1.8 : 1, arc: def.lob ? 3 + d * 0.35 : 0.2 });
        return;
      }
      case 'chain': this.bolts.push({ ax: ev.x, ay: this.floor(ev.x, ev.z) + 1, az: ev.z, bx: ev.x2, by: this.floor(ev.x2, ev.z2) + 1, bz: ev.z2, t: 0, life: 0.25, w: 0.25, c: SHOT[2], zig: true }); return;
      case 'die': {
        const e = this.ents.get(ev.id); if (e) e.dying = true;
        const f = v.factions[ev.side], y = this.floor(ev.x, ev.z), big = ev.k === 5 ? 3 : ev.k === 4 ? 1.8 : 1;
        const wet = this.ground(ev.x, ev.z) < this.tide;
        if (f === 1) { fx.burst(ev.x, y + 0.8, ev.z, SHOT[1], 10 * big, 5 * big, 0.6, 0.12); for (let i = fx.n(8 * big); i > 0; i--) fx.smoke.add(ev.x, y + 1, ev.z, (R_() - 0.5) * 6, 3 + R_() * 4, (R_() - 0.5) * 6, 1.2, 0.25, 0.15, i % 2 ? C('#ff8a6b') : C('#6fbf5a'), 1, 5, 1.5, 6); fx.puff(ev.x, y + 0.5, ev.z, C('#c8e0a0'), 3 * big, 2, 0.9, 0.8 * big, 0.4); }
        else this.explode(ev.x, y + 0.6, ev.z, 0.55 * big, SHOT[f]);
        if (wet) this.splash(ev.x, ev.z, big);
        if (big > 1) { this.shake(ev.k === 5 ? F.traumaChampion : 0.12, ev.x, ev.z); this.addScorch(ev.x, ev.z, 1.6 * big); }
        return;
      }
      case 'razed': {
        const e = this.ents.get(ev.id); if (e) e.dying = true;
        const r = BUILDINGS[ev.k].r, y = this.ground(ev.x, ev.z), n = ev.k === 0 ? 9 : 4;
        for (let i = 0; i < n; i++) this.later(i * 0.13, () => this.explode(ev.x + (R_() - 0.5) * r * 1.6, y + 0.5 + R_() * 2.5, ev.z + (R_() - 0.5) * r * 1.6, 1.6 + R_() + (ev.k === 0 ? 1 : 0), FIRE));
        fx.puff(ev.x, y + 0.5, ev.z, DUST, 16, 7, 2.2, 2.2, 0.6, 1.5);
        this.ring(ev.x, ev.z, r * 4, FIRE, 0.7);
        this.addScorch(ev.x, ev.z, r * 1.8);
        this.shake(ev.k === 0 ? F.traumaHq : F.traumaRaze, ev.x, ev.z);
        if (ev.k === 0) this.pillars.push({ x: ev.x, z: ev.z, t: 0, life: 2.5, c: this.lit(ev.side), w: 5 });
        return;
      }
      case 'place': fx.puff(ev.x, this.ground(ev.x, ev.z), ev.z, DUST, 10, 4, 0.9, 1.1, 0.5); this.ring(ev.x, ev.z, BUILDINGS[ev.k].r + 1.5, this.lit(ev.side), 0.4); return;
      case 'built': {
        const e = this.ents.get(ev.id); if (e) e.pop = 0;
        const y = this.ground(ev.x, ev.z);
        this.ring(ev.x, ev.z, BUILDINGS[ev.k].r + 3, GOLD, 0.6);
        for (let i = fx.n(18); i > 0; i--) { const a = R_() * 6.28, r = BUILDINGS[ev.k].r; fx.glow.add(ev.x + Math.cos(a) * r, y, ev.z + Math.sin(a) * r, 0, 3 + R_() * 4, 0, 0.8, 0.18, 0.05, GOLD, 1, 0, 1); }
        return;
      }
      case 'scrap': fx.puff(ev.x, this.ground(ev.x, ev.z), ev.z, DUST, 10, 4, 0.9, 1.2, 0.5); return;
      case 'trained': if (ev.side === this.me) { this.ring(ev.x, ev.z, ev.k === 5 ? 5 : 1.6, this.lit(ev.side), 0.5); if (ev.k === 5) this.pillars.push({ x: ev.x, z: ev.z, t: 0, life: 1.2, c: this.lit(ev.side), w: 1.6 }); } return;
      case 'rank': { const y = this.floor(ev.x, ev.z); for (let i = fx.n(10); i > 0; i--) fx.glow.add(ev.x + (R_() - 0.5), y + R_(), ev.z + (R_() - 0.5), 0, 3, 0, 0.7, 0.15, 0.05, GOLD, 1, 0); return; }
      case 'loot': {
        const y = this.floor(ev.x, ev.z);
        fx.burst(ev.x, y + 0.5, ev.z, GOLD, ev.c ? 24 : 8, ev.c ? 8 : 5, 0.5, 0.12);
        if (ev.c) { this.ring(ev.x, ev.z, 4, GOLD, 0.6); fx.flash(ev.x, y + 1, ev.z, GOLD, 3, 0.3); }
        if (ev.side === this.me) this.texts.push({ x: ev.x, y: y + 1.5, z: ev.z, s: `+${ev.k}`, t: 0, c: '#ffd75e', big: !!ev.c });
        return;
      }
      case 'capped': this.pillars.push({ x: ev.x, z: ev.z, t: 0, life: 1.6, c: this.lit(ev.side), w: 2.2 }); this.ring(ev.x, ev.z, 9, this.lit(ev.side), 0.9); fx.burst(ev.x, this.ground(ev.x, ev.z) + 6.4, ev.z, this.lit(ev.side), 30, 10, 0.8, 0.16, 4); return;
      case 'wind': this.pillars.push({ x: ev.x, z: ev.z, t: 0, life: 2.2, c: GOLD, w: 4 }); this.ring(ev.x, ev.z, 14, GOLD, 1); this.later(0.2, () => this.ring(ev.x, ev.z, 10, WHITE, 0.8)); fx.burst(ev.x, this.ground(ev.x, ev.z) + 3, ev.z, GOLD, 60, 16, 1.2, 0.2, 6); this.shake(0.5, ev.x, ev.z); return;
      case 'impact': return this.powerFx(ev);
      case 'sunk': this.splash(ev.x, ev.z, 3); return;
    }
  }
  impact(x, y, z, f, k, t) {
    const fx = this.fx;
    fx.flash(x, y, z, SHOT[f], 0.9 * k + 0.3, 0.14);
    fx.burst(x, y, z, SHOT[f], 4 + k * 5, 4 + k * 3, 0.3, 0.08 + k * 0.03);
    if (k > 1.5) this.ring(x, z, 2.6, SHOT[f], 0.35);
  }
  explode(x, y, z, k, c = FIRE) {
    const fx = this.fx, R_ = this.rand;
    fx.flash(x, y, z, C('#ffd9a0', 1.8), 1.8 * k, 0.16);
    fx.flash(x, y, z, c, 3 * k, 0.35, 0.7);
    for (let i = fx.n(5 * k + 2); i > 0; i--) fx.glow.add(x, y, z, (R_() - 0.5) * 5 * k, R_() * 4 * k, (R_() - 0.5) * 5 * k, 0.3 + R_() * 0.3, 0.9 * k, 0.3 * k, FIRE, 0.9, 0, 3);
    fx.burst(x, y, z, C('#ffb050', 2), 8 * k + 3, 7 + k * 4, 0.6, 0.1, 12);
    fx.puff(x, y, z, SMOKE, 3 * k + 1, 2 * k, 1.4 + k * 0.4, 0.9 * k + 0.3, 0.55, 1.6);
  }
  splash(x, z, k = 1) {
    const fx = this.fx, R_ = this.rand;
    for (let i = fx.n(10 * k); i > 0; i--) { const a = R_() * 6.28, s = (1 + R_() * 2.5) * Math.sqrt(k); fx.smoke.add(x, this.tide, z, Math.cos(a) * s, 3 + R_() * 4 * Math.sqrt(k), Math.sin(a) * s, 0.7, 0.16 * Math.sqrt(k) + 0.05, 0.08, FOAM, 0.9, 4, 0.5, 14); }
    this.marks.push({ x, z, r: 2 * k, t: 0, life: 0.8, c: FOAM, a: 0.6, soft: true });
  }
  ring(x, z, r, c, life = 0.5) { this.marks.push({ x, z, r, t: 0, life, c, a: 1 }); }
  addScorch(x, z, r) { if (!F.on.scorch || this.ground(x, z) < 0.3) return; this.scorch.push({ x, z, r, k: this.rand(), t: 0 }); if (this.scorch.length > F.maxScorch) this.scorch.shift(); }
  marker(x, z, kind) { this.marks.push({ x, z, r: 1.1, t: 0, life: F.markerSec, c: kind === 'attack' ? C('#ff5040', 2) : kind === 'amove' ? C('#ffb040', 2) : C('#60ffb0', 2), a: 1, shrink: true }); }

  powerFx(ev) {
    const fx = this.fx, R_ = this.rand, f = this.view.factions[ev.side];
    const key = ['raise', 'wave', 'sink', ['lance', 'bloom', 'squall'][f]][ev.k];
    const y = this.surf(ev.x, ev.z);
    if (key === 'raise') {
      const L = Math.hypot(ev.x2 - ev.x, ev.z2 - ev.z), n = Math.ceil(L / 2);
      for (let i = 0; i <= n; i++) this.later(i / n * 0.7, () => {
        const t = i / n, x = lerp(ev.x, ev.x2, t), z = lerp(ev.z, ev.z2, t);
        this.splash(x + (R_() - 0.5) * 3, z + (R_() - 0.5) * 3, 1.3);
        fx.puff(x, 1, z, DUST, 3, 3, 1.2, 1.4, 0.5, 2);
        fx.burst(x, 1, z, AETHER, 5, 7, 0.6, 0.14);
      });
      this.shake(F.traumaPower, ev.x, ev.z);
    } else if (key === 'wave') {
      this.waves.push({ x: ev.x, z: ev.z, x2: ev.x2, z2: ev.z2, t: 0, side: ev.side });
      this.shake(F.traumaPower * 0.8, ev.x, ev.z);
    } else if (key === 'lance') {
      this.pillars.push({ x: ev.x, z: ev.z, t: 0, life: 1.1, c: C('#ff9a20', 1.2), w: 3.4 });
      fx.flash(ev.x, y + 1, ev.z, C('#ffb050', 1.1), 5, 0.35);
      this.explode(ev.x, y + 0.5, ev.z, 1.8, C('#ff9020', 1.4));
      for (let i = 0; i < 6; i++) { const a = i * 1.047; this.later(0.08 + i * 0.04, () => fx.puff(ev.x + Math.cos(a) * 3.5, y + 0.4, ev.z + Math.sin(a) * 3.5, DUST, 3, 5, 1.3, 1.3, 0.45)); }
      fx.burst(ev.x, y + 0.5, ev.z, GOLD, 60, 18, 0.9, 0.18, 10);
      this.ring(ev.x, ev.z, 8, GOLD, 0.6); this.ring(ev.x, ev.z, 5.5, WHITE, 0.4);
      this.addScorch(ev.x, ev.z, 5);
      this.shake(0.7, ev.x, ev.z);
      this.glare = 0.07 * this.flashK;
    } else {
      const c = key === 'bloom' ? GREEN : key === 'squall' ? SHOT[2] : WATER;
      this.ring(ev.x, ev.z, 7, c, 0.7);
      fx.burst(ev.x, y + 0.5, ev.z, c, 30, 10, 0.7, 0.15);
      if (key === 'sink') this.splash(ev.x, ev.z, 3);
      this.shake(0.25, ev.x, ev.z);
    }
  }

  makeWave() {
    // a curling sheet, x across, animated in the vertex shader
    const g = new THREE.PlaneGeometry(1, 1, 24, 14);
    this.waveMat = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uOut: U.uOut, uExposure: U.uExposure, uNoise: U.uNoise, uSun: U.uSun, uSky: U.uSky, uA: { value: 1 }, uTint: { value: new THREE.Color() } },
      transparent: true, side: THREE.DoubleSide, depthWrite: false,
      vertexShader: `uniform float uTime; varying vec2 vQ; varying float vS;
      void main(){ vQ=uv; float x=(uv.x-.5)*2.; float t=uv.y;
        float env=smoothstep(1.,.55,abs(x))*(.9+.1*sin(x*7.+uTime*6.));
        // back slope up to the crest, then a lip thrown forward and down
        vec2 p;
        if(t<.5){ float k=t/.5; p=vec2(mix(-5.,0.,k), 3.2*k*k*(1.6-.6*k)); }
        else if(t<.8){ float k=(t-.5)/.3, a=k*2.6; p=vec2(sin(a)*1.6, 3.2-(1.-cos(a))*1.1); }
        else { float k=(t-.8)/.2; p=mix(vec2(sin(2.6)*1.6, 3.2-(1.-cos(2.6))*1.1), vec2(1.6,-.2), k); p.x-=sin(k*3.14)*.9; }
        p.y*=env; p.x=p.x*(.4+.6*env)-x*x*2.2;
        p.y+=sin(x*13.+uTime*9.+t*5.)*.12*t+sin(x*5.-uTime*4.)*.25*t*env;
        vS=t; gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,p.y,x*4.2,1.); }`,
      fragmentShader: `uniform float uTime,uA,uOut,uExposure; uniform sampler2D uNoise; uniform vec3 uSun,uSky,uTint; varying vec2 vQ; varying float vS;
      void main(){ float n=texture2D(uNoise,vec2(vQ.x*1.5,vQ.y*.6-uTime*1.2)).g; float n2=texture2D(uNoise,vec2(vQ.x*3.,vQ.y-uTime*2.)).a;
        vec3 c=mix(vec3(.01,.12,.30),vec3(.03,.40,.58),smoothstep(.1,.5,vS)*(1.-.6*smoothstep(.6,.95,vS))); c=c*(uSky*.6+uSun*.3)+uTint*.06;
        float st=texture2D(uNoise,vec2(vQ.x*5.,vQ.y*.25-uTime*1.5)).g;
        float foam=smoothstep(.43,.5,vS+(n-.5)*.2)*(1.-smoothstep(.55,.68,vS+(st-.5)*.25)*.9)+smoothstep(.9,1.,vS+(st-.5)*.12)*.9+smoothstep(.62,.8,st)*.22*smoothstep(.5,.65,vS)+smoothstep(.72,.88,n2*n*1.9)*.2;
        c*=1.-.35*smoothstep(.75,.9,vS); c=mix(c,vec3(.9,.97,1.)*(uSky*.55+uSun*.32),clamp(foam,0.,1.));
        float a=clamp(uA*smoothstep(0.,.25,vS+(n-.5)*.2)*smoothstep(1.,.8,abs(vQ.x-.5)*2.+(n-.5)*.15)*.93,0.,1.); c=max(c,0.);
        if(uOut>.5){ c*=uExposure; c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.); c=pow(c,vec3(1./2.2)); }
        gl_FragColor=vec4(c,a); }`,
    });
    this.waveGeo = g; this.waveMeshes = [];
  }

  // ---------- frame ----------
  frame(dt, ui = {}) {
    this.time += dt; U.uTime.value = this.time;
    const v = this.view, fx = this.fx, R_ = this.rand;
    this.snapT += dt;
    const gt = v ? v.t + Math.min(this.snapT, 0.3) : this.time;
    this.tide = this.tideOverride ?? tideAt(gt);
    U.uTide.value = this.tide; this.terrain.water.position.y = this.tide;
    this.updateCamera(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; t.t -= dt; if (t.t <= 0) { this.timers.splice(i, 1); t.fn(); } }
    for (const b of this.batches.values()) b.n = 0;
    if (v) {
      this.drawFog(dt, ui.noFog);
      this.drawRoads(dt);
      this.drawWorld(dt, ui);
      this.drawEnts(dt, ui);
      this.drawZones(dt);
    }
    this.drawFx(dt);
    if (ui.draw) ui.draw(this);
    for (const b of this.batches.values()) b.flush();
    fx.update(dt); fx.flush();
    if (this.gfx.post) { this.glare = Math.max(0, (this.glare || 0) - dt * 0.8); this.gfx.post.u.flash.value = this.glare; this.gfx.post.u.fade.value = this.fade || 0; }
    if (!this.skipRender) this.gfx.render(this.focus, this.focusR);
  }
  drawFog(dt, off) {
    U.uFogOn.value = off ? 0 : 1;
    if (off) return;
    const v = this.view, d = this.gfx.fogData, f = this.fogF, k = this.fogInit ? damp(6, dt) : 1;
    this.fogInit = true;
    if (this.fogTick !== v.tick || !this.fogInit || this.fogView !== v) {
      this.fogTick = v.tick; this.fogView = v;
      const B = this.fogB ||= new Float32Array(FOG * FOG * 2);
      for (let j = 0; j < FOG; j++) for (let i = 0; i < FOG; i++) {
        let a = 0, b = 0, w = 0;
        for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
          const ii = i + x, jj = j + y; if (ii < 0 || jj < 0 || ii >= FOG || jj >= FOG) continue;
          const q = (x ? 1 : 2) * (y ? 1 : 2), o = jj * FOG + ii; a += v.vis[o] * q; b += v.seen[o] * q; w += q;
        }
        const o = j * FOG + i; B[o * 2] = Math.min(1, a / w * 1.25); B[o * 2 + 1] = Math.min(1, b / w * 1.25);
      }
    }
    const B = this.fogB;
    for (let i = 0; i < FOG * FOG; i++) {
      f[i * 2] += (B[i * 2] - f[i * 2]) * k; f[i * 2 + 1] += (B[i * 2 + 1] - f[i * 2 + 1]) * k;
      d[i * 4] = f[i * 2] * 255; d[i * 4 + 1] = f[i * 2 + 1] * 255;
    }
    this.gfx.fogTex.needsUpdate = true;
  }
  drawRoads(dt) {
    let box = null;
    for (const [id, r] of this.roads) {
      const target = r.live ? 1 : 0;
      if (r.k !== target || r.dirty) {
        r.k = clamp(r.k + (r.live ? dt / 0.9 : -dt / 1.2), 0, 1); r.dirty = false;
        const b = [Math.min(r.x, r.x2), Math.min(r.z, r.z2), Math.max(r.x, r.x2), Math.max(r.z, r.z2)];
        box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b;
        if (!r.live && r.k <= 0) this.roads.delete(id);
      }
      if (r.live && r.life <= 6 && Math.sin(this.time * 12) > 0) this.fx.lit.line(DS.lane, r.x, r.z, r.x2, r.z2, 1.15, R.causewayWidth, C('#ff6040'), 0.5);
    }
    if (box) this.terrain.setRoads([...this.roads.values()], box);
  }
  drawWorld(dt, ui) {
    const v = this.view, fx = this.fx, map = this.map;
    map.lodes.forEach((l, i) => {
      const left = v.lodeLeft[i] ?? 1, y = this.ground(l.x, l.z);
      if (left > 0) { const s = 0.45 + 0.55 * Math.sqrt(left); this.batch('lode').push(mat(l.x, y - 0.1, l.z, i * 1.7, 0.6 + 0.4 * s, s), WHITE); }
      if (!l.home && left > 0 && ui.pads) {
        const taken = [...v.blds.values()].some(b => Math.hypot(b.x - l.px, b.z - l.pz) < 4);
        if (!taken) fx.lit.add(DS.dash, l.px, this.surf(l.px, l.pz), l.pz, 2, GOLD, 0.8, 0.08);
      }
    });
    map.spires.forEach((s, i) => {
      const st = v.spireState[i]; if (!st) return;
      const y = this.ground(s.x, s.z), col = this.col(st.owner);
      this.batch('spire').push(mat(s.x, y, s.z, 0.4, 1), col, 0, 0, 0, 0, 0, i * 0.3);
      const capSide = st.cap < 0 ? 0 : 1, amt = Math.abs(st.cap);
      fx.dec.add(DS.disc, s.x, y + 0.15, s.z, R.spireRadius, col, st.owner >= 0 ? 0.35 : 0.18);
      if (amt > 0.01) fx.lit.add(DS.arc, s.x, y + 0.2, s.z, R.spireRadius + 0.3, this.lit(capSide), st.contested ? 0.5 + 0.5 * Math.sin(this.time * 14) : 0.9, amt, -Math.PI / 2 + this.cam.yaw);
      else fx.dec.add(DS.dash, s.x, y + 0.2, s.z, R.spireRadius, WHITE, 0.5, 0.04);
      if (st.owner >= 0) fx.beams.add(s.x, y + 34, s.z, s.x, y + 6.5, s.z, 0.7, this.lit(st.owner), 0.4, 1);
    });
    for (const l of v.loot) {
      const y = this.floor(l.x, l.z);
      if (l.cache) { this.batch('cache').push(mat(l.x, y, l.z, l.id, 1.3), WHITE, 0, 0, 0, 0, 0, l.id * 0.1); fx.lit.add(DS.rune, l.x, this.surf(l.x, l.z), l.z, 2.2, GOLD, 0.35); }
      else this.batch('salvage', false).push(mat(l.x, y + Math.sin(this.time * 3 + l.id) * 0.08, l.z, this.time + l.id, 1 + Math.min(1, l.gold / 60)), WHITE);
    }
  }
  drawEnts(dt, ui) {
    const fx = this.fx, k = clamp(this.snapT / this.snapGap, 0, 1), sel = ui.sel, R_ = this.rand;
    const blob = !this.gfx.q.shadow;
    for (const e of this.ents.values()) {
      const u = e.u;
      e.flash = Math.max(0, e.flash - dt / F.hitFlashSec);
      e.atk = Math.min(1, e.atk + dt / (e.role >= 4 ? 0.6 : 0.35));
      if (e.lagT > 0) e.lagT -= dt; else e.lag = Math.max(e.hp, e.lag - F.barLagDrainPerSec * dt);
      if (e.pop < 1) e.pop = Math.min(1, e.pop + dt / F.spawnPopSec);
      const col = this.col(e.side), selected = sel && sel.has(e.id), hov = ui.hover === e.id;
      const fl = e.flash * (e.b ? 0.22 : 0.55) * this.flashK + (hov ? 0.12 : 0);
      if (e.b) {
        e.built += (u.built - e.built) * damp(8, dt);
        if (Math.abs(u.built - e.built) < 0.01 || u.built - e.built > 0.3) e.built = u.built;
        const pop = F.on.squash && e.pop < 1 ? 1 + Math.sin(e.pop * Math.PI) * 0.08 : 1;
        const building = u.built < 1;
        this.batch(e.key).push(mat(e.x, e.y - 0.05, e.z, e.face, 1 / Math.sqrt(pop), pop), col, 0, 0, 0, e.atk < 1 ? e.atk : 0, fl, e.seed, building ? 0.3 + e.built * e.top : 0, u.ghost ? 1 : 0);
        if (building) {
          this.batch('scaffold', false).push(mat(e.x, e.y, e.z, e.face, e.r * 1.05, Math.max(1, e.top * 0.7)), WHITE);
          if (R_() < dt * 8) fx.burst(e.x + (R_() - 0.5) * e.r * 1.5, e.y + e.built * e.top, e.z + (R_() - 0.5) * e.r * 1.5, AETHER, 3, 3, 0.4, 0.08);
        } else if (!u.ghost && u.hp < 0.5 && R_() < dt * (u.hp < 0.25 ? 10 : 4) * fx.scale) {
          const x = e.x + (R_() - 0.5) * e.r, z = e.z + (R_() - 0.5) * e.r, y = e.y + e.top * 0.4;
          fx.smoke.add(x, y, z, 0.6, 2.2, 0.3, 2.2, 0.5, 1.6, SMOKE, 0.5, 1, 0.5);
          if (u.hp < 0.3) fx.glow.add(x, y, z, 0, 1.5, 0, 0.5, 0.7, 0.2, FIRE, 0.9, 0);
        }
        if (blob) fx.dec.add(DS.blob, e.x, e.y + 0.1, e.z, e.r * 1.5, BLACK, 0.35);
        if (!selected) fx.dec.add(e.side === this.me ? DS.ring : DS.bracket, e.x, e.y + 0.14, e.z, e.r + 0.5, col, 0.4, 0.04);
        if (selected || hov) fx.lit.add(e.side === this.me ? DS.ring : DS.bracket, e.x, e.y + 0.2, e.z, e.r + 0.7, e.side === this.me ? GREEN : this.lit(e.side), selected ? 1 : 0.5, 0.05, this.time * 0.5);
        if (e.type === 0 && ((e.side === this.me && this.view.windT > 0) || (e.side !== this.me && this.view.foeWindT > 0))) {
          fx.lit.add(DS.rune, e.x, e.y + 0.3, e.z, 6, GOLD, 0.9);
          for (let i = 0; i < 6; i++) { const a = i * 1.047 + this.time; fx.beams.add(e.x + Math.cos(a) * 4, e.y, e.z + Math.sin(a) * 4, e.x + Math.cos(a) * 3, e.y + 9, e.z + Math.sin(a) * 3, 0.5, GOLD, 0.4); }
        }
        continue;
      }
      // units
      const px = e.x, pz = e.z;
      e.x = lerp(e.fx, e.tx, k); e.z = lerp(e.fz, e.tz, k);
      const sp = dt > 0 ? Math.hypot(e.x - px, e.z - pz) / dt : 0;
      const moving = (u.fl & F_MOVE) ? 1 : 0;
      e.walk += (moving - e.walk) * damp(10, dt);
      e.ph += dt * (4 + Math.min(sp, 8) * 2.2) * (e.role === 5 ? 0.6 : 1) * (moving ? 1 : 0.2);
      const want = (u.fl & F_FIGHT) && this.time - (e.aimT ?? -9) < 1.5 && !moving ? e.aim : u.face;
      e.face += wrap(want - e.face) * damp(F.turnK, dt);
      e.kick *= Math.exp(-12 * dt);
      const g = this.ground(e.x, e.z), wet = g < this.tide - 0.1;
      const hover = e.f === 2 && (e.role === 0 || e.role === 2 || e.role >= 4) || (e.role === 0);
      const ty = hover ? Math.max(g, this.tide) : Math.max(g, this.tide - 0.45);
      e.y = e.y === undefined ? ty : e.y + (ty - e.y) * damp(12, dt);
      if (wet && moving && R_() < dt * 6 * fx.scale) fx.smoke.add(e.x, this.tide + 0.1, e.z, (R_() - 0.5) * 2, 1.5 + R_(), (R_() - 0.5) * 2, 0.4, 0.14, 0.05, FOAM, 0.8, 4, 0, 9);
      else if (!wet && moving && e.role >= 4 && R_() < dt * 5 * fx.scale) fx.smoke.add(e.x, e.y + 0.2, e.z, 0, 0.5, 0, 0.8, 0.3, 0.9, DUST, 0.25, 1, 1);
      if (wet && (moving || R_() < 0.02) && R_() < dt * 2) this.marks.push({ x: e.x, z: e.z, r: e.r * 2.2, t: 0, life: 0.7, c: FOAM, a: 0.35, soft: true });

      const s = F.unitScale * (e.role === 5 ? 0.92 : 1) * (F.on.squash && e.pop < 1 ? Math.max(0.01, easeBack(e.pop)) : 1);
      const x = e.x - e.kx * e.kick, z = e.z - e.kz * e.kick;
      const bob = Math.abs(Math.sin(e.ph)) * 0.06 * e.walk * (hover ? 0 : 1);
      const breathe = 1 + Math.sin(this.time * 2.5 + e.seed * 9) * 0.012;
      this.batch(e.key).push(mat(x, e.y + bob, z, -e.face, s, s * breathe, -0.07 * e.walk), col, 0, e.ph, e.walk, e.atk < 1 ? e.atk : 0, fl, e.seed);
      if (u.fl & F_CARRY) this.batch('crystal', false).push(mat(x, e.y + 1.75 * s, z, this.time * 3, 1.3), WHITE, 0, 0, 0, 0, 0, e.seed);
      const gy = Math.max(g, this.tide) + 0.1, rr = e.r * 1.35 + 0.15;
      if (blob) fx.dec.add(DS.blob, e.x, gy - 0.02, e.z, rr * 1.2, BLACK, 0.4);
      const mine = e.side === this.me;
      if (selected) {
        e.sel = Math.min(1, e.sel + dt / F.selectPulseSec);
        fx.lit.add(DS.ring, e.x, gy, e.z, rr * (1.5 - 0.5 * easeOut(e.sel)), mine ? GREEN : this.lit(e.side), 1, 0.12);
      } else {
        e.sel = 0;
        // Enemies wear a broken ring so sides read without colour.
        fx.dec.add(mine ? DS.ring : DS.bracket, e.x, gy, e.z, rr, col, mine ? 0.55 : 1, 0.09, mine ? 0 : e.seed * 6);
        if (hov) fx.lit.add(DS.ring, e.x, gy, e.z, rr * 1.1, mine ? GREEN : this.lit(e.side), 0.6, 0.1);
      }
      if (u.fl & F_HASTE && R_() < dt * 20) fx.glow.add(e.x, e.y + 0.5 + R_(), e.z, 0, 0.5, 0, 0.35, 0.25, 0.05, AETHER, 0.7, 0);
      if (u.fl & F_SLOW) fx.dec.add(DS.dash, e.x, gy + 0.02, e.z, rr * 0.8, C('#9ad0ff'), 0.7, 0.15);
      if (u.rank > 0 && e.role === 5 || u.rank >= 3) fx.lit.add(DS.ring, e.x, gy, e.z, rr * 1.25, GOLD, 0.35, 0.06);
    }
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const e = this.corpses[i]; e.dead += dt;
      const life = e.b ? 1.6 : e.role >= 4 ? 3 : F.corpseSec;
      if (e.dead > life) { this.corpses.splice(i, 1); continue; }
      const col = this.col(e.side);
      if (e.b) {
        const t = e.dead / life, j = (1 - t) * 0.15;
        this.batch(e.key).push(mat(e.x + (R_() - 0.5) * j, e.y - t * t * e.top, e.z + (R_() - 0.5) * j, e.face, 1 - t * 0.2, 1, t * 0.25, t * 0.15), col, 0, 0, 0, 0, (1 - t) * 0.4 * this.flashK, e.seed, 0, 0);
        continue;
      }
      const fall = easeOut(Math.min(1, e.dead / 0.45)), sink = Math.max(0, (e.dead - life + 1)) * 1.2;
      const s = F.unitScale * (e.role === 5 ? 0.92 : 1), machine = e.role >= 4 || (e.f !== 1 && e.role !== 1 && e.role !== 3);
      const tip = machine ? 0.35 : 1.45;
      this.batch(e.key).push(mat(e.x, e.y - sink + (machine ? 0 : fall * 0.15) - (e.f === 2 && e.role === 5 ? fall * 1.2 : 0), e.z, -e.face, s * (1 - fall * (machine ? 0.15 : 0)), s, fall * tip * (e.seed > 0.5 ? 1 : 0.9), machine ? fall * 0.3 : 0), col, 0, 0, 0, 0, Math.max(0, 0.6 - e.dead * 3) * this.flashK, e.seed, 0, 0);
    }
  }
  drawZones(dt) {
    const fx = this.fx, R_ = this.rand, v = this.view;
    for (const zn of v.zones) {
      const t = zn.t + Math.min(this.snapT, 0.25), y = this.surf(zn.x, zn.z) + 0.1, mine = zn.side === this.me;
      const warn = mine ? C('#58c8ff', 1.0) : C('#ff4030', 1.5);
      if (t < 0) {
        const k = clamp(1 + t / zn.delay, 0, 1);
        if (zn.key === 'raise' || zn.key === 'wave') fx.lit.line(DS.lane, zn.x, zn.z, zn.x2, zn.z2, Math.max(y, 1.4), zn.r, warn, 0.9, k);
        else {
          fx.lit.add(DS.tele, zn.x, y, zn.z, zn.r, warn, 0.9, k);
          if (zn.key === 'lance') { fx.beams.add(zn.x, y, zn.z, zn.x, y + 60, zn.z, 0.15 + k * 0.5, GOLD, 0.5 + k * 0.5); if (R_() < 0.5) { const a = R_() * 6.28; fx.glow.add(zn.x + Math.cos(a) * zn.r, y + 0.3, zn.z + Math.sin(a) * zn.r, -Math.cos(a) * zn.r * 2, 1, -Math.sin(a) * zn.r * 2, 0.5, 0.2, 0.1, GOLD, 1, 0); } }
        }
        continue;
      }
      const fade = clamp(Math.min(t * 3, (zn.dur - t) * 1.5), 0, 1);
      const emit = (rate) => fx.n(rate * dt);
      if (zn.key === 'sink') {
        fx.dec.add(DS.swirl, zn.x, y, zn.z, zn.r, C('#0b3a66'), 0.85 * fade);
        fx.lit.add(DS.swirl, zn.x, y + 0.05, zn.z, zn.r, C('#3fb8ff'), 0.4 * fade, 0, 1);
        for (let i = emit(50); i > 0; i--) { const a = R_() * 6.28, r = zn.r * (0.5 + R_() * 0.5); fx.smoke.add(zn.x + Math.cos(a) * r, y + 0.2, zn.z + Math.sin(a) * r, -Math.sin(a) * 7 - Math.cos(a) * 3, 0.6, Math.cos(a) * 7 - Math.sin(a) * 3, 0.7, 0.2, 0.5, FOAM, 0.6, 1, 0.5); }
      } else if (zn.key === 'bloom') {
        fx.dec.add(DS.disc, zn.x, y, zn.z, zn.r, C('#3fbf5a'), 0.6 * fade);
        fx.lit.add(DS.rune, zn.x, y + 0.05, zn.z, zn.r, GREEN, 0.8 * fade, 0, this.time * 0.2);
        for (let i = emit(40); i > 0; i--) { const a = R_() * 6.28, r = Math.sqrt(R_()) * zn.r; fx.glow.add(zn.x + Math.cos(a) * r, y, zn.z + Math.sin(a) * r, 0, 1.5 + R_() * 2, 0, 1.2, 0.22, 0.05, i % 3 ? GREEN : C('#ff9ac0', 1.5), 1, 0); }
        for (let i = emit(14); i > 0; i--) { const a = R_() * 6.28, r = Math.sqrt(R_()) * zn.r; fx.smoke.add(zn.x + Math.cos(a) * r, y + 0.3, zn.z + Math.sin(a) * r, Math.cos(a + 1.5) * 2, 2, Math.sin(a + 1.5) * 2, 1.4, 0.3, 0.2, i % 2 ? C('#ff8aa0') : C('#8fe06a'), 1, 5, 0.5); }
      } else if (zn.key === 'squall') {
        fx.dec.add(DS.blob, zn.x, y, zn.z, zn.r * 1.2, C('#101830'), 0.6 * fade);
        fx.lit.add(DS.dash, zn.x, y + 0.05, zn.z, zn.r, SHOT[2], 0.6 * fade, 0.04);
        for (let i = emit(16); i > 0; i--) { const a = R_() * 6.28, r = Math.sqrt(R_()) * zn.r; fx.smoke.add(zn.x + Math.cos(a) * r, y + 9 + R_(), zn.z + Math.sin(a) * r, 1, 0, 0.5, 1.6, 2.5, 3.5, C('#4a5068'), 0.55 * fade, 1); }
        for (let i = emit(90); i > 0; i--) { const a = R_() * 6.28, r = Math.sqrt(R_()) * zn.r; fx.glow.add(zn.x + Math.cos(a) * r, y + 8, zn.z + Math.sin(a) * r, 2, -28, 1, 0.28, 0.03, 0.03, C('#8fb8ff'), 0.6, 2); }
        if (R_() < dt * 9) { const a = R_() * 6.28, r = Math.sqrt(R_()) * zn.r * 0.9, x = zn.x + Math.cos(a) * r, z = zn.z + Math.sin(a) * r; this.bolts.push({ ax: x + 1, ay: y + 10, az: z, bx: x, by: y, bz: z, t: 0, life: 0.18, w: 0.35, c: SHOT[2], zig: true, jit: 1 }); fx.flash(x, y + 0.5, z, SHOT[2], 3, 0.2, 0.5 + this.flashK * 0.5); fx.burst(x, y + 0.2, z, SHOT[2], 8, 7, 0.3); }
      }
    }
  }
  drawFx(dt) {
    const fx = this.fx, R_ = this.rand;
    for (const s of this.scorch) { s.t += dt; fx.dec.add(DS.scorch, s.x, this.ground(s.x, s.z) + 0.08, s.z, s.r, C('#15100c'), 0.55 * clamp(1 - (s.t - 40) / 10, 0, 1), s.k); }
    if (this.scorch.length && this.scorch[0].t > 50) this.scorch.shift();
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]; m.t += dt; const u = m.t / m.life;
      if (u >= 1) { this.marks.splice(i, 1); continue; }
      const r = m.shrink ? m.r * (1.3 - u) : m.r * (0.2 + 0.8 * easeOut(u));
      (m.soft ? fx.dec : fx.lit).add(DS.ring, m.x, this.surf(m.x, m.z) + 0.05, m.z, Math.max(0.05, r), m.c, m.a * (1 - u), m.shrink ? 0.18 : 0.1);
      if (m.shrink) fx.lit.add(DS.blob, m.x, this.surf(m.x, m.z) + 0.05, m.z, 0.4, m.c, 1 - u);
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.t += dt;
      const tg = !s.lob && this.ents.get(s.tgt); if (tg) { s.tx = tg.x; s.tz = tg.z; }
      const u = Math.min(1, s.t / s.dur);
      const at = q => [lerp(s.sx, s.tx, q), lerp(s.sy, s.ty, q) + Math.sin(q * Math.PI) * s.arc, lerp(s.sz, s.tz, q)];
      const [x, y, z] = at(u), [px, py, pz] = at(Math.max(0, u - (s.lob ? 0.12 : 0.35)));
      fx.beams.add(px, py, pz, x, y, z, 0.17 * s.size * (s.lob ? 1.5 : 1), s.c, 1, 1);
      if (s.lob) { fx.glow.add(x, y, z, 0, 0, 0, 0.03, 0.7, 0.7, s.c, 1, 0); if (R_() < 0.7 * fx.scale) (s.f === 1 ? fx.glow : fx.smoke).add(x, y, z, 0, 0.2, 0, 0.5, 0.2, s.f === 1 ? 0.05 : 0.45, s.f === 1 ? s.c : SMOKE2, s.f === 1 ? 0.8 : 0.35, s.f === 1 ? 0 : 1); fx.dec.add(DS.ring, s.tx, this.surf(s.tx, s.tz), s.tz, 2 * (1.2 - u * 0.2), s.f === 1 ? C('#80c040') : C('#ff7030'), 0.25 * u, 0.06); }
      if (u >= 1) {
        this.shots.splice(i, 1);
        if (s.lob) {
          const g = this.floor(s.tx, s.tz);
          if (s.f === 1) { fx.flash(x, g + 0.5, z, s.c, 3, 0.25); fx.burst(x, g + 0.5, z, s.c, 16, 8, 0.5, 0.13); fx.puff(x, g + 0.4, z, C('#a8d070'), 6, 3, 1.3, 1.2, 0.5); }
          else this.explode(x, g + 0.4, z, 1.1, s.c);
          if (this.ground(x, z) < this.tide) this.splash(x, z, 1.5); else this.addScorch(x, z, 1.5);
          this.ring(x, z, 2.6, s.c, 0.35); this.shake(F.traumaSiege, x, z);
          this.onBoom?.(x, z);
        } else this.impact(x, y, z, s.f, s.size > 1 ? 1 : 0.6);
      }
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]; b.t += dt; const a = 1 - b.t / b.life;
      if (a <= 0) { this.bolts.splice(i, 1); continue; }
      if (b.zig) fx.beams.bolt(b.ax, b.ay, b.az, b.bx, b.by, b.bz, b.w, b.c, a, R_, 7, b.jit || 0.45);
      else fx.beams.add(b.ax, b.ay, b.az, b.bx, b.by, b.bz, b.w * (0.5 + a * 0.5), b.c, a);
    }
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const p = this.pillars[i]; p.t += dt; const u = p.t / p.life;
      if (u >= 1) { this.pillars.splice(i, 1); continue; }
      const y = this.floor(p.x, p.z), w = p.w * (u < 0.1 ? u / 0.1 : 1 - (u - 0.1) / 0.9);
      fx.beams.add(p.x, y + 70, p.z, p.x, y - 1, p.z, w, p.c, 1 - u * 0.5, 0.6);
      fx.beams.add(p.x, y + 70, p.z, p.x, y - 1, p.z, w * 0.3, WHITE, (1 - u) * 0.5, 0.3, 1);
      fx.lit.add(DS.blob, p.x, y + 0.3, p.z, p.w * 2, p.c, (1 - u) * 0.35);
    }
    // breakers
    let wi = 0;
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]; w.t += dt;
      const life = 1.35; if (w.t > life) { this.waves.splice(i, 1); continue; }
      let m = this.waveMeshes[wi];
      if (!m) { m = new THREE.Mesh(this.waveGeo, this.waveMat.clone()); for (const k of ['uTime', 'uOut', 'uExposure', 'uNoise', 'uSun', 'uSky']) m.material.uniforms[k] = U[k]; m.frustumCulled = false; m.renderOrder = 4; this.gfx.scene.add(m); this.waveMeshes.push(m); }
      wi++;
      const u = Math.min(1, w.t / 1.0), x = lerp(w.x, w.x2, u), z = lerp(w.z, w.z2, u), ang = Math.atan2(w.z2 - w.z, w.x2 - w.x);
      const a = Math.min(1, w.t * 6) * clamp((life - w.t) / 0.4, 0, 1);
      m.visible = true; m.position.set(x, this.surf(x, z) - 0.3, z); m.rotation.y = -ang; m.scale.set(1, 0.45 + 0.75 * Math.sin(Math.min(1, w.t / life) * Math.PI) ** 0.6, 1);
      m.material.uniforms.uA.value = a; m.material.uniforms.uTint.value.copy(this.col(w.side));
      const nx = -Math.sin(ang), nz = Math.cos(ang);
      for (let k = fx.n(160 * dt); k > 0; k--) { const o = (R_() - 0.5) * 7; const top = 3.2 * m.scale.y * clamp((1 - Math.abs(o) / 4.2) / 0.45, 0, 1); fx.smoke.add(x + nx * o + Math.cos(ang), m.position.y + top * (0.8 + R_() * 0.3), z + nz * o + Math.sin(ang), Math.cos(ang) * 8 + (R_() - 0.5) * 3, 2 + R_() * 4, Math.sin(ang) * 8 + (R_() - 0.5) * 3, 0.6, 0.16, 0.06, FOAM, 0.8, 4, 0.5, 14); }
      for (let k = fx.n(40 * dt); k > 0; k--) { const o = (R_() - 0.5) * 7; fx.smoke.add(x + nx * o - Math.cos(ang) * 3, m.position.y + 0.4, z + nz * o - Math.sin(ang) * 3, 0, 0.8, 0, 0.8, 0.6, 1.5, FOAM, 0.22, 1, 1); }
      fx.dec.line(DS.beamline, w.x, w.z, x, z, this.surf(x, z) + 0.05, 3, C('#bfefff'), 0.35 * a);
    }
    for (; wi < this.waveMeshes.length; wi++) this.waveMeshes[wi].visible = false;
    for (let i = this.texts.length - 1; i >= 0; i--) { const t = this.texts[i]; t.t += dt; if (t.t > 1.2) this.texts.splice(i, 1); }
  }
}
