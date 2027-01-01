// Draws a Game: camera, actors, telegraphs, effects and mood.
import { Renderer } from './gfx/gl.js';
import { buildLevel, buildStage, LOOKS, SEA_Y } from './gfx/level.js';
import { Rig } from './gfx/rig.js';
import * as MD from './gfx/models.js';
import { posePrincess, poseFoe } from './gfx/anim.js';
import { Fx } from './gfx/fx.js';
import { M4 } from './gfx/math.js';
import { T, ENEMIES } from './tuning.js';
import { world, regionAt, walkable, keysIn } from './world.js';
import { ATK, shotAt, shotCount, lineLen, sweepAngle, waveR, moveU } from './attacks.js';
import { clamp, damp, lerp, wrap, turn, easeOut, smooth, rng, DEG, hash } from './util.js';

const TAU = Math.PI * 2;
const DANGER = [1, 0.16, 0.12], DANGER2 = [1, 0.55, 0.15], WHITE = [1, 1, 1], CYAN = [0.35, 0.95, 1], GOLD = [1, 0.75, 0.3], GREEN = [0.3, 1, 0.55];
const SHOTC = { triple: [1, 0.25, 0.3], fan: [1, 0.5, 0.15], seeker: [1, 0.3, 0.6], spiral: [1, 0.3, 0.65], bloom: [1, 0.45, 0.3], ring8: [1, 0.3, 0.35], crown: [1, 0.2, 0.3] };
const SCALE = { mite: 1.25, warden: 1.3, eye: 1.25, bulwark: 1.3, buoy: 1.2, lancer: 1.25, heron: 1.15, dummy: 1.15, pylon: 1.1, harbour: 1.0, reel: 1.05, queen: 2.1 };
const PSCALE = 1.3;
const mixA = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };

export const QUALITY = { min: { h: 200, sh: 0, d: 0.4 }, low: { h: 270, sh: 1024, d: 0.6 }, mid: { h: 360, sh: 2048, d: 1 }, high: { h: 450, sh: 2048, d: 1.2 } };

export class View {
  constructor(canvas, { quality = 'mid', preserve = false } = {}) {
    this.q = QUALITY[quality] || QUALITY.mid;
    this.R = new Renderer(canvas, { shadows: this.q.sh, preserve });
    this.chunks = buildLevel(this.R);
    this.fx = new Fx(this.R); this.fx.density = this.q.d;
    this.defs = {}; this.pool = new Map();
    this.opts = { shake: 1, flash: 1, glitch: 1, motion: 1 };
    this.cam = { x: 150, z: 240, zoom: 1, lx: 0, lz: 0, trauma: 0, kx: 0, kz: 0 };
    this.time = 0; this.override = null;
    this.env = null; this.envReg = -1;
    this.reset();
  }
  def(name) {
    if (!this.defs[name]) {
      let d;
      if (name.startsWith('p')) { const n = +name.slice(1); if (!isNaN(n) && name.length <= 2) d = MD.princess(n); }
      d ||= (MD.ITEMS[name] || MD[name])();
      this.defs[name] = d.finish(this.R);
    }
    return this.defs[name];
  }
  rig(key, name) {
    let r = this.pool.get(key);
    if (!r || r.name !== name) { r = { name, g: new Rig(this.def(name)), ph: hash(this.pool.size, 3) * 6, k: 0, a: null, x: 0, z: 0, flash: 0, born: this.time, spin: 0 }; this.pool.set(key, r); }
    r.used = this.frame;
    return r;
  }
  reset() {
    this.fx.clear(); this.pool.clear(); this.frame = 0;
    this.ghosts = []; this.corpses = []; this.gateT = new Map(); this.seenAtk = new Map();
    this.glitch = 0; this.hurtK = 0; this.flashK = 0; this.fade = 0; this.fadeCol = [0, 0, 0];
    this.cam.trauma = 0; this.snap = true; this.mote = null; this.dawn = 0; this.bossK = 0;
    this.rand = rng(77);
  }
  resize(cw, ch) {
    // keep roughly the same pixel count in either orientation
    const asp = cw / ch, base = this.q.h;
    let h = asp >= 1 ? base : Math.round((base * 0.95) / asp);
    h = Math.min(h, Math.max(120, Math.round(ch)));
    const w = Math.round(h * asp);
    this.R.resize(w, h); this.cw = cw; this.ch = ch;
  }
  shake(a) { this.cam.trauma = Math.min(1, this.cam.trauma + a); }
  kick(a, m) { this.cam.kx -= Math.cos(a) * m; this.cam.kz -= Math.sin(a) * m; }

