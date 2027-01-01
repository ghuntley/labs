// Turns simulation state into pictures: camera, scenery, figures, effects.
import { Renderer } from './gfx/render.js';
import { M4 } from './gfx/gl.js';
import { mat } from './gfx/kit.js';
import { rgb } from './gfx/mesh.js';
import { buildCity } from './gfx/city.js';
import { buildHotel, chandelierMesh, floaterMesh } from './gfx/hotel.js';
import { buildCitadel, buildLimbo, wheelMesh } from './gfx/citadel.js';
import { propMeshes } from './gfx/props.js';
import { LOOKS, civLook, winterize, buildFigure, Figure } from './gfx/actors.js';
import { Fx } from './gfx/fx.js';
import { buildLevels, roomAt } from './levels.js';
import { PH, usable } from './sim.js';
import { T, F, ROLES, FOES } from './tuning.js';
import { getU, getV } from './physics.js';
import { clamp, damp, lerp, smooth, easeInOut, rng, UX, UY, RX, RY, wX, wY, toU } from './util.js';

const lin = (hex, k = 1) => rgb(hex).map(v => (v / 255) ** 2 * k);
const ROLE_C = ROLES.map(r => lin(r.color, 2.2));
const GOLD = [2.4, 1.5, 0.6], RED = [2.6, 0.35, 0.2], CYAN = [0.5, 1.6, 2.6], WHITE = [2, 2, 2];

const FOLD = { s: 1.6, par: 0.75, ahead: 120, y: -12, z: -200, yaw: 0.25, before: 7, after: 18, nb: 6, turn0: 1.5, turn1: 3.05, towerX: -150 };

export class View {
  constructor(canvas, quality, o = {}) {
    this.canvas = canvas;
    this.R = new Renderer(canvas, quality, o);
    this.fx = new Fx(this.R);
    this.opts = { shake: 1, flash: 1, roll: true, motion: 1 };
    this.scenes = new Map(); this.figs = new Map(); this.models = new Map();
    this.props = {}; for (const [k, m] of Object.entries(propMeshes())) this.props[k] = this.R.upload(m);
    this.cam = { x: 0, y: 0, d: 24, roll: 0, look: 0, ay: 0 };
    this.time = 0; this.trauma = 0; this.fade = 0; this.flashA = 0; this.flashC = [1, 1, 1]; this.warp = 0; this.hurtA = 0; this.aberr = 0;
    this.override = null; this.weather = []; this.r = rng(5);
    this.cw = 1; this.ch = 1;
  }
  resize(w, h, dpr) { this.cw = w; this.ch = h; this.dpr = dpr; this.R.resize(w, h, dpr); }
  reset() { this.figs.clear(); this.fx.clear(); this.r = rng(5); this.lvl = -1; this.trauma = this.fade = this.flashA = this.warp = this.hurtA = this.aberr = 0; this.trans = null; this.snap = true; this.grpT = null; this.reveal = 0; this.kickCam = 0; }

  // ------------------------------------------------------------ assets
  scene(contract, idx) {
    const key = idx === 3 ? 'limbo' : contract + ':' + idx;
    let S = this.scenes.get(key);
    if (S) return S;
    for (const [k, old] of this.scenes) if (k !== 'limbo' && !k.startsWith(contract + ':')) { this.freeScene(old); this.scenes.delete(k); }
    const L = buildLevels(contract)[idx], det = this.R.q.detail, R = this.R;
    const t0 = performance.now();
    S = idx === 0 ? buildCity(L, det, contract) : idx === 1 ? buildHotel(L, det, contract) : idx === 2 ? buildCitadel(L, det, contract) : buildLimbo(L, det);
    S.L = L; S.idx = idx; S.all = [];
    const up = (m, nocast) => { const g = R.upload(m); if (g) { g.nocast = !!nocast; S.all.push(g); } return g; };
    S.statics = [...S.chunks.map.values()].map(m => up(m, m.layer >= 1)).filter(Boolean);
    S.statics.push(...(S.backdrop || []).map(m => up(m, true)).filter(Boolean));
    S.chunks = null;
    for (const d of S.dyn) for (const p of d.parts) p.gpu = up(p.mesh);
    if (S.fold) { S.fold.gpu = S.fold.tiles.map(m => up(m, true)); S.fold.tiles = null; S.tower.gpu = up(S.tower.mesh, true); }
    if (S.towers) for (const t of S.towers) { t.gpu = up(t.mesh, true); t.mesh = null; }
    if (S.swingers) { S.chand = up(chandelierMesh(1)); S.floatG = [0, 1, 2, 3].map(k => up(floaterMesh(k))); for (const f of S.floaters) Object.assign(f, { px: f.x, py: f.y + 0.5, vx: 0, vy: 0, a: 0, va: 0 }); for (const s of S.swingers) { s.a = 0; s.va = 0; } }
    if (S.vaultWheel) S.wheel = up(wheelMesh());
    S.buildMs = performance.now() - t0;
    this.scenes.set(key, S);
    return S;
  }
  freeScene(S) { for (const g of S.all) this.R.free(g); }
  model(key) {
    let M = this.models.get(key);
    if (!M) {
      let look;
      if (key.startsWith('civ')) look = civLook(+key.slice(3));
      else if (key.startsWith('w:')) look = winterize(LOOKS[key.slice(2)]);
      else if (key.startsWith('in:')) look = { ...civLook(+key.slice(3)), umbrella: false };
      else look = LOOKS[key];
      const def = buildFigure(look);
      M = { def, gpu: this.R.upload(def.mesh) }; def.mesh = null;
      this.models.set(key, M);
    }
    return M;
  }
  fig(id, key) {
    let f = this.figs.get(id);
    if (!f || f.key !== key) { const M = this.model(key); f = new Figure(M.def, M.gpu); f.key = key; f.phase = (this.figs.size * 1.7) % 6; f.t = this.figs.size * 0.9; f.seen = 0; this.figs.set(id, f); }
    f.seen = this.time; return f;
  }

  // ------------------------------------------------------------ feedback
  shake(a) { if (F.shake) this.trauma = Math.min(1, this.trauma + a); }
  flash(a, c = [1, 1, 1]) { this.flashA = Math.max(this.flashA, a * this.opts.flash); this.flashC = c; }

