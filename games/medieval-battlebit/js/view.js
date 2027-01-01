// Turns battle state and events into pictures.
import { Renderer, norm3 } from './gfx/gl.js';
import { M, mTRS } from './gfx/mesh.js';
import { buildTerrain, buildWater, buildScenery, Structures, cloudMesh, MAT_COL } from './gfx/level.js';
import { buildModels } from './gfx/models.js';
import { drawSoldier, drawVehicle, TEAM_LIN } from './gfx/pose.js';
import { FX, lin } from './gfx/fx.js';
import { ViewModel } from './gfx/hands.js';
import { T, F } from '../core/tuning.js';
import { WEAPONS, WID, VEHICLES, CLASSES } from '../core/data.js';
import { POINTS, BASES, ground, getMap, WATER, MAT } from '../core/map.js';
import { DEAD, ALIVE, DOWN, GK, ACT, barrageSpot } from '../core/sim.js';
import { clamp, lerp, damp, wrap, fx, fz, yawTo, rng, noise2 } from '../core/util.js';

export const SKIES = [
  { name: 'Morning', sun: [-0.5, 0.56, 0.42], sunCol: [2.7, 2.2, 1.65], sky: [0.3, 0.38, 0.52], gnd: [0.17, 0.14, 0.11], fog: [0.5, 0.6, 0.74], fogSun: [1.1, 0.82, 0.55], zenith: [0.07, 0.2, 0.55], fogP: [0.0019, 0.01, 0, 0.9], exposure: 0.82, sat: 1.05 },
  { name: 'Golden hour', sun: [0.62, 0.3, -0.5], sunCol: [3.1, 1.9, 1.05], sky: [0.3, 0.31, 0.46], gnd: [0.2, 0.13, 0.1], fog: [0.62, 0.5, 0.5], fogSun: [1.5, 0.8, 0.38], zenith: [0.1, 0.17, 0.42], fogP: [0.0024, 0.012, 0, 0.92], exposure: 0.9, sat: 1.08 },
  { name: 'High noon', sun: [0.3, 0.8, 0.45], sunCol: [2.6, 2.45, 2.2], sky: [0.32, 0.4, 0.54], gnd: [0.18, 0.16, 0.12], fog: [0.55, 0.68, 0.85], fogSun: [0.95, 0.92, 0.85], zenith: [0.05, 0.2, 0.62], fogP: [0.0015, 0.01, 0, 0.9], exposure: 0.78, sat: 1.05 },
];
const MAT_LIN = MAT_COL.map(lin);
const NEUTRAL = [0.75, 0.72, 0.65];

export class View {
  constructor(canvas, quality) {
    const R = this.R = new Renderer(canvas, quality); this.q = R.q;
    const map = this.map = getMap();
    this.groundTex = buildTerrain(R, this.q.detail); buildWater(R);
    this.structs = new Structures(R); buildScenery(R, this.q.detail);
    this.models = buildModels(); this.B = {};
    for (const k in this.models) this.B[k] = R.batch(this.models[k], k === 'cube' || k === 'shard' || k === 'flag' ? 256 : 32, { cast: !/^(p_|glowcube|cube)/.test(k) });
    this.clouds = [0, 1, 2].map(i => R.batch(cloudMesh(i * 17 + 3), 8, { cast: false }));
    const r = rng(4); this.cloudAt = Array.from({ length: this.q.detail ? 16 : 6 }, (_, i) => ({ a: i * 2.4, d: r.range(250, 650), y: r.range(130, 210), s: r.range(0.8, 1.8), k: i % 3 }));
    this.fx = new FX(R, this.B, this.q.parts); this.vm = new ViewModel(R, this.models);
    this.cam = { x: 0, y: 30, z: 80, yaw: 0, pitch: -0.2, roll: 0, fov: 70 };
    this.opts = { shake: 1, flash: 1, motion: 1, fov: T.fovDeg };
    this.m = M(); this.m2 = M(); this.time = 0; this.rand = rng(11);
    this.fires = map.props.filter(p => p.kind === 'campfire').map(p => ({ x: p.x, y: ground(p.x, p.z) + 0.3, z: p.z }));
    const ch = map.pieces.find(p => p.kind === 'chimney'); if (ch) this.chimney = { x: ch.cx, y: ch.y1, z: ch.cz };
    this.setSky(0); this.reset();
  }
  setSky(i) { const s = SKIES[i % SKIES.length]; this.sky = i % SKIES.length; Object.assign(this.R.env, s, { sun: norm3(s.sun) }); }
  reset() {
    this.an = []; this.van = []; this.corpses = []; this.wrecks = []; this.shots = []; this.stuck = []; this.falls = []; this.meteors = []; this.zones = []; this.smoulders = [];
    this.fx.clear(); this.trauma = 0; this.kickP = 0; this.kickY = 0; this.kickR = 0; this.fovK = 0; this.dip = 0; this.hitStop = 0; this.flashA = 0; this.camS = null; this.deathCam = null; this.hurtA = 0; this.ver = -1; this.look = [0, 0]; this.lastBoom = null;
  }
  resize(w, h, dpr) { this.R.resize(w, h, dpr); this.cw = w; this.ch = h; }
  addTrauma(a) { this.trauma = Math.min(1, this.trauma + a); }
  near(x, z, r = 120) { return Math.abs(x - this.cam.x) < r && Math.abs(z - this.cam.z) < r; }
  anim(i) { return this.an[i] ||= { phase: i, move: 0, act: 0, actN: -1, actT: 9, flash: 0, flinch: 0, lie: 0, alt2: false, life: -1, lx: 0, lz: 0, fallDir: 1, stag: 0 }; }