  // ------------------------------------------------------------ events
  handle(g, evs) {
    const fx = this.fx, P = g.p, me = MD.LOOKS_P[this.look || 0].glow;
    for (const e of evs) {
      const far = e.x !== undefined && Math.hypot(e.x - this.cam.x, e.z - this.cam.z) > 45;
      if (far && e.type !== 'r:encClear') continue;
      switch (e.type) {
        case 'dash': case 'allyDash': {
          const c = e.type === 'dash' ? me : MD.LOOKS_P[e.look % 5].glow;
          fx.emit(8, e.x, 0.2, e.z, { kind: 3, c: [0.5, 0.5, 0.55], a: 0.5, speed: 3, up: 0.8, g: 0, life: 0.45, size: 0.4, dir: e.a + Math.PI, spread: 2 });
          fx.emit(10, e.x, 1, e.z, { kind: 5, c, speed: 6, up: 0, g: 0, life: 0.3, size: 0.18, jit: 1.2 });
          if (e.chain) fx.shock(e.x, e.z, 1.8, c, 0.25, 0.25);
          break;
        }
        case 'slash': case 'allySlash': {
          const c = e.type === 'slash' ? me : MD.LOOKS_P[e.look % 5].glow, who = e.type === 'slash' ? P : null;
          const n = e.n;
          if (n === 3) { const L = T.lunge; fx.add(0.25, u => { fx.strip(e.x, e.z, e.a, L.distM + 2, 1.6 * (1 - u), c, 1.2, 3, this.R.add, 1); }); }
          else if (n === 4) { fx.slash(e.x, e.z, e.a, T.spin.reachM, TAU, c, 1, 0.3, 1, 2); fx.shock(e.x, e.z, 4.5, c, 0.35); this.shake(0.25); }
          else {
            const s = T.combo[n], arc = s.arcDeg * DEG, dir = n === 1 ? -1 : 1;
            const ox = e.x + Math.cos(e.a) * 0.4, oz = e.z + Math.sin(e.a) * 0.4;
            fx.slash(ox, oz, e.a, s.reachM, arc, c, dir, n === 2 ? 0.22 : 0.16, 1.15, n === 2 ? 1.9 : 1.3);
          }
          if (who) fx.flash(e.x + Math.cos(e.a) * 1.5, 1.5, e.z + Math.sin(e.a) * 1.5, 6, c, n >= 2 ? 1.6 : 1.0, 0.18);
          break;
        }
        case 'shoot': {
          const x = e.x + Math.cos(e.a) * 1.1, z = e.z + Math.sin(e.a) * 1.1, big = e.gun !== 'spark';
          fx.add(0.07, u => { fx.sprite(x, 1.5, z, (big ? 1.6 : 1.0) * (1 - u * 0.5), me, 1.5); fx.sprite(x, 1.5, z, big ? 0.6 : 0.4, WHITE, 1, 2); });
          fx.flash(x, 1.6, z, big ? 10 : 7, me, big ? 1.6 : 1.2, 0.12);
          fx.emit(big ? 12 : 4, x, 1.5, z, { c: me, dir: e.a, spread: 0.9, speed: 14, up: 1, g: 0, life: 0.15 });
          if (e.gun === 'lance') { fx.add(0.35, u => fx.beam(x, 1.4, z, x + Math.cos(e.a) * 24, 1.4, z + Math.sin(e.a) * 24, 0.5 * (1 - u), me, 1.2 * (1 - u))); this.shake(0.3); this.kick(e.a, 0.4); }
          if (e.gun === 'prism') { this.shake(0.22); this.kick(e.a, 0.3); }
          break;
        }
        case 'allyShoot': {
          const c = MD.LOOKS_P[e.look % 5].glow, d = e.d || 12;
          fx.add(0.18, u => { const a = Math.max(0, u * d - 3), b = Math.min(d, u * d + 2); fx.beam(e.x + Math.cos(e.a) * a, 1.4, e.z + Math.sin(e.a) * a, e.x + Math.cos(e.a) * b, 1.4, e.z + Math.sin(e.a) * b, 0.18, c, 1.2); });
          break;
        }
        case 'hit': {
          const r = this.pool.get('f' + e.f); if (r) { r.flash = 1; r.wob = 1; r.kx = Math.cos(e.a) * 0.25; r.kz = Math.sin(e.a) * 0.25; }
          const boss = ENEMIES[e.kind]?.boss !== undefined, y = boss ? 2.2 : 1.2;
          const sh = e.ally ? 1 : 0.35 + 0.65 * fx.share('hit');
          const n = (e.ally ? 4 : e.heavy ? 18 : e.shot ? 6 : 10) * sh;
          fx.emit(n, e.x, y, e.z, { c: [me, WHITE, [1, 0.4, 0.3]], dir: e.a, spread: e.heavy ? 1.6 : 1.1, speed: e.heavy ? 20 : 14, up: 4, life: 0.3, size: 0.16 });
          if (!e.shot) fx.emit(e.heavy ? 8 : 4, e.x, y, e.z, { kind: 5, c: [[1, 0.2, 0.25], [0.3, 0.9, 1]], speed: 7, up: 1, g: 0, life: 0.25, size: 0.2, dir: e.a, spread: 2 });
          if (!e.ally) {
            const s = e.heavy ? 1.7 : e.shot ? 0.7 : 1.1, rot = this.rand() * 3;
            fx.add(0.09, u => { fx.sprite(e.x, y, e.z, s * 1.6, me, 0.5 * sh, 0, this.R.over, 0.07 * s * (1 - u) + 0.03, rot); fx.sprite(e.x, y, e.z, s, WHITE, 0.8 * sh, 1, this.R.over); });
            if (e.heavy) { this.shake(0.28); this.kick(e.a + Math.PI, 0.25); } else if (!e.shot) this.shake(0.1);
          }
          break;
        }
        case 'blocked':
          fx.emit(12, e.x, 1.3, e.z, { c: [[0.7, 0.85, 1], WHITE], dir: e.a + Math.PI, spread: 2.2, speed: 12, up: 4, life: 0.25 });
          fx.add(0.15, u => fx.sprite(e.x, 1.3, e.z, 1.2 + u, [0.5, 0.7, 1], 1 - u, 8));
          if (!e.shot) this.shake(0.15);
          break;
        case 'spark': fx.emit(5, e.x, 1.3, e.z, { c: me, speed: 6, up: 3, life: 0.2 }); break;
        case 'fizz': fx.emit(3, e.x, 1, e.z, { c: DANGER, speed: 4, up: 2, life: 0.2 }); break;
        case 'cut': case 'reflect': case 'veil':
          fx.emit(8, e.x, 1.1, e.z, { c: e.type === 'cut' ? DANGER2 : CYAN, speed: 9, up: 3, life: 0.25 });
          fx.add(0.15, u => fx.sprite(e.x, 1.1, e.z, 0.5 + u, e.type === 'cut' ? DANGER2 : CYAN, 1 - u, 8));
          break;
        case 'r:kill': case 'r:drown': case 'r:pop': this.onKill(g, e); break;
        case 'r:res': fx.add(0.3, u => fx.sprite(e.x, 1.5, e.z, 1 + u * 1.5, [0.8, 0.6, 1], 1 - u, 8)); fx.emit(6, e.x, 1.5, e.z, { kind: 4, c: [[0.8, 0.6, 1], CYAN], speed: 5, up: 5, life: 0.4, size: 0.12 }); break;
        case 'r:break': fx.emit(24, e.x, 1.5, e.z, { c: [[0.6, 0.8, 1], WHITE], speed: 14, up: 6, life: 0.5, size: 0.2 }); this.shake(0.4); break;
        case 'r:stagger': this.shake(0.5); fx.shock(e.x, e.z, 7, GOLD, 0.5, 0.8); fx.emit(30, e.x, 3, e.z, { c: [GOLD, WHITE], speed: 14, up: 8, life: 0.7, size: 0.22 }); break;
        case 'r:crash': this.shake(0.7); fx.emit(30, e.x, 1, e.z, { kind: 2, c: [[0.4, 0.4, 0.42], [0.3, 0.3, 0.3]], speed: 10, up: 9, life: 1, size: 0.25, g: 20 }); fx.emit(14, e.x, 0.5, e.z, { kind: 3, c: [0.45, 0.45, 0.5], a: 0.6, speed: 7, up: 2, g: 0, life: 0.9, size: 1.3 }); break;
        case 'r:phase': this.glitch = 1; this.shake(0.7); this.flashK = 0.35; this.flashC = [1, 0.2, 0.2]; break;
        case 'r:rewind': this.glitch = Math.max(this.glitch, 0.7); break;
        case 'r:blink': fx.add(0.7, u => { fx.ring(e.x, e.z, 3.2 * (1 - u) + 0.5, 0.3, [1, 0.3, 0.6], u); fx.column(e.x, e.z, 1.5 * u, 6, [1, 0.3, 0.6], 0.4 * u); }); break;
        case 'r:chorus':
          this.flashK = 0.4; this.flashC = [0.9, 0.8, 1]; this.shake(0.6);
          for (let i = 0; i < 3; i++) fx.add(0.7, u => { const r = T.chorusRadiusM * easeOut(u); fx.ring(e.x, e.z, r, 1.2 * (1 - u), [1, 0.85, 0.6], 1 - u); fx.column(e.x, e.z, r, 3 * (1 - u), [0.9, 0.7, 1], 0.6 * (1 - u), 24); }, i * 0.1);
          fx.flash(e.x, 3, e.z, 22, [1, 0.85, 0.7], 1.8, 0.8);
          fx.emit(60, e.x, 1, e.z, { c: [GOLD, WHITE, CYAN], speed: 26, up: 6, g: 2, life: 0.7, size: 0.25 });
          break;
        case 'hurt':
          if (!e.soft) { this.shake(0.55); fx.emit(16, e.x, 1.2, e.z, { c: [DANGER, WHITE], dir: e.a, spread: 1.5, speed: 12, up: 5, life: 0.35, size: 0.18 }); }
          this.hurtK = 1; this.glitch = Math.max(this.glitch, 0.45);
          break;
        case 'perfect': fx.shock(e.x, e.z, 3.5, CYAN, 0.4, 0.4); fx.emit(14, e.x, 1, e.z, { kind: 4, c: [CYAN, WHITE], speed: 6, up: 4, g: 0, life: 0.5, size: 0.1 }); this.afterimage(g, 0.6, CYAN); break;
        case 'dead': case 'downed':
          this.glitch = 1; this.shake(0.8);
          fx.emit(40, e.x, 1.2, e.z, { kind: 5, c: [me, DANGER, WHITE], speed: 10, up: 4, g: 3, life: 0.9, size: 0.25, jit: 1 });
          fx.shock(e.x, e.z, 5, DANGER, 0.6);
          break;
        case 'revived': case 'echoUp': case 'respawn': case 'warp': case 'echoIn': case 'respawnSoft':
          fx.add(0.6, u => { fx.column(e.x, e.z, 0.9 * (1 - u) + 0.1, 7, e.type === 'revived' || e.type === 'echoUp' ? GREEN : me, 0.8 * (1 - u)); });
          fx.shock(e.x, e.z, 3, me, 0.5);
          fx.emit(16, e.x, 0.5, e.z, { kind: 4, c: me, speed: 2, up: 6, g: -1, life: 0.8, size: 0.1, jit: 1.5 });
          if (e.type === 'respawn' || e.type === 'warp') { this.snap = true; this.glitch = 0.8; this.mote = null; }
          break;
        case 'fall': fx.emit(24, e.x, SEA_Y + 0.3, e.z, { kind: 4, c: [CYAN, WHITE, DANGER], speed: 4, up: 9, g: 18, life: 0.8, size: 0.14 }); this.glitch = 0.6; break;
        case 'heal': fx.emit(24, e.x, 0.5, e.z, { kind: 4, c: [GREEN, WHITE], speed: 1.5, up: 4, g: -2, life: 0.9, size: 0.1, jit: 1.4 }); fx.shock(e.x, e.z, 2.5, GREEN, 0.5, 0.3); break;
        case 'crate':
          fx.emit(14, e.x, 0.6, e.z, { kind: 2, c: [[0.5, 0.42, 0.32], [0.36, 0.3, 0.24], [0.6, 0.55, 0.5]], speed: 6, up: 7, g: 22, life: 1.1, size: 0.14, drag: 1 });
          fx.emit(5, e.x, 0.4, e.z, { kind: 3, c: [0.5, 0.48, 0.45], a: 0.5, speed: 2.5, up: 1, g: 0, life: 0.6, size: 0.6 });
          break;
        case 'crystal': fx.emit(12, e.x, 1, e.z, { c: [CYAN, WHITE], speed: 9, up: 5, life: 0.35, size: 0.15 }); fx.flash(e.x, 1.5, e.z, 7, CYAN, 2, 0.25); { const r = this.pool.get('cr' + e.id); if (r) r.flash = 1; } break;
        case 'pickup': fx.emit(8, e.x, 1, e.z, { kind: 4, c: e.kind === 'kit' ? GREEN : GOLD, speed: 3, up: 4, g: 0, life: 0.4, size: 0.1 }); break;
        case 'cache': case 'gun': case 'r:key': {
          const o = e.type === 'r:key' ? world.keys[e.id] : e, c = e.type === 'cache' ? GOLD : e.type === 'gun' ? me : CYAN;
          if (Math.hypot(o.x - P.x, o.z - P.z) > 40) break;
          fx.add(1.0, u => fx.column(o.x, o.z, 1.2 * (1 - u) + 0.2, 14, c, 1 - u));
          fx.shock(o.x, o.z, 6, c, 0.7, 0.6); fx.flash(o.x, 2, o.z, 14, c, 3, 0.8);
          fx.emit(36, o.x, 1, o.z, { kind: 4, c: [c, WHITE], speed: 8, up: 9, g: 8, life: 1.1, size: 0.13, drag: 2 });
          break;
        }
        case 'r:switch': { const s = world.switches[e.id]; fx.shock(s.x, s.z, 4, GREEN, 0.5); fx.emit(20, s.x, 1.5, s.z, { c: [GREEN, WHITE], speed: 10, up: 6, life: 0.5, size: 0.16 }); const gt = world.gates[s.gate]; fx.emit(30, gt.cx, 0, gt.cz, { kind: 4, c: CYAN, speed: 3, up: 5, g: 4, life: 0.9, size: 0.14, jit: 6 }); this.shake(0.25); break; }
        case 'rest': if (e.healed) { fx.shock(e.x, e.z, 4, CYAN, 0.7, 0.4); fx.emit(20, e.x, 0.3, e.z, { kind: 4, c: CYAN, speed: 1, up: 5, g: -1, life: 1, size: 0.1, jit: 2.5 }); } break;
        case 'r:encStart': { const en = world.encs[e.id]; if (Math.hypot(en.cx - P.x, en.cz - P.z) < 40) { this.shake(en.boss ? 0.6 : 0.3); this.glitch = Math.max(this.glitch, en.boss ? 0.9 : 0.35); } break; }
        case 'r:encClear': if (e.here) { fx.shock(P.x, P.z, 12, me, 0.9, 0.8); fx.emit(30, P.x, 1, P.z, { kind: 4, c: [me, WHITE], speed: 9, up: 8, g: 6, life: 1.2, size: 0.12, drag: 2 }); } break;
        case 'echoHurt': fx.emit(8, e.x, 1.2, e.z, { c: DANGER, speed: 8, up: 4, life: 0.3 }); break;
      }
    }
  }
  onKill(g, e) {
    const fx = this.fx, def = ENEMIES[e.k], r = this.pool.get('f' + e.f);
    const boss = def.boss !== undefined;
    if (r) { this.corpses.push({ r, kind: e.k, x: r.x, z: r.z, t: 0, dur: boss ? 2.4 : e.type === 'r:drown' ? 0.6 : 0.28, drown: e.type === 'r:drown' }); this.pool.delete('f' + e.f); }
    if (e.k === 'dummy') { fx.emit(16, e.x, 1.2, e.z, { kind: 2, c: [[0.7, 0.65, 0.5], [0.8, 0.2, 0.2]], speed: 7, up: 7, g: 20, life: 0.9, size: 0.13 }); return; }
    if (boss) {
      this.shake(1); this.flashK = 0.6; this.flashC = WHITE; this.glitch = 1;
      for (let i = 0; i < 14; i++) fx.add(0.05, (() => { let done = false; return () => { if (done) return; done = true; const a = i * 2.4, d = 1 + (i % 4); const x = e.x + Math.cos(a) * d, z = e.z + Math.sin(a) * d, y = 1.5 + (i % 5);
        fx.emit(24, x, y, z, { c: [GOLD, WHITE, DANGER], speed: 18, up: 8, life: 0.6, size: 0.3 }); fx.emit(6, x, y, z, { kind: 5, c: [CYAN, DANGER, GOLD], speed: 12, up: 2, g: 0, life: 0.4, size: 0.22 });
        fx.flash(x, y, z, 14, [1, 0.6, 0.3], 1.8, 0.3); fx.add(0.25, u => { fx.sprite(x, y, z, 1.5 + u * 3, [1, 0.6, 0.3], 0.8 * (1 - u)); fx.sprite(x, y, z, 1.4 * (1 - u), [1, 0.9, 0.7], 0.8 * (1 - u)); }); this.shake(0.35); }; })(), 0.05 + i * 0.15);
      fx.add(1.6, u => { const w = 5 * (1 - u) + 0.5; fx.column(e.x, e.z, w, 40, [1, 0.8, 0.6], 0.45 * (1 - u), 20); fx.beam(e.x, 0, e.z, e.x, 50, e.z, w * 1.4, [1, 0.85, 0.65], 1.3 * (1 - u), 10, this.R.add, w, 0); fx.ground(e.x, e.z, w * 3, [1, 0.8, 0.6], 0.8 * (1 - u), 1, this.R.add, 0.12); fx.ring(e.x, e.z, 30 * easeOut(u), 2.5 * (1 - u), WHITE, 1 - u); this.R.light(e.x, 5, e.z, 40, [1, 0.85, 0.7], 2.5 * (1 - u)); }, 2.2);
      fx.add(0.05, (() => { let d = false; return () => { if (d) return; d = true; this.flashK = 0.8; this.flashC = WHITE; this.shake(1); fx.emit(90, e.x, 3, e.z, { kind: 4, c: [GOLD, WHITE, CYAN], speed: 22, up: 14, g: 6, life: 2, size: 0.2, drag: 1.5 }); }; })(), 2.2);
      return;
    }
    if (e.type === 'r:drown') { fx.emit(20, e.x, SEA_Y + 0.4, e.z, { kind: 4, c: [CYAN, WHITE], speed: 4, up: 10, g: 20, life: 0.8, size: 0.15 }); return; }
    const big = def.hp > 40 ? 1.4 : 1, sh = 0.3 + 0.7 * fx.share('kill');
    fx.emit(22 * big * sh, e.x, 1.1, e.z, { c: [[1, 0.35, 0.25], [1, 0.8, 0.5], WHITE], speed: 16, up: 7, life: 0.45, size: 0.2 });
    fx.emit(12 * big, e.x, 1, e.z, { kind: 2, c: [[0.25, 0.26, 0.3], [0.5, 0.12, 0.1], [0.6, 0.6, 0.62]], speed: 8, up: 9, g: 24, life: 1.3, size: 0.15, drag: 1.5 });
    fx.emit(12 * sh, e.x, 1.2, e.z, { kind: 5, c: [[1, 0.15, 0.25], [0.2, 0.9, 1], WHITE], speed: 9, up: 2, g: 0, life: 0.4, size: 0.28, jit: 1 });
    fx.add(0.22, u => { fx.sprite(e.x, 1.2, e.z, (1.5 + u * 2) * big, [1, 0.5, 0.35], 0.9 * sh * (1 - u)); if (sh > 0.6) fx.sprite(e.x, 1.2, e.z, 0.8 * big * (1 - u), WHITE, 0.8, 2); });
    fx.shock(e.x, e.z, 3 * big, [1, 0.45, 0.3], 0.35, 0.4 * sh);
    fx.flash(e.x, 2, e.z, 10, [1, 0.45, 0.3], 1.5, 0.35);
    if (walkable(e.x, e.z, g.open)) fx.scorch(e.x, e.z, 1.1 * big, e.type === 'r:pop' ? [0.02, 0.02, 0.02] : [0.12, 0.01, 0.02], 0.55);
    this.shake(e.type === 'r:pop' ? 0.45 : 0.22 * big);
  }
  afterimage(g, dur = 0.28, c) {
    const r = this.pool.get('me'); if (!r) return;
    this.ghosts.push({ bones: new Float32Array(r.g.out), mesh: r.g.def.mesh, t: 0, dur, c: c || MD.LOOKS_P[this.look || 0].glow });
    if (this.ghosts.length > 10) this.ghosts.shift();
  }