  handle(g, events) {
    const fx = this.fx, h = g.hero;
    const up = [UX[h.b.g], UY[h.b.g]], rc = ROLE_C[h.role];
    const ang = (e) => Math.atan2(RY[e.g] * e.face, RX[e.g] * e.face);
    for (const e of events) {
      if (e.w && e.l !== undefined && !e.here && !['open', 'kick', 'impact', 'kicked', 'planted', 'end', 'travel'].includes(e.type)) continue;
      switch (e.type) {
        case 'warp': this.enter(g); break;
        case 'limbo': this.enter(g); this.flash(0.5, [0.9, 0.85, 0.8]); break;
        case 'rescue': this.fade = Math.max(this.fade, 0.7); this.snap = true; break;
        case 'jump': {
          const f = this.figs.get('me'); if (f) f.sqv = 2.2;
          const x = e.x - up[0] * 0.85, y = e.y - up[1] * 0.85;
          if (e.air) { fx.ring(x, y, 0.2, 1.1, 0.3, rc, 0.7); fx.burst(x, y, 8, { c: rc, sp: 4, life: 0.3 }); } else this.dust(x, y, 5, up);
          break;
        }
        case 'land': { const f = this.figs.get('me'); if (f) f.sqv = -Math.min(4, e.v * 0.18); this.dust(e.x - up[0] * 0.85, e.y - up[1] * 0.85, Math.min(12, 3 + e.v * 0.5), up); if (e.v > 20) this.shake(0.15); break; }
        case 'dash': {
          const a = ang(e);
          for (let i = 0; i < fx.n(10); i++) fx.add({ x: e.x + (fx.r() - 0.5), y: e.y + (fx.r() - 0.5) * 1.4, vx: -Math.cos(a) * 8 + Math.cos(a) * 14 * fx.r(), vy: -Math.sin(a) * 8 + Math.sin(a) * 14 * fx.r(), life: 0.25, s0: 0.08, c: rc, stretch: 0.06, drag: 4 });
          break;
        }
        case 'swing': {
          const a = ang(e), big = e.n === 2;
          fx.slash(e.x + Math.cos(a) * 0.5, e.y + Math.sin(a) * 0.5 + 0.1, a + (e.n === 1 ? 2.6 : 1.9) * (e.face), big ? 1.9 : 1.4, big ? rc.map(v => v * 0.6) : [1.0, 0.95, 0.9], e.n === 1 ? -1 : 1, big ? 0.22 : 0.15);
          break;
        }
        case 'perfect': fx.ring(e.x, e.y, 0.5, 4, 0.5, CYAN, 1); this.aberr = 0.6; this.flash(0.12, [0.6, 0.9, 1]); break;
        case 'hurt': this.shake(0.4); this.hurtA = 1; fx.burst(e.x, e.y, 14, { c: RED, sp: 8 }); break;
        case 'down': this.shake(0.7); this.hurtA = 1; fx.burst(e.x, e.y, 40, { c: [rc, WHITE], sp: 9, life: 0.9, shape: 7, size: 0.1 }); break;
        case 'totem': if (!e.w && g.inLimbo) fx.ring(e.x, e.y, 0.5, 12, 0.9, GOLD, 0.8, 0.04); else if (e.w) { fx.ring(e.x, e.y, 0.5, e.r, 0.8, GOLD, 0.9, 0.03); fx.ring(e.x, e.y, 0.3, e.r * 0.7, 0.6, GOLD, 0.5, 0.05); this.warp = Math.max(this.warp, 0.35); } break;
        case 'hit': {
          const f = this.figs.get('f' + e.id); if (f && (e.mine || !(f.flashT > -0.3))) { f.flashT = T.hitFlashS; f.sqv = -2; }
          const mine = e.mine, a = Math.atan2(e.y - h.y, e.x - h.x);
          fx.burst(e.x, e.y + 0.2, mine ? (e.h ? 16 : 9) : 4, { c: [[2.2, 1.6, 1.0], rc], size: 0.09, sp: e.h ? 13 : 9, dir: mine ? a : null, spread: 0.7, life: 0.28 });
          if (mine) { fx.flash(e.x, e.y + 0.2, e.h ? 1.2 : 0.7, 0.08, [1.2, 0.9, 0.6], 0.6 * this.opts.flash); this.shake(e.h ? 0.28 : 0.1); }
          break;
        }
        case 'block': fx.burst(e.x, e.y + 0.3, 12, { c: [1.5, 1.8, 2.5], sp: 10, life: 0.25 }); fx.ring(e.x, e.y, 0.4, 1.3, 0.2, [1, 1.4, 2]); if (e.mine) this.shake(0.15); break;
        case 'takedown': fx.ring(e.x, e.y, 0.5, 3, 0.4, ROLE_C[2], 1); break;
        case 'kill': {
          const boss = e.k === 'shade', u = [UX[e.g || 0], UY[e.g || 0]];
          // projections come apart into ash and embers
          fx.burst(e.x, e.y, boss ? 120 : 26, { c: boss ? [[3, 0.4, 0.5], GOLD] : [[2.5, 1.2, 0.5], [1.5, 1.5, 1.8]], sp: boss ? 14 : 6, life: boss ? 1.6 : 0.8, g: -2, up: u, drag: 2.5, size: 0.1 });
          fx.burst(e.x, e.y, boss ? 60 : 16, { c: [0.05, 0.05, 0.06], add: false, shape: 7, sp: 7, life: 0.9, g: 9, up: u, size: 0.09, drag: 1.5 });
          fx.ring(e.x, e.y, 0.4, boss ? 14 : 2.2, boss ? 1.2 : 0.35, boss ? GOLD : [1.3, 0.8, 0.45], 0.6, 0.05);
          if (e.mine) this.shake(boss ? 1 : 0.3);
          if (boss) this.flash(0.6, [1, 0.9, 0.8]);
          break;
        }
        case 'skill': {
          const c = ROLE_C[e.role];
          if (e.role === 0) { fx.ring(e.x, e.y, 0.5, ROLES[0].radiusM, 0.6, c, e.mine ? 0.8 : 0.4, 0.05); if (e.mine) this.warp = 0.4; }
          if (e.role === 1) fx.burst(e.x, e.y, 20, { c, sp: 6, life: 0.5, shape: 7, size: 0.08 });
          if (e.role === 2) { fx.burst(e.x, e.y, 30, { c, sp: 5, life: 0.7, g: -3 }); fx.ring(e.x, e.y, 2.5, 0.3, 0.4, c); }
          if (e.role === 3) { const x = e.x + RX[e.g] * e.face * 1.5, y = e.y + RY[e.g] * e.face * 1.5; fx.ring(x, y, 0.5, 6.5, 0.45, c, 1, 0.12); fx.flash(x, y, 5, 0.25, c); fx.burst(x, y, 40, { c: [c, GOLD], sp: 16, life: 0.5 }); fx.burst(x, y, 10, { c: [0.2, 0.18, 0.16], add: false, shape: 12, sp: 5, life: 1, size: 0.8, a: 0.5 }); this.shake(0.6); }
          break;
        }
        case 'group': {
          const S = this.S; if (!S) break;
          const d = S.dyn.find(q => q.g === e.g), G = S.L.groups[e.g]; if (!d) break;
          if (G.kind === 'fold') { this.shake(G.style === 'grand' ? 0.6 : 0.3); if (G.style === 'grand') { this.reveal = 3.2; this.flash(0.15, [1, 0.85, 0.6]); } }
          const bs = S.L.boxes.filter(b => b.grp === e.g);
          for (const b of bs) {
            const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, n = Math.min(40, 8 + (b.x1 - b.x0 + b.y1 - b.y0) * 2);
            for (let i = 0; i < fx.n(G.kind === 'fold' ? n / 2 : n); i++) {
              const x = lerp(b.x0, b.x1, fx.r()), y = lerp(b.y0, Math.min(b.y1, b.y0 + 12), fx.r());
              if (d.shatter) fx.add({ x, y, z: fx.r() * 3 - 1, vx: (fx.r() - 0.3) * 12, vy: fx.r() * 8, vz: fx.r() * 4, gy: -22, life: 1.4, s0: 0.15 + fx.r() * 0.3, s1: 0.1, c: G.kind === 'brittle' ? [0.6, 0.85, 1.1] : [0.25, 0.26, 0.3], add: false, shape: 7, vr: 8, rot: i, floor: b.y0 });
              else fx.add({ x, y, vx: (fx.r() - 0.5) * 2, vy: fx.r() * 3, life: 0.6 + fx.r() * 0.8, s0: 0.12, c: G.kind === 'fold' ? GOLD : G.kind === 'lucid' ? CYAN : [1.5, 1.2, 2.2], drag: 1 });
            }
            if (G.kind === 'veil' || G.kind === 'lucid') fx.ring(cx, cy, 0.5, 5, 0.6, G.kind === 'lucid' ? CYAN : GOLD);
          }
          if (d.shatter || G.kind === 'shake') this.shake(0.5);
          break;
        }
        case 'shift':
          this.shake(e.kind === 'quake' ? 0.75 : 0.45); this.aberr = 0.8; this.warp = 0.6;
          if (e.kind !== 'roll') { fx.ring(h.x, h.y, 1, e.kind === 'quake' ? T.quakeRadiusM : T.lurchRadiusM, 0.7, e.kind === 'quake' ? [1.4, 1.8, 2.4] : GOLD, 0.9, 0.06); for (let i = 0; i < 6; i++) this.dust(h.x + (i - 2.5) * 4, h.fy, 6, up, 2); if (e.kind === 'quake') this.quakeT = 2.5; }
          if (this.S?.floaters) for (const f of this.S.floaters) if (f.room === e.room) { f.va = (fx.r() - 0.5) * 10; f.vy += 3; }
          break;
        case 'call': fx.ring(e.x, e.y, 3, 0.4, T.callDelayS, CYAN, 0.6, 0.05); break;
        case 'done': {
          const o = this.W3(g, e); if (!o) break;
          const x = o.x + UX[o.g] * 1.5, y = o.y + UY[o.g] * 1.5;
          if (o.type !== 'seam') { fx.ring(x, y, 0.3, 5, 0.7, GOLD, 1, 0.05); fx.burst(x, y, 40, { c: [GOLD, WHITE], sp: 8, life: 1, g: -1.5, up: [UX[o.g], UY[o.g]] }); fx.flash(x, y, 4, 0.4, GOLD, 0.7); }
          break;
        }
        case 'vial': { const o = this.W3(g, e); fx.burst(o.x, o.y + 1, 16, { c: GOLD, sp: 4, g: -3, life: 0.6 }); break; }
        case 'decoy': { const o = this.W3(g, e); fx.burst(o.x, o.y + 1.5, 50, { c: RED, sp: 10, life: 0.8 }); this.shake(0.6); this.flash(0.25, [1, 0.2, 0.1]); break; }
        case 'spark': fx.burst(e.x, e.y, 6, { c: GOLD, sp: 6, life: 0.2 }); break;
        case 'atk':
          if (e.kind === 'zone') { this.dust(e.x, e.y - 1, 12, [0, 1], 2.2); fx.burst(e.x, e.y - 0.8, 14, { c: e.cause === 'The Shade' ? RED : [0.3, 0.28, 0.26], add: e.cause === 'The Shade', shape: e.cause === 'The Shade' ? 3 : 7, sp: 9, dir: Math.PI / 2, spread: 1.2, g: 20, life: 0.7, size: 0.14 }); if (Math.abs(e.x - h.x) < 10) this.shake(0.25); }
          else if (e.kind === 'melee') { const a = Math.atan2(RY[e.g] * e.face, RX[e.g] * e.face); fx.slash(e.x + Math.cos(a) * 0.6, e.y + Math.sin(a) * 0.6, a + 1.9, e.r * 0.8, [2.2, 0.5, 0.35], 1, 0.18); }
          else if (e.kind === 'line') for (let i = 0; i < fx.n(24); i++) fx.add({ x: lerp(e.x, e.x1, i / 24), y: e.y + (fx.r() - 0.5), vx: Math.sign(e.x1 - e.x) * 10, life: 0.4, s0: 0.12, c: [2.5, 0.3, 0.5], stretch: 0.08, drag: 3 });
          break;
        case 'bolt': fx.flash(e.x, e.y, 1.2, 0.08, [3, 1.8, 0.8]); break;
        case 'blink': fx.burst(e.x, e.y, 30, { c: [0.3, 0.02, 0.06], add: false, shape: 12, sp: 3, life: 0.7, size: 0.6, a: 0.7 }); break;
        case 'unmasked': fx.burst(e.x, e.y, 24, { c: RED, sp: 6, life: 0.5 }); break;
        case 'steady': fx.ring(h.x, h.y, 6, 0.5, 0.8, [0.6, 2, 1.2], 0.8); fx.burst(h.x, h.y, 30, { c: [0.6, 2, 1.2], sp: 3, g: -4, life: 1 }); break;
        case 'turb': this.shake(0.35); break;
        case 'boss': case 'ambush': this.shake(0.5); this.flash(0.25, [0.6, 0, 0.1]); break;
        case 'planted': this.flash(0.7, [1, 0.9, 0.7]); this.shake(0.8); this.warp = 1; break;
        case 'kick': this.warp = 0.8; this.aberr = 1; break;
        case 'impact': this.flash(0.8, [1, 1, 1]); this.shake(1); this.warp = 1; fx.ring(h.x, h.y, 1, 30, 1.2, WHITE, 1, 0.05); break;
        case 'kicked': { const m = g.W.crew[e.s]; if (m && m.lvl === g.me.lvl) fx.ring(m.x, m.y, 0.5, 5, 0.6, ROLE_C[m.role], 1); break; }
      }
    }
  }
  W3(g, e) { return g.W.levels[e.l].L.objs[e.id]; }
  dust(x, y, n, up, k = 1) {
    const c = this.lvl === 2 ? [0.9, 0.95, 1.05] : this.lvl === 1 ? [0.35, 0.25, 0.18] : this.lvl === 3 ? [0.6, 0.52, 0.42] : [0.4, 0.42, 0.48];
    const fx = this.fx;
    for (let i = 0; i < fx.n(n); i++) {
      const s = (fx.r() - 0.5) * 5 * k, v = fx.r() * 1.5 * k;
      fx.add({ x, y: y + up[1] * 0.1, z: 0.3 + fx.r() * 0.5, vx: up[1] * s + up[0] * v, vy: -up[0] * s + up[1] * v, life: 0.4 + fx.r() * 0.4, s0: 0.18 * k, s1: 0.5 * k, c, a: 0.35, add: false, shape: 12, drag: 4, p1: fx.r() });
    }
  }
  enter(g) {
    const changed = this.lvl !== g.lvl || this.contract !== g.contract;
    if (this.lvl !== undefined && this.lvl >= 0 && changed) { this.trans = { t: 0, down: g.lvl > this.lvl }; this.figs.clear(); }
    this.fx.clear(); this.snap = true;
    if (changed) { this.grpT = null; this.weather.length = 0; this.indoor = undefined; this.storm = undefined; this.foldSnap = true; }
    this.lvl = g.lvl; this.contract = g.contract;
    this.S = this.scene(g.contract, g.lvl);
  }