  // ------------------------------------------------------------ events
  handle(g, evs) {
    const w = g.world, me = g.me, fx = this.fx, P = g.p;
    for (const e of evs) {
      switch (e.type) {
        case 'worldswap': case 'round': { const keep = e.type === 'worldswap' && !e.live; if (!keep) this.reset(); else { this.shots = []; this.an.forEach(a => a && (a.life = -1)); } this.ver = -1; break; }
        case 'spawned': this.camS = null; this.deathCam = null; this.vm.kick = 0; break;
        case 'mounted': case 'dismounted': this.camS = null; break;
        case 'swing': { const W = WEAPONS[e.w], s = e.n === 1 ? -1 : 1; this.kickR += (e.n === 2 ? 0 : 0.022 * s) * (W.heavy ? 1.5 : 1); this.kickY += 0.012 * s; if (e.n === 2) this.kickP -= 0.02; break; }
        case 'fire': { const W = WEAPONS[e.w]; this.kickP += W.kind === 'lob' ? 0.06 : W.auto ? 0.006 : 0.018;
          if (W.kind === 'lob') { const d = P.aimDir(), [x, y, z] = P.eyePos(); const mx = x + d[0] * 1.3 + Math.cos(P.yaw) * 0.2, my = y + d[1] * 1.3 - 0.2, mz = z + d[2] * 1.3 - Math.sin(P.yaw) * 0.2;
            fx.glow(mx, my, mz, 0.9, [3, 1.4, 0.4], 0.1); fx.puff(mx, my, mz, { n: 5, col: [0.6, 0.58, 0.55], size: 0.25, speed: 1.2, life: 0.9, a: 0.4, spread: 0.1 }); this.addTrauma(0.3); }
          break; }
        case 'launch': { const d = P.veh >= 0 ? null : [Math.cos(P.yaw), -Math.sin(P.yaw)]; if (d) { const k = 1 - P.ads * 0.8; e.p.vxo = d[0] * 0.18 * k - (WEAPONS[e.p.w].thrown ? d[0] * 0.4 : 0); e.p.vzo = d[1] * 0.18 * k - (WEAPONS[e.p.w].thrown ? d[1] * 0.4 : 0); e.p.vyo = -0.16 * k - 0.03; } break; }
        case 'hit': {
          const a = this.anim(e.s), s = w.men[e.s]; a.flash = 1; a.flinch = 1;
          const dx = s.x - P.x, dz = s.z - P.z, d = Math.hypot(dx, dz) || 1;
          fx.hit(lerp(e.x, s.x, 0.5), e.y, lerp(e.z, s.z, 0.5), dx / d, dz / d, e.heavy || e.head);
          if (e.melee) {
            if (F.hitStop) this.hitStop = Math.max(this.hitStop, (e.kill ? T.hitStopKillMs : e.heavy ? T.hitStopHeavyMs : T.hitStopLightMs) / 1000);
            this.addTrauma(T.traumaHit * (e.heavy ? 1.5 : 1)); this.fovK -= e.kill ? 4 : 2;
            fx.sparks(e.x - dx / d * 0.3, e.y, e.z - dz / d * 0.3, -dx / d * 0.5, 0.4, -dz / d * 0.5, { n: 6, speed: 6 });
          }
          break;
        }
        case 'vhit': { const v = this.van[e.v]; if (v) v.flash = 0.6; fx.sparks(e.x, e.y, e.z, 0, 0.6, 0, { n: e.melee ? 12 : 5 }); if (e.melee) { this.addTrauma(0.15); fx.chips(e.x, e.y, e.z, MAT_LIN[0], { n: 5 }); } break; }
        case 'repair': fx.sparks(e.x, e.y, e.z, 0, 0.8, 0, { n: 10, col: [0.6, 2.5, 0.8] }); break;
        case 'smash': fx.chips(e.x, e.y, e.z, MAT_LIN[e.mat] || MAT_LIN[0], { n: e.heavy ? 12 : 6, speed: 4, size: e.heavy ? 0.14 : 0.08 }); fx.puff(e.x, e.y, e.z, { n: 2, size: 0.4, life: 0.6, a: 0.4 });
          if (e.mat === MAT.stone || e.mat === MAT.rock) fx.sparks(e.x, e.y, e.z, 0, 0.5, 0, { n: 6 });
          this.addTrauma(e.heavy ? 0.25 : 0.1); if (F.hitStop) this.hitStop = Math.max(this.hitStop, 0.03); break;
        case 'impact': {
          const W = WEAPONS[e.p.w]; if (W.kind === 'lob') break;
          this.impact(e.x, e.y, e.z, e.mat, e.p); break;
        }
        case 'land': this.dip = Math.min(1, e.v / 12); this.vm.land = this.dip; if (e.v > 6) fx.puff(P.x, P.y + 0.1, P.z, { n: 4, size: 0.4, speed: 1.5, life: 0.5, a: 0.3 }); break;
        case 'step': if (e.wet) fx.chips(P.x + fwdX(P.yaw) * 0.8, WATER, P.z + fwdZ(P.yaw) * 0.8, [0.5, 0.7, 0.9], { n: 3, speed: 2.5, size: 0.06, life: 0.5 }); break;
        case 'vfire': { const v = this.van[P.veh]; if (v) { if (e.alt) v.fire2 = 0; else v.fire = 0; }
          const W = WEAPONS[e.w]; if (W.kind === 'lob') { this.addTrauma(e.alt ? 0.1 : 0.35); this.kickP += 0.02; } else if (W.auto) this.addTrauma(0.03); break; }
        case 'bump': this.addTrauma(0.3); break;
        case 'gadgetUsed': if (e.g === 'charge') { this.fovK += 10; fx.puff(P.x, P.y + 0.2, P.z, { n: 6, size: 0.5, a: 0.35 }); } break;
        // ---- from the battle
        case 'shot': {
          const W = WEAPONS[e.w], by = w.men[e.by]; if (!W || this.shots.length > 220) break;
          if (!W.mounted && !this.near(e.x, e.z, 160)) break;
          this.shots.push({ w: e.w, x: e.x, y: e.y, z: e.z, vx: e.vx, vy: e.vy, vz: e.vz, g: W.drop, t: 0, team: by ? by.team : 0 });
          if (by && by.veh >= 0) { const v = this.van[by.veh]; if (v) { if (e.w === WID.skyfire) v.fire2 = 0; else v.fire = 0; } }
          if (e.w === WID.bombard && this.near(e.x, e.z, 80)) { fx.glow(e.x, e.y, e.z, 1, [3, 1.4, 0.4], 0.1); fx.puff(e.x, e.y, e.z, { n: 3, col: [0.6, 0.58, 0.55], size: 0.4, life: 1, a: 0.4 }); }
          break;
        }
        case 'hurt': {
          if (me && e.s === me.i) {
            this.addTrauma(T.traumaHurt * clamp(e.amt / 30, 0.4, 1.5)); this.hurtA = Math.min(1, this.hurtA + 0.25 + e.amt / 60);
            const by = w.men[e.by]; if (by) { const rel = wrap(yawTo(by.x - P.x, by.z - P.z) - P.yaw); this.kickR += Math.sin(rel) * 0.04; this.kickP += 0.025; }
          } else if (!me || e.by !== me.i) { const a = this.anim(e.s); a.flash = 0.7; a.flinch = 1; }
          break;
        }
        case 'block': case 'parry': case 'guardbreak': {
          const s = w.men[e.s]; if (!s) break;
          const x = s.x + fwdX(s.yaw) * 0.6, z = s.z + fwdZ(s.yaw) * 0.6, mine = me && (e.s === me.i || e.by === me.i);
          if (this.near(x, z, 50)) fx.sparks(x, s.y + 1.3, z, fwdX(s.yaw) * 0.5, 0.5, fwdZ(s.yaw) * 0.5, { n: e.type === 'parry' ? 26 : 10, speed: e.type === 'parry' ? 10 : 7, col: e.type === 'parry' ? [4, 3, 1.2] : [3, 1.8, 0.6] });
          if (mine) { this.addTrauma(e.type === 'block' ? 0.15 : 0.35); this.vm.kv += 6; if (e.type === 'parry') { this.hitStop = 0.09; fx.glow(x, s.y + 1.4, z, 1.2, [3, 2.4, 1], 0.15); } }
          if (e.type !== 'block') this.anim(e.type === 'parry' ? e.by : e.s).stag = 1;
          break;
        }
        case 'kill': {
          const s = w.men[e.s]; if (!s) break; const a = this.anim(e.s);
          const kx = e.kx || 0, kz = e.kz || 0, W = WEAPONS[e.w] || WEAPONS[0];
          // fall away from the blow
          const back = (kx * fwdX(s.yaw) + kz * fwdZ(s.yaw)) < 0; a.fallDir = back || (!kx && !kz) ? 1 : -1;
          if (me && e.s === me.i) { this.deathCam = { t: 0, x: P.x, y: P.y, z: P.z, yaw: P.yaw, by: e.by }; this.addTrauma(0.5); break; }
          if (this.near(s.x, s.z, 110)) {
            if (!me || e.by !== me.i) fx.chips(s.x, s.y + 1.2, s.z, [0.7, 0.04, 0.03], { n: 5, speed: 3.5, size: 0.07, life: 0.6 });
            const big = W.kind === 'lob' || W.kind === 'blast' || W.mounted;
            a.pending = { x: s.x, y: s.y, z: s.z, yaw: s.yaw, cls: s.cls, team: s.team, fallDir: a.fallDir, vx: kx * (W.knock || 3) * 0.7, vz: kz * (W.knock || 3) * 0.7, vy: big ? 5 + this.rand() * 4 : 0, t: 0, life: s.life };
            if (s.st === DOWN) a.pending = null;
            else if (s.st === ALIVE && w.mirror) a.wait = 0.3; else this.corpse(a);
          }
          break;
        }
        case 'dead': { const s = w.men[e.s], a = this.anim(e.s); if (s && a.lie > 0.3 && a.life >= 0 && (!me || e.s !== me.i)) { this.corpses.push({ x: a.lx, y: a.ly, z: a.lz, yaw: a.lyaw, cls: a.cls, team: s.team, fallDir: a.fallDir, vx: 0, vy: 0, vz: 0, t: 1, done: true }); a.lie = 0; } break; }
        case 'revive': { const s = w.men[e.s]; if (s && this.near(s.x, s.z, 60)) { fx.ring(s.x, s.y + 0.2, s.z, 0.3, 2.2, [0.4, 2, 0.7], 0.6); for (let i = 0; i < 10; i++) fx.add({ x: s.x + fx.rr(-0.5, 0.5), y: s.y + fx.rr(0, 1), z: s.z + fx.rr(-0.5, 0.5), vx: 0, vy: 2, vz: 0, life: 0.8, s0: 0.12, s1: 0.02, c: [0.5, 2.5, 0.9], kind: 1, add: 1 }); } if (me && e.s === me.i) this.deathCam = null; break; }
        case 'boom': this.boom(g, e); break;
        case 'broke': for (const id of e.ids) this.crumble(id, e.ids.length); break;
        case 'wreck': {
          const v = w.vehs[e.v]; if (!v) break; const V = VEHICLES[v.type];
          if (V.id === 'horse') { fx.puff(e.x, e.y + 1, e.z, { n: 8, size: 1, a: 0.5 }); this.wrecks.push({ type: v.type, team: v.team, x: e.x, y: e.y, z: e.z, yaw: v.yaw, t: 0, vy: 0, horse: true }); }
          else { fx.explosion(e.x, e.y + 1.5, e.z, 7); fx.chips(e.x, e.y + 2, e.z, MAT_LIN[0], { n: 24, speed: 12, size: 0.3, life: 4, kind: 'shard', stretch: 3 }); this.wrecks.push({ type: v.type, team: v.team, x: e.x, y: e.y, z: e.z, yaw: v.yaw, t: 0, vy: 0 }); }
          if (this.wrecks.length > 8) this.wrecks.shift();
          break;
        }
        case 'vhurt': { const v = this.van[e.v]; if (v) v.flash = Math.max(v.flash, 0.35); if (me && P.veh === e.v) { this.addTrauma(clamp(e.amt / 300, 0.08, 0.5)); this.hurtA = Math.min(1, this.hurtA + 0.2); } break; }
        case 'gadget': {
          const s = w.men[e.s]; if (!s) break; const id = CLASSES[e.c]?.gadget;
          if (id === 'mark' && me && s.team === me.team) fx.ring(e.x, e.y + 0.5, e.z, 2, T.markRadiusM, [2, 1.5, 0.4], 1.2);
          if (id === 'mark' && this.near(e.x, e.z, 150)) fx.add({ x: e.x, y: e.y + 2, z: e.z, vx: 0, vy: 30, vz: 0, drag: 1.2, life: 2.5, s0: 1.2, s1: 0.6, c: s.team ? [4, 0.8, 0.4] : [0.8, 1.6, 4], kind: 1, add: 1 });
          if ((id === 'supply' || id === 'satchel' || id === 'keg') && this.near(e.x, e.z, 60)) fx.puff(e.x, e.y + 0.2, e.z, { n: 5, size: 0.5, a: 0.4, life: 0.7 });
          break;
        }
        case 'barrage': this.zones.push({ x: e.x, z: e.z, team: e.team, t: 0, dur: T.barrageDelayS + T.barrageShots * 0.38 }); break;
        case 'taken': case 'neutral': { const p = POINTS[e.p], c = TEAM_LIN[e.team]; if (e.type === 'taken') { fx.ring(p.x, p.y + 0.6, p.z, 2, p.r * 1.3, [c[0] * 0.7 + 0.05, c[1] * 0.7 + 0.05, c[2] * 0.7 + 0.05], 1.0); for (let i = 0; i < 30 * this.q.parts; i++) fx.add({ x: p.x, y: ground(p.x, p.z) + (e.p === 2 ? 8 : 10), z: p.z, vx: fx.rr(-6, 6), vy: fx.rr(0, 9), vz: fx.rr(-6, 6), g: 6, drag: 1, life: 1.6, s0: 0.35, s1: 0.1, c: [c[0] * 3 + 0.5, c[1] * 3 + 0.5, c[2] * 3 + 0.5], kind: 1, add: 1 }); } break; }
      }
    }
  }
  corpse(a) { if (!a.pending) return; this.corpses.push(a.pending); a.pending = null; if (this.corpses.length > T.corpseMax * Math.max(0.4, this.q.parts)) this.corpses.shift(); }
  impact(x, y, z, mat, p) {
    const fx = this.fx;
    if (y < WATER + 0.05 && mat < 0) { fx.chips(x, WATER, z, [0.6, 0.75, 0.9], { n: 4, speed: 3, size: 0.07, life: 0.5 }); return; }
    const col = mat >= 0 ? MAT_LIN[mat] : [0.25, 0.18, 0.1];
    fx.chips(x, y, z, col, { n: 3, speed: 3, size: 0.06, life: 0.5 });
    if (p.mine || this.rand() < 0.3) fx.puff(x, y, z, { n: 1, size: 0.25, col: mat >= 0 ? [0.5, 0.47, 0.42] : [0.4, 0.33, 0.25], life: 0.5, a: 0.4, speed: 0.5, spread: 0 });
    const W = WEAPONS[p.w];
    if ((W.proj === 'arrow' || W.proj === 'bolt') && mat < 0) { this.stuck.push({ x, y: y + 0.15, z, yaw: yawTo(p.vx, p.vz), pitch: Math.atan2(p.vy, Math.hypot(p.vx, p.vz)), k: 'p_' + W.proj, team: p.team, t: 0 }); if (this.stuck.length > 50) this.stuck.shift(); }
  }
  boom(g, e) {
    const W = WEAPONS[e.w]; if (!W) return;
    if (!W.smoke) this.lastBoom = { x: e.x, y: e.y, z: e.z, t: this.time };
    // retire the nearest matching cosmetic shell
    let bi = -1, bd = 30;
    this.shots.forEach((s, i) => { if (s.w === e.w) { const d = Math.hypot(s.x - e.x, s.y - e.y, s.z - e.z); if (d < bd || W.mounted && d < 60 && bi < 0) { bd = d; bi = i; } } });
    if (bi >= 0 && !(g.me && e.by === g.me.i)) this.shots.splice(bi, 1);
    if (W.smoke) { this.fx.puff(e.x, e.y + 0.5, e.z, { n: 10, col: [0.7, 0.7, 0.72], size: 2, speed: 4, life: 2, a: 0.8 }); return; }
    const d = Math.hypot(e.x - this.cam.x, e.y - this.cam.y, e.z - this.cam.z);
    if (d > 420) return;
    if (e.w === WID.barrage) this.fx.glow(e.x, e.y + 3, e.z, 7, [0.7, 0.25, 0.05], 0.3);
    this.fx.explosion(e.x, e.y, e.z, W.radiusM, e.w !== WID.boulder);
    if (e.w === WID.boulder) { this.fx.chips(e.x, e.y + 0.5, e.z, MAT_LIN[7], { n: 14, speed: 11, size: 0.45, life: 4, kind: 'rock' }); this.fx.puff(e.x, e.y + 1, e.z, { n: 10, size: 3, speed: 6, up: 2, life: 2.5, col: [0.45, 0.38, 0.3] }); }
    const reach = W.radiusM * 6;
    if (d < reach) this.addTrauma(T.traumaBlast * (1 - d / reach) * clamp(W.radiusM / 5, 0.6, 1.4));
  }
  crumble(id, count) {
    const p = this.map.pieces[id]; if (!p || this.structs.dead[id]) return;
    this.structs.set(id, true);
    if (!this.near(p.cx, p.cz, 170)) return;
    const fx = this.fx, col = MAT_LIN[p.mat], w = p.x1 - p.x0, d = p.z1 - p.z0, y0 = Math.max(p.y0, p.base ?? p.y0), h = p.y1 - y0;
    const vol = w * h * d, woody = p.mat === MAT.wood;
    // throw outward from a fresh blast, or from the middle of the building
    const B = this.lastBoom && this.time - this.lastBoom.t < 0.3 && Math.hypot(this.lastBoom.x - p.cx, this.lastBoom.z - p.cz) < 12 ? this.lastBoom : null;
    const gr = this.map.groups[p.g], ox = B ? B.x : gr.x, oz = B ? B.z : gr.z, ol = Math.hypot(p.cx - ox, p.cz - oz) || 1, ux = (p.cx - ox) / ol, uz = (p.cz - oz) / ol;
    const cy = y0 + h / 2, lift = y0 - ground(p.cx, p.cz), whole = vol > 1.2 && (h > 1.2 || p.roof || lift > 1) && this.falls.length < 40 * Math.max(0.4, this.q.parts);
    const push = B ? 4 : 1.2, n = clamp(Math.round(vol * 1.5), 3, count > 12 ? 5 : 10);
    const burst = (x, y, z, k) => { for (let i = fx.n(n * k); i--;) fx.debris({ x: x + fx.rr(-w, w) / 2, y: y + fx.rr(-h, h) / 3, z: z + fx.rr(-d, d) / 2, vx: ux * push + fx.rr(-3, 3), vy: fx.rr(1, 5), vz: uz * push + fx.rr(-3, 3), s: clamp(Math.cbrt(vol) * 0.28, 0.15, 0.7) * fx.rr(0.6, 1.3), c: col, life: fx.rr(5, 10), kind: woody ? 'cube' : p.mat === MAT.stone ? 'rock' : 'shard', st: woody ? 3.5 : 1 }); };
    if (count < 6 || this.rand() < 0.2) fx.puff(p.cx, y0 + h / 4, p.cz, { n: 2, size: clamp(Math.cbrt(vol) * 0.7, 0.7, 1.4), col: [0.36, 0.31, 0.26], speed: 2, life: 1.6, a: 0.28, spread: 1 });
    // whole pieces topple and drop before they burst
    if (whole) {
      burst(p.cx, cy, p.cz, 0.4);
      const low = lift < 1, spin = (p.roof ? 0.7 : low ? 2.6 : 1.3) * fx.rr(0.7, 1.3), fling = B ? fx.rr(0.5, 1.1) * push : 0.8 + lift * 0.08;
      this.falls.push({ id, m: M(), cx: p.cx, cy, cz: p.cz, x: p.cx, y: cy, z: p.cz, h, low, vx: ux * fling, vz: uz * fling, vy: B ? fx.rr(1, 4) : 0, rx: 0, rz: 0, wx: uz * spin + fx.rr(-0.4, 0.4), wz: -ux * spin + fx.rr(-0.4, 0.4), t: 0, wait: low || B ? 0 : this.rand() * 0.12, burst });
    } else burst(p.cx, cy, p.cz, 1);
    if (p.roof && this.rand() < 0.3 && this.smoulders.length < 10) this.smoulders.push({ x: p.cx, y: ground(p.cx, p.cz), z: p.cz, t: 0 });
  }