  // ------------------------------------------------------------ camera
  baseHalf(asp) { return asp >= 1.5 ? T.camHalfM : asp >= 1 ? T.camHalfM + 1 : clamp(7.6 / asp, T.camHalfM, 14); }
  updateCamera(g, dt) {
    const c = this.cam, p = g.p, asp = this.R.w / this.R.h;
    let tx = p.x, tz = p.z, zoom = 1;
    const sp = Math.hypot(p.vx, p.vz);
    const look = this.opts.motion ? T.camLookM : 0;
    let lx = sp > 1 ? (p.vx / Math.max(sp, 8)) * look : c.lx * 0.98, lz = sp > 1 ? (p.vz / Math.max(sp, 8)) * look : c.lz * 0.98;
    if (this.aimLook && this.opts.motion) { lx += this.aimLook[0]; lz += this.aimLook[1]; }
    c.lx += (lx - c.lx) * damp(T.camLookK, dt); c.lz += (lz - c.lz) * damp(T.camLookK, dt);
    tx += c.lx; tz += c.lz;
    const boss = g.boss, enc = g.activeEnc;
    if (boss) {
      const w = 0.38; tx = lerp(tx, boss.x, w); tz = lerp(tz, boss.z, w) - 1.5;
      const d = Math.hypot(boss.x - p.x, boss.z - p.z);
      zoom = T.camBossZoom + clamp((d - 8) / 30, 0, 0.3);
      // never lose the princess
      const vh = this.baseHalf(asp) * zoom, lx2 = vh * asp * 0.55, lz2 = (vh / Math.sin(T.camPitchDeg * DEG)) * (asp < 1 ? 0.3 : 0.5);
      tx = clamp(tx, p.x - lx2, p.x + lx2); tz = clamp(tz, p.z - lz2, p.z + lz2);
    } else if (enc) {
      let sx = 0, sz = 0, n = 0;
      for (const f of g.R.foes) if (f.enc === enc.e.id) { sx += f.x; sz += f.z; n++; }
      if (n) { tx = lerp(tx, sx / n, T.camThreatWeight * 0.7); tz = lerp(tz, sz / n, T.camThreatWeight * 0.7); }
      zoom = 1.08;
    }
    if (this.snap) { c.x = tx; c.z = tz; c.zoom = zoom; c.lx = c.lz = 0; this.snap = false; }
    const k = damp(T.camFollowK, dt);
    c.x += (tx - c.x) * k; c.z += (tz - c.z) * k; c.zoom += (zoom - c.zoom) * damp(2, dt);
    c.trauma = Math.max(0, c.trauma - T.traumaDecay * dt);
    c.kx *= Math.exp(-14 * dt); c.kz *= Math.exp(-14 * dt);
    const s = c.trauma * c.trauma * T.shakeMaxM * this.opts.shake, t = this.time * 40;
    const ox = (Math.sin(t * 1.1) + Math.sin(t * 1.7 + 1)) * 0.5 * s + c.kx * this.opts.shake, oz = (Math.sin(t * 1.3 + 2) + Math.sin(t * 2.1)) * 0.5 * s + c.kz * this.opts.shake;

    if (this.override) {
      const o = this.override(this, g, dt);
      this.R.setCamera(o.eye, o.at, { fov: (o.fov || 40) * DEG, near: o.near || 0.5, far: o.far || 600, shiftX: o.shiftX || 0, shiftY: o.shiftY || 0 });
      this.cine = o; this.focus = o.focus || o.at;
      return;
    }
    this.cine = null;
    // half-height of the view in metres; portrait keeps enough width
    const half = this.baseHalf(asp) * c.zoom;
    const pitch = T.camPitchDeg * DEG, dist = 60, fov = 2 * Math.atan(half / dist);
    const at = [c.x + ox, 0, c.z + oz];
    this.R.setCamera([at[0], Math.sin(pitch) * dist, at[2] + Math.cos(pitch) * dist], at, { fov, near: 20, far: 130 });
    this.focus = at; this.half = half;
  }

  // ------------------------------------------------------------ environment
  updateEnv(g, dt) {
    const f = this.focus;
    let reg = g.region;
    if (this.cine) reg = this.cine.reg ?? (walkable(f[0], f[2], g.open) ? regionAt(f[0], f[2]) : this.envReg < 0 ? g.region : this.envReg);
    const L = LOOKS[reg];
    const tgt = { sunDir: norm(L.sunDir), sunCol: L.sunCol, ambTop: L.ambTop, ambBot: L.ambBot, fogCol: L.fogCol, skyTop: L.skyTop, lift: L.lift, gain: L.gain, ...L.sea };
    if (!this.env || this.envSnap) { this.env = JSON.parse(JSON.stringify(tgt)); this.envSnap = false; }
    else { const k = damp(1.5, dt); for (const key in tgt) this.env[key] = Array.isArray(tgt[key]) ? mixA(this.env[key], tgt[key], k) : lerp(this.env[key], tgt[key], k); }
    this.envReg = reg;
    const E = this.env, boss = g.boss;
    this.bossK += ((boss ? 1 : 0) - this.bossK) * damp(1.5, dt);
    const dawnT = this.forceDawn ?? (g.over || (g.R.prog.bosses & 4 && this.cine == null && g.wonT > 0) ? 1 : 0);
    this.dawn = this.forceDawn ?? this.dawn + (dawnT - this.dawn) * damp(0.5, dt);
    const d = this.dawn;
    const o = {
      time: this.time, focus: f, sunDir: norm(E.sunDir), sunCol: E.sunCol, ambTop: E.ambTop, ambBot: E.ambBot, fogCol: E.fogCol, skyTop: E.skyTop, lift: E.lift, gain: E.gain,
      sea: { deep: E.deep, shallow: E.shallow, crest: E.crest, ga: E.ga, gb: E.gb, storm: E.storm * (0.4 + 0.6 * this.opts.glitch) + this.bossK * 0.35 * this.opts.glitch, calm: Math.max(d, 1 - this.opts.glitch * 1.0) * 0.9 },
      fog: [70, 130, 0.5, 0.22], seaY: SEA_Y, shadowR: 30, rim: 0.7, bloom: 0.7, levels: 24, exposure: 1.0,
    };
    if (this.bossK > 0.01) { o.sunCol = mixA(o.sunCol, [o.sunCol[0] * 1.1, o.sunCol[1] * 0.8, o.sunCol[2] * 0.8], this.bossK); }
    if (d > 0.001) {
      o.sunCol = mixA(o.sunCol, [1.0, 0.78, 0.55], d); o.ambTop = mixA(o.ambTop, [0.5, 0.5, 0.6], d); o.ambBot = mixA(o.ambBot, [0.25, 0.2, 0.2], d);
      o.fogCol = mixA(o.fogCol, [0.85, 0.55, 0.42], d); o.skyTop = mixA(o.skyTop, [0.22, 0.36, 0.6], d);
      o.sea = { ...o.sea, deep: mixA(o.sea.deep, [0.12, 0.2, 0.3], d), shallow: mixA(o.sea.shallow, [0.3, 0.42, 0.45], d), crest: mixA(o.sea.crest, [0.9, 0.7, 0.55], d), storm: o.sea.storm * (1 - d), calm: 1 };
      o.lift = mixA(o.lift, [0.02, 0.02, 0.03], d); o.moon = mixA([1, 0.3, 0.25], [1, 0.85, 0.6], d);
    }
    if (this.cine) {
      const c = this.cine, dist = Math.hypot(c.eye[0] - c.at[0], c.eye[1] - c.at[1], c.eye[2] - c.at[2]);
      o.sky = true; o.fog = c.fog || [dist * 0.8 + 10, dist + 150, 0.92, 0.12]; o.shadowR = c.shadowR || clamp(dist * 1.1, 14, 45); o.seaScale = c.seaScale || 2;
      if (c.env) Object.assign(o, c.env);
    } else {
      o.cut = [g.p.x, 1.2, g.p.z, 2.6];
      o.shadowR = clamp(this.half * (this.R.w / this.R.h) * 1.25 + 4, 22, 40);
    }
    return o;
  }