  // ------------------------------------------------------------ camera
  camera(g, dt) {
    const h = g.hero, c = this.cam, S = this.S, L = S.L, asp = this.cw / this.ch;
    const out = S.idx !== 1;
    const fov = out ? T.camFovOut : T.camFovIn;
    let viewH = T.camViewH;
    if (asp < 1) viewH = Math.max(viewH, 10.5 / asp); // portrait: keep enough width
    const room = g.inLimbo ? null : roomAt(L, h.x, h.y);
    const rollT = this.opts.roll ? h.b.g * Math.PI / 2 : 0;
    let tx = h.x, ty = h.y;
    const gi = this.opts.roll ? h.b.g : 0;
    // look ahead along the walking direction
    const sp = getU(h.b);
    const wantLook = (Math.abs(sp) > 1 ? Math.sign(sp) : h.face) * T.camLookM * (this.opts.roll || h.b.g === 0 ? 1 : 0);
    c.look = this.snap ? wantLook : damp(c.look, wantLook, 1.8, dt);
    // vertical: follow lazily, snap target on landing
    const v = UX[gi] * h.x + UY[gi] * h.y;
    if (this.snap || c.gi !== gi) { c.ay = v; c.gi = gi; }
    else if (h.b.ground || Math.abs(v - c.ay) > 3.5 || g.W.phase === PH.KICK || getV(h.b) < -15) c.ay = damp(c.ay, v, h.b.ground ? 5 : 8, dt);
    const u = toU(gi, h.x, h.y) + c.look * (asp < 1 ? 0.5 : 1), vv = c.ay + viewH * (asp < 1 ? -0.02 : T.camRise);
    tx = wX(gi, u, vv); ty = wY(gi, u, vv);

    if (room) {
      const rw = room.x1 - room.x0, rh = room.y1 - room.y0, turned = this.opts.roll && (h.b.g & 1);
      const needH = turned ? rw : rh, needW = turned ? rh : rw;
      const fit = Math.max(needH + 3, (needW + 3) / asp);
      // fit the room's height; long rooms scroll, held inside their walls
      const cur = Math.min(Math.max(needH + 5, Math.min(needW + 3, asp < 1 ? 13 : 24) / asp), asp < 1 ? 30 : 22);
      viewH = Math.max(viewH, cur);
      const hw = (turned ? viewH : viewH * asp) / 2, hh = (turned ? viewH * asp : viewH) / 2;
      const fitAxis = (v, a, b, half) => (b - a + 2 <= half * 2 ? (a + b) / 2 : clamp(v, a - 1.5 + half, b + 1.5 - half));
      tx = fitAxis(tx, room.x0, room.x1, hw); ty = fitAxis(ty, room.y0, room.y1, hh);
      // sit a little low so the HUD has headroom and feet clear the bottom edge
      const bias = viewH * 0.1; tx -= UX[gi] * bias; ty -= UY[gi] * bias;
    } else if (!g.inLimbo) {
      // frame nearby threats and the boss
      let fx = 0, n = 0;
      for (const f of g.W.foes) if (f.lvl === g.me.lvl && f.aggro && f.st !== 'dead' && Math.abs(f.x - h.x) < 16 && Math.abs(f.y - h.y) < 8) { const w = f.k === 'shade' ? 3 : 1; fx += f.x * w; n += w; if (f.k === 'shade') viewH *= 1.2; }
      if (n) { tx = lerp(tx, fx / n, 0.25); viewH *= 1.06; if (asp >= 1) ty += (viewH - T.camViewH) * T.camRise; }
      const z = L.zones.find(q => h.x >= q.x0 && h.x < q.x1 && h.y > q.y0 - 1 && h.y < q.y1);
      if (z && S.idx === 1) ty = Math.max(ty, z.y0 + Math.min(viewH * 0.36, (z.y1 - z.y0) / 2 + 1));
      if (z && S.idx === 1 && z.y1 - z.y0 < viewH) ty = lerp(ty, (z.y0 + z.y1) / 2, 0.6);
    }
    if (this.reveal > 0) { this.reveal -= dt; }
    c.rv = damp(c.rv || 0, this.reveal > 0 ? 1 : 0, 2.5, dt);
    viewH *= 1 + c.rv * 0.6; ty += c.rv * 4;
    if (g.W.phase === PH.KICK && !g.inLimbo) viewH *= 1.1;
    const d = viewH / 2 / Math.tan(fov / 2);

    let dr = rollT - c.roll; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    if (this.snap) { c.x = tx; c.y = ty; c.d = d; c.roll = rollT; this.snap = false; }
    else {
      const k = T.camK * (Math.abs(dr) > 0.05 ? 0.7 : 1);
      c.x = damp(c.x, tx, k, dt); c.y = damp(c.y, ty, k, dt); c.d = damp(c.d, d, 2.5, dt);
      const step = (Math.PI / 2 / T.camRollS) * dt * 1.6;
      c.roll += clamp(dr * (1 - Math.exp(-7 * dt)) + Math.sign(dr) * Math.min(Math.abs(dr), step * 0.15), -step, step);
    }
    // never lose the hero
    const lim = viewH * 0.38;
    if (Math.abs(dr) < 0.05) { const ex = (h.x - c.x), ey = (h.y - c.y), lx = (gi & 1 ? lim : lim * asp), ly = (gi & 1 ? lim * asp : lim); c.x = h.x - clamp(ex, -lx, lx); c.y = h.y - clamp(ey, -ly, ly); }

    this.trauma = Math.max(0, this.trauma - T.traumaDecay * dt);
    const s = this.trauma * this.trauma * this.opts.shake, t = this.time * 30;
    const amp = s * T.shakeMaxFrac * viewH * asp;
    const ox = (Math.sin(t * 1.1) + Math.sin(t * 2.3 + 1)) * 0.5 * amp, oy = (Math.sin(t * 1.3 + 2) + Math.sin(t * 2.9)) * 0.5 * amp;
    const roll = c.roll + Math.sin(t * 0.9) * s * T.shakeMaxDeg * Math.PI / 180;
    let dist = c.d, lift = 0;
    if (this.trans) { const k = 1 - easeInOut(this.trans.t / 1.1); lift = (this.trans.down ? 1 : -1) * k * 10 * this.opts.motion; dist *= 1 + k * 0.3; }
    const yaw = out ? T.camYaw : 0.04, shift = asp < 1 ? 0 : out ? T.camShift : 0.12;
    const cr = Math.cos(roll), sr = Math.sin(roll);
    // Keep the lens level and slide the frustum, so the eye sits low near the
    // street (little foreground, lots of sky) while verticals stay parallel.
    const half = (dist / d) * viewH / 2, off = shift * half;
    const ex = c.x + ox + sr * off, ey = c.y + oy + lift - cr * off;
    const at = [ex, ey, 0], eye = [ex - Math.sin(yaw) * dist, ey, Math.cos(yaw) * dist];
    return { eye, at, up: [-sr, cr, 0], fov, near: 1, far: 3000, shift, focus: [c.x, c.y, 0] };
  }