  // ------------------------------------------------------------ camera
  updateCamera(g, dt, override) {
    const c = this.cam, P = g.p, o = this.opts;
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerS * dt);
    const kr = Math.exp(-T.kickRecoverK * dt); this.kickP *= kr; this.kickY *= kr; this.kickR *= kr; this.fovK *= Math.exp(-6 * dt); this.dip *= Math.exp(-9 * dt); this.hurtA = Math.max(0, this.hurtA - dt * 1.5);
    if (override) { Object.assign(c, { roll: 0, near: 0.3 }, override); }
    else if (g.me) {
      c.near = 0.1; c.roll = 0;
      const asp = this.cw / this.ch, baseFov = asp < 1 ? Math.min(100, o.fov * 1.25) : o.fov;
      // vertical fov from the nominal horizontal-ish setting
      let fov = baseFov * (asp < 1 ? 1 : 0.78);
      if (P.st === ALIVE && P.veh >= 0) {
        const v = P.v, V = VEHICLES[v.type];
        const dist = V.cam * (1 - P.ads * 0.35), up = V.camUp * (V.air ? 1 : 0.75);
        if (!this.camS) this.camS = { x: v.x, y: v.y, z: v.z };
        const k = damp(V.air ? 18 : 14, dt), S = this.camS; S.x += (v.x - S.x) * k; S.y += (v.y - S.y) * damp(8, dt); S.z += (v.z - S.z) * k;
        if (V.air) { S.x = v.x; S.z = v.z; }
        const pitch = V.id === 'mangonel' ? -0.32 - (P.pitch + 0.6) * 0.1 : P.pitch;
        const cp = Math.cos(pitch), dx = -Math.sin(P.yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(P.yaw) * cp;
        // aloft the offset turns with the view, so the kite stays below the crosshair
        const sp = V.air ? -Math.sin(pitch) * up : 0, px = S.x + fx(P.yaw) * sp, py = V.air ? S.y + 1 + cp * up : S.y + up, pz = S.z + fz(P.yaw) * sp;
        let back = dist; const hitD = g.world.world.rayBoxes(px, py, pz, -dx, -dy, -dz, dist, true); if (hitD < dist) back = Math.max(1.5, hitD - 0.4);
        c.x = px - dx * back; c.y = Math.max(py - dy * back + (V.id === 'mangonel' ? 3 : 0), ground(px - dx * back, pz - dz * back) + 0.6); c.z = pz - dz * back;
        c.yaw = P.yaw; c.pitch = pitch;
        fov = fov / P.zoomK + (F.fovKick ? clamp(Math.abs(v.speed) / V.speed, 0, 1.3) * 8 * o.motion : 0);
      } else if (P.st === ALIVE) {
        const sp = Math.hypot(P.vx, P.vz), bob = P.grounded ? Math.sin(this.vm.bob * 2) * T.bobM * clamp(sp / 8, 0, 1) * o.motion * (1 - P.ads) : 0;
        c.x = P.x; c.y = P.y + P.eye + P.stepOff + bob - this.dip * T.landDipM * o.motion; c.z = P.z; c.yaw = P.yaw; c.pitch = P.pitch;
        const side = (P.vx * Math.cos(P.yaw) - P.vz * Math.sin(P.yaw)) / 8; this.lean = (this.lean || 0) + (side - (this.lean || 0)) * damp(8, dt);
        c.roll = -this.lean * 0.012 * o.motion;
        const zoomFov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) / P.zoomK) * 180 / Math.PI;
        this.sprintK = (this.sprintK || 0) + ((P.sprinting ? 1 : 0) - (this.sprintK || 0)) * damp(T.fovDampK, dt);
        fov = zoomFov + (F.fovKick ? this.sprintK * T.sprintFovDeg * o.motion : 0);
      } else {
        // downed: sink to the ground, then rise and look toward whoever did it
        const D = this.deathCam ||= { t: 0, x: P.x, y: P.y, z: P.z, yaw: P.yaw, by: g.death?.by ?? -1 };
        D.t += dt;
        if (P.st === DOWN) { D.x = P.x; D.y = P.y; D.z = P.z; }
        const lift = P.st === DEAD ? (D.lift = (D.lift || 0) + dt) : 0, e = 1 - (1 - clamp(lift / 3, 0, 1)) ** 3;
        const by = g.world.men[D.by];
        if (P.st === DEAD && by && by.st !== DEAD && by !== g.me) D.yaw += wrap(yawTo(by.x - D.x, by.z - D.z) - D.yaw) * damp(2.5, dt); else if (P.st === DOWN) D.yaw = P.yaw;
        const back = e * 7;
        c.x = D.x - fx(D.yaw) * back; c.z = D.z - fz(D.yaw) * back; c.y = Math.max(D.y, ground(c.x, c.z)) + (P.st === DOWN ? P.eye : 0.5) + e * 6;
        c.yaw = D.yaw; c.pitch = P.st === DOWN ? P.pitch + 0.1 : lerp(0.1, -0.4, e); c.roll = P.st === DOWN ? 0.25 * o.motion * clamp(D.t * 2, 0, 1) : 0;
      }
      c.fov = fov + this.fovK * o.motion;
    }
    // base ray for aiming, before shake
    const cp = Math.cos(c.pitch); this.ray = { o: [c.x, c.y, c.z], d: [-Math.sin(c.yaw) * cp, Math.sin(c.pitch), -Math.cos(c.yaw) * cp] };
    const s = this.trauma * this.trauma * o.shake * T.traumaMaxDeg * Math.PI / 180, t = this.time * 22;
    const km = o.shake;
    this.shown = { ...c, yaw: c.yaw + (noise2(t, 1.3) - 0.5) * 2 * s + this.kickY * km, pitch: c.pitch + (noise2(t, 7.1) - 0.5) * 2 * s + this.kickP * km, roll: c.roll + (noise2(t, 13.7) - 0.5) * 2 * s + this.kickR * km };
  }

  // ------------------------------------------------------------ frame
  frame(g, dt, { override = null, hideMe = true, showVm = true, extra = null, skip = false } = {}) {
    const R = this.R, w = g.world, P = g.p, me = g.me;
    this.time += dt; R.time = this.time; this.fx.flash = this.opts.flash;
    if (w.world.version !== this.ver || this.verW !== w.world) {
      // anything that vanished without an event still crumbles when it is close and recent
      const dead = w.world.dead, mine = this.structs.dead; let n = 0;
      if (this.ver >= 0 && this.verW === w.world) for (let i = 0; i < dead.length; i++) if (dead[i] && !mine[i]) n++;
      const fell = [];
      for (let i = 0; i < dead.length; i++) if (dead[i] !== mine[i]) { if (dead[i] && n > 0 && n < 80) { this.crumble(i, n); fell.push(i); } else this.structs.set(i, !!dead[i]); }
      if (fell.length) this.onCrumble?.(fell);
      this.ver = w.world.version; this.verW = w.world;
    }
    // hit stop freezes only the hands and the one struck
    const frozen = this.hitStop > 0; if (frozen) { this.hitStop -= dt; if (P.swing) P.swing.t = Math.max(P.swing.W.windS, P.swing.t - dt); }
    if (me) this.vm.update(frozen ? 0 : dt, P, this.look);
    this.updateCamera(g, dt, override);
    R.camera(this.shown); R.begin();
    R.shadowR = override?.shadowR || (P.veh >= 0 && me ? 70 : 55);
    const lowHp = me && P.st !== ALIVE ? 1 : me ? clamp(1 - me.hp / me.maxHp / 0.35, 0, 1) * 0.6 : 0;
    this.desat = (this.desat || 0) + ((override ? 0 : lowHp * 0.7) - (this.desat || 0)) * damp(4, dt);
    R.grade[3] = this.desat; R.grade[1] = 0;

    for (const c of this.cloudAt) { const a = c.a + this.time * 0.004; this.clouds[c.k].put(mTRS(this.m, Math.cos(a) * c.d, c.y, Math.sin(a) * c.d, a, 0, 0, c.s * 1.4)); }
    this.drawBanners(g, dt);
    this.drawMen(g, dt, hideMe && !override);
    this.drawVehicles(g, dt);
    this.drawShots(g, dt);
    this.drawGadgets(g, dt);
    this.ambient(dt);
    if (extra) extra(this);
    // landing marker for indirect fire
    if (me && P.veh >= 0 && P.aimPt && P.aimPt.r && !override) { const a = P.aimPt, rdy = (VEHICLES[P.v.type].air ? P.fire2Cd : P.fireCd) <= 0; R.add.put(a.x, a.y + 0.4, a.z, a.r, rdy ? 2 : 0.8, rdy ? 1.3 : 0.5, 0.3, 0.9, 4, 0, 1); if (!VEHICLES[P.v.type].air) { R.add.put(a.x, a.y + 8, a.z, 0.5, rdy ? 2.2 : 0.8, rdy ? 1.4 : 0.5, 0.3, 0.7, 3, 0, 0, 0, 8, 0); R.add.put(a.x, a.y + 1, a.z, 2.5, 2, 1.3, 0.3, 0.6, 1); } }
    this.fx.update(dt); this.fx.draw();
    if (showVm && !override && me && P.st === ALIVE && P.veh < 0 && !w.over) this.vm.draw(P, this.shown, me.team, this.opts.motion);
    if (!skip) R.render();
  }

  flag(x, y, z, len, hgt, col, yaw, seg = 6, droop = 0) {
    let px = x, py = y, pz = z; const sl = len / seg;
    for (let i = 0; i < seg; i++) {
      const a = yaw + Math.sin(this.time * 5 - i * 0.9 + x) * (0.18 + i * 0.05);
      mTRS(this.m, px, py - i * droop, pz, a, 0, 0, sl * 1.04, hgt * (1 - i * 0.04), 1);
      const k = i % 2 ? 0.9 : 1.05; this.B.flag.put(this.m, col[0] * k, col[1] * k, col[2] * k, 0);
      px += Math.cos(a) * sl; pz -= Math.sin(a) * sl;
    }
  }
  drawBanners(g) {
    const w = g.world, wind = 0.6;
    w.points.forEach((p, i) => {
      const P = POINTS[i], y = ground(P.x, P.z), lvl = Math.abs(p.cap), side = p.cap < 0 ? 0 : 1;
      const col = lvl < 0.02 ? NEUTRAL : TEAM_LIN[side];
      const fy = i === 2 ? y + 3 + (lvl * 5 + (lvl < 0.02 ? 2 : 0)) : y + 2.5 + lvl * 7.3 + (lvl < 0.02 ? 3 : 0);
      this.flag(P.x, fy, P.z, 4.2, 2.5, col, wind + i);
      // the spire flies the holder's colours for the whole valley to see
      if (i === 2) { this.flag(0, P.y + 53, 0, 8, 4, col, wind); this.B.cube.put(mTRS(this.m, 0, P.y + 52, 0, 0, 0, 0, 0.35, 7, 0.35), 0.1, 0.06, 0.03, 0); }
      // capture boundary, drawn as posts of light on the ground when near
      if (this.near(P.x, P.z, 90)) {
        const c = p.owner < 0 ? NEUTRAL : TEAM_LIN[p.owner], n = 40;
        for (let k = 0; k < n; k++) {
          const a = k / n * Math.PI * 2, x = P.x + Math.cos(a) * P.r, z = P.z + Math.sin(a) * P.r;
          if ((k & 1) && !p.fight) continue;
          const fl = p.fight ? 0.5 + 0.5 * Math.sin(this.time * 8 + k) : 1;
          this.B.glowcube.put(mTRS(this.m, x, ground(x, z) + 0.05, z, -a, 0, 0, 0.18, 0.12, 1.3), c[0] * 0.8 * fl + 0.05, c[1] * 0.8 * fl + 0.05, c[2] * 0.8 * fl + 0.05, 0);
        }
      }
    });
    BASES.forEach((b, t) => { const s = t ? -1 : 1; for (const k of [-1, 1]) this.flag(b.x - s * 10, b.y + 14 + 9.6, k * 12, 4, 1.8, TEAM_LIN[t], wind, 5); });
    for (const gr of this.map.groups) if (gr.sails !== undefined && !this.structs.dead[gr.sails]) {
      const p = this.map.pieces[gr.sails]; this.B.sails.put(mTRS(this.m, p.x1 + 1.2, p.y0 + 0.6, p.cz, Math.PI / 2, 0, this.time * 0.8, 0.95));
    }
  }

  drawMen(g, dt, hideMe) {
    const w = g.world, R = this.R, al = w.mirror ? 1 : w.alpha ?? 1, cam = this.cam, far = Math.min(this.q.far, 320);
    const fl = this.opts.flash;
    for (const s of w.men) {
      const a = this.anim(s.i);
      if (a.pending) { a.wait -= dt; if (s.st === DEAD || s.life !== a.pending.life) this.corpse(a); else if (s.st === DOWN || a.wait <= 0) a.pending = null; }
      if (s.st === DEAD) { a.lie = 0; continue; }
      const mine = s === g.me;
      let x = s.x, y = s.y, z = s.z, yaw = s.yaw;
      if (mine) { if (hideMe) continue; const P = g.p; x = P.x; y = P.y; z = P.z; yaw = P.yaw; }
      else if (al < 1 && s.px !== undefined && s.plife === s.life) { x = lerp(s.px, x, al); y = lerp(s.py, y, al); z = lerp(s.pz, z, al); yaw = s.pyaw + wrap(yaw - s.pyaw) * al; }
      if (a.life !== s.life) { a.life = s.life; a.lx = x; a.lz = z; a.lie = 0; a.move = 0; a.flash = 0; a.actN = s.actN; a.act = 0; }
      const sp = dt > 0 ? Math.hypot(x - a.lx, z - a.lz) / dt : 0;
      if (dt > 0) { a.move += (clamp(sp / 5, 0, 1) - a.move) * damp(10, dt); a.phase += Math.min(sp, 12) * dt * 1.9; }
      a.lx = x; a.ly = y; a.lz = z; a.lyaw = yaw; a.cls = s.cls;
      if (s.actN !== a.actN || (s.act !== a.act && s.act !== 0)) { if (s.act !== 0) { a.act = s.act; a.actT = 0; if (s.act === ACT.wind || (s.act === ACT.strike && s.seat)) a.alt2 = !a.alt2; } a.actN = s.actN; }
      a.actT += dt;
      const held = s.act === ACT.revive || s.act === ACT.draw || s.act === ACT.reload || s.act === ACT.wind || s.act === ACT.bandage || s.act === ACT.stagger;
      if (a.act && !held && a.actT > 0.6) a.act = 0;
      if (a.act && held && a.actT > 4) a.act = 0;
      a.flash = Math.max(0, a.flash - dt / (T.hitFlashMs / 1000)); a.flinch = Math.max(0, a.flinch - dt * 5);
      a.lie = s.st === DOWN ? Math.min(1, a.lie + dt * 3.5) : Math.max(0, a.lie - dt * 3);
      if (s.veh >= 0) continue;
      const d = Math.hypot(x - cam.x, z - cam.z);
      if (d > far || !R.visible(x, y + 1, z, 2.5) && !(d < 25 && this.q.shadow)) continue;
      let act = a.act; if (w.over && s.st === ALIVE && s.team === w.winner) act = ACT.cheer;
      drawSoldier(this.B, { x, y, z, yaw, cls: s.cls, team: s.team, phase: a.phase, move: a.move, sprint: s.sprint || sp > 6.2 && a.move > 0.9, act, actT: a.actT, alt: mine ? g.p.slot === 1 : s.alt, alt2: a.alt2, guard: s.guard, crouch: s.crouch ? 1 : 0,
        flash: a.flash * 0.4 * fl, lie: a.lie * a.lie * (3 - 2 * a.lie), fallDir: a.fallDir, pitch: s.pitch, lod: d > 110 ? 2 : d > 55 ? 1 : 0, time: this.time + s.i, flinch: a.flinch, hero: !!s.seat });
      if (!this.q.shadow && d < 50) R.alpha.put(x, y + 0.06, z, 0.7, 0, 0, 0, 0.35, 5);
    }
    // the fallen
    let j = 0;
    for (const c of this.corpses) {
      c.t += dt; if (c.t > T.corpseS) continue; this.corpses[j++] = c;
      if (!c.done) {
        c.vy -= 20 * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt;
        const gy = ground(c.x, c.z); if (c.y <= gy) { if (c.vy < -8) this.fx.puff(c.x, gy, c.z, { n: 3, size: 0.6, a: 0.35, life: 0.6 }); c.y = gy; c.vy = 0; const e = Math.exp(-8 * dt); c.vx *= e; c.vz *= e; if (c.t > 1) c.done = true; }
      }
      if (!R.visible(c.x, c.y, c.z, 2.5)) continue;
      const k = Math.min(1, c.t / 0.45), sink = Math.max(0, c.t - (T.corpseS - 2)) * 0.3;
      drawSoldier(this.B, { x: c.x, y: c.y - sink, z: c.z, yaw: c.yaw, cls: c.cls, team: c.team, lie: Math.max(0.01, k * k), limp: k > 0.5, fallDir: c.fallDir, flash: -0.25 * k, lod: 1, time: 0 });
    }
    this.corpses.length = j;
  }

  drawVehicles(g, dt) {
    const w = g.world, al = w.mirror ? 1 : w.alpha ?? 1, P = g.p;
    for (const v of w.vehs) {
      const a = this.van[v.i] ||= { spin: 0, fire: 9, fire2: 9, flash: 0, roll: 0, pitch: 0, yaw: v.yaw, actN: v.actN, smoke: 0 };
      if (!v.alive) continue;
      const V = VEHICLES[v.type], mine = g.me && P.veh === v.i;
      let x = v.x, y = v.y, z = v.z, yaw = v.yaw, tyaw = v.tyaw, speed = v.speed;
      if (mine) ({ x, y, z, yaw, tyaw, speed } = P.v);
      else if (al < 1 && v.px !== undefined && Math.abs(v.px - x) < 10) { x = lerp(v.px, x, al); y = lerp(v.py, y, al); z = lerp(v.pz, z, al); yaw = v.pyaw + wrap(yaw - v.pyaw) * al; }
      if (v.actN !== a.actN) { a.actN = v.actN; if (!mine) a.fire = 0; }
      a.spin += speed * dt; a.fire += dt; a.fire2 += dt; a.flash = Math.max(0, a.flash - dt * 6);
      const turn = dt > 0 ? wrap(yaw - a.yaw) / dt : 0; a.yaw = yaw;
      let pitch, roll = 0; const gy = ground(x, z);
      if (V.air) { pitch = mine ? P.v.pitch : v.pitch; a.roll += ((mine ? P.v.roll : clamp(turn * 0.35, -0.6, 0.6)) - a.roll) * damp(5, dt); roll = a.roll; }
      else {
        const L = V.radius, hf = ground(x + fx(yaw) * L, z + fz(yaw) * L), hb = ground(x - fx(yaw) * L, z - fz(yaw) * L);
        a.pitch += (clamp(Math.atan2(hf - hb, 2 * L), -0.5, 0.5) - a.pitch) * damp(8, dt); pitch = a.pitch;
        if (V.id === 'horse') { a.roll += (clamp(turn * speed * 0.012, -0.25, 0.25) - a.roll) * damp(5, dt); roll = a.roll; }
        if (Math.abs(speed) > 6 && dt > 0 && this.near(x, z, 70) && this.rand() < dt * 14) this.fx.puff(x - fx(yaw) * L, y + 0.2, z - fz(yaw) * L, { n: 1, size: V.radius * 0.5, col: y < WATER ? [0.7, 0.8, 0.9] : [0.45, 0.37, 0.27], a: 0.35, life: 0.9, speed: 1 });
      }
      const hurt = 1 - v.hp / V.hp;
      if (hurt > 0.5 && V.id !== 'horse' && dt > 0 && this.near(x, z, 150)) { a.smoke -= dt; if (a.smoke <= 0) { a.smoke = 0.12; this.fx.trail(x, y + V.height, z, hurt > 0.75, 0.9); } }
      if (!this.R.visible(x, y + 2, z, 8)) continue;
      const d = v.driver >= 0 ? w.men[v.driver] : null;
      let tpitch = 0; if (mine && V.turret && P.aimPt) tpitch = Math.atan2(P.aimPt.y - y - 4, Math.hypot(P.aimPt.x - x, P.aimPt.z - z));
      drawVehicle(this.B, { type: v.type, team: v.team, x, y, z, yaw, tyaw, pitch, tpitch, roll, speed, spin: a.spin, fireT: a.fire, time: this.time + v.i, flash: a.flash * this.opts.flash, air: y - gy > 1 ? 1 : 0,
        rider: d && V.exposed ? { cls: d.cls, team: d.team, time: this.time, hero: !!d.seat, flash: a.flash * this.opts.flash } : null });
      if (!this.q.shadow) this.R.alpha.put(x, gy + 0.1, z, V.radius * 1.5, 0, 0, 0, 0.35, 5);
    }
    this.wrecks = this.wrecks.filter(k => (k.t += dt) < (k.horse ? 6 : 20));
    for (const k of this.wrecks) {
      const gy = ground(k.x, k.z); if (k.y > gy) { k.vy -= 15 * dt; k.y = Math.max(gy, k.y + k.vy * dt); if (k.y === gy) this.fx.explosion(k.x, gy, k.z, 4); }
      if (k.horse) { const f = Math.min(1, k.t * 2.5); this.B.horse.put(mTRS(this.m, k.x, k.y + 0.3 * f - Math.max(0, k.t - 5), k.z, k.yaw, 0, 1.45 * f), 0.3, 0.3, 0.3, -0.3); continue; }
      drawVehicle(this.B, { type: k.type, team: k.team, x: k.x, y: k.y - 0.4 - Math.max(0, k.t - 17) * 0.8, z: k.z, yaw: k.yaw, roll: 0.12, pitch: 0.05, burnt: true, air: 0, fireT: 2 });
      if (k.t < 14 && dt > 0 && this.rand() < dt * 12) { this.fx.flame(k.x + this.rand() - 0.5, k.y + 1.5, k.z + this.rand() - 0.5, 1.3); if (this.rand() < 0.4) this.fx.trail(k.x, k.y + 3, k.z, false, 1.6); }
    }
  }

  drawShots(g, dt) {
    const w = g.world.world, myTeam = g.me ? g.me.team : 0;
    let j = 0;
    for (const s of this.shots) {
      const W = WEAPONS[s.w]; s.t += dt;
      if (!s.rest) {
        s.vy -= s.g * dt; const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt, nz = s.z + s.vz * dt;
        let hit = ny < ground(nx, nz);
        if (!hit && dt > 0 && (W.kind !== 'lob' || s.t > 0.3)) { const L = Math.hypot(s.vx, s.vy, s.vz) * dt; if (L > 0 && w.rayBoxes(s.x, s.y, s.z, s.vx * dt / L, s.vy * dt / L, s.vz * dt / L, L, false, s.team) < L) hit = true; }
        if (hit) {
          if (W.kind === 'lob') { s.rest = true; s.restT = W.fuseS ? W.fuseS + 0.6 : 0.25; }
          else { if (this.near(s.x, s.z, 45)) this.impact(nx, Math.max(ny, ground(nx, nz)), nz, ny < ground(nx, nz) ? -1 : 2, s); continue; }
        } else { s.x = nx; s.y = ny; s.z = nz; }
      } else if ((s.restT -= dt) <= 0) continue;
      if (s.t > 7) continue;
      this.shots[j++] = s;
    }
    this.shots.length = j;
    const one = s => {
      const W = WEAPONS[s.w]; let x = s.x, y = s.y, z = s.z;
      if (s.vxo !== undefined) { const k = Math.max(0, 1 - s.t / 0.15); x += s.vxo * k; y += s.vyo * k; z += s.vzo * k; }
      const hs = Math.hypot(s.vx, s.vz), c = TEAM_LIN[s.team] || NEUTRAL;
      const d = Math.hypot(x - this.cam.x, y - this.cam.y, z - this.cam.z), grow = clamp(1 + d / 40, 1, 3.5);
      switch (W.proj) {
        case 'arrow': case 'bolt': {
          this.B['p_' + W.proj].put(mTRS(this.m, x, y, z, yawTo(s.vx, s.vz), Math.atan2(s.vy, hs), 0, 1.3 * grow), c[0], c[1], c[2], 0);
          const L = Math.min(s.t, 0.05) * 0.5, foe = s.team !== myTeam;
          this.R.add.put(x - s.vx * L, y - s.vy * L, z - s.vz * L, 0.035 * grow, foe ? 2.4 : 1.3, foe ? 0.7 : 1.2, foe ? 0.35 : 1.0, s.mine ? 0.5 : 0.75, 3, 0, 0, s.vx * L, s.vy * L, s.vz * L);
          break;
        }
        case 'greatbolt': this.B.p_greatbolt.put(mTRS(this.m, x, y, z, yawTo(s.vx, s.vz), Math.atan2(s.vy, hs), 0, 1.2), c[0], c[1], c[2], 0); this.R.add.put(x, y, z, 1.6, 3, 1.2, 0.3, 0.9, 1); if (dt > 0) this.fx.trail(x, y, z, true, 0.5); break;
        case 'axe': this.B.w_axes.put(mTRS(this.m, x, y, z, yawTo(s.vx, s.vz), -s.t * 25, 0, 1.5 * grow)); break;
        case 'boulder': this.B.p_boulder.put(mTRS(this.m, x, y, z, s.t * 3, s.t * 4, 0, 1.1)); if (dt > 0 && this.rand() < 0.5) this.fx.trail(x, y, z, false, 0.7); this.marker(s, W); break;
        default: {
          const k = W.proj === 'pot' ? 'w_pot' : 'p_' + W.proj;
          this.B[k].put(mTRS(this.m, x, y, z, s.t * 5, s.rest ? 0 : s.t * 9, 0, W.proj === 'bomb' ? 1.4 : 1.5 * Math.min(grow, 2)));
          if (W.proj !== 'smoke') { this.R.add.put(x, y, z, W.proj === 'bomb' ? 1.5 : 0.6, 3, 1.2, 0.3, 0.8 + Math.sin(s.t * 40) * 0.2, 1); if (dt > 0 && !s.rest && this.rand() < 0.7) this.fx.trail(x, y, z, W.proj !== 'ball', W.proj === 'bomb' ? 0.6 : 0.22); }
          if (s.rest && s.team !== myTeam && W.radiusM) this.R.add.put(x, ground(x, z) + 0.25, z, W.radiusM, 2.5, 0.3, 0.15, 0.5 + 0.4 * Math.sin(s.t * 25), 4, 0, 1);
          if (W.proj === 'bomb') this.marker(s, W);
        }
      }
    };
    for (const s of this.shots) one(s);
    for (const s of g.p.projs) one(s);
    this.stuck = this.stuck.filter(s => (s.t += dt) < 8);
    for (const s of this.stuck) { const c = TEAM_LIN[s.team] || NEUTRAL; this.B[s.k].put(mTRS(this.m, s.x, s.y, s.z, s.yaw, s.pitch, 0, 1.2), c[0], c[1], c[2], 0); }
  }
  // Where hostile indirect fire will land.
  marker(s, W) {
    if (s.mine || s.rest) return;
    if (!s.land) { let x = s.x, y = s.y, z = s.z, vy = s.vy; for (let i = 0; i < 80; i++) { vy -= s.g * 0.08; x += s.vx * 0.08; y += vy * 0.08; z += s.vz * 0.08; if (y < ground(x, z)) break; } s.land = [x, ground(x, z), z]; }
    const [x, y, z] = s.land; if (!this.near(x, z, 120)) return;
    const foe = !this.myTeamKnown || s.team !== this.myTeam;
    this.R.add.put(x, y + 0.3, z, W.radiusM, foe ? 2.6 : 0.4, foe ? 0.35 : 0.8, foe ? 0.2 : 1.6, 0.45 + 0.3 * Math.sin(this.time * 14), 4, 0, 1);
  }

  drawGadgets(g, dt) {
    const w = g.world, fx = this.fx; this.myTeam = g.me ? g.me.team : 0; this.myTeamKnown = !!g.me;
    for (const q of w.gads) {
      if (!this.near(q.x, q.z, 140)) continue;
      const c = TEAM_LIN[q.team] || NEUTRAL, own = !g.me || q.team === g.me.team;
      switch (q.k) {
        case GK.satchel:
          this.B.g_satchel.put(mTRS(this.m, q.x, q.y, q.z, q.yaw, 0, 0, 1.1));
          if (own) this.R.add.put(q.x, q.y + 0.25, q.z, T.satchelRadiusM, 0.2, 1.2, 0.45, 0.5, 4, 0, 1);
          if (dt > 0 && this.rand() < dt * 10) { const a = this.rand() * 6.28, r = this.rand() * T.satchelRadiusM; fx.add({ x: q.x + Math.cos(a) * r, y: q.y, z: q.z + Math.sin(a) * r, vx: 0, vy: 1.5, vz: 0, life: 1.2, s0: 0.15, s1: 0.05, c: [0.4, 2.2, 0.8], kind: 1, add: 1 }); }
          break;
        case GK.supply: this.B.g_supply.put(mTRS(this.m, q.x, q.y, q.z, q.yaw), c[0], c[1], c[2], 0); break;
        case GK.keg:
          this.B.g_keg.put(mTRS(this.m, q.x, q.y, q.z, q.yaw), 1, 1, 1, (Math.sin(this.time * 20) > 0.3 ? 0.5 : 0) * this.opts.flash);
          if (dt > 0) fx.sparks(q.x, q.y + 1, q.z, 0, 1, 0, { n: 1, speed: 4, life: 0.3 });
          this.R.add.put(q.x, q.y + 0.25, q.z, 7, 2.5, own ? 1.2 : 0.3, 0.2, 0.6, 4, 0, 1); break;
        case GK.smoke:
          if (dt > 0 && this.rand() < dt * 16 * Math.max(0.5, this.q.parts)) { const a = this.rand() * 6.28, r = this.rand() * T.smokeRadiusM * 0.7; fx.add({ x: q.x + Math.cos(a) * r, y: q.y + this.rand() * 2.5, z: q.z + Math.sin(a) * r, vx: fx.rr(-0.5, 0.5), vy: fx.rr(0.2, 0.8), vz: fx.rr(-0.5, 0.5), life: 3, s0: 2.5, s1: 4.5, c: [0.62, 0.62, 0.64], a: 0.85, kind: 0 }); }
          break;
        case GK.fire:
          if (dt > 0) for (let i = 0; i < 2; i++) if (this.rand() < dt * 22 * this.q.parts) { const a = this.rand() * 6.28, r = Math.sqrt(this.rand()) * T.fireRadiusM; const x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r; fx.flame(x, ground(x, z) + 0.2, z, 0.9); }
          if (dt > 0 && this.rand() < dt * 4) fx.trail(q.x, q.y + 2, q.z, false, 1.2);
          if (this.near(q.x, q.z, 50)) this.R.lights.push([q.x, q.y + 1.5, q.z, 10, 2.5, 1.0, 0.3]);
          break;
      }
    }
    // barrages on the way
    this.zones = this.zones.filter(z => (z.t += dt) < z.dur + 0.5);
    for (const z of this.zones) {
      const own = g.me && z.team === g.me.team, y = ground(z.x, z.z);
      this.R.add.put(z.x, y + 0.6, z.z, T.barrageRadiusM + 3, own ? 2.2 : 3, own ? 1.4 : 0.3, 0.2, 0.6 + 0.3 * Math.sin(this.time * 10), 4, 0, 1);
      z.n ??= 0;
      while (z.n < T.barrageShots && z.t > T.barrageDelayS + z.n * 0.38 - 1.0) {
        const [tx, tz] = barrageSpot(z.x, z.z, z.n), gy = ground(tx, tz), top = gy + 40 - w.world.ray(tx, gy + 40, tz, 0, -1, 0, 40);
        const sx = clamp((BASES[z.team].x - tx) * 0.5, -45, 45); this.meteors.push({ x: tx + sx, y: top + 70, z: tz, vx: -sx, vy: -70, vz: 0, t: 0, puff: 0 }); z.n++;
      }
    }
    this.meteors = this.meteors.filter(m => (m.t += dt) < 1);
    for (const m of this.meteors) {
      const x = m.x + m.vx * m.t, y = m.y + m.vy * m.t, z = m.z;
      this.B.p_meteor.put(mTRS(this.m, x, y, z, m.t * 5, m.t * 7, 0, 1.2));
      this.R.add.put(x, y, z, 4, 1.5, 0.5, 0.1, 0.9, 1);
      this.R.add.put(x - m.vx * 0.14, y - m.vy * 0.14, z, 1.1, 1.5, 0.45, 0.08, 0.8, 3, 0, 0, m.vx * 0.14, m.vy * 0.14, 0);
      if (dt > 0 && (m.puff -= dt) <= 0) { m.puff = 0.03; fx.trail(x, y, z, true, 1.5); }
    }
    // toppling pieces
    this.falls = this.falls.filter(f => {
      f.t += dt;
      if (f.t > f.wait) { f.vy -= 18 * dt; f.y += f.vy * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.rx += f.wx * dt; f.rz += f.wz * dt; }
      const gy = ground(f.x, f.z);
      if ((f.low ? f.t > 0.45 : f.vy < 0 && f.y - f.h * 0.25 < gy) || f.t > 3) { f.burst(f.x, Math.max(f.y, gy + 0.5), f.z, 0.8); if (this.rand() < 0.4) fx.puff(f.x, gy + 0.4, f.z, { n: 2, size: 1.2, speed: 4, up: 0.6, life: 1.4, a: 0.28, col: [0.36, 0.31, 0.26] }); return false; }
      mTRS(f.m, f.x, f.y, f.z, 0, f.rx, f.rz); return true;
    });
    this.structs.drawLoose(this.falls);
  }
  ambient(dt) {
    if (dt <= 0) return; const fx = this.fx;
    for (const f of this.fires) if (this.near(f.x, f.z, 80)) { if (this.rand() < dt * 25) fx.flame(f.x, f.y, f.z, 0.8); if (this.rand() < dt * 3) fx.trail(f.x, f.y + 1.5, f.z, false, 0.8); }
    if (this.chimney && this.rand() < dt * 2.5) fx.add({ x: this.chimney.x, y: this.chimney.y, z: this.chimney.z, vx: 1.2, vy: 2.5, vz: 0.4, life: 6, s0: 1, s1: 5, c: [0.12, 0.11, 0.11], a: 0.5, kind: 0 });
    this.smoulders = this.smoulders.filter(s => (s.t += dt) < 40);
    for (const s of this.smoulders) { if (this.rand() < dt * 3) fx.add({ x: s.x, y: s.y + 1, z: s.z, vx: 1.5, vy: 4, vz: 0.5, life: 7, s0: 1.5, s1: 7, c: [0.1, 0.09, 0.09], a: 0.45, kind: 0 }); if (s.t < 20 && this.near(s.x, s.z, 90) && this.rand() < dt * 10) fx.flame(s.x + fx.rr(-1.5, 1.5), s.y + 0.2, s.z + fx.rr(-1.5, 1.5), 1.1); }
  }
}
const fwdX = fx, fwdZ = fz;