  // ------------------------------------------------------------ frame
  draw(g, dt, rdt = dt) {
    const R = this.R;
    this.frame++; this.time += dt; this.g = g;
    this.updateCamera(g, rdt);
    if (this.snapEnv) { this.envSnap = true; this.snapEnv = false; }
    const E = this.updateEnv(g, rdt);
    R.begin();
    this.cull(E);
    this.fx.update(dt);

    const f = this.focus, range = this.cine ? (this.cine.range || 70) : 34;
    const vis = (x, z, m = 0) => Math.abs(x - f[0]) < range + m && Math.abs(z - f[2]) < range + m;
    this.vis = vis;

    this.drawStatics(g, dt, vis);
    this.drawGates(g, dt, vis);
    if (!this.hidePlayer) this.drawPlayer(g, dt);
    for (const a of g.allies.values()) if (vis(a.x, a.z)) this.drawAlly(g, a, dt);
    for (const fo of g.R.foes) if (vis(fo.x, fo.z, 8)) this.drawFoe(g, fo, dt);
    this.drawCorpses(dt);
    this.drawGhosts(dt);
    this.drawAttacks(g, vis);
    this.drawShots(g);
    this.ambient(g, dt, E);
    this.fx.draw(f[0], f[2], range + 10);
    if (this.extra) this.extra(this, g, dt);

    // post
    this.glitch = Math.max(0, this.glitch - rdt * 2.2); this.hurtK = Math.max(0, this.hurtK - rdt * 2.5); this.flashK = Math.max(0, this.flashK - rdt * 2.5);
    const low = g.p.hp === 1 && g.p.st !== 'dead' && !this.cine ? 0.25 + Math.sin(this.time * 5) * 0.1 : 0;
    E.glitch = Math.min(1, this.glitch + (this.cine?.glitch || 0)) * this.opts.glitch;
    E.hurt = Math.max(low, this.hurtK * 0.7) * (0.35 + 0.65 * this.opts.flash);
    E.flashK = this.flashK * this.opts.flash * 0.6; E.flashC = this.flashC || WHITE;
    E.fade = this.fade; E.fadeCol = this.fadeCol;
    E.desat = g.p.st === 'dead' ? 0.7 : g.slow > 0 ? 0.25 : 0;
    E.crt = this.opts.crt ? 1 : 0;
    if (this.cine?.post) Object.assign(E, this.cine.post);
    R.render(E);
    if (this.frame % 120 === 0) for (const [k, r] of this.pool) if (this.frame - r.used > 240) this.pool.delete(k);
  }
  cull(E) {
    const R = this.R, f = this.focus;
    if (this.cine?.stage) { R.statics.push((this.stage ||= buildStage(R))); return; }
    if (!this.cine) {
      const asp = R.w / R.h, hw = this.half * asp + 6, hh = this.half / Math.sin(T.camPitchDeg * DEG) + 6;
      for (const c of this.chunks) if (c.x1 > f[0] - hw && c.x0 < f[0] + hw && c.z1 > f[2] - hh - 4 && c.z0 < f[2] + hh + c.y1 * 0.8) R.statics.push(c);
      return;
    }
    // frustum-ish test on chunk bounding spheres
    const m = R.vp, pl = [[m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]], [m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]], [m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]], [m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]]].map(p => { const l = Math.hypot(p[0], p[1], p[2]); return p.map(v => v / l); });
    const maxD = (E.fog[1] || 200) + 30;
    for (const c of this.chunks) {
      const x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2, y = c.y1 / 2, r = Math.hypot(c.x1 - c.x0, c.z1 - c.z0, c.y1) / 2 + 4;
      if (Math.hypot(x - R.eye[0], z - R.eye[2]) - r > maxD) continue;
      if (pl.every(p => p[0] * x + p[1] * y + p[2] * z + p[3] > -r)) R.statics.push(c);
    }
  }
  put(r, o = {}) { r.g.solve(); this.R.draws.push({ mesh: r.g.def.mesh, bones: r.g.out, ...o }); return r; }
  item(key, name, x, y, z, a = 0, s = 1, o) { const r = this.rig(key, name); r.g.reset(); r.g.place(x, y, z, a, s); if (o?.pre) o.pre(r.g, r); return this.put(r, o); }

  // ------------------------------------------------------------ actors
  track(r, x, z, a, dt, rate = 16) {
    if (r.a === null || Math.hypot(x - r.x, z - r.z) > 8) { r.x = x; r.z = z; r.a = a; r.sp = 0; }
    const d = Math.hypot(x - r.x, z - r.z), sp = dt > 0 ? d / dt : r.sp;
    r.sp += (Math.min(sp, 14) - r.sp) * damp(12, dt);
    r.k = clamp(r.sp / 6, 0, 1);
    r.ph += d * 1.9 + (r.k > 0.1 ? dt * 2 : 0);
    const da = wrap(a - r.a);
    r.lean = lerp(r.lean || 0, clamp(da * 2, -1, 1), damp(8, dt));
    r.a = turn(r.a, a, rate * dt * Math.max(0.3, Math.min(1, Math.abs(da) * 2)) + (rate > 30 ? 10 : 0));
    r.x = x; r.z = z;
  }
  drawPlayer(g, dt) {
    const p = g.p, look = this.look || 0, L = MD.LOOKS_P[look], r = this.rig('me', 'p' + look), fx = this.fx;
    const fast = p.st === 'dash' || p.st === 'slash' || p.st === 'shoot';
    this.track(r, p.x, p.z, p.a, dt, fast ? 40 : 18);
    let y = 0, st = p.st, n = 0;
    if (st === 'slash') n = p.swing.kind === 'lunge' ? 3 : p.swing.kind === 'spin' ? 4 : p.swing.n;
    if (st === 'dash' && (p.crossing || p.air)) y = Math.sin(clamp(p.stT / T.dashS, 0, 1) * Math.PI) * 0.7;
    if (st === 'fall') y = -p.stT * p.stT * 14;
    if (this.pose) st = this.pose;
    // glance at whatever is near
    let lookA = 0;
    if (g.near && r.k < 0.2) lookA = -wrap(Math.atan2(g.near.z - p.z, g.near.x - p.x) - r.a);
    posePrincess(r.g, { t: this.time, ph: r.ph, k: st === 'move' || st === 'shoot' ? r.k : 0, st, stT: p.stT, n, look: lookA, charge: p.charge, idle: g.idleT, lean: r.lean, trail: this.cine?.wind || 0 });
    r.g.place(p.x, y, p.z, r.a, PSCALE * (this.pscale || 1), PSCALE * (this.pscale || 1) * (st === 'dash' ? 0.94 : 1));
    let fade = 0, flash = null;
    if (p.inv > 0 && st !== 'dead' && !g.opts.god && p.grace <= 0 && this.opts.flash > 0 && Math.floor(this.time * 18) % 2) fade = 0.55;
    if (st === 'hurt') flash = [1, 0.15, 0.1, 0.7 * Math.max(0.3, this.opts.flash)];
    if (st === 'dead') fade = clamp((p.stT - 0.5) / 0.8, 0, 1);
    if (p.charge >= T.spin.chargeS) flash = [L.glow[0], L.glow[1], L.glow[2], 0.25 + Math.sin(this.time * 30) * 0.15];
    this.put(r, { fade, flash, glitch: st === 'dead' || st === 'hurt' ? 0.6 * this.opts.glitch : 0 });
    if (st === 'dash' || (st === 'slash' && n === 3)) { this.ghostT = (this.ghostT || 0) - dt; if (this.ghostT <= 0) { this.ghostT = 0.035; this.afterimage(g); } }
    if (st === 'move' && r.k > 0.7) { this.stepT = (this.stepT || 0) - dt; if (this.stepT <= 0) { this.stepT = 0.24; fx.emit(1, p.x, 0.1, p.z, { kind: 3, c: [0.55, 0.55, 0.6], a: 0.35, speed: 0.6, up: 0.6, g: 0, life: 0.4, size: 0.28 }); } }

    // the crown's own light keeps the princess readable everywhere
    const fl = 0.92 + Math.sin(this.time * 13) * 0.04 + Math.sin(this.time * 7.3) * 0.04;
    if (!this.cine?.noKey) this.R.light(p.x, 3.4, p.z + 0.8, 10, mixA(L.glow, WHITE, 0.4), 0.75 * fl);
    const cr = r.g.at('crown', 0, 0.1, 0);
    fx.sprite(cr[0], cr[1], cr[2], 0.7, L.glow, 0.4 * fl);
    if (st !== 'down' && st !== 'dead' && st !== 'heal') { const b = r.g.at('blade', 0, 0, 0.9); fx.sprite(b[0], b[1], b[2], 1.1, L.glow, 0.3); }
    if (!this.cine) { fx.ring(p.x, p.z, 0.75, 0.07, L.glow, 0.35); }
    if (st === 'heal') { const u = clamp(p.healT / T.kitChannelS, 0, 1); fx.sector(p.x, p.z, 0.9, 1.15, -Math.PI / 2, -Math.PI / 2 + TAU * u, GREEN, 1, 0, this.R.add); this.R.light(p.x, 1.5, p.z, 6, GREEN, u * 1.5); }
    if (st === 'down') this.drawDowned(p.x, p.z, p.reviveT / T.reviveS, L.glow);
    if (p.grace > 0) fx.ring(p.x, p.z, 1.1 + Math.sin(this.time * 10) * 0.1, 0.15, [1, 0.85, 0.6], 0.8);
    if (p.charge > 0.15 && st !== 'slash') fx.ring(p.x, p.z, T.spin.reachM * clamp(p.charge / T.spin.chargeS, 0, 1), 0.12, L.glow, 0.7);
    this.drawMote(g, dt, L);
  }
  drawDowned(x, z, u, c) {
    const fx = this.fx, pu = 0.5 + Math.sin(this.time * 6) * 0.2;
    fx.ring(x, z, T.reviveRadiusM, 0.1, c, pu);
    fx.disc(x, z, T.reviveRadiusM, c, 0.12, 0, this.R.add);
    if (u > 0) fx.sector(x, z, T.reviveRadiusM - 0.4, T.reviveRadiusM, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, u), GREEN, 1, 0, this.R.add, 0.1);
    fx.column(x, z, 0.5, 5, c, 0.35 * pu, 8);
  }
  drawMote(g, dt, L) {
    if (this.hideMote) return;
    const p = g.p;
    let tx = p.x + Math.cos(p.a + 2.3) * 1.3, tz = p.z + Math.sin(p.a + 2.3) * 1.3 - 0.3, ty = 2.9;
    this.goalT = (this.goalT || 0) - dt;
    if (this.goalT <= 0 || !this.mote) { this.goalT = 0.5; this.goal = g.activeEnc ? null : g.goal(); this.secret = world.secrets.find(s => Math.hypot(s.x + s.w / 2 - p.x, s.z + s.h / 2 - p.z) < 11); }
    let point = null;
    if (!g.activeEnc && this.opts.guide !== false) {
      const drop = g.drops.find(d => d.kind === 'kit' && Math.hypot(d.x - p.x, d.z - p.z) < 10);
      if (g.near) point = null;
      else if (drop) point = drop; else if (this.secret) point = { x: this.secret.x + this.secret.w / 2, z: this.secret.z + this.secret.h / 2 };
      else if (this.goal && Math.hypot(this.goal.x - p.x, this.goal.z - p.z) > 6) point = this.goal;
      if (point) { const a = Math.atan2(point.z - p.z, point.x - p.x), d = Math.min(2.6, Math.hypot(point.x - p.x, point.z - p.z)); tx = p.x + Math.cos(a) * d; tz = p.z + Math.sin(a) * d; ty = 2.4; }
    }
    if (this.cine?.mote) [tx, ty, tz] = this.cine.mote;
    const m = (this.mote ||= { x: tx, y: ty, z: tz, a: 0 });
    const k = damp(5, dt); m.x += (tx - m.x) * k; m.y += (ty - m.y) * k; m.z += (tz - m.z) * k;
    const want = point ? Math.atan2(point.z - m.z, point.x - m.x) : p.a;
    m.a = turn(m.a, want, 8 * dt);
    const y = m.y + Math.sin(this.time * 3) * 0.15, fl = Math.sin(this.time * 28) * 0.7;
    this.item('mote', 'mote', m.x, y, m.z, m.a, this.cine ? 0.8 : 1.5, { cast: false, pre: q => { q.r('wL', 0, 0, fl).r('wR', 0, 0, -fl); } });
    this.fx.sprite(m.x, y, m.z, this.cine ? 0.55 : 1.0, L.glow, 0.5);
    if (point && !this.cine) {
      // a short trail of chevrons toward the goal
      for (let i = 0; i < 3; i++) { const u = ((this.time * 1.2 + i / 3) % 1), d = 0.8 + u * 2.6; const cx = m.x + Math.cos(m.a) * d, cz = m.z + Math.sin(m.a) * d; const al = Math.sin(u * Math.PI) * 0.8;
        for (const s of [1, -1]) this.fx.beam(cx, y - 0.3, cz, cx - Math.cos(m.a + s * 0.7) * 0.5, y - 0.3, cz - Math.sin(m.a + s * 0.7) * 0.5, 0.07, point === this.goal ? L.glow : CYAN, al, 0); }
    }
  }
  drawAlly(g, a, dt) {
    const look = a.look % 5, L = MD.LOOKS_P[look], r = this.rig('a' + a.id, 'p' + look);
    if (r.actN !== a.actN) { r.actN = a.actN; r.stT = 0; }
    r.stT = (r.stT || 0) + dt;
    let st = a.down ? 'down' : a.st;
    const stT = a.bot ? a.stT : r.stT;
    if (!a.bot && ((st === 'slash' && stT > 0.4) || (st === 'shoot' && stT > 0.25) || (st === 'dash' && stT > 0.25))) st = 'move';
    this.track(r, a.x, a.z, a.a, dt, st === 'move' ? 16 : 40);
    posePrincess(r.g, { t: this.time + a.id, ph: r.ph, k: st === 'move' ? r.k : 0, st, stT, n: a.act || 0, lean: r.lean });
    r.g.place(a.x, 0, a.z, r.a, PSCALE);
    this.put(r, a.bot && !a.solid ? { tint: [0.6, 0.9, 1.2, 0.6], fade: 0.25 + (Math.sin(this.time * 20) > 0.95 ? 0.3 : 0) } : {});
    this.R.light(a.x, 3, a.z, 8, L.glow, g.allies.size > 1 ? 0.45 : 0.8);
    if (!this.cine) this.fx.ring(a.x, a.z, 0.75, 0.08, L.glow, 0.5);
    if (a.down) this.drawDowned(a.x, a.z, a.bot ? (a.rev || 0) / T.reviveS : a.rev || 0, L.glow);
    if (st === 'dash' && (r.gt = (r.gt || 0) - dt) <= 0 && (r.gt = 0.04)) this.ghosts.push({ bones: new Float32Array(r.g.out), mesh: r.g.def.mesh, t: 0, dur: 0.2, c: L.glow });
  }
  drawGhosts(dt) {
    for (const gh of this.ghosts) { gh.t += dt; const u = gh.t / gh.dur; if (u < 1) this.R.draws.push({ mesh: gh.mesh, bones: gh.bones, flash: [gh.c[0], gh.c[1], gh.c[2], 0.85], fade: 0.35 + u * 0.65, cast: false }); }
    this.ghosts = this.ghosts.filter(g => g.t < g.dur);
  }

  drawFoe(g, f, dt) {
    const r = this.rig('f' + f.id, f.kind), def = f.def, boss = def.boss !== undefined, t = g.R.t;
    // which attack drives the pose
    let att = f.att && g.R.atks.includes(f.att) ? f.att : null;
    if (!att || boss) { for (let i = g.R.atks.length - 1; i >= 0; i--) { const a = g.R.atks[i]; if (a.s === f.id && a.t0 <= t + 0.01 && (boss ? ATK[a.k].shape !== 'shots' || !att : true)) { if (!att || a.t0 >= att.t0) { if (t < a.t0 + ATK[a.k].wind + (ATK[a.k].act || 0.6) + 0.1) att = a; } if (!boss && att) break; } } }
    if (att) { r.att = att; }
    const A = att || (f.st === 'recover' || f.st === 'act' || f.st === 'wind' ? r.att : null);
    if (f.st === 'idle' || f.st === 'move') r.att = null;
    let st = f.st, stT = f.stT, w = 0;
    if (A) {
      const d = ATK[A.k], el = t - A.t0;
      w = clamp(el / d.wind, 0, 1);
      if (st === 'wind' || st === 'act') { if (el < d.wind) { st = 'wind'; stT = el; } else { st = 'act'; stT = el - d.wind; } }
    } else if (st === 'wind') w = clamp(stT / 0.6, 0, 1);
    if (r.st !== f.st) { r.st = f.st; r.lst = 0; }
    r.lst = (r.lst || 0) + dt;
    if (!A || (st !== 'wind' && st !== 'act')) stT = g.R === g.realm ? f.stT : Math.max(r.lst, 0) ;
    let x = f.x, z = f.z;
    // moving strikes are evaluated locally so charges stay smooth online
    if (att && ATK[att.k].move && g.R !== g.realm && t > att.t0 + ATK[att.k].wind && (f.st === 'act' || f.st === 'wind') && !(f.kind === 'queen' && Math.hypot(att.x - f.x, att.z - f.z) > 20)) {
      const u = moveU(att, t) * lineLen(att), ex = att.x + Math.cos(att.a) * u, ez = att.z + Math.sin(att.a) * u;
      if (Math.hypot(ex - f.x, ez - f.z) < 6) { x = ex; z = ez; }
    }
    this.track(r, x, z, f.a, dt, boss ? 8 : 14);
    r.flash = Math.max(0, r.flash - dt / (T.hitFlashMs / 1000) * 0.8); r.wob = Math.max(0, (r.wob || 0) - dt * 3);
    r.kx = (r.kx || 0) * Math.exp(-18 * dt); r.kz = (r.kz || 0) * Math.exp(-18 * dt);
    r.spin += dt * (st === 'wind' || st === 'act' ? 7 : 1.5);
    const o = { t: this.time + f.id * 1.7, ph: boss ? r.ph * 0.35 : r.ph, k: r.k, st, stT, w: st === 'wind' ? w : 0, wob: r.wob, atk: A?.k, spin: r.spin, phase: f.phase };
    if (A && ATK[A.k].shape === 'sweep') o.sweep = -wrap(sweepAngle(A, t) - r.a);
    poseFoe(r.g, f.kind, o);
    let s = SCALE[f.kind] || 1, fade = 0, y = 0;
    if (st === 'spawn' && !boss) {
      const u = clamp(f.kind === 'dummy' ? 1 + f.stT / 1.5 : stT / 0.9, 0, 1);
      if (f.kind === 'dummy' && f.stT < 0) return;
      fade = 1 - u; s *= 0.6 + 0.4 * easeOut(u);
      this.fx.ring(x, z, def.r * 1.8 * (1.4 - u * 0.4), 0.12, DANGER, 0.9);
      this.fx.column(x, z, def.r * 1.2, 3 * u + 0.5, DANGER, 0.35, 8);
      if (this.rand() < 0.3) this.fx.emit(1, x, 1, z, { kind: 5, c: [DANGER, CYAN], speed: 2, up: 1, g: 0, life: 0.3, size: 0.2, jit: 1.5 });
    }
    const kb = boss ? 0.2 : 1;
    r.g.place(x + r.kx * kb, y, z + r.kz * kb, r.a, s * (1 + r.flash * 0.06), s * (1 - r.flash * 0.05));
    let flash = null;
    const fk = 0.25 + 0.75 * this.opts.flash;
    if (r.flash > 0) flash = [1, 1, 1, r.flash * (boss ? 0.3 : 0.75) * fk];
    else if (st === 'wind' && f.kind !== 'dummy') { const pulse = w > 0.7 ? 0.55 : 0.18 + 0.2 * w; flash = [1, 0.15, 0.1, pulse * (boss ? 0.5 : 1) * fk]; }
    else if (st === 'stagger') flash = [1, 0.8, 0.3, 0.15 + Math.sin(this.time * 10) * 0.08];
    const glitch = (st === 'spawn' ? 0.8 : r.flash > 0.5 && !boss ? 0.35 : f.kind === 'queen' && f.phase > 1 ? 0.12 : st === 'under' ? 1 : 0) * this.opts.glitch;
    this.put(r, { flash, fade, glitch, tint: boss && f.phase > 0 ? [1.25, 0.8, 0.8, 0.6] : null });

    const fx = this.fx;
    if (!boss) {
      fx.ground(x, z, def.r * 1.8, [0, 0, 0], 0.45, 1, this.R.alpha, 0.08);
      if (def.fly) fx.disc(x, z, def.r * 0.9, [0, 0, 0], 0.35);
      if (st === 'wind') {
        const hy = (f.kind === 'heron' ? 3.6 : f.kind === 'mite' ? 1.6 : f.kind === 'eye' ? 3.2 : 3.1) ;
        // a hard diamond over the head: readable without colour
        const sz = 0.16 + (w > 0.75 ? 0.07 : 0), yy = hy + (f.kind === 'heron' && w > 0.2 ? Math.sin(clamp((w - 0.2) / 0.8, 0, 1) * Math.PI) * 5 : 0);
        fx.sprite(x, yy, z, sz, w > 0.75 ? WHITE : DANGER, 1, 0, this.R.over, sz * 1.3, Math.PI / 4);
      }
      if (f.guard && st !== 'recover' && st !== 'stun' && st !== 'spawn') fx.sector(x, z, 1.5, 1.75, f.a - 1.2, f.a + 1.2, [0.5, 0.75, 1], 0.8, 0, this.R.add, 0.1, 10);
    } else {
      const c = f.kind === 'harbour' ? [1, 0.7, 0.4] : f.kind === 'reel' ? [1, 0.35, 0.6] : [1, 0.25, 0.3];
      this.R.light(x + Math.cos(r.a) * 3, 6, z + Math.sin(r.a) * 3 + 2, 16, c, 1.3);
      this.R.light(x - 3, 7, z - 4, 14, [0.5, 0.6, 1], 0.9);
      if (f.kind === 'harbour') { const h = r.g.at('head', 0, 0.7, 1.5); fx.sprite(h[0], h[1], h[2], 2.4, [1, 0.8, 0.5], 0.6); if (st === 'idle' || st === 'move') fx.sector(x, z, 2, 13, r.a - 0.22, r.a + 0.22, [1, 0.85, 0.6], 0.08, 0, this.R.add, 0.08, 6); }
      if (f.kind === 'reel') { fx.disc(x, z, 2.6, [0, 0, 0], 0.4); const h = r.g.at('body', 0, 0, 0); fx.sprite(h[0], h[1], h[2], 5, c, 0.25); }
      if (f.kind === 'queen') { const h = r.g.at('halo'); fx.sprite(h[0], h[1], h[2], 3.4, c, 0.45); fx.ring(x, z, 1.8, 0.1, GOLD, 0.5); if (this.rand() < 0.25) fx.emit(1, x, 2.5, z, { kind: 4, c: [c, GOLD], speed: 1, up: 1.5, g: -0.5, life: 1.2, size: 0.1, jit: 2.5 }); if (st === 'act' && A?.k === 'rend') this.ghosts.length < 12 && this.rand() < 0.6 && this.ghosts.push({ bones: new Float32Array(r.g.out), mesh: r.g.def.mesh, t: 0, dur: 0.3, c }); }
      if (st === 'stagger') for (let i = 0; i < 3; i++) { const a = this.time * 4 + i * 2.09; fx.sprite(x + Math.cos(a) * 1.5, f.kind === 'queen' ? 5 : 7, z + Math.sin(a) * 1.5, 0.3, GOLD, 1, 0, this.R.over, 0.3, Math.PI / 4); }
    }
  }
  drawCorpses(dt) {
    for (const c of this.corpses) {
      c.t += dt; const u = c.t / c.dur; if (u >= 1) continue;
      const boss = ENEMIES[c.kind].boss !== undefined, g = c.r.g;
      if (boss) { const s = (SCALE[c.kind]) * (1 - smooth((u - 0.8) / 0.2) * 0.9); g.place(c.x + Math.sin(c.t * 60) * 0.12, -u * 1.5, c.z, c.r.a, s); g.solve(); this.R.draws.push({ mesh: g.def.mesh, bones: g.out, flash: [1, 0.9, 0.8, (Math.sin(c.t * 25) * 0.5 + 0.5) * 0.5 * this.opts.flash + u * 0.4], glitch: (0.3 + u) * this.opts.glitch, fade: u * 0.5 }); }
      else if (c.drown) { g.place(c.x, -u * 3, c.z, c.r.a + u * 3, SCALE[c.kind]); g.solve(); this.R.draws.push({ mesh: g.def.mesh, bones: g.out, fade: u }); }
      else this.R.draws.push({ mesh: g.def.mesh, bones: g.out, flash: [1, 0.3, 0.25, 0.8], fade: u, glitch: 1.2 * this.opts.glitch + 0.01, cast: false });
    }
    this.corpses = this.corpses.filter(c => c.t < c.dur);
  }

  // ------------------------------------------------------------ telegraphs and hazards
  drawAttacks(g, vis) {
    const fx = this.fx, t = g.R.t, A = this.R.alpha, D = this.R.add, o = {};
    let lit = 0;
    fx.clip = 20; // floor markings stop at the shoreline
    for (const att of g.R.atks) {
      if (!vis(att.x, att.z, 25)) continue;
      const d = ATK[att.k], el = t - att.t0;
      if (el < 0) continue;
      const w = clamp(el / d.wind, 0, 1), live = el >= d.wind, u = live ? clamp((el - d.wind) / (d.act || 0.3), 0, 1) : 0;
      const edge = w > 0.8 && Math.floor(el * 20) % 2 ? WHITE : DANGER;
      const first = live && !this.seenAtk.has(att.id);
      if (first) { this.seenAtk.set(att.id, t); if (el - d.wind < 0.25) this.impact(att, d, g); }
      const { x, z, a } = att, c = Math.cos(a), s = Math.sin(a);
      switch (d.shape) {
        case 'disc':
          if (!live) {
            fx.disc(x, z, d.r, DANGER, 0.16 + w * 0.12, 5);
            fx.disc(x, z, d.r * w, DANGER, 0.35, 0, A, 0.07);
            fx.ring(x, z, d.r, 0.14, edge, 1, D, 0.09);
            if (att.k === 'drop') { const h = (1 - w * w) * 22; this.item('drop' + att.id, 'dropbox', x, h, z, att.id, 1); }
            if (att.k === 'star') { const h = (1 - w) * 16; fx.beam(x, h, z, x, h + 5, z, 0.35, [1, 0.4, 0.4], 1.2, 3, D, 0.05); fx.sprite(x, h, z, 1, [1, 0.5, 0.5], 1); }
          } else { fx.disc(x, z, d.r, [1, 0.55, 0.35], 0.4 * (1 - u), 0, D, 0.1); fx.ring(x, z, d.r, 0.3, [1, 0.8, 0.6], 1 - u, D, 0.11); }
          break;
        case 'safe': {
          if (!live) {
            fx.sector(x, z, d.r, 45, 0, TAU, [0.5, 0, 0.05], 0.25 + w * 0.35, 5, A, 0.06, 48);
            fx.ring(x, z, d.r + 0.2, 0.3, GOLD, 1.2); fx.ring(x, z, d.r + (1 - w) * 10, 0.2, WHITE, 0.8);
            fx.disc(x, z, d.r, GOLD, 0.25, 0, D, 0.08); fx.column(x, z, d.r, 4, GOLD, 0.5, 20);
            this.R.light(x, 3, z, 10, GOLD, 2.5);
          } else { fx.sector(x, z, d.r, 45, 0, TAU, [1, 0.3, 0.3], 1 - u, 0, D, 0.1, 48); }
          break;
        }
        case 'arc':
          if (!live) {
            fx.sector(x, z, 0, d.r, a - d.arc / 2, a + d.arc / 2, DANGER, 0.18 + w * 0.1, 5);
            fx.sector(x, z, 0, d.r * w, a - d.arc / 2, a + d.arc / 2, DANGER, 0.35, 0, A, 0.07);
            fx.sector(x, z, d.r - 0.14, d.r, a - d.arc / 2, a + d.arc / 2, edge, 1, 0, D, 0.09);
            for (const q of [-1, 1]) fx.strip(x, z, a + (q * d.arc) / 2, d.r, 0.1, edge, 0.9, 0, D, 0.09);
          }
          break;
        case 'line': case 'beam': {
          const L = d.shape === 'line' ? lineLen(att) + 0.6 : d.mid ? d.len / 2 : d.len, back = d.mid ? d.len / 2 : 0;
          if (!live) {
            if (att.k === 'snipe') {
              const locked = el > d.lock;
              fx.beam(x + c, 1.6, z + s, x + c * L, 1.6, z + s * L, locked ? 0.09 : 0.04, locked ? [1, 0.9, 0.8] : DANGER, locked ? 1.5 : 0.9, 0);
              fx.strip(x, z, a, L, d.wid, DANGER, locked ? 0.4 : 0.15, 0);
              fx.sprite(x + c * 2.4, 1.7, z + s * 2.4, 0.4 + w, DANGER, 1);
            } else {
              fx.strip(x, z, a, L, d.wid, DANGER, 0.18 + w * 0.12, 5, A, 0.06, back);
              if (d.mid) fx.strip(x, z, a, L, d.wid * w, DANGER, 0.4, 0, A, 0.07, back);
              else fx.strip(x, z, a, L * w, d.wid, DANGER, 0.38, d.move ? 9 : 0, A, 0.07);
              for (const q of [-1, 1]) fx.strip(x - s * q * d.wid / 2, z + c * q * d.wid / 2, a, L, 0.1, edge, 0.9, 0, D, 0.09, back);
              if (!d.mid) fx.strip(x + c * L, z + s * L, a + Math.PI / 2, d.wid / 2, 0.1, edge, 0.9, 0, D, 0.09, d.wid / 2);
            }
          } else if (d.shape === 'beam') {
            const col = att.k === 'tape' ? [1, 0.3, 0.6] : att.k === 'lances' ? [1, 0.35, 0.3] : [1, 0.3, 0.25], k = 1 - u * u;
            const x0 = x - c * back, z0 = z - s * back, x1 = x + c * L, z1 = z + s * L;
            fx.strip(x, z, a, L, d.wid * 1.4, col, 1.1 * k, 10, D, 0.15, back);
            fx.beam(x0, 1.2, z0, x1, 1.2, z1, d.wid * 0.35 * k + 0.05, col, 1.2);
            if (att.k !== 'snipe') fx.wall(x0, z0, x1, z1, 2.2 * k, col, 0.8, 0, D, 31);
            if (lit++ < 4) this.R.light(x + c * (d.mid ? 0 : 6), 2, z + s * (d.mid ? 0 : 6), 12, col, 2 * k);
          } else {
            const m = moveU(att, t) * lineLen(att);
            fx.strip(x, z, a, m, d.wid, att.k === 'rend' ? [1, 0.25, 0.35] : [1, 0.5, 0.3], 0.7 * (1 - u * 0.6), 3, D, 0.2);
            if (att.k === 'rend') fx.beam(x, 1.6, z, x + c * m, 1.6, z + s * m, 0.7, [1, 0.3, 0.4], 1.3 * (1 - u * 0.5), 3, D, 1.0);
            if (att.k === 'charge' && this.rand() < 0.8) fx.emit(2, x + c * m, 0.5, z + s * m, { kind: 3, c: [0.5, 0.5, 0.52], a: 0.6, speed: 4, up: 2, g: 0, life: 0.8, size: 1.2, jit: 3 });
          }
          break;
        }
        case 'wave': {
          const col = att.k === 'nova' ? [1, 0.3, 0.4] : [1, 0.6, 0.25];
          if (!live) { fx.ring(x, z, d.r0 + 0.5 + ((el * 3) % 1) * 2, 0.15, col, 0.8); fx.ring(x, z, d.r0, 0.3, edge, 1); }
          else {
            const r = waveR(att, t), k = 1 - u * 0.5;
            fx.sector(x, z, Math.max(0, r - 1.6), r + d.wid / 2, 0, TAU, col, 1.1 * k, 7, D, 0.12, 56);
            fx.ring(x, z, r + d.wid / 2, d.wid, col, 0.5 * k, A, 0.1);
            fx.column(x, z, r, 1.3, col, 0.9 * k, 40, 31);
          }
          break;
        }
        case 'sweep': {
          const dir = att.p < 0 ? -1 : 1, a0 = a - (dir * d.arc) / 2, a1 = a + (dir * d.arc) / 2, col = att.k === 'halo' ? [1, 0.3, 0.4] : [1, 0.75, 0.35];
          const arms = d.twin ? [0, Math.PI] : [0];
          for (const off of arms) {
            if (!live) {
              fx.sector(x, z, 1, d.len, a0 + off, a1 + off, DANGER, 0.10 + w * 0.08, 5, A, 0.06, 20);
              fx.sector(x, z, d.len - 0.2, d.len, a0 + off, a1 + off, DANGER, 0.8, 0, D, 0.09, 20);
              fx.strip(x, z, a0 + off, d.len, d.wid, DANGER, 0.3 + w * 0.3, 0, A, 0.07);
              fx.strip(x, z, a0 + off, d.len, 0.15, edge, 1, 0, D, 0.09);
              // arrow showing the direction of travel
              const am = a0 + off + dir * d.arc * (0.15 + ((el * 1.5) % 1) * 0.5);
              fx.sector(x, z, 8, 9, a0 + off, am, DANGER2, 0.1, 0, D, 0.1, 10, 0.9);
            } else {
              const an = sweepAngle(att, t) + off, cc = Math.cos(an), ss = Math.sin(an), k = Math.min(1, u * 10, (1 - u) * 10 + 0.2);
              const sy = att.k === 'sweep' ? 6.5 : 2.5;
              fx.strip(x, z, an, d.len, d.wid * 1.6, col, 1.0 * k, 10, D, 0.15);
              fx.strip(x, z, an, d.len, d.wid * 0.3, col, 0.9 * k, 3, D, 0.16);
              fx.wall(x, z, x + cc * d.len, z + ss * d.len, 1.8, col, 0.7 * k, 0, D, 31);
              fx.beam(x, sy, z, x + cc * d.len * 0.6, 0.3, z + ss * d.len * 0.6, 0.4, col, 0.45 * k, 10, D, 1.4, 0.15);
              fx.sector(x, z, 1, d.len, an - dir * 0.35, an, col, 0, 0, D, 0.12, 8, 0.25 * k);
              this.R.light(x + cc * 8, 2.5, z + ss * 8, 12, col, 1.3 * k);
              if (this.rand() < 0.7) { const rr = 3 + this.rand() * d.len * 0.8; fx.emit(2, x + cc * rr, 0.3, z + ss * rr, { c: [col, WHITE], speed: 6, up: 8, life: 0.4, size: 0.2 }); }
            }
          }
          break;
        }
        case 'shots': {
          const col = SHOTC[att.k] || DANGER;
          if (!live) {
            if (d.ring || d.arms) { fx.ring(x, z, 1 + (1 - w) * 3, 0.15, col, 0.4 + w * 0.6); }
            else { const n = d.spread ? d.n : 1; for (let i = 0; i < n; i++) { const an = a + (d.spread ? (i / (n - 1) - 0.5) * d.spread : (att.p || 0) * 0.01); fx.strip(x, z, an, d.spread ? 5 : 9, 0.08, col, 0.25 + w * 0.5, 0, D, 0.1); } }
            fx.sprite(x + (d.ring || d.arms ? 0 : c), d.ring || d.arms || att.k === 'fan' || att.k === 'seeker' ? 3 : 1.9, z + (d.ring || d.arms ? 0 : s), 0.5 + w * 1.3, col, 0.9);
          }
          const n = shotCount(d);
          for (let i = 0; i < n; i++) {
            if (!shotAt(att, i, t, o) || g.cut.has(att.id * 100 + i)) continue;
            const rr = d.r * 1.25, y = 1.1, fadeIn = Math.min(1, o.age * 12), fadeOut = Math.min(1, (d.life - o.age) * 6);
            const k = fadeIn * fadeOut;
            fx.sprite(o.x, y, o.z, rr * 2.6, col, 0.55 * k);
            fx.beam(o.x, y, o.z, o.x - Math.cos(o.a) * 1.5, y, o.z - Math.sin(o.a) * 1.5, rr * 0.8, col, 0.8 * k, 3, D, 0, 0);
            fx.sprite(o.x, y, o.z, rr * 1.25, [0.1, 0, 0.02], 0.8 * k, 4, A);
            fx.sprite(o.x, y, o.z, rr, col, k, 2, D, rr, 0);
            if (i % 6 === 0 && lit < 5) { lit++; this.R.light(o.x, 1.5, o.z, 5, col, 1.0); }
          }
          break;
        }
      }
    }
    fx.clip = 0;
    if (this.seenAtk.size > 200) for (const [id, tt] of this.seenAtk) if (t - tt > 10 || tt > t) this.seenAtk.delete(id);
  }
  impact(att, d, g) {
    const fx = this.fx, { x, z, a } = att, near = Math.hypot(x - g.p.x, z - g.p.z);
    const fall = clamp(1 - near / 30, 0, 1);
    this.onImpact?.(att, d, fall);
    switch (att.k) {
      case 'cleave': fx.slash(x, z, a, d.r, d.arc, [1, 0.3, 0.2], 1, 0.2, 1.2, 1.6); break;
      case 'crescent': fx.slash(x, z, a, d.r, d.arc, [1, 0.2, 0.35], -1, 0.28, 1.6, 2.6); this.shake(0.2 * fall); break;
      case 'burst': fx.shock(x, z, d.r + 1, DANGER2, 0.4, 1); fx.emit(26, x, 1, z, { c: [DANGER2, GOLD, WHITE], speed: 16, up: 8, life: 0.5, size: 0.25 }); fx.flash(x, 2, z, 12, DANGER2, 1.8, 0.4); fx.add(0.3, u => fx.sprite(x, 1, z, 2 + u * 3, DANGER2, 0.6 * (1 - u))); this.shake(0.4 * fall); break;
      case 'stomp': case 'slam': case 'drop': case 'star': {
        const big = d.big ? 1.6 : 1, col = att.k === 'star' ? [1, 0.35, 0.45] : [1, 0.7, 0.45];
        fx.shock(x, z, d.r * 1.25, col, 0.45, 0.9 * big);
        fx.emit(16 * big, x, 0.4, z, { c: [col, WHITE], speed: 12 * big, up: 9, life: 0.5, size: 0.22 });
        fx.emit(10 * big, x, 0.4, z, { kind: 3, c: [0.5, 0.48, 0.5], a: 0.55, speed: d.r * 2.5, up: 1.5, g: 0, life: 0.8, size: 0.9 * big });
        if (att.k !== 'star') fx.emit(8 * big, x, 0.4, z, { kind: 2, c: [[0.35, 0.35, 0.38], [0.5, 0.5, 0.5]], speed: 8, up: 10, g: 25, life: 0.9, size: 0.2 });
        else fx.add(0.35, u => fx.column(x, z, d.r * (1 - u), 10, col, 1 - u));
        if (att.k === 'drop') { const id = att.id; fx.add(0.5, u => { if (u < 0.98) this.item('drop' + id, 'dropbox', x, -u * 2.5, z, id, 1, { fade: u }); }); }
        fx.flash(x, 2.5, z, d.r * 4, col, 1.5, 0.35);
        if (walkable(x, z, g.open)) fx.scorch(x, z, d.r * 0.7, [0.03, 0.02, 0.02], 0.4);
        this.shake((att.k === 'slam' ? 0.75 : 0.4) * fall);
        break;
      }
      case 'quake': case 'nova': this.shake(0.5 * fall); fx.flash(x, 3, z, 20, DANGER2, 1.8, 0.5); break;
      case 'eclipse': this.shake(0.9); this.flashK = 0.5; this.flashC = [1, 0.2, 0.2]; break;
      case 'snipe': case 'lances': case 'tape': if (att.k !== 'tape' || att.id % 3 === 0) this.shake(0.15 * fall); break;
      case 'rend': case 'charge': this.shake((att.k === 'charge' ? 0.4 : 0.2) * fall); break;
    }
  }
  drawShots(g) {
    const fx = this.fx, me = MD.LOOKS_P[this.look || 0].glow;
    g.shots.forEach((s, i) => {
      const sp = Math.hypot(s.vx, s.vz), dx = s.vx / sp, dz = s.vz / sp, c = s.kind === 'mirror' ? CYAN : me;
      const len = s.kind === 'lance' ? 7 : s.kind === 'prism' ? 1.6 : 2.6, w = s.kind === 'lance' ? 0.55 : 0.24;
      fx.beam(s.x, 1.35, s.z, s.x - dx * len, 1.35, s.z - dz * len, w, c, 1.5, 3, this.R.add, w * 0.3, 0.2);
      fx.sprite(s.x, 1.35, s.z, w * 3.5, c, 0.7);
      if (i % 3 === 0) this.R.light(s.x, 1.8, s.z, 6, c, 1.3);
    });
  }

  // ------------------------------------------------------------ world objects
  drawStatics(g, dt, vis) {
    const fx = this.fx, t = this.time, prog = g.R.prog, sv = g.save;
    for (const k of world.keys) {
      if (!vis(k.x, k.z)) continue;
      this.item('kp' + k.id, 'plinth', k.x, 0, k.z);
      if (g.keyReady(k)) {
        const y = 2 + Math.sin(t * 2) * 0.2;
        this.item('k' + k.id, 'key', k.x, y, k.z, t * 1.5, 1.2, { pre: q => q.r('b', t, 0, t * 0.7) });
        fx.sprite(k.x, y, k.z, 2.6, CYAN, 0.6); fx.column(k.x, k.z, 0.5, 16, CYAN, 0.3, 8);
        this.R.light(k.x, 2.5, k.z, 10, CYAN, 1.6);
      }
    }
    for (const c of world.caches) if (!(sv.cache & (1 << c.id)) && vis(c.x, c.z)) {
      this.item('c' + c.id, 'cache', c.x, 0, c.z, 0.6, 1.3);
      for (let i = 0; i < c.n; i++) { const a = t * 2 + (i / c.n) * TAU; this.item(`cs${c.id}_${i}`, 'shard', c.x + Math.cos(a) * 0.7, 1.9 + Math.sin(t * 3 + i) * 0.15, c.z + Math.sin(a) * 0.7, t * 3, 1.2, { cast: false }); }
      fx.sprite(c.x, 1.5, c.z, 2.2, GOLD, 0.45 + Math.sin(t * 4) * 0.1); this.R.light(c.x, 2, c.z, 6, GOLD, 1.2);
    }
    for (const m of world.memories) if (vis(m.x, m.z)) {
      const got = sv.mem & (1 << m.id);
      this.item('m' + m.id, 'memory', m.x, 0, m.z, Math.PI / 2, 1.1, { pre: q => { q.r('b', 0, t * 2).t('b', 0, Math.sin(t * 2) * 0.15, 0); if (got) q.s('b', 0.001); } });
      if (!got) { fx.sprite(m.x, 2.75, m.z, 1.6, [1, 0.4, 0.5], 0.6); this.R.light(m.x, 2.5, m.z + 1, 6, [1, 0.4, 0.5], 1.2); if (this.rand() < 0.08) fx.emit(1, m.x, 1.5, m.z, { kind: 5, c: [1, 0.4, 0.5], speed: 1, up: 1, g: 0, life: 0.6, size: 0.15, jit: 1.2 }); }
    }
    for (const p of world.pads) if (vis(p.x, p.z)) {
      const on = prog.pads & (1 << p.id);
      this.item('pad' + p.id, 'pad', p.x, 0, p.z, 0, 1, { tint: on ? null : [0.5, 0.5, 0.5, 1] });
      const c = on ? [0.5, 0.85, 1] : [0.4, 0.5, 0.6];
      fx.ground(p.x, p.z, 3, c, on ? 0.5 : 0.2, 1, this.R.add, 0.2);
      if (on) { const u = (t * 0.6) % 1; fx.ring(p.x, p.z, 1.2 - u * 0.3, 0.08, c, 1 - u, this.R.add, 0.2 + u * 2); if (this.rand() < 0.15) fx.emit(1, p.x, 0.2, p.z, { kind: 4, c, speed: 0.2, up: 2.5, g: 0, drag: 0, life: 1.2, size: 0.07, jit: 2 }); }
    }
    for (const s of world.switches) if (vis(s.x, s.z)) {
      const on = !!g.open[s.gate];
      if (s.shoot) { this.item('s' + s.id, 'target', s.x, 0, s.z, 0, 1.2, { pre: q => q.r('b', 0, t * (on ? 0.5 : 2.5)), tint: null, flash: on ? [0.2, 1, 0.5, 0.5] : null }); if (!on) { fx.sprite(s.x, 2, s.z, 2.4, DANGER, 0.6 + Math.sin(t * 6) * 0.2); fx.ring(s.x, s.z, 1.6 + ((t % 1) * -0.6), 0.1, DANGER, 0.8); } }
      else { const r = this.rig('s' + s.id, 'lever'); r.lv = lerp(r.lv ?? (on ? 1 : 0), on ? 1 : 0, damp(10, dt)); this.item('s' + s.id, 'lever', s.x, 0, s.z, Math.PI / 2, 1.3, { pre: q => q.r('b', lerp(-0.6, 0.6, r.lv)), flash: null }); if (!on) { fx.sprite(s.x, 2.2, s.z, 1.5, DANGER, 0.6 + Math.sin(t * 6) * 0.2); this.R.light(s.x, 2.5, s.z, 6, DANGER, 1.2); } }
    }
    for (const c of g.crystals) if (vis(c.x, c.z)) {
      const r = this.rig('cr' + c.id, 'crystal'); r.flash = Math.max(0, r.flash - dt * 5);
      const dim = c.cd > 0.3;
      this.item('cr' + c.id, 'crystal', c.x, 0, c.z, c.id, dim ? 0.6 : 1.15, { flash: r.flash > 0 ? [1, 1, 1, r.flash * 0.7] : dim ? [0.1, 0.12, 0.2, 0.7] : null });
      if (!dim) { fx.sprite(c.x, 1.2, c.z, 1.8, [0.3, 0.7, 1], 0.4); this.R.light(c.x, 1.8, c.z, 5, [0.3, 0.7, 1], 0.9); }
    }
    for (const c of g.crates) if (!c.dead && vis(c.x, c.z)) this.item('b' + c.id, c.kit ? 'crateKit' : 'crate', c.x, 0, c.z, c.id * 0.7, 1.05);
    g.drops.forEach((d, i) => { if (!vis(d.x, d.z)) return; const y = 0.7 + Math.abs(Math.sin(d.t * 4)) * 0.3 + Math.max(0, 1 - d.t * 2.5) * Math.sin(Math.min(1, d.t * 2.5) * Math.PI) * 1.5; this.item('d' + i + d.kind, d.kind, d.x, y, d.z, d.t * 3, d.kind === 'kit' ? 1.5 : 1.6, { cast: false }); fx.sprite(d.x, y, d.z, d.kind === 'kit' ? 1.5 : 0.7, d.kind === 'kit' ? GREEN : GOLD, 0.6); });
    // armory
    if (vis(world.armory.x, world.armory.z)) {
      const { x, z } = world.armory; this.item('arm', 'plinth', x, 0, z);
      if (!g.hasGun) { this.item('gun', 'pistol', x, 1.9 + Math.sin(t * 2) * 0.15, z, t * 1.5, 1.3); fx.sprite(x, 1.9, z, 2.4, GOLD, 0.6); fx.column(x, z, 0.5, 10, GOLD, 0.3, 8); }
    }
    // the keeper
    for (const n of world.npcs) if (vis(n.x, n.z)) {
      const d = Math.hypot(g.p.x - n.x, g.p.z - n.z), r = this.rig('npc', 'keeper');
      const want = d < 8 ? Math.atan2(g.p.z - n.z, g.p.x - n.x) : 1.2;
      r.a = turn(r.a ?? want, want, dt * 3);
      this.item('npc', 'keeper', n.x, 0, n.z, r.a, 1.25, { pre: q => { q.r('body', Math.sin(t * 1.5) * 0.03 + 0.08).r('head', Math.sin(t * 0.7) * 0.1 - 0.05, Math.sin(t * 0.4) * 0.3).r('staff', 0, 0, Math.sin(t * 1.5) * 0.04); } });
      const l = r.g.at('staff', 0, 1.55, 0.6); fx.sprite(l[0], l[1], l[2], 1.8, [1, 0.7, 0.3], 0.7); this.R.light(l[0], l[1] + 0.5, l[2], 8, [1, 0.65, 0.3], 1.4);
    }
    if (vis(world.forge.x, world.forge.z)) { fx.sprite(world.forge.x, 3.6, world.forge.z - 1.5, 1.6, CYAN, 0.5 + Math.sin(t * 3) * 0.15); if (g.wallet >= 3) fx.ring(world.forge.x, world.forge.z, 1.2 + Math.sin(t * 4) * 0.15, 0.12, GOLD, 0.9); }
    // pharos and beacons
    const lit = (prog.bosses & 1 ? 1 : 0) + (prog.bosses & 2 ? 1 : 0) + (prog.bosses & 4 ? 1 : 0);
    const ph = world.pharos;
    if (vis(ph.x, ph.z, 30)) {
      const k = 0.25 + lit * 0.3;
      this.item('pharos', 'lampcore', ph.x, 8.9, ph.z, t, 0.5 + lit * 0.17, { cast: false, flash: lit ? null : [0.3, 0.1, 0.1, 0.7] });
      fx.sprite(ph.x, 8.9, ph.z, 3 + lit * 2, [1, 0.8, 0.5], 0.35 + lit * 0.2);
      for (let i = 0; i < 3; i++) { const on = i < 2 ? prog.bosses & (1 << i) : prog.bosses & 4, a = [Math.PI, 0, -Math.PI / 2][i]; const sx = ph.x + Math.cos(a) * 2.9, sz = ph.z + Math.sin(a) * 2.9; const c = on ? [GOLD, [0.6, 1, 0.5], [1, 0.5, 0.5]][i] : [0.5, 0.08, 0.08];
        this.item('sock' + i, 'shard', sx, 1.55 + (on ? 0.3 + Math.sin(t * 2 + i) * 0.15 : 0), sz, on ? t : 0, on ? 1.8 : 1.3, { flash: [c[0], c[1], c[2], 0.9], cast: false }); if (on) fx.sprite(sx, 1.85, sz, 1.8, c, 0.7); }
      if (lit) for (let i = 0; i < 2; i++) { const a = t * 0.5 + i * Math.PI; fx.beam(ph.x, 8.9, ph.z, ph.x + Math.cos(a) * 60, 6, ph.z + Math.sin(a) * 60, 0.6, [1, 0.85, 0.6], 0.35 * k + 0.1, 10, this.R.add, 5, 0); }
    }
    world.beacons.forEach((b, i) => {
      if (!vis(b.x, b.z, this.cine ? 200 : 40)) return;
      const on = !!(prog.bosses & (1 << i)) || this.beaconsOn, y = b.top + (i === 1 ? 0.5 : 0);
      const c = on ? [1, 0.85, 0.55] : [1, 0.12, 0.1], fl = on ? 1 : (Math.sin(t * 9 + i) > 0.6 || Math.sin(t * 2.3) > 0.7 ? 0.3 : 0.9);
      this.item('bc' + i, 'lampcore', b.x, y, b.z, t, i === 2 ? 2.2 : 1.4, { cast: false, flash: [c[0], c[1], c[2], 1] });
      fx.sprite(b.x, y, b.z, on ? 12 : 8, c, 0.6 * fl);
      if (on || this.cine) for (let j = 0; j < 2; j++) { const a = t * (on ? 0.6 : 0.25) + j * Math.PI + i; fx.beam(b.x, y, b.z, b.x + Math.cos(a) * 90, y - 8, b.z + Math.sin(a) * 90, 1, c, 0.4 * fl, 10, this.R.add, 9, 0); }
      if (on) fx.column(b.x, b.z, 1.5, 60, c, 0.25, 8);
    });
    // secrets shimmer faintly
    for (const s of world.secrets) {
      const cx = s.x + s.w / 2, cz = s.z + s.h / 2; if (!vis(cx, cz)) continue;
      const d = Math.hypot(g.p.x - cx, g.p.z - cz), k = clamp(1 - (d - 3) / 9, 0.12, 1);
      for (let i = 0; i < s.w; i++) for (let j = 0; j < s.h; j++) {
        const h = hash(i, j, s.x), a = k * (0.25 + 0.5 * Math.max(0, Math.sin(t * 2 - (i + j) * 0.8 + h)));
        if ((i + j) % 2 === 0 || k > 0.5) fx.strip(s.x + i + 0.15, s.z + j + 0.5, 0, 0.7, 0.7, [0.4, 0.8, 1], a * 0.5, 0, this.R.add, 0.02);
      }
    }
    // interaction marker
    if (g.near && !this.cine) { const n = g.near; fx.ring(n.x, n.z, 1.3 + Math.sin(t * 5) * 0.08, 0.1, WHITE, 0.7); }
  }
  drawGates(g, dt, vis) {
    const fx = this.fx;
    for (const gt of world.gates) {
      if (!vis(gt.cx, gt.cz, 6)) continue;
      const open = !!g.open[gt.id];
      let u = this.gateT.get(gt.id); u = u === undefined ? (open ? 1 : 0) : clamp(u + (open ? 1 : -1) * dt * (gt.kind === 'seal' ? 4 : 1.5), 0, 1);
      this.gateT.set(gt.id, u);
      const alongX = gt.kind === 'bridge' ? gt.w > gt.h : gt.w < gt.h; // travel axis is x
      if (gt.kind === 'seal') {
        if (u >= 1) { continue; }
        const k = 1 - u, x0 = alongX ? gt.cx : gt.x - 0.5, x1 = alongX ? gt.cx : gt.x + gt.w + 0.5, z0 = alongX ? gt.z - 0.5 : gt.cz, z1 = alongX ? gt.z + gt.h + 0.5 : gt.cz;
        fx.wall(x0, z0, x1, z1, 3.2 * k, DANGER, 0.9);
        for (let i = 0; i < 4; i++) { const y = 0.4 + i * 0.75 + ((this.time * 2) % 0.75); if (y < 3.2 * k) fx.beam(x0, y, z0, x1, y, z1, 0.06, [1, 0.4, 0.3], 1.2, 0); }
        for (const [px, pz] of [[x0, z0], [x1, z1]]) fx.beam(px, 0, pz, px, 3.4 * k, pz, 0.18, DANGER, 1.3);
        this.R.light(gt.cx, 2, gt.cz, 8, DANGER, 1.5 * k);
      } else if (gt.kind === 'bridge') {
        const len = alongX ? gt.w : gt.h, wid = alongX ? gt.h : gt.w;
        if (u <= 0) { for (let i = 0; i < len; i += 1) { const a = 0.15 + 0.15 * Math.sin(this.time * 3 - i); const px = alongX ? gt.x + i + 0.5 : gt.cx, pz = alongX ? gt.cz : gt.z + i + 0.5; fx.strip(px - (alongX ? 0.3 : 0), pz - (alongX ? 0 : 0.3), alongX ? 0 : Math.PI / 2, 0.6, 0.15, CYAN, a + 0.1, 0, this.R.add, 0); } continue; }
        const n = Math.ceil(len / 2);
        for (let i = 0; i < n; i++) {
          const seg = len / n, e = easeOut(clamp(u * 1.6 - (i / n) * 0.6, 0, 1));
          const px = alongX ? gt.x + seg * (i + 0.5) : gt.cx, pz = alongX ? gt.cz : gt.z + seg * (i + 0.5);
          const r = this.rig(`br${gt.id}_${i}`, 'bridge'); r.g.reset();
          M4.trs(r.g.root, px, (1 - e) * -3, pz, alongX ? 0 : Math.PI / 2, 0, 0, seg, 1, wid);
          this.put(r, { fade: 1 - e });
        }
      } else {
        const wid = alongX ? gt.h : gt.w, e = smooth(u);
        const have = gt.kind === 'keys' ? keysIn(g.R.prog.keys, gt.region) : (g.R.prog.bosses & 1 ? 1 : 0) + (g.R.prog.bosses & 2 ? 1 : 0);
        const r = this.rig('g' + gt.id, 'gate'); r.g.reset();
        r.g.t('a', e * 1.9, 0, 0).t('b', -e * 1.9, 0, 0);
        if (e >= 1) r.g.s('a', 0.001).s('b', 0.001);
        M4.trs(r.g.root, gt.cx, 0, gt.cz, alongX ? Math.PI / 2 : 0, 0, 0, wid / 4, 1, 1);
        this.put(r);
        for (let i = 0; i < 2; i++) { const on = have > i, off = (i - 0.5) * 1.2 * (wid / 4); const px = gt.cx + (alongX ? 0.7 : off), pz = gt.cz + (alongX ? off : 0.7); fx.sprite(px, 4.35, pz, 0.45, on ? CYAN : DANGER, 1, 2, this.R.over); fx.sprite(px, 4.35, pz, 1.6, on ? CYAN : DANGER, 0.6); }
        if (!open) this.R.light(gt.cx, 3, gt.cz + 2, 8, DANGER, 1.2);
      }
    }
  }

  // drifting motes, rain and embers per region
  ambient(g, dt, E) {
    if (dt <= 0) return;
    const f = this.focus, reg = this.envReg, R = this.rand, fx = this.fx;
    this.ambAcc = (this.ambAcc || 0) + dt * 30 * this.q.d;
    const span = this.cine ? 26 : 20;
    while (this.ambAcc > 1) {
      this.ambAcc--;
      const x = f[0] + (R() - 0.5) * span * 2, z = f[2] + (R() - 0.5) * span * 1.6;
      if (this.dawn > 0.5) { if (R() < 0.4) fx.emit(1, x, R() * 4, z, { kind: 1, c: [1, 0.85, 0.6], a: 0.8, speed: 0.8, up: 0.5, g: 0, drag: 0, life: 4, size: 0.18 }); continue; }
      switch (reg) {
        case 0: if (R() < 0.4) fx.emit(1, x, R() * 4, z, { kind: 1, c: [0.6, 0.75, 1], a: 0.5, speed: 0.4, up: 0.2, g: 0, drag: 0, life: 4, size: 0.12 }); break;
        case 1: if (R() < 0.5) fx.emit(1, x, R() * 3, z, { kind: 1, c: [1, 0.75, 0.4], a: 0.8, speed: 0.5, up: 0.6, g: 0, drag: 0, life: 4, size: 0.16 }); break;
        case 2: for (let i = 0; i < 3; i++) fx.parts.push({ x: x + i * 3, y: 12, z: z + i, vx: -3, vy: -26, vz: 1, life: 0, max: 0.46, size: 0.05, c: [0.35, 0.45, 0.6], kind: 0, drag: 0, g: 0.01, a: 1 }); break;
        case 3: if (R() < 0.5) fx.emit(1, x, 0.5 + R() * 3, z, { kind: 1, c: R() < 0.7 ? [0.75, 1, 0.45] : [1, 0.6, 0.7], a: 0.9, speed: 0.7, up: 0.3, g: -0.05, drag: 0, life: 4, size: 0.17 }); break;
        case 4: if (R() < 0.8) fx.emit(1, x, R() * 2, z, { kind: 4, c: R() < 0.8 ? [1, 0.2, 0.2] : [1, 0.8, 0.8], speed: 0.8, up: 2.2, g: -0.3, drag: 0, life: 1.8, size: 0.07 }); break;
      }
      if (R() < 0.12 * this.opts.glitch && !walkable(x, z, g.open)) fx.emit(3, x, SEA_Y + 0.5, z, { kind: 5, c: [E.sea.ga, E.sea.gb], speed: 0.5, up: 2.5, g: 0, drag: 0, life: 0.9, size: 0.22, jit: 2 });
    }
  }
}