  // ------------------------------------------------------------ frame
  draw(g, dt, rdt = dt) {
    if (this.lvl !== g.lvl || this.contract !== g.contract || !this.S) this.enter(g);
    this.time += dt;
    const S = this.S, R = this.R, W = g.W, h = g.hero;
    const lv = g.inLimbo ? null : W.levels[g.me.lvl];
    if (this.trans) { this.trans.t += rdt; if (this.trans.t > 1.1) this.trans = null; }
    let cam = this.camera(g, this.override ? 0 : rdt);
    if (this.override) cam = { fov: 0.6, near: 0.5, far: 2500, up: [0, 1, 0], ...this.override(g, this) };
    else if (this.camMod) cam = this.camMod(cam, g, this);
    this.camNow = cam; this.focus = cam.focus || cam.at;
    R.begin(cam);
    const E = this.environment(g, dt);
    if (this.envMod) this.envMod(E, g, this);

    for (const m of S.statics) R.draw(m);
    this.drawScenery(g, S, lv, dt, E);

    // dynamic groups
    if (lv) {
      if (!this.grpT) this.grpT = S.L.groups.map(G => (lv.on(G.id) ? 1 : 0));
      for (const d of S.dyn) {
        const on = lv.on(d.g) ? 1 : 0;
        let t = this.grpT[d.g];
        t = d.toggle ? on : clamp(t + (on ? 1 : -1) * dt / d.dur, 0, 1);
        this.grpT[d.g] = t;
        for (const p of d.parts) { const M = p.pose(t); if (M) R.draw(p.gpu, M); }
      }
      if (!this.hideProps) this.drawProps(g, lv, dt);
    } else {
      // the way out of limbo
      const x = S.L.edge;
      R.sprite(1, x + 1, 14, -1, 1, 1.6, 1.3, 0.9, 0.5, 6, 3, 14, 0, 0, 0, 2);
      R.sprite(1, x, 5, 0, 5, 1.5, 1.2, 0.8, 0.5 + 0.2 * Math.sin(this.time * 3));
    }
    for (const l of S.lights) if (Math.abs(l[0] - this.focus[0]) < 45) R.light(l[0], l[1], l[2], l[3], l[4] * (E.lightK ?? 1), l[5] * (E.lightK ?? 1), l[6] * (E.lightK ?? 1));
    for (const q of S.glows) if (Math.abs(q[0] - this.focus[0]) < 60) R.sprite(1, q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7]);

    this.drawActors(g, lv, dt);
    if (lv) this.drawHazards(g, lv);
    this.drawWeather(g, S, dt, cam, E);
    if (this.extra) this.extra(g, this, dt);
    this.fx.update(dt); this.fx.draw();

    // post
    const P = E.post;
    this.fade = Math.max(0, this.fade - rdt * 2.5); this.flashA = Math.max(0, this.flashA - rdt * 2.2);
    this.warp = Math.max(0, this.warp - rdt * 1.5); this.hurtA = Math.max(0, this.hurtA - rdt * 2); this.aberr = Math.max(0, this.aberr - rdt * 2);
    const tr = this.trans ? 1 - smooth(this.trans.t / 0.7) : 0;
    P.fade = Math.max(this.fade, tr, this.fadeHold || 0);
    P.flash = this.flashA; P.flashCol = this.flashC;
    P.warp = (this.warp + tr) * this.opts.motion; P.aberr = (this.aberr + tr + (g.slow > 0 ? 0.5 : 0)) * this.opts.motion;
    const low = !g.inLimbo && h.hp < h.maxHp * 0.3 ? 0.35 + 0.1 * Math.sin(this.time * 5) : 0;
    P.hurt = Math.max(low, this.hurtA * 0.6 * Math.max(0.3, this.opts.flash));
    R.render(E);
  }

  environment(g, dt) {
    const S = this.S, B = S.env, W = g.W;
    const E = this.E = { ...B, post: { ...B.post }, time: this.time, fog: [...B.fog], misc: [...B.misc] };
    const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    if (S.idx === 0) {
      // the further into the mark's mind, the harder it rains
      const lv = W.levels[0], prog = clamp(this.focus[0] / S.L.bounds.x1, 0, 1);
      const target = this.stormOverride ?? clamp(0.15 + prog * 0.75 + lv.sus / 250, 0, 1);
      this.storm = this.storm === undefined || Math.abs(target - this.storm) > 0.6 ? target : damp(this.storm, target, 0.8, dt);
      const k = this.storm;
      E.skyTop = mix3(B.skyTop, [0.012, 0.02, 0.04], k); E.skyMid = mix3(B.skyMid, [0.04, 0.065, 0.11], k); E.skyHor = mix3(B.skyHor, [0.16, 0.2, 0.27], k);
      E.sunCol = mix3(B.sunCol, [0.5, 0.65, 1.0], k); E.sunGlow = mix3(B.sunGlow, [0.08, 0.1, 0.14], k);
      E.ambSky = mix3(B.ambSky, [0.13, 0.17, 0.26], k); E.fogCol = mix3(B.fogCol, [0.06, 0.085, 0.13], k); E.fogSun = mix3(B.fogSun, [0.04, 0.05, 0.07], k);
      E.cloudCol = mix3(B.cloudCol, [0.05, 0.065, 0.1], k); E.cloud = lerp(B.cloud, 1, k); E.fog[0] = lerp(B.fog[0], 0.007, k);
      E.misc[1] = lerp(0.4, 0.75, k); E.post.exposure = lerp(B.post.exposure, 1.7, k); E.lightK = lerp(0.8, 1.7, k); E.envRefl = lerp(1, 2.2, k);
      E.rain = clamp((k - 0.3) * 1.8, 0, 1);
      // lightning in the deep storm
      if (k > 0.75 && this.opts.flash > 0) { const ph = (this.time % 11); if (ph < 0.25) { const f = (ph < 0.08 || ph > 0.16 ? 1 : 0.2) * this.opts.flash; E.ambSky = mix3(E.ambSky, [1.2, 1.3, 1.6], f * 0.6); } }
    }
    if (S.idx === 2) {
      const x = this.focus[0], inside = S.L.zones.some(z => (z.k === 'hall' || z.k === 'lab' || z.k === 'core') && x > z.x0 + 2 && x < z.x1);
      this.indoor = this.indoor === undefined ? +inside : damp(this.indoor, +inside, 3, dt);
      const k = this.indoor;
      E.sunCol = mix3(B.sunCol, [0.32, 0.36, 0.45], k); E.ambSky = mix3(B.ambSky, [0.17, 0.19, 0.24], k); E.ambGround = mix3(B.ambGround, [0.09, 0.09, 0.11], k);
      E.misc[2] = 1 - k; E.post.exposure = lerp(B.post.exposure, 1.45, k); E.lightK = lerp(0.6, 1.15, k); E.envRefl = lerp(B.envRefl, 0.25, k); E.fgDark *= 1 - k;
      if (W.phase >= PH.ESCAPE && W.phase !== PH.LOST) {
        const alarm = 0.5 + 0.5 * Math.sin(this.time * 6) * this.opts.flash;
        E.sunCol = mix3(E.sunCol, [2.2, 0.9, 0.6], 0.6); E.skyHor = mix3(E.skyHor, [1.0, 0.55, 0.4], 0.7); E.fogCol = mix3(E.fogCol, [0.75, 0.5, 0.45], 0.6); E.skyMid = mix3(E.skyMid, [0.45, 0.3, 0.38], 0.6);
        E.post.gain = [1.06, 0.97, 0.94]; if (k > 0.5) E.ambSky = mix3(E.ambSky, [0.7, 0.2, 0.15], alarm * 0.5);
      }
    }
    if (W.phase === PH.KICK && S.idx < 3) { E.post.sat *= 0.8; E.post.bloom *= 1.5; }
    if (g.slow > 0) E.post.sat *= 0.75;
    E.shadowC = [this.focus[0], this.focus[1], -2];
    if (this.camNow.shadowR) E.shadowR = this.camNow.shadowR;
    return E;
  }

  drawScenery(g, S, lv, dt, E) {
    const R = this.R, t = this.time;
    if (S.fold) {
      // each fold the crew makes bends the far bank further over the sky
      let n = 0, tot = 0; for (const G of S.L.groups) if (G.kind === 'fold') { tot++; if (lv.on(G.id)) n++; }
      const grand = lv.on(S.L.grand);
      const target = this.foldOverride ?? (grand ? 1 : 0.42 + 0.3 * (n / tot));
      if (S.foldK === undefined || this.foldSnap) S.foldK = target;
      this.foldSnap = false;
      S.foldK = damp(S.foldK, target, 0.9, dt);
      this.drawFold(S, S.foldK);
    }
    if (S.swingers) {
      for (const s of S.swingers) {
        if (Math.abs(s.x - this.focus[0]) > 40) continue;
        const gg = s.room >= 0 ? lv.rooms[s.room] : 0, target = gg === 1 ? Math.PI / 2 * 0.9 : gg === 3 ? -1.4 : gg === 2 ? 3 : 0;
        s.va += ((target - s.a) * 12 - s.va * 1.5) * dt; s.a += s.va * dt;
        const a = s.a + Math.sin(t * 1.3 + s.x) * 0.02 + this.trauma * Math.sin(t * 20) * 0.05;
        R.draw(S.chand, mat(s.x, s.y, s.z, a, t * 0.05, 0, s.s));
        R.sprite(1, s.x + Math.sin(a) * 2.1 * s.s, s.y - Math.cos(a) * 2.1 * s.s, s.z + 0.5, 3.2 * s.s, 1, 0.65, 0.3, 0.35);
      }
      for (const f of S.floaters) {
        const room = S.L.rooms[f.room]; if (Math.abs(f.px - this.focus[0]) > 40) continue;
        const gg = lv.rooms[f.room], free = g.W.phase === PH.KICK;
        const gx = free ? 0 : -UX[gg] * 25, gy = free ? Math.sin(t + f.x) : -UY[gg] * 25;
        f.vx += gx * dt; f.vy += gy * dt; f.px += f.vx * dt; f.py += f.vy * dt; f.a += f.va * dt;
        const m = 0.5; let hit = false;
        if (f.px < room.x0 + m) { f.px = room.x0 + m; f.vx *= -0.3; hit = true; } if (f.px > room.x1 - m) { f.px = room.x1 - m; f.vx *= -0.3; hit = true; }
        if (f.py < room.y0 + m) { f.py = room.y0 + m; f.vy *= -0.3; hit = true; } if (f.py > room.y1 - m) { f.py = room.y1 - m; f.vy *= -0.3; hit = true; }
        if (hit) { f.va *= 0.6; f.vx *= 0.9; f.vy *= 0.9; let d = gg * Math.PI / 2 - f.a; d = Math.atan2(Math.sin(d), Math.cos(d)); f.a += d * Math.min(1, dt * 8); }
        const c = Math.cos(f.a), s = Math.sin(f.a);
        R.draw(S.floatG[f.k], mat(f.px + s * 0.5 * f.s, f.py - c * 0.5 * f.s, f.z, f.a, f.x, 0, f.s));
      }
      for (const c of S.clocks || []) {
        // hotel clocks run on dream time, three times over
        const a = -t * T.dilation[1] * 0.35;
        R.draw(this.props.hand, mat(c.x, c.y, c.z, a, 0, 0, 1, 1.7, 1)); R.draw(this.props.hand, mat(c.x, c.y, c.z + 0.02, a / 12 - 1, 0, 0, 1.6, 1.1, 1));
      }
    }
    if (S.shafts && this.R.q.detail) for (const s of S.shafts) {
      if (Math.abs(s[0] - this.focus[0]) > 30) continue;
      R.sprite(1, s[0] + 1.2, s[1] - 2.5, s[2] + 2.5, 1, 0.35, 0.5, 0.8, S.idx === 2 ? 0.10 : 0.07, 6, s[3] * 0.6, s[4] * 0.9 + 2, 0, Math.PI + 0.35, 0, 2);
    }
    if (S.wheel) {
      const v = S.vaultWheel, open = lv.L.vaults.reduce((a, id) => Math.max(a, lv.prog[id]), 0);
      S.wheelA = (S.wheelA || 0) + dt * (0.05 + (g.W.crew.some(m => m.ch >= 0 && m.lvl === 2) ? 1.5 : 0));
      R.draw(S.wheel, mat(v.x, v.y, v.z, S.wheelA + open * 3));
      R.sprite(1, v.x, v.y, v.z + 0.8, 8, 1, 0.7, 0.35, 0.06 + open * 0.4);
    }
    for (const b of S.beacons || []) R.sprite(1, b[0], b[1], b[2], 8, 3, 0.3, 0.2, (Math.sin(t * 3) > 0.3 ? 1 : 0.15));
    if (S.towers) for (const tw of S.towers) {
      let a = tw.lean, y = tw.y;
      if (tw.fall) { const p = ((g.limboT || t) * 0.02 + tw.ph * 0.03) % 0.5; a += tw.fall * p * p * 2.5; y -= p * 30; }
      R.draw(tw.gpu, mat(tw.x, y, tw.z, a), { cast: false });
    }
  }

  drawFold(S, k) {
    const R = this.R, Fd = S.fold, C = FOLD, cx = this.focus[0];
    const len = Fd.len * C.s, base = cx * C.par, nt = Fd.gpu.length;
    // ribbon-space position of the bend; content slides through it as the crew advances
    const bend = ((cx - base) + C.ahead) / len, first = Math.floor(bend) - C.before;
    const turn = (C.turn0 + (C.turn1 - C.turn0) * k) / C.nb;
    let M = M4.mul(mat(base, C.y, C.z, 0, C.yaw, 0), mat(first * len, 0, 0));
    const step = mat(len, 0, 0), sc = mat(0, 0, 0, 0, 0, 0, C.s);
    for (let i = first; i < first + C.before + C.after; i++) {
      const w = clamp(i - bend, 0, 1) * clamp(bend + C.nb + 1 - i, 0, 1);
      if (w > 0) M = M4.mul(M, mat(0, 0, 0, turn * w));
      R.draw(Fd.gpu[((i % nt) + nt) % nt], M4.mul(M, sc), { cast: false, s: C.s * 1.1, haze: 0.55 });
      M = M4.mul(M, step);
    }
    R.draw(S.tower.gpu, mat(cx * 0.8 + C.towerX, -4, -260, 0, 0.4, 0, 1.5), { cast: false });
  }

  drawProps(g, lv, dt) {
    const R = this.R, P = this.props, t = this.time, cx = this.focus[0], W = g.W;
    for (const o of lv.L.objs) {
      if (Math.abs(o.x - cx) > 45) continue;
      const done = lv.isDone(o.id), rot = o.g * Math.PI / 2, ux = UX[o.g], uy = UY[o.g];
      const at = (hgt, z = -0.6) => [o.x + ux * hgt, o.y + uy * hgt, z];
      const M = (z = -0.6, s = 1) => mat(o.x, o.y, z, rot, 0, 0, s);
      const u = usable(W, g.me.lvl === lv.idx ? g.me : { lvl: lv.idx }, o);
      const pulse = 0.75 + 0.25 * Math.sin(t * 3 + o.id);
      const prog = lv.prog[o.id];
      switch (o.type) {
        case 'whisper': {
          R.draw(P.whisper, M());
          if (!done) {
            const [x, y, z] = at(1.75 + Math.sin(t * 2 + o.id) * 0.1);
            R.draw(P.whisperGem, mat(x, y, z, t * (2 + prog * 10), 0.3, 0, 1 + prog * 0.5), { cast: false });
            R.sprite(1, x, y, z, 1.8, 1.3, 0.7, 0.3, 0.4 * pulse);
            R.sprite(1, x + ux * 5, y + uy * 5, z - 0.3, 1, 1.2, 0.7, 0.3, 0.22, 6, 0.9, 6, 0, rot, 0, 2);
            R.light(x, y, 0.5, 7, 1.6, 1.0, 0.4);
            if (this.r() < dt * 8) this.fx.add({ x: x + (this.r() - 0.5), y, z, vx: ux * 1.5, vy: uy * 1.5 + 0.2, life: 1.2, s0: 0.07, c: GOLD });
          }
          break;
        }
        case 'seam': {
          R.draw(P.seam, M(-1));
          if (!done) {
            const [x, y, z] = at(1.75 + Math.sin(t * 2.5) * 0.08, -1);
            R.draw(P.seamGem, mat(x, y, z, 0, t * 2, 0, o.grand ? 1.5 : 1.1), { cast: false });
            R.sprite(1, x, y, z, o.grand ? 3 : 1.8, 0.2, 0.7, 1.2, 0.45 * pulse);
            R.light(x, y, 0.5, 7, 0.3, 0.9, 1.5);
            // ghost of what will be built
            for (const b of lv.L.boxes) if (b.grp === o.grp) {
              const w = b.x1 - b.x0;
              R.sprite(1, (b.x0 + b.x1) / 2, b.y1, 1.5, 1, 0.3, 0.9, 1.5, 0.35 * pulse, 13, w / 2, 0.05, 0, 0, 0, 2);
              for (let i = 0; i < w; i += 2) { const ph = (t * 0.8 + i * 0.13) % 1; R.sprite(1, b.x0 + ((i + t * 3) % w), b.y1 - 0.4 * ph, 0, 0.12, 0.4, 1.2, 2, 1 - ph, 11); }
            }
          }
          break;
        }
        case 'cache': if (u) { R.draw(P.cache, M(-0.4, 1.2)); const [x, y, z] = at(0.5); R.sprite(1, x, y, z + 0.4, 1.6, 1.5, 0.5, 0.9, 0.5 * pulse); } break;
        case 'vial': if (!done) { const y = o.y + 1 + Math.sin(t * 3 + o.x) * 0.12; R.draw(P.vial, mat(o.x, y, 0, 0.3, t * 2, 0, 1.5), { cast: false }); R.sprite(1, o.x, y, 0, 1.1, 1.4, 1.1, 0.5, 0.5); } break;
        case 'sabotage': R.draw(P.sabotage, M(-1.2), done ? { tint: [0, 0.05, 0.02] } : null); if (!done) R.sprite(1, o.x, o.y + 1.3, -0.8, 1.5, 1.6, 0.4, 0.2, 0.5 * pulse); break;
        case 'drop': {
          R.draw(P.drop, M(0));
          const ready = lv.whispers >= T.whisperNeed;
          const c = ready ? [0.5, 1.3, 2.2] : [0.8, 0.3, 0.2];
          R.sprite(1, o.x, o.y + 1.1, -0.6, 2, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6, 0.5 * pulse);
          if (ready && W.phase === PH.HEIST) { R.sprite(1, o.x, o.y + 4, -1.6, 1, c[0], c[1], c[2], 0.3, 6, 1.6, 4, 0, 0, 0, 2); R.sprite(1, o.x, o.y + 0.05, 0, 1, c[0], c[1], c[2], 0.6, 2, 2.4, 1.6, 0, 0, 0.06, 3); }
          R.light(o.x, o.y + 2, 1.5, 9, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6);
          break;
        }
        case 'lift': R.draw(P.lift, M(0)); R.sprite(1, o.x, o.y + 1.4, -1.2, 2.5, 0.5, 0.7, 1.2, 0.35); break;
        case 'rig': R.draw(P.rig, M(0)); if (u) R.sprite(1, o.x, o.y + 1, -0.6, 2, 0.4, 1.4, 1.8, u.ok ? 0.5 * pulse : 0.15); break;
        case 'vault': {
          const truth = lv.revealed && o.truth, dead = done && !o.truth;
          R.draw(P.vault, M(0), dead ? { alpha: 0.35, tint: [0.1, 0, 0] } : truth ? { tint: [0.25 * pulse, 0.16 * pulse, 0.05], rim: [1, 0.8, 0.4, 1] } : lv.revealed ? { alpha: 0.3 } : null);
          if (truth || (!lv.revealed && !done && lv.boss === 2)) R.sprite(1, o.x, o.y + 1.4, -0.5, truth ? 3.5 : 2, 1.6, 1.0, 0.4, (truth ? 0.6 : 0.25) * pulse);
          if (done && o.truth) R.sprite(1, o.x, o.y + 1.4, -0.5, 6, 2, 1.5, 0.8, 0.6);
          break;
        }
        case 'kick':
          R.draw(P.kick, M(0));
          if (W.phase >= PH.ESCAPE) { R.sprite(1, o.x, o.y + 15, -1.5, 1, 1.6, 1.1, 0.5, 0.5, 6, 2.5, 15, 0, 0, 0, 2); R.sprite(1, o.x, o.y + 4.2, -1.4, 5, 2, 1.3, 0.5, 0.6 * pulse); R.light(o.x, o.y + 4, 0, 14, 2, 1.4, 0.7); }
          break;
      }
      if (prog > 0 && prog < 1 && !done) {
        const [x, y] = at(o.type === 'vault' ? 3.4 : 2.9);
        R.sprite(0, x, y, 1, 0.5, 0.02, 0.02, 0.03, 0.6, 1);
        R.sprite(1, x, y, 1.05, 0.48, 1.6, 1.1, 0.5, 1, 14, 0, 0, 0, 0, prog, 0);
      }
    }
    // hidden things shimmer faintly for the curious
    for (const G of lv.L.groups) {
      if ((G.kind !== 'veil' && G.kind !== 'lucid' && G.kind !== 'brittle' && G.kind !== 'shake') || lv.on(G.id) !== G.init || Math.abs(G.x - cx) > 30) continue;
      const near = clamp(1 - Math.abs(G.x - g.hero.x) / 16, 0, 1);
      if (G.kind === 'veil' || G.kind === 'lucid') {
        if (this.r() < dt * (4 + near * 14)) this.fx.add({ x: G.x + (this.r() - 0.5) * 3, y: G.y + (this.r() - 0.5) * 4, z: G.kind === 'veil' ? 3.2 : 0, vy: 0.6, life: 1.2, s0: 0.09, c: G.kind === 'lucid' ? CYAN : [1.6, 1.2, 2.4], shape: 11 });
        if (G.kind === 'lucid') for (const b of lv.L.boxes) if (b.grp === G.id) R.sprite(1, (b.x0 + b.x1) / 2, b.y1 - 0.15, 0, 1, 0.3, 0.8, 1.4, 0.10 + 0.12 * near * (0.5 + 0.5 * Math.sin(t * 4)), 13, (b.x1 - b.x0) / 2, 0.15, 0, 0, 0, 2);
        if (G.kind === 'veil') R.sprite(1, G.x - 1, G.y, 3.3, 3, 0.8, 0.6, 1.4, 0.25 * near * (0.6 + 0.4 * Math.sin(t * 5)));
      } else R.sprite(1, G.kind === 'shake' ? G.x - G.len / 2 : G.x - 2, G.y + (G.kind === 'shake' ? 1 : 0), 2.5, 2.5, 0.4, 1.0, 1.8, 0.35 * near * (0.6 + 0.4 * Math.sin(t * 5)));
    }
    for (const s of lv.slabs) R.draw(P.slab, mat(s.x, s.y, 0, s.g * Math.PI / 2), { cast: false, alpha: Math.min(clamp(0.3 + s.ttl * 0.5, 0, 1), clamp((ROLES[1].skillS - s.ttl) * 6, 0.1, 1)) });
  }

  drawActors(g, lv, dt) {
    const R = this.R, h = g.hero, W = g.W, t = this.time, cx = this.focus[0];
    const rimBase = this.lvl === 2 ? [0.5, 0.7, 1.0] : this.lvl === 1 ? [1.0, 0.7, 0.4] : [0.9, 0.8, 0.7];
    const shadow = (x, y, gg, a = 0.45) => { if (gg === 0 && !R.sm) R.sprite(0, x, y + 0.03, 0, 1, 0, 0, 0, a, 0, 0.7, 0.45, 0, 0, 0, 3); };
    const kick = W.phase === PH.KICK && !g.inLimbo && g.me.lvl > 0;

    // crew
    if (!g.inLimbo) for (const m of W.crew) {
      if (m === g.me || m.lvl !== g.me.lvl || Math.abs(m.x - cx) > 40) continue;
      if (m.limbo) { R.sprite(1, m.x, m.y, 0, 1.5, ...ROLE_C[m.role], 0.3); continue; }
      const key = m.guise > 0 ? 'in:' + (m.slot + 1) : ROLES[m.role].id;
      const f = this.fig('c' + m.slot, key);
      const d = Math.max(dt, 1e-4);
      if (f.lx === undefined || Math.hypot(m.x - f.lx, m.y - f.ly) > 6) { f.lx = m.x; f.ly = m.y; f.vx = 0; f.vy = 0; }
      if (dt > 0) { f.vx = damp(f.vx, (m.x - f.lx) / d, 12, dt); f.vy = damp(f.vy, (m.y - f.ly) / d, 12, dt); }
      f.lx = m.x; f.ly = m.y;
      if (m.actN !== f.actN) { f.actN = m.actN; f.actT = 0; f.act = m.act; }
      f.actT = (f.actT ?? 9) + dt;
      const sp = toU(m.g, f.vx, f.vy), vy = UX[m.g] * f.vx + UY[m.g] * f.vy;
      let st = !m.alive ? 'dead' : m.st === 'use' || m.ch >= 0 ? 'use' : 'move';
      if (m.alive && f.actT < 0.3) st = f.act <= 2 ? 'strike' : f.act === 3 ? 'dash' : f.act === 4 ? 'cast' : st;
      if (m.st === 'hurt') st = 'hurt';
      if (kick && m.alive) st = 'float';
      const z = m.z ?? -0.5 - (m.slot % 4) * 0.35 - (m.owner ? -0.3 : 0.3);
      const air = Math.abs(vy) > 2.5 || m.st === 'glide';
      f.update(dt, { x: m.x, y: m.y, z, g: m.g, face: m.face, speed: sp, vy, ground: !air, st, stT: f.actT, act: f.act, role: m.role, ...m.pose });
      const c = ROLE_C[m.role];
      R.skin(f.gpu, f.bones, { rim: [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0.9], alpha: 1 });
      if (m.st === 'glide' && !kick && dt > 0 && this.r() < 0.5) this.fx.add({ x: m.x, y: m.y + (this.r() - 0.5), z, life: 0.35, s0: 0.08, c });
      if (!air) shadow(m.x, m.y - 0.85, m.g);
    }
    // foes
    if (lv) for (const e of W.foes) {
      if (e.lvl !== g.me.lvl || Math.abs(e.x - cx) > 40) continue;
      const civ = e.k === 'civ' || e.st === 'hidden';
      const key = civ ? (this.lvl === 0 ? 'civ' : 'in:') + (e.id % 6) : (this.lvl === 2 && ['agent', 'gunner', 'brute'].includes(e.k) ? 'w:' : '') + e.k;
      const f = this.fig('f' + e.id, key), gg = e.b ? e.b.g : e.g || 0, D = FOES[e.k];
      if (f.lx === undefined) { f.lx = e.x; f.ly = e.y; f.vx = f.vy = 0; }
      if (dt > 0) { const k = Math.hypot(e.x - f.lx, e.y - f.ly) > 5 ? 0 : 1; f.vx = damp(f.vx, k * (e.x - f.lx) / dt, 10, dt); f.vy = damp(f.vy, k * (e.y - f.ly) / dt, 10, dt); }
      f.lx = e.x; f.ly = e.y;
      const sp = toU(gg, f.vx, f.vy), vy = UX[gg] * f.vx + UY[gg] * f.vy;
      let st = { idle: 'move', move: 'move', spawn: 'move', hidden: 'move' }[e.st] || e.st;
      const z = ((e.id * 0.37) % 1 - 0.5) * 0.9 - (civ && !e.aggro ? 1.2 : 0);
      f.z = f.z === undefined ? z : damp(f.z, z, 3, dt);
      const ground = e.b ? e.b.ground || Math.abs(vy) < 1 : Math.abs(vy) < 2;
      let look = 0;
      if (civ && !e.aggro && lv.sus > 15 && Math.abs(e.x - h.x) < 10) look = clamp((h.x - e.x) * e.face > 0 ? 0 : 1.2 * -e.face, -1.2, 1.2);
      const bob = e.st === 'held' ? 0.3 + Math.sin(t * 3 + e.id) * 0.08 : 0;
      f.update(e.st === 'held' && f.init && e.stT > 0.4 ? 0 : dt, { x: e.x + UX[gg] * bob, y: e.y + UY[gg] * bob, z: f.z, g: gg, face: e.face, speed: Math.abs(sp) < 0.4 ? 0 : sp, vy, ground, st, stT: e.stT, wind: e.windT && D.boss ? e.windT : D.wind, mode: e.mode, combat: e.aggro && !D.ranged, aimUp: e.ay ? Math.asin(clamp(e.ay, -1, 1)) : 0, umbrella: this.lvl === 0 && !e.aggro, guardDown: e.guardDown > 0, look, scale: D.boss ? 1.3 : 1 });
      if (e.st === 'held') { f.solve({ x: e.x + UX[gg] * bob, y: e.y + UY[gg] * bob, z: f.z }); }
      f.flashT = (f.flashT || 0) - dt;
      let alpha = 1, tint = null, rim = e.aggro ? [1.6, 0.35, 0.25, 0.9] : [rimBase[0], rimBase[1], rimBase[2], 0.35];
      if (e.st === 'dead') alpha = clamp(1 - e.stT / 0.5, 0, 1);
      if (e.st === 'spawn') { alpha = clamp(e.stT / (D.boss ? 1.4 : 0.7), 0.05, 1); tint = [0.6 * (1 - alpha), 0.1, 0.1]; }
      if (e.st === 'wind') { const w = clamp(e.stT / (D.boss ? e.windT || 0.6 : D.wind), 0, 1); tint = [0.22 * w * w, 0.03 * w, 0.01]; rim = [3, 0.5, 0.3, 1.5]; }
      if (e.st === 'held') { tint = [0.06, 0.04, 0.01]; rim = [2.2, 1.5, 0.5, 1.3]; }
      else if (e.exposed > 0) rim = [1.8, 1.3, 0.4, 1.1];
      if (D.boss) { rim = [2.5, 0.3, 0.5, 1.5]; if (e.st !== 'dead') { R.sprite(1, e.x, e.y + 0.4, f.z - 0.6, 2.6, 0.9, 0.05, 0.15, 0.45); R.light(e.x, e.y + 1.5, 2, 8, 1.4, 0.25, 0.35); } if (this.r() < dt * 30) this.fx.add({ x: e.x + (this.r() - 0.5) * 0.8, y: e.y - 0.6 + this.r(), z: f.z - 0.2, vy: 0.8 + this.r(), vx: (this.r() - 0.5), life: 0.9, s0: 0.25, s1: 0.7, c: [0.12, 0.01, 0.03], a: 0.5, add: false, shape: 12, p1: this.r() }); }
      if (e.st === 'hidden' && Math.abs(e.x - h.x) < 9 && (t * 1.7 + e.id) % 1 < 0.08) tint = [0.5, 0, 0.05];
      if (f.flashT > 0) { const k = (D.boss ? 0.18 : 0.4) * Math.max(0.25, this.opts.flash); tint = [k, k * 0.9, k * 0.8]; }
      if (alpha <= 0.02) continue;
      R.skin(f.gpu, f.bones, { rim, tint, alpha });
      if (ground && alpha > 0.5) shadow(e.x, e.y - 0.85, gg);
      this.telegraph(e, f, gg, D);
    }
    // the player last in spirit, foremost in depth
    if (!this.hidePlayer) {
      const key = h.guise > 0 ? 'in:4' : ROLES[h.role].id, f = this.fig('me', key);
      const near = !g.inLimbo && W.foes.some(e => e.lvl === g.me.lvl && e.aggro && e.st !== 'dead' && Math.abs(e.x - h.x) < 7);
      let st = h.channel >= 0 ? 'use' : h.st; if (kick && h.st === 'move' && !h.b.ground) st = 'float';
      f.update(dt, { x: h.x, y: h.y, z: 0.3, g: h.b.g, face: h.face, speed: getU(h.b), vy: getV(h.b), ground: h.b.ground, st, stT: h.stT, act: h.combo, role: h.role, combat: near, ...this.pose });
      const c = ROLE_C[h.role];
      const blink = h.inv > 0 && h.st !== 'cast' && h.sinceHurt < T.mercyS && Math.floor(t * 20) % 2 ? 0.45 : 1;
      R.skin(f.gpu, f.bones, { rim: [c[0] * 0.6 + 0.3, c[1] * 0.6 + 0.3, c[2] * 0.6 + 0.3, 1.1], alpha: blink, tint: h.st === 'hurt' ? [0.6, 0.05, 0.02] : null });
      if (h.b.ground) shadow(h.x, h.fy, h.b.g, 0.55);
      // a soft key on the hero so the silhouette always reads
      R.lights.push([h.x + 1.5 * h.face, h.y + 2.5, 4, 9, 0.55, 0.5, 0.45, 0, 100]);
      if (h.st === 'dash' && dt > 0 && this.r() < 0.8) this.fx.add({ x: h.x, y: h.y, z: 0.2, life: 0.22, s0: 0.9, s1: 0.5, c: [c[0] * 0.4, c[1] * 0.4, c[2] * 0.4], a: 0.6 });
      // footsteps
      if (h.b.ground && Math.abs(getU(h.b)) > 5 && this.r() < dt * 10) this.dust(h.fx, h.fy, 1, [UX[h.b.g], UY[h.b.g]], 0.6);
    }
    // spinning totem
    if (h.cd.totem > 0) {
      const age = T.totemCooldownS * h.totem.cd - h.cd.totem;
      if (age < 0.05 || !this.totemAt) this.totemAt = [h.x + wX(h.b.g, h.face * 0.9, 0.6), h.y + wY(h.b.g, h.face * 0.9, 0.6), h.b.g];
      if (age < 1.6) { const [x, y, gg] = this.totemAt; R.draw(this.props.top, mat(x, y, 0.8, gg * Math.PI / 2 + Math.sin(t * 9) * 0.08, t * 40, 0, 1.1), { cast: false, rim: [2, 1.5, 0.8, 1.5], alpha: clamp((1.6 - age) * 3, 0, 1) }); R.sprite(1, x, y + 0.3, 0.9, 1.2, 1.5, 1.1, 0.5, 0.5); }
    }
    if (this.figs.size > 40) for (const [k, f] of this.figs) if (t - f.seen > 5) this.figs.delete(k);
  }

  telegraph(e, f, gg, D) {
    const R = this.R, ux = UX[gg], uy = UY[gg], rot = gg * Math.PI / 2;
    const hx = e.x + ux * 1.45, hy = e.y + uy * 1.45;
    if (e.st === 'wind') {
      const W = D.boss ? e.windT || 0.6 : D.wind, p = clamp(e.stT / W, 0, 1);
      R.sprite(1, hx, hy, 1, 0.28 + p * 0.12, 3, 0.5, 0.3, 1, 11, 0.16, 0.3 + p * 0.1, 0, rot, 0, 2);
      if ((e.mode === 'shoot' || e.mode === 'knives') && e.ax !== undefined) {
        const len = 16, lock = p > 0.65;
        R.sprite(1, e.x + e.ax * len / 2, e.y + 0.3 + e.ay * len / 2, 0.6, lock ? 0.05 : 0.025, 3, lock ? 0.6 : 0.25, 0.2, lock ? 1 : 0.35 + p * 0.5, 8, e.ax * len / 2, e.ay * len / 2, 0, 0, 0, 1);
        R.sprite(1, e.x + e.ax * 0.7, e.y + 0.3 + e.ay * 0.7, 0.7, 0.4 + p * 0.5, 3, 0.8, 0.4, 0.8);
      } else if (e.mode === 'lunge') {
        R.sprite(0, e.x + e.face * 5.5, e.y, 0.75, 1, 0.5, 0.02, 0.06, 0.6, 5, 5.5, 0.9, 0, 0, p, 2, 6);
        R.sprite(1, e.x + e.face * 5.5, e.y, 0.8, 1, 2.5, 0.2, 0.3, 0.55, 5, 5.5, 0.9, 0, 0, p, 2, 6);
      } else if (e.mode !== 'rain' && e.mode !== 'blink') {
        const reach = D.boss ? 3.2 : D.reach + 0.5, mx = e.x + wX(gg, e.face * reach / 2, -0.8), my = e.y + wY(gg, e.face * reach / 2, -0.8);
        R.sprite(1, mx, my, 0.9, 1, 2.6, 0.35, 0.2, 0.5 + p * 0.5, 13, reach / 2, 0.07, 0, rot, 0, 2);
        R.sprite(1, e.x + wX(gg, e.face * reach * p / 2, -0.72), e.y + wY(gg, e.face * reach * p / 2, -0.72), 0.95, 1, 3, 1.2, 0.6, 0.9, 13, Math.max(0.01, reach * p / 2), 0.05, 0, rot, 0, 2);
      }
    }
    if (e.st === 'stun') for (let i = 0; i < 3; i++) { const a = this.time * 5 + i * 2.1; R.sprite(1, hx + wX(gg, Math.cos(a) * 0.4, -0.2), hy + wY(gg, Math.cos(a) * 0.4, -0.2), Math.sin(a) * 0.4 + f.z, 0.12, 2, 1.8, 0.8, 1, 11); }
    if (e.st === 'held') { R.sprite(1, e.x, e.y, 1, 1.25, 1.4, 0.95, 0.35, 0.6, 2, 0, 0, 0, 0, 0.025, 0); const a = this.time * 2; R.sprite(1, e.x, e.y, 1, 1, 1.6, 1.1, 0.4, 0.8, 13, 0.02, 0.4, 0, a, 0, 2); }
  }

  drawHazards(g, lv) {
    const R = this.R;
    for (const b of g.bolts) {
      const knife = b.cause.includes('Shade'), c = knife ? [3, 0.4, 0.8] : [3, 1.3, 0.5];
      R.sprite(1, b.x - b.dx * 0.6, b.y - b.dy * 0.6, 0.6, 0.09, c[0], c[1], c[2], 1, 3, b.dx * 0.9, b.dy * 0.9, 0, 0, 0, 1);
      R.sprite(1, b.x, b.y, 0.6, 0.45, c[0], c[1], c[2], 0.7);
    }
    for (const z of g.zones) {
      const p = clamp(z.t / z.wait, 0, 1), shade = z.kind === 'rain';
      R.sprite(0, z.x, z.y + 1.3, 0.85, 1, 0.55, 0.03, 0.02, 0.75, 5, z.r, 1.3, 0, 0, p, 2, z.r / 1.3);
      R.sprite(1, z.x, z.y + 1.3, 0.9, 1, 1.8, shade ? 0.15 : 0.4, 0.15, 0.4, 5, z.r, 1.3, 0, 0, p, 2, z.r / 1.3);
      R.sprite(1, z.x, z.y + 0.05, 0, 1, 2.5, 0.5, 0.2, 0.8, 9, z.r, z.r, 0, 0, p, 3);
      if (shade) R.sprite(1, z.x, z.y + 6, 0.5, 1, 2.5, 0.3, 0.6, p * 0.8, 8, 0.15 + (1 - p) * 0.1, 6, 0, 0, 0, 2);
      else { const fallH = (1 - p * p) * (z.top ??= Math.min(14, lv.S.ray(z.x, z.y + 1, 0, 1, 14))); if (p > 0.3) R.draw(this.props.debris, mat(z.x, z.y + 0.6 + fallH, 0.2, z.x + p * 5, p * 3, 0, 1.1)); }
    }
  }

  drawWeather(g, S, dt, cam, E) {
    const R = this.R, q = R.q.parts, cx = this.focus[0], cy = this.focus[1];
    const span = 34, H = 26;
    let n = 0, kind = '';
    if (S.idx === 0) { kind = 'rain'; n = (E.rain || 0) * 700 * q; }
    else if (S.idx === 2) { kind = 'snow'; n = 600 * q * (1 - (this.indoor || 0)); }
    else if (S.idx === 1) { kind = 'mote'; n = 90 * q; }
    else { kind = 'ash'; n = 160 * q; }
    if (g.W.phase === PH.ESCAPE && S.idx === 2) n = 500 * q;
    const r = this.r, Wt = this.weather;
    while (Wt.length < n) Wt.push({ x: r() * span * 2, y: r() * H * 2, z: -14 + r() * 24, s: 0.5 + r() });
    const slow = g.W.phase === PH.KICK ? 0.08 : 1;
    const wind = S.idx === 2 ? (g.W.phase === PH.ESCAPE ? 9 : 2.5) + (this.quakeT > 0 ? 10 : 0) : 1.5;
    if (this.quakeT > 0) this.quakeT -= dt;
    const roof = kind === 'rain' ? (S.roof ??= S.L.zones.find(z => z.k === 'depot') || null) : null;
    for (let i = 0; i < n && i < Wt.length; i++) {
      const p = Wt[i];
      let vx = 0, vy = 0;
      if (kind === 'rain') { vx = -3; vy = -26 * (0.8 + p.s * 0.3); }
      else if (kind === 'snow') { vx = -wind * p.s + Math.sin(this.time + i) * 0.6; vy = -1.8 * p.s - 0.5; }
      else if (kind === 'mote') { vx = Math.sin(this.time * 0.3 + i) * 0.2; vy = 0.1 * Math.sin(i); }
      else { vx = 1.5 * p.s; vy = 0.4 * Math.sin(this.time * 0.5 + i) - 0.2; }
      p.x += vx * dt * slow; p.y += vy * dt * slow;
      const x = cx + ((((p.x - cx) % (span * 2)) + span * 3) % (span * 2)) - span, y = cy + ((((p.y - cy) % (H * 2)) + H * 3) % (H * 2)) - H;
      if (kind === 'rain' && roof && x > roof.x0 && x < roof.x1 + 6 && y < roof.y1 + 20) continue;
      if (kind === 'rain') R.sprite(1, x, y, p.z, 0.018, 0.5, 0.6, 0.75, 0.35, 3, vx * 0.018, vy * 0.018, 0, 0, 0, 1);
      else if (kind === 'snow') R.sprite(0, x, y, p.z, 0.035 + p.s * 0.035, 1.3, 1.35, 1.45, 0.85, 1);
      else if (kind === 'mote') R.sprite(1, x, y, p.z * 0.3, 0.05, 1.5, 1.0, 0.5, 0.35 * (0.5 + 0.5 * Math.sin(this.time + i)));
      else R.sprite(1, x, y, p.z, 0.06, 1.4, 1.1, 0.8, 0.5);
    }
    if (kind === 'rain' && n > 50 && dt > 0 && !g.inLimbo && g.hero.b.ground && !(roof && cx > roof.x0 - 12) && r() < 0.5) this.fx.add({ x: cx + (r() - 0.5) * 30, y: g.hero.fy + 0.05, z: (r() - 0.5) * 6, life: 0.2, s0: 0.05, s1: 0.25, c: [0.4, 0.5, 0.6], a: 0.5, shape: 2, p1: 0.2 });
  }

  // screen position in CSS pixels
  toScreen(x, y, z = 0) { const o = this.R.project(x, y, z, this._p || (this._p = [0, 0, 0])); return [o[0] * this.cw, o[1] * this.ch, o[2]]; }
}
